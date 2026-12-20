import { getOfflineCache, setOfflineCache } from './offlineCache';

const QUOTA_KEY_PREFIX = 'tc_ai_daily_quota_v1_';

export type AiPlanTier = 'free' | 'trial' | 'premium_monthly' | 'premium_annual' | 'admin';

export interface DailyQuotaStatus {
  allowed: boolean;
  used: number;
  limit: number;
  remaining: number;
}

export interface LocalInstantAnswer {
  hit: boolean;
  source: 'faq_local' | 'cache_local';
  answer: string;
}

function getTodayKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function normalizeQuery(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function getDailyAiLimit(tier: AiPlanTier): number {
  if (tier === 'admin') return 9999;
  if (tier === 'premium_monthly' || tier === 'premium_annual') return 20;
  if (tier === 'trial') return 8;
  return 3; // Plan gratuito: mantiene Gemini dentro de la cuota gratis
}

export function checkDailyAiQuota(uid: string, tier: AiPlanTier): DailyQuotaStatus {
  const limit = getDailyAiLimit(tier);
  if (typeof window === 'undefined' || tier === 'admin') {
    return { allowed: true, used: 0, limit, remaining: limit };
  }
  const key = `${QUOTA_KEY_PREFIX}${uid || 'anon'}_${getTodayKey()}`;
  const used = Number(window.localStorage.getItem(key) || '0') || 0;
  const remaining = Math.max(0, limit - used);
  return {
    allowed: used < limit,
    used,
    limit,
    remaining,
  };
}

export function recordDailyAiUsage(uid: string): number {
  if (typeof window === 'undefined') return 0;
  const key = `${QUOTA_KEY_PREFIX}${uid || 'anon'}_${getTodayKey()}`;
  const next = (Number(window.localStorage.getItem(key) || '0') || 0) + 1;
  try {
    window.localStorage.setItem(key, String(next));
  } catch {
    // ignorar
  }
  return next;
}

function buildCacheKey(query: string, profileKey: string, taxYear: number): string {
  return `ai_resp_${taxYear}_${normalizeQuery(profileKey || 'general').slice(0, 40)}_${normalizeQuery(query).slice(0, 90)}`;
}

export function getCachedAiAnswer(query: string, profileKey: string, taxYear: number): string | null {
  return getOfflineCache<string>(buildCacheKey(query, profileKey, taxYear), true);
}

export function saveCachedAiAnswer(
  query: string,
  profileKey: string,
  taxYear: number,
  answer: string
): void {
  if (!answer || answer.length < 30) return;
  setOfflineCache(buildCacheKey(query, profileKey, taxYear), answer, 1440); // 24 horas
}

/**
 * Responde preguntas frecuentes exactas SIN consumir tokens de Gemini API.
 */
export function tryLocalZeroCostAnswer(
  query: string,
  profileKey: string,
  taxYear: number
): LocalInstantAnswer | null {
  const cached = getCachedAiAnswer(query, profileKey, taxYear);
  if (cached) {
    return { hit: true, source: 'cache_local', answer: cached };
  }

  const q = normalizeQuery(query);
  if (q.length < 4 || q.length > 90) return null;

  // 1. UVT 2025 / 2026 / 2027
  if (q.includes('uvt') && (q.includes('valor') || q.includes('cuanto') || q.includes('2025') || q.includes('2026') || q.includes('2027'))) {
    return {
      hit: true,
      source: 'faq_local',
      answer: [
        '### Valores oficiales y proyectados de la UVT en Colombia',
        '',
        '| Año | Valor UVT | Sanción mínima (10 UVT) | Estado |',
        '| :--- | :--- | :--- | :--- |',
        '| **2025** | **$49.799** | $498.000 | Oficial (Res. DIAN 000193/2024) |',
        '| **2026** | **$52.374** | $524.000 | Oficial (Res. DIAN 000238/2025) |',
        '| **2027** | **$55.673** | $557.000 | Proyectada (sujeta a resolución final DIAN) |',
        '',
        '- **Clave:** la declaración que presentas en **2027** corresponde al **AG 2026**, por lo que sus topes se miden con la **UVT 2026 ($52.374)**.',
        '- *Respuesta instantánea de TRIBUTCALEND (0 consumo de IA).*',
      ].join('\n'),
    };
  }

  // 2. Topes para declarar renta (incluye referencia reforma 2027 1.400 -> 1.040 UVT)
  if (q.includes('tope') && (q.includes('renta') || q.includes('declarar') || q.includes('obligado') || q.includes('1040') || q.includes('1400'))) {
    return {
      hit: true,
      source: 'faq_local',
      answer: [
        '### Topes para declarar Renta (Personas Naturales)',
        '',
        '| Concepto | AG 2025 (decl. 2026) | AG 2026 (decl. 2027) | Escenario reforma AG 2027* |',
        '| :--- | :--- | :--- | :--- |',
        '| **Ingresos brutos** | 1.400 UVT (**$69.719.000**) | 1.400 UVT (**$73.324.000**) | 1.040 UVT (**~$57.900.000**)* |',
        '| **Patrimonio bruto** | 4.500 UVT (**$224.096.000**) | 4.500 UVT (**$235.683.000**) | 4.500 UVT (**~$250.529.000**) |',
        '| **Tarjeta / compras / consignaciones** | 1.400 UVT (**$69.719.000**) | 1.400 UVT (**$73.324.000**) | Sujeto al texto definitivo* |',
        '',
        '- Basta superar **uno solo** de los topes (o ser responsable de IVA al 31 de diciembre) para estar obligado a declarar.',
        '- *Nota: el tope de **1.040 UVT** para reforma 2027 es editable desde tu panel **Super Admin** apenas sea sancionada la norma definitiva.*',
      ].join('\n'),
    };
  }

  return null;
}