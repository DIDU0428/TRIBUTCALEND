import {
  arrayUnion,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  orderBy,
  query,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { auth, db } from '../config/firebase';

export type DictamenTicketType = 'elaboracion' | 'problema' | 'otro_ano';
export type DictamenTicketStatus = 'pendiente' | 'en_proceso' | 'finalizado';

export interface DictamenTicketRecord {
  id: string;
  userId: string;
  type: DictamenTicketType;
  createdAt: string;
  userName: string;
  identification: string;
  taxYear: number;
  status: DictamenTicketStatus;
  summary: string;
}

export interface DictamenUsageState {
  premiumFreeYears: string[];
  usedPdfKeys: string[];
}

const TICKETS_COL = 'dictamen_tickets';
const USAGE_COL = 'dictamen_usage';

const LOCAL_TICKETS_KEY = 'tc_admin_tickets_v1';
const LOCAL_PDF_KEY = 'tc_must_declare_pdf_used_v1';
const LOCAL_FREE_USED_KEY = 'tc_dictamen_premium_free_used_v1';

const readLocalList = (key: string): string[] => {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as string[]) : [];
  } catch {
    return [];
  }
};

const writeLocalList = (key: string, values: string[]) => {
  try {
    localStorage.setItem(key, JSON.stringify(Array.from(new Set(values))));
  } catch {
    // ignore
  }
};

const readLocalTickets = (): DictamenTicketRecord[] => {
  try {
    const raw = localStorage.getItem(LOCAL_TICKETS_KEY);
    return raw ? (JSON.parse(raw) as DictamenTicketRecord[]) : [];
  } catch {
    return [];
  }
};

const writeLocalTickets = (items: DictamenTicketRecord[]) => {
  try {
    localStorage.setItem(LOCAL_TICKETS_KEY, JSON.stringify(items));
  } catch {
    // ignore
  }
};

export function getActiveDictamenUid(): string {
  return auth.currentUser?.uid || 'anon_local';
}

// --- TICKETS ---

export async function createDictamenTicketCloud(
  input: Omit<DictamenTicketRecord, 'userId'>
): Promise<DictamenTicketRecord> {
  const record: DictamenTicketRecord = {
    ...input,
    userId: getActiveDictamenUid(),
  };

  // Respaldo inmediato local
  const prev = readLocalTickets().filter((t) => t.id !== record.id);
  writeLocalTickets([record, ...prev]);

  // Guardar en Firestore si hay sesión autenticada
  if (auth.currentUser) {
    try {
      await setDoc(doc(db, TICKETS_COL, record.id), record, { merge: true });
    } catch (err) {
      console.warn('[DictamenCloud] No se pudo guardar ticket en Firestore:', err);
    }
  }
  return record;
}

export async function listDictamenTicketsCloud(): Promise<DictamenTicketRecord[]> {
  const local = readLocalTickets();
  if (!auth.currentUser) return local;
  try {
    const q = query(collection(db, TICKETS_COL), orderBy('createdAt', 'desc'));
    const snap = await getDocs(q);
    const cloud: DictamenTicketRecord[] = [];
    snap.forEach((d) => {
      const data = d.data() as Partial<DictamenTicketRecord>;
      cloud.push({
        id: data.id || d.id,
        userId: data.userId || '',
        type: (data.type as DictamenTicketType) || 'problema',
        createdAt: data.createdAt || new Date().toISOString(),
        userName: data.userName || 'Cliente',
        identification: data.identification || 'No informada',
        taxYear: Number(data.taxYear) || 2025,
        status: (data.status as DictamenTicketStatus) || 'pendiente',
        summary: data.summary || '',
      });
    });
    if (cloud.length > 0) {
      writeLocalTickets(cloud);
      return cloud;
    }
    return local;
  } catch (err) {
    console.warn('[DictamenCloud] Lectura de tickets desde respaldo local:', err);
    return local;
  }
}

export async function updateDictamenTicketStatusCloud(
  id: string,
  status: DictamenTicketStatus
): Promise<void> {
  const nextLocal = readLocalTickets().map((t) => (t.id === id ? { ...t, status } : t));
  writeLocalTickets(nextLocal);
  if (auth.currentUser) {
    try {
      await updateDoc(doc(db, TICKETS_COL, id), { status });
    } catch (err) {
      console.warn('[DictamenCloud] No se pudo actualizar estado en Firestore:', err);
    }
  }
}

export async function deleteDictamenTicketCloud(id: string): Promise<void> {
  writeLocalTickets(readLocalTickets().filter((t) => t.id !== id));
  if (auth.currentUser) {
    try {
      await deleteDoc(doc(db, TICKETS_COL, id));
    } catch (err) {
      console.warn('[DictamenCloud] No se pudo eliminar ticket en Firestore:', err);
    }
  }
}

// --- CANDADOS DE USO (1 consulta gratis/año en Premium pago + PDF único) ---

export async function getDictamenUsageCloud(): Promise<DictamenUsageState> {
  const localState: DictamenUsageState = {
    premiumFreeYears: readLocalList(LOCAL_FREE_USED_KEY),
    usedPdfKeys: readLocalList(LOCAL_PDF_KEY),
  };

  if (!auth.currentUser) return localState;
  try {
    const snap = await getDoc(doc(db, USAGE_COL, auth.currentUser.uid));
    if (!snap.exists()) return localState;
    const data = snap.data() as Partial<DictamenUsageState>;
    const merged: DictamenUsageState = {
      premiumFreeYears: Array.from(
        new Set([...localState.premiumFreeYears, ...(data.premiumFreeYears || [])])
      ),
      usedPdfKeys: Array.from(
        new Set([...localState.usedPdfKeys, ...(data.usedPdfKeys || [])])
      ),
    };
    writeLocalList(LOCAL_FREE_USED_KEY, merged.premiumFreeYears);
    writeLocalList(LOCAL_PDF_KEY, merged.usedPdfKeys);
    return merged;
  } catch (err) {
    console.warn('[DictamenCloud] Lectura de uso desde respaldo local:', err);
    return localState;
  }
}

export async function markPremiumFreeYearUsedCloud(key: string): Promise<string[]> {
  const next = Array.from(new Set([...readLocalList(LOCAL_FREE_USED_KEY), key]));
  writeLocalList(LOCAL_FREE_USED_KEY, next);
  if (auth.currentUser) {
    try {
      await setDoc(
        doc(db, USAGE_COL, auth.currentUser.uid),
        { premiumFreeYears: arrayUnion(key), updatedAt: new Date().toISOString() },
        { merge: true }
      );
    } catch (err) {
      console.warn('[DictamenCloud] No se pudo guardar consulta gratis en Firestore:', err);
    }
  }
  return next;
}

export async function markPdfDownloadUsedCloud(key: string): Promise<string[]> {
  const next = Array.from(new Set([...readLocalList(LOCAL_PDF_KEY), key]));
  writeLocalList(LOCAL_PDF_KEY, next);
  if (auth.currentUser) {
    try {
      await setDoc(
        doc(db, USAGE_COL, auth.currentUser.uid),
        { usedPdfKeys: arrayUnion(key), updatedAt: new Date().toISOString() },
        { merge: true }
      );
    } catch (err) {
      console.warn('[DictamenCloud] No se pudo guardar bloqueo PDF en Firestore:', err);
    }
  }
  return next;
}

export async function resetDictamenUsageAdminCloud(): Promise<void> {
  try {
    localStorage.removeItem(LOCAL_FREE_USED_KEY);
    localStorage.removeItem(LOCAL_PDF_KEY);
  } catch {
    // ignore
  }
  if (auth.currentUser) {
    try {
      await setDoc(
        doc(db, USAGE_COL, auth.currentUser.uid),
        { premiumFreeYears: [], usedPdfKeys: [], updatedAt: new Date().toISOString() },
        { merge: true }
      );
    } catch (err) {
      console.warn('[DictamenCloud] No se pudo resetear uso en Firestore:', err);
    }
  }
}