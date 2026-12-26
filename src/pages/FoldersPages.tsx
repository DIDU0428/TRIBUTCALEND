import { ExogenaDiagnosticCard } from '../components/ExogenaDiagnosticCard';
import { SmartChecklistWizard } from '../components/SmartChecklistWizard';
import { useMemo, useState, type ChangeEvent, type DragEvent, type FormEvent } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  BookOpen,
  CalendarCheck2,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardList,
  Crown,
  Download,
  Eye,
  FileSpreadsheet,
  Folder,
  FolderOpen,
  HelpCircle,
  Loader2,
  Lock,
  MessageCircle,
  Paperclip,
  Printer,
  Scale,
  Search,
  Shield,
  Sparkles,
  UploadCloud,
  X,
} from 'lucide-react';
import { uploadVaultFileToStorage } from '../config/firebase';
import { calculateDianDeadlines, formatCOP } from '../utils/taxEngine';
import {
  BASELINE_ARCHIVE_YEARS,
  MASTER_DOCUMENT_CATEGORIES,
  MASTER_DOCUMENT_CHECKLIST,
  MIN_ARCHIVE_TAX_YEAR,
  createInitialYearFolder,
  getChecklistDocEnrichedFields,
  type MasterChecklistCategoryKey,
} from '../utils/yearFolders';
import {
  FlagshipChecklistPdfModal,
  PERSONA_NATURAL_SOURCE_OPTIONS,
} from '../components/FlagshipChecklistPdfModal';
import type {
  AppGlobalConfig,
  DeclarationBalanceType,
  DeclarationEntry,
  DeclarationStatus,
  FiscalProfile,
  GlobalTaxYearConfig,
  TaxYear,
  TaxYearFolder,
  UserProfile,
  UserTaxFolderRecord,
} from '../types';

function readFileAsDataUrl(file: File): Promise<string | undefined> {
  if (file.size > 1_200_000) return Promise.resolve(undefined);
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () =>
      resolve(typeof reader.result === 'string' ? reader.result : undefined);
    reader.onerror = () => resolve(undefined);
    reader.readAsDataURL(file);
  });
}

const MAX_FOLDER_BYTES = 20 * 1024 * 1024; // 20 MB por carpeta AG

function computeFolderBytes(yrFolder: TaxYearFolder): number {
  let total = 0;
  for (const decl of yrFolder.declarations || []) {
    if (typeof decl.fileSizeBytes === 'number' && decl.fileSizeBytes > 0) {
      total += decl.fileSizeBytes;
    } else if (decl.receiptPdfUrl || decl.receiptPdfDataUrl || decl.receiptPdfName) {
      total += 180_000;
    }
  }
  for (const docItem of yrFolder.documents || []) {
    if (typeof docItem.fileSizeBytes === 'number' && docItem.fileSizeBytes > 0) {
      total += docItem.fileSizeBytes;
    } else if (docItem.fileUrl || docItem.fileDataUrl || docItem.uploadedFileName) {
      total += 180_000;
    }
  }
  return total;
}

function formatMB(bytes: number): string {
  return (bytes / (1024 * 1024)).toFixed(2);
}

function getDisplayYears(
  globalTaxYears: GlobalTaxYearConfig[],
  userAssignedFolders: UserTaxFolderRecord[],
  folders: Record<TaxYear, TaxYearFolder>
): number[] {
  return Array.from(
    new Set([
      ...BASELINE_ARCHIVE_YEARS,
      ...globalTaxYears.map((g) => g.year).filter((y) => y < new Date().getFullYear()),
      ...userAssignedFolders.map((u) => u.year),
      ...Object.keys(folders).map((k) => Number(k)),
    ])
  )
    .filter((yr) => Number.isFinite(yr) && yr >= MIN_ARCHIVE_TAX_YEAR)
    .sort((a, b) => a - b);
}

interface DeclarationsPageProps {
  userProfile: UserProfile;
  fiscalProfile?: FiscalProfile;
  selectedTaxYear: TaxYear;
  globalTaxYears: GlobalTaxYearConfig[];
  userAssignedFolders?: UserTaxFolderRecord[];
  isAdmin: boolean;
  isPremium?: boolean;
  onUpgrade?: () => void;
  onSelectTaxYear: (year: TaxYear) => void;
  folders: Record<TaxYear, TaxYearFolder>;
  onUpdateFolder: (year: TaxYear, updated: TaxYearFolder) => void;
  onOpenContact: () => void;
  onOpenAdminYears: () => void;
}

export function DeclarationsPage({
  userProfile,
  fiscalProfile,
  selectedTaxYear,
  globalTaxYears,
  userAssignedFolders = [],
  isAdmin,
  isPremium = true,
  onUpgrade,
  onSelectTaxYear,
  folders,
  onUpdateFolder,
  onOpenContact,
  onOpenAdminYears,
}: DeclarationsPageProps) {
  const effectiveYear = Math.max(MIN_ARCHIVE_TAX_YEAR, selectedTaxYear);
  const activeCfg = globalTaxYears.find((y) => y.year === effectiveYear);
  const assignedForYear = userAssignedFolders.find(
    (f) => f.year === effectiveYear
  );
  const folder =
    folders[effectiveYear] ??
    createInitialYearFolder(effectiveYear, activeCfg);
  const displayYears = getDisplayYears(
    globalTaxYears,
    userAssignedFolders,
    folders
  );

  const [showAddForm, setShowAddForm] = useState(false);
  const [formCode, setFormCode] = useState('Declaración de Renta PN');
  const [formNumber, setFormNumber] = useState('');
  const [title, setTitle] = useState(
    `Declaración de Renta Año Gravable ${effectiveYear}`
  );
  const [filingDate, setFilingDate] = useState('');
  const [amountCop, setAmountCop] = useState('0');
  const [balanceType, setBalanceType] =
    useState<DeclarationBalanceType>('cero');
  const [status, setStatus] = useState<DeclarationStatus>('En preparación');
  const [newPdfFiles, setNewPdfFiles] = useState<File[]>([]);

  const officialDeadlineForYear = useMemo(() => {
    if (!fiscalProfile) return null;
    const list = calculateDianDeadlines(fiscalProfile, effectiveYear);
    return list[0] || null;
  }, [fiscalProfile, effectiveYear]);

  const evaluateFilingDateGoal = (dateStr: string) => {
    if (!dateStr || !officialDeadlineForYear?.dueDateISO) return null;
    const filed = new Date(`${dateStr}T12:00:00`);
    const due = new Date(`${officialDeadlineForYear.dueDateISO}T12:00:00`);
    if (Number.isNaN(filed.getTime()) || Number.isNaN(due.getTime())) return null;
    const diffDays = Math.round((filed.getTime() - due.getTime()) / (1000 * 60 * 60 * 24));
    if (diffDays <= 0) {
      return {
        onTime: true,
        daysDelta: Math.abs(diffDays),
        label:
          diffDays === 0
            ? 'Meta cumplida el día límite DIAN (a tiempo)'
            : `Meta cumplida a tiempo (${Math.abs(diffDays)} día(s) antes del límite DIAN)`,
      };
    }
    return {
      onTime: false,
      daysDelta: diffDays,
      label: `Presentación extemporánea (+${diffDays} día(s) después del vencimiento ${officialDeadlineForYear.formattedDate})`,
    };
  };

  const selectedFilingGoal = useMemo(
    () => evaluateFilingDateGoal(filingDate),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [filingDate, officialDeadlineForYear?.dueDateISO]
  );

  const [uploadingId, setUploadingId] = useState<string | null>(null);
  const [storageNotice, setStorageNotice] = useState<string | null>(null);
  const [storageNoticeTone, setStorageNoticeTone] = useState<'info' | 'error'>('info');
  const [isDraggingDecl, setIsDraggingDecl] = useState(false);
  const [previewRow, setPreviewRow] = useState<DeclarationEntry | null>(null);

  // Modal obligatorio de fecha real de presentación antes de subir archivos vía Drag&Drop o Adjuntar fila
  const [pendingUploadModal, setPendingUploadModal] = useState<{
    mode: 'drop' | 'attach';
    rowId?: string;
    files: File[];
    dateStr: string;
  } | null>(null);

  const activeFolderBytes = useMemo(() => computeFolderBytes(folder), [folder]);
  const activeFolderPct = Math.min(
    100,
    Math.round((activeFolderBytes / MAX_FOLDER_BYTES) * 100)
  );
  const remainingFolderBytes = Math.max(0, MAX_FOLDER_BYTES - activeFolderBytes);

  const checkQuotaForFiles = (files: File[]): boolean => {
    const incomingBytes = files.reduce((sum, f) => sum + (f.size || 0), 0);
    if (activeFolderBytes + incomingBytes > MAX_FOLDER_BYTES) {
      setStorageNoticeTone('error');
      setStorageNotice(
        `Límite de 20 MB alcanzado en la carpeta AG ${effectiveYear}. Usado actualmente: ${formatMB(activeFolderBytes)} MB. Los archivos seleccionados suman ${formatMB(incomingBytes)} MB y superarían el cupo máximo de 20.00 MB por carpeta.`
      );
      return false;
    }
    return true;
  };

  const [activeViewTab, setActiveViewTab] = useState<'declaraciones' | 'checklist'>('declaraciones');
  const [checklistSearch, setChecklistSearch] = useState('');
  const [checklistCategory, setChecklistCategory] =
    useState<'all' | MasterChecklistCategoryKey>('all');
  const [selectedSources, setSelectedSources] = useState<string[]>([
    'salarios_f220',
    'inversionista_cripto',
    'factura_electronica_1',
  ]);
  const [expandedGuideId, setExpandedGuideId] = useState<string | null>('chk-01');
  const [pdfModalOpen, setPdfModalOpen] = useState(false);
  const [notObligatedModalOpen, setNotObligatedModalOpen] = useState(false);
  const [notObligatedReason, setNotObligatedReason] = useState(
    'No superé ninguno de los 5 topes UVT exigidos por la DIAN para este año gravable.'
  );

  const toggleSource = (sourceId: string) => {
    setSelectedSources((prev) =>
      prev.includes(sourceId)
        ? prev.filter((id) => id !== sourceId)
        : [...prev, sourceId]
    );
  };

  const personalizedDocIds = useMemo(() => {
    if (selectedSources.length === 0) return null;
    const set = new Set<string>();
    PERSONA_NATURAL_SOURCE_OPTIONS.forEach((opt) => {
      if (selectedSources.includes(opt.id)) {
        opt.docIds.forEach((d) => set.add(d));
      }
    });
    return set;
  }, [selectedSources]);

  const normalizedChecklistSearch = checklistSearch.trim().toLowerCase();
  const filteredChecklistItems = useMemo(() => {
    return MASTER_DOCUMENT_CHECKLIST.filter((item) => {
      if (personalizedDocIds && !personalizedDocIds.has(item.id)) {
        return false;
      }
      if (checklistCategory !== 'all' && item.categoryKey !== checklistCategory) {
        return false;
      }
      if (!normalizedChecklistSearch) return true;
      return (
        item.name.toLowerCase().includes(normalizedChecklistSearch) ||
        item.whatIs.toLowerCase().includes(normalizedChecklistSearch) ||
        item.purpose.toLowerCase().includes(normalizedChecklistSearch) ||
        item.requirements.toLowerCase().includes(normalizedChecklistSearch) ||
        item.guideWhereHow.toLowerCase().includes(normalizedChecklistSearch) ||
        item.declarationImpactLine.toLowerCase().includes(normalizedChecklistSearch) ||
        item.categoryLabel.toLowerCase().includes(normalizedChecklistSearch)
      );
    });
  }, [personalizedDocIds, checklistCategory, normalizedChecklistSearch]);

  const hasValidUploadedPdf = (d: DeclarationEntry): boolean => {
    const hasFilePayload = Boolean(d.receiptPdfUrl || d.receiptPdfDataUrl);
    if (!hasFilePayload) return false;
    const isPdfName = Boolean(d.receiptPdfName && /\.pdf$/i.test(d.receiptPdfName.trim()));
    const isPdfData = Boolean(
      d.receiptPdfDataUrl && d.receiptPdfDataUrl.startsWith('data:application/pdf')
    );
    const isPdfRemote = Boolean(
      d.receiptPdfUrl &&
        (/\.pdf(\?|$)/i.test(d.receiptPdfUrl) ||
          !d.receiptPdfName ||
          /\.pdf$/i.test(d.receiptPdfName))
    );
    return isPdfName || isPdfData || isPdfRemote;
  };

  const isPdfFile = (file: File): boolean =>
    file.type === 'application/pdf' || /\.pdf$/i.test(file.name || '');

  const uploadDeclarationPdf = async (
    file: File
  ): Promise<{
    receiptPdfName: string;
    receiptPdfUrl?: string;
    receiptStoragePath?: string;
    receiptPdfDataUrl?: string;
    fileSizeBytes: number;
    uploadedAt: string;
  }> => {
    setStorageNotice(null);
    setStorageNoticeTone('info');
    const uploadedAt = new Date().toISOString();
    try {
      const uploaded = await uploadVaultFileToStorage(
        userProfile.uid,
        `folders/${effectiveYear}/03_declaraciones_490`,
        file
      );
      return {
        receiptPdfName: file.name,
        receiptPdfUrl: uploaded.url,
        receiptStoragePath: uploaded.storagePath,
        fileSizeBytes: file.size || 0,
        uploadedAt,
      };
    } catch {
      const fallbackUrl = await readFileAsDataUrl(file);
      setStorageNoticeTone('info');
      setStorageNotice(
        fallbackUrl
          ? 'El archivo se guardó en tu respaldo local de sesión mientras se sincroniza el almacenamiento en la nube.'
          : 'El registro se guardó en Firestore; verifica que el archivo pese menos de 1.2 MB.'
      );
      return {
        receiptPdfName: file.name,
        receiptPdfDataUrl: fallbackUrl,
        fileSizeBytes: file.size || 0,
        uploadedAt,
      };
    }
  };

  const handleAddDeclaration = async (e: FormEvent) => {
    e.preventDefault();
    const validPdfFiles = newPdfFiles.filter(isPdfFile);
    if (newPdfFiles.length > 0 && validPdfFiles.length === 0) {
      setStorageNoticeTone('error');
      setStorageNotice(
        'Solo se aceptan archivos en formato PDF (.pdf) para acreditar la presentación de tu declaración.'
      );
      return;
    }
    if (status === 'Presentada' && validPdfFiles.length === 0) {
      setStorageNoticeTone('error');
      setStorageNotice(
        `Para marcar el Año Gravable ${effectiveYear} como PRESENTADA debes subir el archivo PDF válido de tu declaración. Sin PDF adjunto permanecerá en estado PENDIENTE.`
      );
      return;
    }
    if (validPdfFiles.length > 0 && !filingDate) {
      setStorageNoticeTone('error');
      setStorageNotice(
        `Debes seleccionar la fecha real de presentación en el calendario antes de subir tu PDF en AG ${effectiveYear}.`
      );
      return;
    }
    if (validPdfFiles.length > 0 && !checkQuotaForFiles(validPdfFiles)) {
      return;
    }
    setUploadingId('new');
    try {
      const effectiveFilingDate =
        status === 'No obligado a declarar'
          ? 'No aplica'
          : filingDate || 'Pendiente';
      const goalCheck =
        status === 'No obligado a declarar' || !filingDate
          ? null
          : evaluateFilingDateGoal(effectiveFilingDate);
      const createdEntries: DeclarationEntry[] = [];

      if (validPdfFiles.length > 0) {
        for (let idx = 0; idx < validPdfFiles.length; idx += 1) {
          const file = validPdfFiles[idx];
          const pdfMeta = await uploadDeclarationPdf(file);
          const autoFormCode = file.name.includes('490')
            ? 'Recibo 490'
            : formCode;
          createdEntries.push({
            id: `decl-${effectiveYear}-${Date.now()}-${idx}`,
            formCode: autoFormCode,
            formNumber: idx === 0 ? formNumber.trim() : '',
            title:
              validPdfFiles.length === 1
                ? title.trim() || `${autoFormCode} · AG ${effectiveYear}`
                : file.name.replace(/\.[^.]+$/, '') || `${title.trim()} (${idx + 1})`,
            periodLabel: `Año Gravable ${effectiveYear}`,
            filingDate: effectiveFilingDate,
            filedOnTime: goalCheck ? goalCheck.onTime : true,
            amountCop: idx === 0 ? Number(amountCop.replace(/[^0-9]/g, '')) || 0 : 0,
            balanceType: idx === 0 ? balanceType : 'cero',
            status: 'Presentada',
            subfolder: '03_declaraciones_490',
            uploadedByRole: isAdmin ? 'admin' : 'user',
            ...pdfMeta,
          });
        }
      } else {
        const safeNoPdfStatus: DeclarationStatus =
          status === 'No obligado a declarar' || status === 'En preparación'
            ? status
            : 'Pendiente';
        createdEntries.push({
          id: `decl-${effectiveYear}-${Date.now()}`,
          formCode,
          formNumber: formNumber.trim(),
          title: title.trim() || `${formCode} · AG ${effectiveYear}`,
          periodLabel: `Año Gravable ${effectiveYear}`,
          filingDate:
            safeNoPdfStatus === 'No obligado a declarar' ? 'No aplica' : '',
          filedOnTime: undefined,
          notObligatedReason:
            safeNoPdfStatus === 'No obligado a declarar'
              ? notObligatedReason.trim()
              : undefined,
          amountCop: Number(amountCop.replace(/[^0-9]/g, '')) || 0,
          balanceType,
          status: safeNoPdfStatus,
          subfolder: '03_declaraciones_490',
          uploadedByRole: isAdmin ? 'admin' : 'user',
        });
      }

      onUpdateFolder(effectiveYear, {
        ...folder,
        declarations: [...createdEntries, ...folder.declarations],
      });
      setShowAddForm(false);
      setFormNumber('');
      setFilingDate('');
      setAmountCop('0');
      setNewPdfFiles([]);
    } finally {
      setUploadingId(null);
    }
  };

  const handleQuickDropDeclaration = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDraggingDecl(false);
    const droppedFiles = Array.from(e.dataTransfer.files || []);
    if (droppedFiles.length === 0) return;
    const pdfOnly = droppedFiles.filter(isPdfFile);
    if (pdfOnly.length === 0) {
      setStorageNoticeTone('error');
      setStorageNotice(
        'Por favor sube un archivo PDF válido (.pdf) de tu declaración para cambiar el estado a PRESENTADA.'
      );
      return;
    }
    if (!checkQuotaForFiles(pdfOnly)) return;
    // Exigir selección obligatoria de la fecha real de presentación antes de subir
    setPendingUploadModal({
      mode: 'drop',
      files: pdfOnly,
      dateStr: filingDate || '',
    });
  };

  const handleConfirmPendingUpload = async (e: FormEvent) => {
    e.preventDefault();
    if (!pendingUploadModal || !pendingUploadModal.dateStr) {
      setStorageNoticeTone('error');
      setStorageNotice(
        'Por favor selecciona la fecha exacta en que presentaste la declaración ante la DIAN.'
      );
      return;
    }
    if (!checkQuotaForFiles(pendingUploadModal.files)) {
      setPendingUploadModal(null);
      return;
    }

    const chosenDate = pendingUploadModal.dateStr;
    const goalCheck = evaluateFilingDateGoal(chosenDate);

    if (pendingUploadModal.mode === 'drop') {
      setUploadingId('drop');
      try {
        const createdEntries: DeclarationEntry[] = [];
        for (let idx = 0; idx < pendingUploadModal.files.length; idx += 1) {
          const file = pendingUploadModal.files[idx];
          const pdfMeta = await uploadDeclarationPdf(file);
          createdEntries.push({
            id: `decl-${effectiveYear}-${Date.now()}-${idx}`,
            formCode: file.name.includes('490')
              ? 'Recibo 490'
              : 'Declaración de Renta PN',
            formNumber: '',
            title: file.name.replace(/\.[^.]+$/, ''),
            periodLabel: `Año Gravable ${effectiveYear}`,
            filingDate: chosenDate,
            filedOnTime: goalCheck ? goalCheck.onTime : true,
            amountCop: 0,
            balanceType: 'cero',
            status: 'Presentada',
            subfolder: '03_declaraciones_490',
            uploadedByRole: isAdmin ? 'admin' : 'user',
            ...pdfMeta,
          });
        }
        onUpdateFolder(effectiveYear, {
          ...folder,
          declarations: [...createdEntries, ...folder.declarations],
        });
        setPendingUploadModal(null);
      } finally {
        setUploadingId(null);
      }
    } else if (pendingUploadModal.mode === 'attach' && pendingUploadModal.rowId) {
      const targetId = pendingUploadModal.rowId;
      const file = pendingUploadModal.files[0];
      if (!file) {
        setPendingUploadModal(null);
        return;
      }
      setUploadingId(targetId);
      try {
        const pdfMeta = await uploadDeclarationPdf(file);
        onUpdateFolder(effectiveYear, {
          ...folder,
          declarations: folder.declarations.map((d) => {
            if (d.id !== targetId) return d;
            return {
              ...d,
              ...pdfMeta,
              filingDate: chosenDate,
              filedOnTime: goalCheck ? goalCheck.onTime : true,
              subfolder: '03_declaraciones_490',
              uploadedByRole: isAdmin ? 'admin' : 'user',
              status: 'Presentada',
            };
          }),
        });
        setPendingUploadModal(null);
      } finally {
        setUploadingId(null);
      }
    }
  };

  const handleStatusChange = (id: string, nextStatus: DeclarationStatus) => {
    const target = folder.declarations.find((d) => d.id === id);
    if (nextStatus === 'Presentada' && (!target || !hasValidUploadedPdf(target))) {
      setStorageNoticeTone('error');
      setStorageNotice(
        'No es posible marcar como PRESENTADA sin subir primero el archivo PDF válido de tu declaración. Usa "Adjuntar PDF" y selecciona tu fecha de presentación.'
      );
      return;
    }
    onUpdateFolder(effectiveYear, {
      ...folder,
      declarations: folder.declarations.map((d) => {
        if (d.id !== id) return d;
        const goal = evaluateFilingDateGoal(d.filingDate);
        return {
          ...d,
          status: nextStatus,
          filedOnTime:
            nextStatus === 'Presentada' && goal
              ? goal.onTime
              : d.filedOnTime,
        };
      }),
    });
  };

  const handleMarkYearNotObligated = () => {
    const cleanReason =
      notObligatedReason.trim() ||
      'No superé los topes UVT exigidos por la DIAN para este año gravable.';
    const updatedDeclarations: DeclarationEntry[] =
      folder.declarations.length > 0
        ? folder.declarations.map((d, idx) =>
            idx === 0
              ? {
                  ...d,
                  status: 'No obligado a declarar',
                  filingDate: 'No aplica',
                  notObligatedReason: cleanReason,
                }
              : d
          )
        : [
            {
              id: `decl-${effectiveYear}-no-obligado`,
              formCode: 'Declaración de Renta PN',
              formNumber: '',
              title: `Declaración de Renta Año Gravable ${effectiveYear}`,
              periodLabel: `Año Gravable ${effectiveYear}`,
              filingDate: 'No aplica',
              amountCop: 0,
              balanceType: 'cero',
              status: 'No obligado a declarar',
              notObligatedReason: cleanReason,
              subfolder: '03_declaraciones_490',
            },
          ];

    onUpdateFolder(effectiveYear, {
      ...folder,
      declarations: updatedDeclarations,
    });
    setNotObligatedModalOpen(false);
    setStorageNotice(
      `Año Gravable ${effectiveYear} marcado como "No obligado a declarar". Puedes cambiar este estado en cualquier momento.`
    );
  };

  const handleAttachReceipt = (
    id: string,
    e: ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!isPdfFile(file)) {
      setStorageNoticeTone('error');
      setStorageNotice(
        'Debes adjuntar un archivo PDF válido (.pdf) para marcar automáticamente la declaración como PRESENTADA.'
      );
      return;
    }
    if (!checkQuotaForFiles([file])) return;
    const existingRow = folder.declarations.find((d) => d.id === id);
    const existingValidDate =
      existingRow?.filingDate && /^\d{4}-\d{2}-\d{2}$/.test(existingRow.filingDate)
        ? existingRow.filingDate
        : '';
    // Exigir confirmación de fecha real de presentación en calendario antes de adjuntar
    setPendingUploadModal({
      mode: 'attach',
      rowId: id,
      files: [file],
      dateStr: existingValidDate,
    });
  };

  const hasBackedUpInYear = folder.declarations.some((d) =>
    hasValidUploadedPdf(d)
  );
  const isYearNotObligated = folder.declarations.some(
    (d) => d.status === 'No obligado a declarar'
  );
  // REGLA ESTRICTA: solo cambia a PRESENTADA si existe un archivo PDF válido subido
  const isYearCompleted = hasBackedUpInYear || isYearNotObligated;

  // Índice de Cumplimiento Tributario Año por Año (AG 2023+) — Estrictamente condicionado al PDF subido
  const complianceStats = useMemo(() => {
    let completed = 0;
    let onTimeCount = 0;
    let lateCount = 0;
    let notObligatedCount = 0;

    const yearRows = displayYears.map((yr) => {
      const cfg = globalTaxYears.find((g) => g.year === yr);
      const yrFolder = folders[yr] ?? createInitialYearFolder(yr, cfg);
      const yrDeadline = fiscalProfile
        ? calculateDianDeadlines(fiscalProfile, yr)[0] || null
        : null;
      const bytesUsed = computeFolderBytes(yrFolder);

      const notObl = yrFolder.declarations.find(
        (d) => d.status === 'No obligado a declarar'
      );
      // Solo se considera PRESENTADA si tiene PDF válido subido (y no está solo marcada sin soporte)
      const filedDecl = yrFolder.declarations.find((d) => hasValidUploadedPdf(d));

      let statusType: 'on_time' | 'late' | 'not_obligated' | 'pending' = 'pending';
      let statusBadge = 'PENDIENTE';
      let filedDateLabel = 'Sin PDF cargado';
      let daysDelta: number | null = null;

      if (filedDecl) {
        completed += 1;
        filedDateLabel =
          filedDecl.filingDate && /^\d{4}-\d{2}-\d{2}$/.test(filedDecl.filingDate)
            ? filedDecl.filingDate
            : 'Registrada';
        let isOnTime = filedDecl.filedOnTime !== false;
        if (
          yrDeadline?.dueDateISO &&
          filedDecl.filingDate &&
          /^\d{4}-\d{2}-\d{2}$/.test(filedDecl.filingDate)
        ) {
          const f = new Date(`${filedDecl.filingDate}T12:00:00`);
          const due = new Date(`${yrDeadline.dueDateISO}T12:00:00`);
          if (!Number.isNaN(f.getTime()) && !Number.isNaN(due.getTime())) {
            daysDelta = Math.round((f.getTime() - due.getTime()) / (1000 * 60 * 60 * 24));
            isOnTime = daysDelta <= 0;
          }
        }
        if (isOnTime) {
          onTimeCount += 1;
          statusType = 'on_time';
          statusBadge = 'Presentada a tiempo';
        } else {
          lateCount += 1;
          statusType = 'late';
          statusBadge =
            daysDelta && daysDelta > 0
              ? `Extemporánea (+${daysDelta}d)`
              : 'Presentada extemporánea';
        }
      } else if (notObl) {
        completed += 1;
        notObligatedCount += 1;
        statusType = 'not_obligated';
        statusBadge = 'No obligado';
        filedDateLabel = 'No aplica';
      }

      return {
        year: yr,
        dueDateLabel: yrDeadline?.formattedDate || `Calendario ${yr + 1}`,
        filedDateLabel,
        statusType,
        statusBadge,
        bytesUsed,
      };
    });

    const total = Math.max(1, displayYears.length);
    return {
      completed,
      onTimeCount,
      lateCount,
      notObligatedCount,
      total: displayYears.length,
      pct: Math.round((completed / total) * 100),
      yearRows,
    };
  }, [displayYears, globalTaxYears, folders, fiscalProfile]);

  if (!isPremium) {
    return (
      <div className="space-y-6">
        <div className="tc-glass-card rounded-3xl p-6 sm:p-10 space-y-6">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-[#E2E8F0] pb-6">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-[#DDD6FE] bg-[#F5F3FF] px-3 py-1 text-xs font-bold text-[#4C1D95]">
                <Lock className="h-3.5 w-3.5" />
                <span>Mis Declaraciones · Exclusivo Premium</span>
              </span>
              <h1 className="mt-3 text-2xl sm:text-3xl font-bold text-[#0F172A] tc-heading-balance">
                Bóveda Anual de Declaraciones DIAN (PDF y XML)
              </h1>
              <p className="mt-2 text-sm text-[#334155] max-w-2xl leading-relaxed">
                Sube varios archivos a la vez, organiza, consulta y descarga tus Declaraciones de Renta y Recibos 490 en PDF o XML por Año Gravable (2023+) con validación automática de fecha límite DIAN.
              </p>
            </div>
            <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl tc-iridescent-surface text-white shadow-sm">
              <Crown className="h-8 w-8" />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
            <div className="rounded-2xl border border-[#DDD6FE] bg-[#F8FAFC] p-4 space-y-1.5">
              <CheckCircle2 className="h-4 w-4 text-[#6D28D9]" />
              <p className="font-bold text-[#0F172A]">Carpetas anuales 2023+</p>
              <p className="text-[#334155]">Historial organizado por vigencia fiscal con diagnósticos guardados.</p>
            </div>
            <div className="rounded-2xl border border-[#DDD6FE] bg-[#F8FAFC] p-4 space-y-1.5">
              <CheckCircle2 className="h-4 w-4 text-[#6D28D9]" />
              <p className="font-bold text-[#0F172A]">Archivos PDF y XML DIAN</p>
              <p className="text-[#334155]">Almacena de forma segura tus declaraciones presentadas y recibos 490.</p>
            </div>
            <div className="rounded-2xl border border-[#DDD6FE] bg-[#F8FAFC] p-4 space-y-1.5">
              <CheckCircle2 className="h-4 w-4 text-[#6D28D9]" />
              <p className="font-bold text-[#0F172A]">Visor en línea y descarga 24/7</p>
              <p className="text-[#334155]">Al marcar Presentada o adjuntar tu acuse DIAN, tu calendario celebra tu cumplimiento.</p>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-2xl border border-[#DDD6FE] bg-[#F5F3FF] p-5">
            <div>
              <p className="text-xs font-bold text-[#4C1D95]">
                Plan Mensual ($5.000/mes · Más Popular) o Anual ($50.000/año)
              </p>
              <p className="mt-1 text-sm font-bold text-[#0F172A]">
                Activa Premium para desbloquear tu bóveda histórica de declaraciones PDF/XML.
              </p>
            </div>
            <button
              type="button"
              onClick={onUpgrade}
              className="tc-btn-3d inline-flex items-center justify-center gap-2 rounded-xl px-6 py-3 text-xs font-bold whitespace-nowrap shrink-0 min-h-[44px]"
            >
              <Crown className="h-4 w-4" />
              <span>Desbloquear Mis Declaraciones</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="tc-glass-card rounded-3xl p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-xs font-semibold text-[#4C1D95]">
              Mis Declaraciones · Archivo Histórico PDF/XML (2023+) · Año {effectiveYear}
            </p>
            <span
              className={`rounded-lg px-2.5 py-0.5 text-[10px] font-bold border ${
                hasBackedUpInYear
                  ? 'border-[#8B5CF6] bg-[#F5F3FF] text-[#2E1065]'
                  : 'border-[#DDD6FE] bg-[#F8FAFC] text-[#4C1D95]'
              }`}
            >
              {hasBackedUpInYear ? 'Respaldada en Bóveda' : 'Pendiente por cargar'}
            </span>
          </div>
          <h1 className="mt-1 text-xl sm:text-2xl font-bold text-[#0F172A] tc-heading-balance">
            Mis Declaraciones DIAN
          </h1>
          <p className="mt-1 text-sm text-[#334155]">
            Carga múltiples PDF o XML de tus Declaraciones de Renta y Recibos 490 por Año Gravable y valida si cumpliste tu meta antes de tu fecha límite DIAN.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {isAdmin && (
            <button
              type="button"
              onClick={onOpenAdminYears}
              className="tc-btn-3d-secondary inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-bold whitespace-nowrap min-h-[44px]"
            >
              <Shield className="h-4 w-4 text-[#4C1D95]" />
              <span>Subir por NIT (Admin)</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setActiveViewTab('declaraciones');
              setShowAddForm((prev) => !prev);
            }}
            className="tc-btn-3d-secondary inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-bold whitespace-nowrap min-h-[44px]"
          >
            <UploadCloud className="h-4 w-4 text-[#4C1D95]" />
            <span>Registrar declaración / 490</span>
          </button>
            <button
            type="button"
            onClick={() => setNotObligatedModalOpen((v) => !v)}
            className="tc-btn-3d-secondary inline-flex items-center gap-1.5 rounded-full px-4 py-2.5 text-xs font-bold whitespace-nowrap min-h-[44px]"
          >
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            <span>No me tocó declarar {effectiveYear}</span>
          </button>
          <button
            type="button"
            onClick={onOpenContact}
            className="tc-btn-3d rounded-full px-4 py-2.5 text-xs font-bold whitespace-nowrap min-h-[44px]"
          >
            Elaborar con Contador Público
          </button>
        </div>
      </div>

      {/* Índice de Cumplimiento Tributario Año por Año + Barra de Almacenamiento 20 MB */}
      <div className="tc-glass-card rounded-3xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#6D28D9]">
              Índice de Cumplimiento Tributario Año por Año (AG {displayYears[0]} – AG {displayYears[displayYears.length - 1]})
            </p>
            <p className="mt-0.5 text-sm font-extrabold text-[#0F172A]">
              {complianceStats.completed} de {complianceStats.total} vigencias gestionadas ·{' '}
              <span className="text-emerald-700">{complianceStats.onTimeCount} a tiempo</span>
              {complianceStats.lateCount > 0 && (
                <span className="text-red-700"> · {complianceStats.lateCount} extemporánea(s)</span>
              )}
              {complianceStats.notObligatedCount > 0 && (
                <span className="text-[#4C1D95]"> · {complianceStats.notObligatedCount} no obligado</span>
              )}
            </p>
          </div>
          <span className="font-tabular text-2xl sm:text-3xl font-extrabold text-[#4C1D95]">
            {complianceStats.pct}%
          </span>
        </div>
        <div className="h-3 w-full overflow-hidden rounded-full bg-[#F1F5F9] border border-[#E2E8F0]">
          <div
            className="h-full rounded-full bg-gradient-to-r from-[#4C1D95] via-[#7C3AED] to-[#10B981] transition-all duration-500"
            style={{ width: `${complianceStats.pct}%` }}
          />
        </div>

        {/* Tabla/Tarjetas de Índice Año por Año */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 pt-1">
          {complianceStats.yearRows.map((yrRow) => {
            const isSelected = yrRow.year === effectiveYear;
            return (
              <button
                key={`idx-${yrRow.year}`}
                type="button"
                onClick={() => onSelectTaxYear(yrRow.year)}
                className={`rounded-2xl border p-3 text-left transition-all ${
                  isSelected
                    ? 'border-[#4C1D95] bg-[#F5F3FF]/70 shadow-xs'
                    : 'border-[#E2E8F0] bg-white hover:border-[#8B5CF6]'
                }`}
              >
                <div className="flex items-center justify-between gap-1.5">
                  <span className="font-tabular text-xs font-extrabold text-[#2E1065]">
                    AG {yrRow.year}
                  </span>
                  <span
                    className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold border ${
                      yrRow.statusType === 'on_time'
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                        : yrRow.statusType === 'late'
                          ? 'border-red-200 bg-red-50 text-red-800'
                          : yrRow.statusType === 'not_obligated'
                            ? 'border-[#DDD6FE] bg-[#F5F3FF] text-[#4C1D95]'
                            : 'border-amber-200 bg-amber-50 text-amber-900'
                    }`}
                  >
                    {yrRow.statusBadge}
                  </span>
                </div>
                <p className="mt-1.5 text-[10px] text-[#475569] truncate">
                  Límite DIAN: <strong className="text-[#0F172A]">{yrRow.dueDateLabel}</strong>
                </p>
                <p className="text-[10px] text-[#475569] truncate font-tabular">
                  Presentada: <strong className="text-[#0F172A]">{yrRow.filedDateLabel}</strong>
                </p>
              </button>
            );
          })}
        </div>

        {/* Barra de Capacidad de Almacenamiento Carpeta AG Activa (Máximo 20 MB) */}
        <div className="rounded-2xl border border-[#DDD6FE] bg-[#F8FAFC] px-4 py-3 space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-bold text-[#0F172A]">
              Almacenamiento Carpeta <span className="text-[#4C1D95]">AG {effectiveYear}</span> (Límite 20 MB por carpeta)
            </span>
            <span className="font-tabular font-extrabold text-[#4C1D95]">
              {formatMB(activeFolderBytes)} MB / 20.00 MB usados · {formatMB(remainingFolderBytes)} MB disponibles ({activeFolderPct}%)
            </span>
          </div>
          <div className="h-2.5 w-full overflow-hidden rounded-full bg-white border border-[#E2E8F0]">
            <div
              className={`h-full rounded-full transition-all duration-500 ${
                activeFolderPct >= 95
                  ? 'bg-gradient-to-r from-[#DC2626] to-[#991B1B]'
                  : activeFolderPct >= 75
                    ? 'bg-gradient-to-r from-[#D97706] to-[#F59E0B]'
                    : 'bg-gradient-to-r from-[#4C1D95] to-[#8B5CF6]'
              }`}
              style={{ width: `${activeFolderPct}%` }}
            />
          </div>
        </div>

        {!isYearCompleted && (
          <div className="rounded-2xl border border-amber-200 bg-amber-50/75 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5 text-xs text-amber-950">
              <Sparkles className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
              <p className="leading-relaxed">
                <strong>¡Mantén tu historial impecable!</strong> Aún no has respaldado tu Declaración de Renta del <strong>Año Gravable {effectiveYear}</strong>. Sube tu PDF o XML oficial para marcarla automáticamente como <strong>Presentada</strong>, o indica si no te tocó declarar este año.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setActiveViewTab('declaraciones');
                setShowAddForm(true);
              }}
              className="tc-btn-3d shrink-0 px-4 py-2 text-xs font-bold whitespace-nowrap"
            >
              Subir declaración {effectiveYear}
            </button>
          </div>
        )}

        {notObligatedModalOpen && (
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 space-y-3">
            <p className="text-xs font-extrabold text-emerald-900">
              Confirmar Año Gravable {effectiveYear} como &ldquo;No obligado a declarar&rdquo;
            </p>
            <input
              type="text"
              value={notObligatedReason}
              onChange={(e) => setNotObligatedReason(e.target.value)}
              placeholder="Motivo breve (ej. No superé los 5 topes UVT DIAN)"
              className="w-full rounded-xl border border-emerald-300 bg-white px-3.5 py-2 text-xs text-[#0F172A] focus:border-[#4C1D95] focus:outline-none"
            />
            <div className="flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={() => setNotObligatedModalOpen(false)}
                className="tc-btn-3d-secondary px-3.5 py-1.5 text-xs font-bold"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleMarkYearNotObligated}
                className="tc-btn-3d px-4 py-1.5 text-xs font-bold"
              >
                Guardar &ldquo;No obligado a declarar&rdquo;
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Selector de vista: Declaraciones DIAN vs Checklist Interactivo Personalizado */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-[#E2E8F0] bg-white p-2">
        <div className="grid grid-cols-2 gap-2 w-full sm:w-auto">
          <button
            type="button"
            onClick={() => setActiveViewTab('declaraciones')}
            className={`inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold transition-colors min-h-[44px] ${
              activeViewTab === 'declaraciones'
                ? 'tc-iridescent-surface text-white shadow-xs'
                : 'bg-white text-[#0F172A] hover:bg-[#F8FAFC]'
            }`}
          >
            <FileSpreadsheet className="h-4 w-4 shrink-0" />
            <span>Declaraciones DIAN ({folder.declarations.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveViewTab('checklist')}
            className={`inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold transition-colors min-h-[44px] ${
              activeViewTab === 'checklist'
                ? 'tc-iridescent-surface text-white shadow-xs'
                : 'bg-white text-[#0F172A] hover:bg-[#F8FAFC]'
            }`}
          >
            <ClipboardList className="h-4 w-4 shrink-0" />
            <span>Guía Checklist Personalizada</span>
          </button>
        </div>
        <p className="px-2 text-[11px] font-medium text-[#334155] font-tabular">
          Vigencia activa: <strong className="text-[#0F172A]">Año Gravable {effectiveYear}</strong> ·{' '}
          <strong className="text-[#4C1D95]">
            {hasBackedUpInYear
              ? 'Respaldada en Bóveda'
              : isYearNotObligated
                ? 'No obligado a declarar'
                : 'Pendiente por cargar'}
          </strong>
        </p>
      </div>

      {storageNotice && (
        <div
          className={`rounded-2xl border px-5 py-3 text-xs flex items-center justify-between gap-3 ${
            storageNoticeTone === 'error'
              ? 'border-red-300 bg-red-50 text-red-900 font-semibold'
              : 'border-[#DDD6FE] bg-[#F5F3FF] text-[#2E1065]'
          }`}
        >
          <div className="flex items-center gap-2">
            {storageNoticeTone === 'error' ? (
              <AlertTriangle className="h-4 w-4 shrink-0 text-red-600" />
            ) : (
              <AlertCircle className="h-4 w-4 shrink-0 text-[#4C1D95]" />
            )}
            <span>{storageNotice}</span>
          </div>
          <button
            type="button"
            onClick={() => setStorageNotice(null)}
            aria-label="Cerrar aviso"
            className="rounded-lg p-1 hover:bg-black/5"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Carpetas 3D Interactivas por Año Gravable (AG 2023+) */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5">
        {displayYears.map((yr) => {
          const cfg = globalTaxYears.find((g) => g.year === yr);
          const active = yr === effectiveYear;
          const yrFolder = folders[yr] ?? createInitialYearFolder(yr, cfg);
          const yrRow = complianceStats.yearRows.find((r) => r.year === yr);
          const yrBytes = yrRow ? yrRow.bytesUsed : computeFolderBytes(yrFolder);
          return (
            <button
              key={yr}
              type="button"
              onClick={() => onSelectTaxYear(yr)}
              className={`tc-folder-3d rounded-2xl border p-4 text-left flex flex-col gap-2.5 ${
                active
                  ? 'border-[#4C1D95] bg-[#F5F3FF]/50 shadow-sm ring-1 ring-[#6D28D9]/25'
                  : 'border-[#E2E8F0] bg-white hover:border-[#8B5CF6]'
              }`}
            >
              <div className="flex items-center justify-between gap-2 w-full">
                <div
                  className={`flex h-9 w-9 items-center justify-center rounded-xl ${
                    active
                      ? 'tc-iridescent-surface text-white'
                      : 'bg-[#F8FAFC] text-[#4C1D95] border border-[#DDD6FE]'
                  }`}
                >
                  {active ? (
                    <FolderOpen className="h-4 w-4" />
                  ) : (
                    <Folder className="h-4 w-4" />
                  )}
                </div>
                <span
                  className={`rounded-md px-2 py-0.5 font-tabular text-[10px] font-bold border ${
                    yrRow?.statusType === 'on_time'
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                      : yrRow?.statusType === 'late'
                        ? 'border-red-200 bg-red-50 text-red-800'
                        : yrRow?.statusType === 'not_obligated'
                          ? 'border-[#8B5CF6] bg-[#F5F3FF] text-[#2E1065]'
                          : 'border-[#E2E8F0] bg-[#F8FAFC] text-[#334155]'
                  }`}
                >
                  {yrRow?.statusBadge || 'Pendiente'}
                </span>
              </div>
              <div className="min-w-0">
                <p className="font-tabular text-sm font-extrabold text-[#0F172A] truncate">
                  AG {yr} · Año Gravable {yr}
                </p>
                <p className="text-[11px] text-[#334155] truncate font-tabular">
                  {yrFolder.declarations.length} archivo(s) · {formatMB(yrBytes)} / 20 MB
                </p>
              </div>
            </button>
          );
        })}
      </div>

      {activeViewTab === 'checklist' ? (
        <div className="space-y-5">
          {/* Selector Interactivo de Fuentes Persona Natural + Exportación PDF */}
          <div className="tc-glass-card rounded-3xl p-5 sm:p-6 space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div>
                <h2 className="text-base sm:text-lg font-bold text-[#0F172A]">
                  Guía Interactiva Personalizada · Año Gravable {effectiveYear}
                </h2>
                <p className="text-xs text-[#334155] mt-0.5">
                  Selecciona tus fuentes de ingreso y deducciones para ver únicamente los pasos y documentos que aplican a tu declaración, listos para imprimir o guardar en PDF.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPdfModalOpen(true)}
                className="tc-btn-3d inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold whitespace-nowrap min-h-[44px]"
              >
                <Printer className="h-4 w-4" />
                <span>Generar Guía PDF Personalizada</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              {PERSONA_NATURAL_SOURCE_OPTIONS.map((opt) => {
                const active = selectedSources.includes(opt.id);
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => toggleSource(opt.id)}
                    className={`rounded-2xl border p-3 text-left transition-all ${
                      active
                        ? 'border-[#4C1D95] bg-[#F5F3FF] shadow-xs'
                        : 'border-[#E2E8F0] bg-white hover:border-[#8B5CF6]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[#0F172A]">
                        {opt.label}
                      </span>
                      <span
                        className={`h-2.5 w-2.5 rounded-full ${
                          active ? 'bg-[#6D28D9]' : 'bg-[#E2E8F0]'
                        }`}
                      />
                    </div>
                    <p className="mt-1 text-[11px] text-[#334155] leading-snug">
                      {opt.description}
                    </p>
                  </button>
                );
              })}
            </div>

            <div className="flex flex-col md:flex-row gap-3 pt-1">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#64748B]" />
                <input
                  type="text"
                  value={checklistSearch}
                  onChange={(e) => setChecklistSearch(e.target.value)}
                  placeholder="Filtrar por documento, sección de Declaración de Renta o dónde descargarlo..."
                  className="w-full rounded-xl border border-[#E2E8F0] bg-white pl-10 pr-4 py-2.5 text-sm text-[#0F172A] placeholder:text-[#64748B] focus:border-[#4C1D95] focus:outline-none min-h-[44px]"
                />
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setChecklistCategory('all')}
                  className={`rounded-xl border px-3 py-2 text-xs font-bold transition-colors min-h-[40px] ${
                    checklistCategory === 'all'
                      ? 'border-[#4C1D95] bg-[#4C1D95] text-white'
                      : 'border-[#E2E8F0] bg-white text-[#0F172A] hover:border-[#8B5CF6]'
                  }`}
                >
                  Todas
                </button>
                {MASTER_DOCUMENT_CATEGORIES.map((cat) => (
                  <button
                    key={cat.key}
                    type="button"
                    onClick={() => setChecklistCategory(cat.key)}
                    className={`rounded-xl border px-3 py-2 text-xs font-bold transition-colors min-h-[40px] ${
                      checklistCategory === cat.key
                        ? 'border-[#4C1D95] bg-[#4C1D95] text-white'
                        : 'border-[#E2E8F0] bg-white text-[#0F172A] hover:border-[#8B5CF6]'
                    }`}
                  >
                    {cat.shortLabel}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="space-y-3">
            {filteredChecklistItems.map((item) => {
              const isGuideOpen = expandedGuideId === item.id;
              return (
                <div
                  key={item.id}
                  className="tc-glass-card rounded-2xl p-4 sm:p-5 space-y-3"
                >
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                    <div className="min-w-0 space-y-1">
                      <p className="text-[11px] font-semibold text-[#4C1D95] font-tabular">
                        <span className="font-bold">Guía #{item.order}</span>
                        {' · '}
                        {item.categoryLabel}
                        {' · '}
                        <span>Plazo sugerido: {item.recommendedTiming}</span>
                      </p>
                      <h3 className="text-sm font-bold text-[#0F172A]">
                        {item.name}
                      </h3>
                      <p className="text-xs text-[#334155] leading-relaxed">
                        {item.whatIs}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        setExpandedGuideId((prev) => (prev === item.id ? null : item.id))
                      }
                      className="tc-btn-3d-secondary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold min-h-[40px] shrink-0"
                    >
                      <BookOpen className="h-3.5 w-3.5 text-[#4C1D95]" />
                      <span>Instrucciones paso a paso</span>
                      {isGuideOpen ? (
                        <ChevronUp className="h-3.5 w-3.5" />
                      ) : (
                        <ChevronDown className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </div>

                  {isGuideOpen && (() => {
                    const enriched = getChecklistDocEnrichedFields(item);
                    return (
                      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 rounded-2xl border border-[#DDD6FE] bg-[#F5F3FF]/50 p-4 text-xs">
                        <div className="rounded-xl border border-[#E2E8F0] bg-white p-3">
                          <p className="font-bold text-[#4C1D95]">1. Quién lo expide</p>
                          <p className="mt-1 text-[#0F172A] leading-relaxed font-medium">
                            {enriched.issuer}
                          </p>
                        </div>
                        <div className="rounded-xl border border-[#DDD6FE] bg-white p-3">
                          <p className="font-bold text-[#2E1065]">2. Cómo solicitarlo</p>
                          <p className="mt-1 text-[#0F172A] leading-relaxed">
                            {item.guideWhereHow}
                          </p>
                        </div>
                        <div className="rounded-xl border border-[#BFDBFE] bg-[#EFF6FF] p-3">
                          <p className="font-bold text-[#1E3A8A]">3. Plazo ideal antes del vencimiento</p>
                          <p className="mt-1 text-[#1E3A8A] leading-relaxed font-semibold">
                            {enriched.idealTimeline}
                          </p>
                        </div>
                        <div className="rounded-xl border border-[#E2E8F0] bg-white p-3 md:col-span-1 lg:col-span-1">
                          <p className="font-bold text-[#0F172A]">4. Qué información validar</p>
                          <p className="mt-1 text-[#334155] leading-relaxed">
                            {item.requirements}
                          </p>
                        </div>
                        <div className="rounded-xl border border-[#A7F3D0] bg-[#ECFDF5] p-3 md:col-span-1 lg:col-span-2">
                          <p className="font-bold text-[#065F46] flex items-center gap-1">
                            <Scale className="h-3.5 w-3.5 shrink-0" />
                            <span>5. Por qué optimiza tu impuesto de renta</span>
                          </p>
                          <p className="mt-1 text-[#065F46] leading-relaxed font-medium">
                            {enriched.taxOptimizationReason}
                          </p>
                        </div>
                      </div>
                    );
                  })()}
                </div>
              );
            })}

            {filteredChecklistItems.length === 0 && (
              <div className="rounded-2xl border border-[#E2E8F0] bg-white p-8 text-center text-xs text-[#334155]">
                No hay guías documentales que coincidan con tus filtros actuales. Activa al menos una fuente de ingreso o limpia el buscador.
              </div>
            )}
          </div>
        </div>
      ) : (
        <>
          {/* Zona Drag & Drop para archivar PDF de Declaración o Recibo 490 */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDraggingDecl(true);
            }}
            onDragLeave={() => setIsDraggingDecl(false)}
            onDrop={(e) => void handleQuickDropDeclaration(e)}
            className={`rounded-2xl border-2 border-dashed p-5 text-center transition-colors ${
              isDraggingDecl
                ? 'border-[#6D28D9] bg-[#F5F3FF]'
                : 'border-[#DDD6FE] bg-white hover:border-[#6D28D9]'
            }`}
          >
            <div className="flex flex-col sm:flex-row items-center justify-center gap-3 text-xs">
              {uploadingId === 'drop' ? (
                <Loader2 className="h-5 w-5 animate-spin text-[#4C1D95]" />
              ) : (
                <UploadCloud className="h-5 w-5 text-[#4C1D95]" />
              )}
              <span className="font-semibold text-[#0F172A]">
                Arrastra y suelta aquí uno o varios archivos PDF/XML de tu Declaración de Renta o Recibo 490 del Año {effectiveYear} para archivarlos al instante.
              </span>
            </div>
          </div>

          {assignedForYear?.notes && (
            <div className="rounded-2xl border border-[#DDD6FE] bg-[#F5F3FF] px-5 py-3.5 text-xs text-[#2E1065]">
              <strong>Nota de TRIBUTCALEND para tu carpeta {effectiveYear}:</strong>{' '}
              {assignedForYear.notes}
            </div>
          )}

          {showAddForm && (
            <form
              onSubmit={(e) => void handleAddDeclaration(e)}
              className="tc-glass-card rounded-2xl p-6 space-y-4"
            >
              <h2 className="text-sm font-bold text-[#0F172A]">
                Archivar declaración en Año Gravable {effectiveYear}
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#0F172A] mb-1">
                    Tipo de documento DIAN
                  </label>
                  <select
                    value={formCode}
                    onChange={(e) => setFormCode(e.target.value)}
                    className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-sm text-[#0F172A]"
                  >
                    <option value="Declaración de Renta PN">Declaración de Renta Persona Natural</option>
                    <option value="Recibo 490">Recibo Oficial de Pago 490</option>
                    <option value="Renta No Residente (110)">Renta No Residente (110)</option>
                    <option value="Anexo / Soporte DIAN">Anexo o Soporte Complementario DIAN</option>
                    <option value="Declaración RST (260)">Declaración Anual RST (260)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#0F172A] mb-1">
                    N.º Formulario / Autoadhesivo DIAN
                  </label>
                  <input
                    type="text"
                    value={formNumber}
                    onChange={(e) => setFormNumber(e.target.value)}
                    placeholder="Ej. 2104609812345"
                    className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 font-tabular text-sm text-[#0F172A]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#0F172A] mb-1">
                    Descripción
                  </label>
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    required
                    className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-sm text-[#0F172A]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#4C1D95] mb-1">
                    Fecha real de presentación DIAN {status !== 'No obligado a declarar' ? '(Obligatoria) *' : '(No aplica)'}
                  </label>
                  <input
                    type="date"
                    value={filingDate}
                    onChange={(e) => setFilingDate(e.target.value)}
                    required={status !== 'No obligado a declarar'}
                    disabled={status === 'No obligado a declarar'}
                    className="w-full rounded-xl border border-[#C4B5FD] bg-white px-3 py-2 text-sm text-[#0F172A] focus:border-[#4C1D95] focus:outline-none disabled:opacity-50"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-end">
                <div>
                  <label className="block text-xs font-semibold text-[#0F172A] mb-1">
                    Tipo de resultado
                  </label>
                  <select
                    value={balanceType}
                    onChange={(e) =>
                      setBalanceType(e.target.value as DeclarationBalanceType)
                    }
                    className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-sm text-[#0F172A]"
                  >
                    <option value="pago">Valor a pagar</option>
                    <option value="saldo_favor">Saldo a favor</option>
                    <option value="cero">Sin saldo ($0)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#0F172A] mb-1">
                    Valor (COP)
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={amountCop}
                    onChange={(e) =>
                      setAmountCop(e.target.value.replace(/[^0-9]/g, ''))
                    }
                    className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 font-tabular text-sm text-[#0F172A]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#0F172A] mb-1">
                    Estado
                  </label>
                  <select
                    value={status}
                    onChange={(e) =>
                      setStatus(e.target.value as DeclarationStatus)
                    }
                    className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-sm text-[#0F172A]"
                  >
                    <option value="Pendiente">Pendiente</option>
                    <option value="En preparación">En preparación</option>
                    <option value="Presentada">Presentada</option>
                    <option value="No obligado a declarar">No obligado a declarar</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#0F172A] mb-1">
                    Archivos oficiales DIAN (puedes subir varios PDF o XML)
                  </label>
                  <input
                    type="file"
                    multiple
                    accept=".pdf,.xml,application/pdf,text/xml,application/xml"
                    onChange={(e) => setNewPdfFiles(Array.from(e.target.files || []))}
                    className="w-full text-xs text-[#334155] file:mr-2 file:rounded-lg file:border-0 file:bg-[#F5F3FF] file:px-3 file:py-1.5 file:text-xs file:font-bold file:text-[#4C1D95]"
                  />
                  {newPdfFiles.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {newPdfFiles.map((file, idx) => (
                        <span
                          key={`${file.name}-${idx}`}
                          className="inline-flex items-center gap-1 rounded-lg border border-[#DDD6FE] bg-[#F5F3FF] px-2 py-0.5 text-[10px] font-bold text-[#4C1D95]"
                        >
                          <span className="max-w-[140px] truncate">{file.name}</span>
                          <button
                            type="button"
                            onClick={() =>
                              setNewPdfFiles((prev) => prev.filter((_, i) => i !== idx))
                            }
                            aria-label="Quitar archivo"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {selectedFilingGoal && (
                <div
                  className={`rounded-2xl border px-4 py-2.5 text-xs font-bold flex items-center gap-2 ${
                    selectedFilingGoal.onTime
                      ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
                      : 'border-red-300 bg-red-50 text-red-900'
                  }`}
                >
                  {selectedFilingGoal.onTime ? (
                    <CalendarCheck2 className="h-4 w-4 text-emerald-600 shrink-0" />
                  ) : (
                    <AlertTriangle className="h-4 w-4 text-red-600 shrink-0" />
                  )}
                  <span>{selectedFilingGoal.label}</span>
                </div>
              )}

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddForm(false)}
                  className="tc-btn-3d-secondary rounded-xl px-4 py-2 text-xs font-semibold"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={uploadingId === 'new'}
                  className="tc-btn-3d inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold disabled:opacity-60"
                >
                  {uploadingId === 'new' && (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  )}
                  <span>Guardar en carpeta {effectiveYear}</span>
                </button>
              </div>
            </form>
          )}

          {/* Tabla historial */}
          <div className="tc-glass-card rounded-2xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-xs font-semibold text-[#334155]">
                  <tr>
                    <th className="px-5 py-3.5">Declaración</th>
                    <th className="px-5 py-3.5">Formulario / N.º</th>
                    <th className="px-5 py-3.5">Presentación</th>
                    <th className="px-5 py-3.5">Valor / Saldo</th>
                    <th className="px-5 py-3.5">Estado</th>
                    <th className="px-5 py-3.5">Archivo DIAN (PDF / XML)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]">
                  {folder.declarations.map((row) => {
                    const downloadHref = row.receiptPdfUrl || row.receiptPdfDataUrl;
                    const isRemoteUrl = Boolean(
                      row.receiptPdfUrl && row.receiptPdfUrl.startsWith('https://')
                    );
                    const isUploadingRow = uploadingId === row.id;

                    return (
                      <tr key={row.id} className="hover:bg-[#F5F3FF]/40">
                        <td className="px-5 py-4 font-semibold text-[#0F172A]">
                          <div className="flex flex-col gap-1">
                            <span className="inline-flex items-center gap-2">
                              <FileSpreadsheet className="h-4 w-4 text-[#4C1D95] shrink-0" />
                              <span>{row.title}</span>
                            </span>
                            {row.uploadedByRole === 'admin' && (
                              <span className="inline-flex w-fit items-center gap-1 rounded border border-[#DDD6FE] bg-[#F5F3FF] px-2 py-0.5 text-[10px] font-bold text-[#4C1D95]">
                                <Shield className="h-3 w-3" />
                                Archivada por TRIBUTCALEND
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-5 py-4 text-xs text-[#334155] font-tabular">
                          <p className="font-semibold text-[#0F172A]">
                            {row.formCode}
                          </p>
                          {row.formNumber && (
                            <p className="text-[11px] text-[#4C1D95]">
                              N.º {row.formNumber}
                            </p>
                          )}
                        </td>
                        <td className="px-5 py-4 text-xs text-[#0F172A] font-tabular">
                          <div className="space-y-1">
                            <p className="font-semibold">{row.filingDate || 'Sin fecha'}</p>
                            {row.status === 'No obligado a declarar' ? (
                              <span className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-bold border border-emerald-200 bg-emerald-50 text-emerald-800">
                                Sin obligación DIAN
                              </span>
                            ) : (
                              (() => {
                                const goal = evaluateFilingDateGoal(row.filingDate);
                                if (!goal) return null;
                                const isOnTime =
                                  typeof row.filedOnTime === 'boolean'
                                    ? row.filedOnTime
                                    : goal.onTime;
                                return (
                                  <span
                                    className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-bold border ${
                                      isOnTime
                                        ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                                        : 'border-red-200 bg-red-50 text-red-800'
                                    }`}
                                  >
                                    {isOnTime
                                      ? 'Dentro de los tiempos'
                                      : `Fuera de los tiempos (+${goal.daysDelta}d)`}
                                  </span>
                                );
                              })()
                            )}
                          </div>
                        </td>
                        <td className="px-5 py-4 text-xs font-tabular font-semibold text-[#0F172A]">
                          {row.balanceType === 'saldo_favor'
                            ? `Saldo a favor: ${formatCOP(row.amountCop)}`
                            : row.balanceType === 'pago'
                              ? `Pagado: ${formatCOP(row.amountCop)}`
                              : '$0'}
                        </td>
                        <td className="px-5 py-4">
                          {(() => {
                            const rowHasPdf = hasValidUploadedPdf(row);
                            const effectiveRowStatus: DeclarationStatus =
                              row.status === 'Presentada' && !rowHasPdf
                                ? 'Pendiente'
                                : row.status;
                            return (
                              <select
                                value={effectiveRowStatus}
                                onChange={(e) =>
                                  handleStatusChange(
                                    row.id,
                                    e.target.value as DeclarationStatus
                                  )
                                }
                                className={`rounded-lg px-2.5 py-1 text-xs font-bold border focus:outline-none ${
                                  effectiveRowStatus === 'Presentada'
                                    ? 'border-[#8B5CF6] bg-[#F5F3FF] text-[#2E1065]'
                                    : effectiveRowStatus === 'No obligado a declarar'
                                      ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
                                      : effectiveRowStatus === 'En preparación'
                                        ? 'border-[#DDD6FE] bg-[#F8FAFC] text-[#4C1D95]'
                                        : 'border-[#FDE68A] bg-[#FFFBEB] text-[#92400E]'
                                }`}
                              >
                                <option value="Pendiente">PENDIENTE (sin PDF)</option>
                                <option value="En preparación">En preparación</option>
                                <option value="Presentada" disabled={!rowHasPdf}>
                                  {rowHasPdf ? 'PRESENTADA (PDF verificado)' : 'Presentada (sube PDF primero)'}
                                </option>
                                <option value="No obligado a declarar">
                                  No obligado a declarar
                                </option>
                              </select>
                            );
                          })()}
                        </td>
                        <td className="px-5 py-4">
                          <div className="flex items-center gap-2">
                            <label
                              className={`tc-btn-3d-secondary inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold cursor-pointer whitespace-nowrap ${
                                isUploadingRow ? 'opacity-60 pointer-events-none' : ''
                              }`}
                            >
                              {isUploadingRow ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <Paperclip className="h-3.5 w-3.5 text-[#4C1D95]" />
                              )}
                              <span>
                                {row.receiptPdfName ? 'Cambiar PDF' : 'Subir PDF'}
                              </span>
                              <input
                                type="file"
                                accept=".pdf,application/pdf"
                                onChange={(e) => void handleAttachReceipt(row.id, e)}
                                className="hidden"
                              />
                            </label>
                            {row.receiptPdfName && (
                              <span className="text-[11px] font-semibold text-[#4C1D95] truncate max-w-[130px]">
                                {row.receiptPdfName}
                              </span>
                            )}
                            {downloadHref && (
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => setPreviewRow(row)}
                                  title="Vista previa PDF en línea"
                                  className="inline-flex items-center gap-1 rounded-lg border border-[#E2E8F0] bg-white px-2 py-1 text-[11px] font-bold text-[#0F172A] hover:border-[#4C1D95] hover:text-[#4C1D95]"
                                >
                                  <Eye className="h-3.5 w-3.5" />
                                  <span className="hidden sm:inline">Vista previa</span>
                                </button>
                                <a
                                  href={downloadHref}
                                  target={isRemoteUrl ? '_blank' : undefined}
                                  rel={isRemoteUrl ? 'noopener noreferrer' : undefined}
                                  download={
                                    isRemoteUrl
                                      ? undefined
                                      : row.receiptPdfName || 'acuse-dian.pdf'
                                  }
                                  aria-label="Descargar acuse"
                                  className="rounded-lg p-1.5 text-[#4C1D95] hover:bg-[#F5F3FF] hover:text-[#2E1065]"
                                >
                                  <Download className="h-4 w-4" />
                                </a>
                              </div>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {folder.savedDiagnostic && (
            <div className="rounded-2xl border border-[#DDD6FE] bg-[#F5F3FF] p-5 flex items-center justify-between gap-4">
              <div>
                <p className="text-xs font-bold text-[#4C1D95]">
                  Diagnóstico ¿Debo declarar? guardado en Carpeta {effectiveYear}
                </p>
                <p className="mt-1 text-xs text-[#0F172A]">
                  Resultado:{' '}
                  <strong>
                    {folder.savedDiagnostic.obligated
                      ? 'SÍ obligado a declarar'
                      : 'NO obligado según topes ingresados'}
                  </strong>
                  {folder.savedDiagnostic.exceededLabels.length > 0 &&
                    ` · Topes superados: ${folder.savedDiagnostic.exceededLabels.join(', ')}`}
                </p>
              </div>
              <span className="text-[11px] font-tabular text-[#334155] shrink-0">
                {new Date(folder.savedDiagnostic.evaluatedAt).toLocaleDateString('es-CO')}
              </span>
            </div>
          )}
        </>
      )}

      {/* Modal Vista Previa PDF en Línea */}
      {previewRow && (previewRow.receiptPdfUrl || previewRow.receiptPdfDataUrl) && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-[#0F172A]/45 backdrop-blur-xs"
            onClick={() => setPreviewRow(null)}
            aria-hidden="true"
          />
          <div
            role="dialog"
            aria-modal="true"
            className="relative z-10 w-full max-w-4xl rounded-3xl border border-[#DDD6FE] bg-white p-5 sm:p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-start justify-between gap-4 border-b border-[#E2E8F0] pb-3">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#4C1D95]">
                  {previewRow.formCode} · {previewRow.periodLabel}
                </p>
                <h3 className="text-base font-bold text-[#0F172A]">
                  {previewRow.receiptPdfName || previewRow.title}
                </h3>
              </div>
              <div className="flex items-center gap-2">
                <a
                  href={previewRow.receiptPdfUrl || previewRow.receiptPdfDataUrl}
                  download={previewRow.receiptPdfName || 'acuse-dian.pdf'}
                  target={previewRow.receiptPdfUrl?.startsWith('https://') ? '_blank' : undefined}
                  rel={previewRow.receiptPdfUrl?.startsWith('https://') ? 'noopener noreferrer' : undefined}
                  className="tc-btn-3d inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Descargar PDF</span>
                </a>
                <button
                  type="button"
                  onClick={() => setPreviewRow(null)}
                  aria-label="Cerrar vista previa"
                  className="tc-btn-3d-secondary rounded-xl p-2"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="h-[68vh] w-full overflow-hidden rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC]">
              <iframe
                src={previewRow.receiptPdfUrl || previewRow.receiptPdfDataUrl}
                title={`Vista previa ${previewRow.title}`}
                className="h-full w-full"
              />
            </div>
          </div>
        </div>
      )}

      {/* Modal Obligatorio de Fecha Real de Presentación antes de Subir Declaración */}
      {pendingUploadModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-[#0F172A]/50 backdrop-blur-xs"
            onClick={() => setPendingUploadModal(null)}
            aria-hidden="true"
          />
          <form
            onSubmit={(e) => void handleConfirmPendingUpload(e)}
            role="dialog"
            aria-modal="true"
            className="relative z-10 w-full max-w-md rounded-3xl border border-[#DDD6FE] bg-white p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#6D28D9]">
                  Validación de Cumplimiento · AG {effectiveYear}
                </p>
                <h3 className="mt-1 text-base font-extrabold text-[#0F172A]">
                  Confirma tu Fecha Real de Presentación
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setPendingUploadModal(null)}
                aria-label="Cerrar"
                className="rounded-xl p-1.5 text-[#64748B] hover:bg-[#F1F5F9]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <p className="text-xs text-[#334155] leading-relaxed">
              Antes de archivar{' '}
              <strong className="text-[#0F172A]">
                {pendingUploadModal.files.length === 1
                  ? pendingUploadModal.files[0].name
                  : `${pendingUploadModal.files.length} archivos`}
              </strong>{' '}
              en tu carpeta <strong>AG {effectiveYear}</strong>, selecciona en el calendario el día exacto en que presentaste tu declaración ante la DIAN para calcular tu Índice de Cumplimiento.
            </p>

            {officialDeadlineForYear && (
              <div className="rounded-xl border border-[#DDD6FE] bg-[#F5F3FF]/60 px-3.5 py-2 text-xs text-[#2E1065]">
                Fecha límite oficial DIAN AG {effectiveYear}:{' '}
                <strong className="font-tabular">{officialDeadlineForYear.formattedDate}</strong>
              </div>
            )}

            <div>
              <label className="block text-xs font-bold text-[#0F172A] mb-1.5">
                Fecha exacta de presentación (Calendario) *
              </label>
              <input
                type="date"
                required
                value={pendingUploadModal.dateStr}
                onChange={(e) =>
                  setPendingUploadModal((prev) =>
                    prev ? { ...prev, dateStr: e.target.value } : null
                  )
                }
                className="w-full rounded-xl border border-[#C4B5FD] bg-white px-3.5 py-2.5 text-sm font-semibold text-[#0F172A] focus:border-[#4C1D95] focus:outline-none"
              />
            </div>

            {pendingUploadModal.dateStr &&
              (() => {
                const goal = evaluateFilingDateGoal(pendingUploadModal.dateStr);
                if (!goal) return null;
                return (
                  <div
                    className={`rounded-xl border px-3.5 py-2 text-xs font-bold flex items-center gap-2 ${
                      goal.onTime
                        ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
                        : 'border-red-300 bg-red-50 text-red-900'
                    }`}
                  >
                    {goal.onTime ? (
                      <CalendarCheck2 className="h-4 w-4 text-emerald-600 shrink-0" />
                    ) : (
                      <AlertTriangle className="h-4 w-4 text-red-600 shrink-0" />
                    )}
                    <span>{goal.label}</span>
                  </div>
                );
              })()}

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setPendingUploadModal(null)}
                className="tc-btn-3d-secondary rounded-xl px-4 py-2 text-xs font-bold"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={!pendingUploadModal.dateStr || Boolean(uploadingId)}
                className="tc-btn-3d inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold disabled:opacity-50"
              >
                {uploadingId && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>Confirmar fecha y subir</span>
              </button>
            </div>
          </form>
        </div>
      )}

      <FlagshipChecklistPdfModal
        open={pdfModalOpen}
        onClose={() => setPdfModalOpen(false)}
        taxYear={effectiveYear}
        userProfile={userProfile}
        fiscalProfile={fiscalProfile}
        selectedSourceIds={selectedSources}
        items={filteredChecklistItems}
      />
    </div>
  );
}

/* ============================================================================
   CHECKLIST PERSONALIZADO INTERACTIVO + GUÍA PDF IMPRIMIBLE (SIN CHECKBOXES DE ESTADO)
   ============================================================================ */

interface DocumentsPageProps {
  userProfile: UserProfile;
  fiscalProfile?: FiscalProfile;
  selectedTaxYear: TaxYear;
  globalTaxYears: GlobalTaxYearConfig[];
  userAssignedFolders?: UserTaxFolderRecord[];
  isAdmin: boolean;
  isPremium?: boolean;
  appConfig?: AppGlobalConfig;
  onUpgrade?: () => void;
  onSelectTaxYear: (year: TaxYear) => void;
  folders: Record<TaxYear, TaxYearFolder>;
  onUpdateFolder: (year: TaxYear, updated: TaxYearFolder) => void;
  onProfileUpdated?: (profile: UserProfile) => void;
  onOpenContact: () => void;
}

export function DocumentsPage({
  userProfile,
  fiscalProfile,
  selectedTaxYear,
  globalTaxYears,
  userAssignedFolders = [],
  appConfig,
  onSelectTaxYear,
  folders,
  onOpenContact,
}: DocumentsPageProps) {
  const effectiveYear = Math.max(MIN_ARCHIVE_TAX_YEAR, selectedTaxYear);

  const displayYears = getDisplayYears(
    globalTaxYears,
    userAssignedFolders,
    folders
  );

  // Selector interactivo de fuentes Persona Natural + Búsqueda + Modal PDF Imprimible
  const [selectedSources, setSelectedSources] = useState<string[]>([
    'salarios_f220',
    'inversionista_cripto',
    'factura_electronica_1',
  ]);
  const [checklistSearch, setChecklistSearch] = useState('');
  const [checklistCategory, setChecklistCategory] =
    useState<'all' | MasterChecklistCategoryKey>('all');
  const [expandedAllGuides, setExpandedAllGuides] = useState(false);
  const [expandedGuideId, setExpandedGuideId] = useState<string | null>('chk-01');
  const [pdfModalOpen, setPdfModalOpen] = useState(false);

  const toggleSource = (sourceId: string) => {
    setSelectedSources((prev) =>
      prev.includes(sourceId)
        ? prev.filter((id) => id !== sourceId)
        : [...prev, sourceId]
    );
  };

  const personalizedDocIds = useMemo(() => {
    if (selectedSources.length === 0) return null;
    const set = new Set<string>();
    PERSONA_NATURAL_SOURCE_OPTIONS.forEach((opt) => {
      if (selectedSources.includes(opt.id)) {
        opt.docIds.forEach((d) => set.add(d));
      }
    });
    return set;
  }, [selectedSources]);

  const filteredMasterChecklist = useMemo(() => {
    const q = checklistSearch.trim().toLowerCase();
    return MASTER_DOCUMENT_CHECKLIST.filter((item) => {
      if (personalizedDocIds && !personalizedDocIds.has(item.id)) {
        return false;
      }
      if (checklistCategory !== 'all' && item.categoryKey !== checklistCategory) {
        return false;
      }
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.whatIs.toLowerCase().includes(q) ||
        item.purpose.toLowerCase().includes(q) ||
        item.requirements.toLowerCase().includes(q) ||
        item.guideWhereHow.toLowerCase().includes(q) ||
        item.declarationImpactLine.toLowerCase().includes(q) ||
        item.categoryLabel.toLowerCase().includes(q)
      );
    });
  }, [personalizedDocIds, checklistSearch, checklistCategory]);

  const rawOfficialWa = (appConfig?.whatsappNumber || '573004267449').replace(
    /[^0-9]/g,
    ''
  );
  const officialWhatsapp =
    rawOfficialWa.length === 10 && rawOfficialWa.startsWith('3')
      ? `57${rawOfficialWa}`
      : rawOfficialWa || '573004267449';

  const whatsappSendChecklistHref = useMemo(() => {
    const sourceLabels = PERSONA_NATURAL_SOURCE_OPTIONS.filter((s) =>
      selectedSources.includes(s.id)
    )
      .map((s) => s.label)
      .join(', ');
    const msg = `Hola TRIBUTCALEND, soy ${userProfile.displayName} (Año Gravable ${effectiveYear}).\nGeneré mi guía personalizada para: ${sourceLabels || 'Declaración general'}.\nQuiero validar mis soportes o contratar la elaboración de mi Declaración de Renta.`;
    return `https://wa.me/${officialWhatsapp}?text=${encodeURIComponent(msg)}`;
  }, [officialWhatsapp, userProfile.displayName, effectiveYear, selectedSources]);

  const activeProfileCommonErrors = useMemo(
    () =>
      Array.from(
        new Set(
          PERSONA_NATURAL_SOURCE_OPTIONS.filter((opt) =>
            selectedSources.includes(opt.id)
          ).flatMap((opt) => opt.commonErrors)
        )
      ),
    [selectedSources]
  );

  return (
    <div className="space-y-6 bg-white">
      <SmartChecklistWizard />
      <ExogenaDiagnosticCard isPremium={Boolean((fiscalProfile as { isPremium?: boolean } | null)?.isPremium)} userName={fiscalProfile?.fullName || ''} />
      {/* Encabezado Principal: Checklist Personalizado con Guía Paso a Paso y Exportación PDF */}
      <div className="tc-glass-card rounded-3xl p-5 sm:p-7 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="max-w-2xl">
          <p className="text-xs font-bold text-[#4C1D95] flex items-center gap-1.5">
            <BookOpen className="h-4 w-4 text-[#6D28D9]" />
            <span>
              Guía Documental Personalizada · Cero Subida de Soportes · AG {effectiveYear}
            </span>
          </p>
          <h1 className="mt-1 text-2xl sm:text-3xl font-extrabold text-[#0F172A] tc-heading-balance">
            Checklist Personalizado de Soportes para Declaración de Renta
          </h1>
          <p className="mt-1.5 text-sm text-[#334155] leading-relaxed">
            Marca tus perfiles, fuentes de ingreso y deducciones para recibir instrucciones exactas de dónde descargar cada certificado, los errores frecuentes a evitar y cómo impacta tu Declaración de Renta, sin subir extractos privados.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => setPdfModalOpen(true)}
            className="tc-btn-3d inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-bold min-h-[44px]"
          >
            <Printer className="h-4 w-4" />
            <span>Imprimir / Guardar PDF</span>
          </button>
          <a
            href={whatsappSendChecklistHref}
            target="_blank"
            rel="noopener noreferrer"
            className="tc-btn-3d-secondary inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-bold min-h-[44px]"
          >
            <MessageCircle className="h-4 w-4 text-[#4C1D95]" />
            <span>Consultar por WhatsApp</span>
          </a>
          <button
            type="button"
            onClick={onOpenContact}
            className="tc-btn-3d-secondary inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-bold min-h-[44px]"
          >
            <Sparkles className="h-4 w-4 text-[#6D28D9]" />
            <span>Solicitar Renta ($220.000)</span>
          </button>
        </div>
      </div>

      {/* Selector de Año Gravable + Fuentes de Ingreso / Deducciones */}
      <div className="tc-glass-card rounded-3xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-base font-bold text-[#0F172A]">
              1. Configura tu perfil documental · Año Gravable {effectiveYear}
            </h2>
            <p className="text-xs text-[#334155]">
              Mostrando <strong className="text-[#4C1D95]">{filteredMasterChecklist.length} guía(s)</strong> personalizadas según tu selección de Persona Natural.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {displayYears.map((yr) => (
              <button
                key={yr}
                type="button"
                onClick={() => onSelectTaxYear(yr)}
                className={`rounded-xl border px-3 py-1.5 font-tabular text-xs font-bold transition-colors ${
                  yr === effectiveYear
                    ? 'border-[#4C1D95] bg-[#4C1D95] text-white'
                    : 'border-[#E2E8F0] bg-white text-[#334155] hover:border-[#8B5CF6]'
                }`}
              >
                AG {yr}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          {PERSONA_NATURAL_SOURCE_OPTIONS.map((opt) => {
            const active = selectedSources.includes(opt.id);
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => toggleSource(opt.id)}
                className={`rounded-2xl border p-3.5 text-left transition-all ${
                  active
                    ? 'border-[#4C1D95] bg-[#F5F3FF] shadow-xs'
                    : 'border-[#E2E8F0] bg-white hover:border-[#8B5CF6]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[#0F172A]">
                    {opt.label}
                  </span>
                  <span
                    className={`h-2.5 w-2.5 rounded-full ${
                      active ? 'bg-[#6D28D9]' : 'bg-[#E2E8F0]'
                    }`}
                  />
                </div>
                <p className="mt-1 text-[11px] text-[#334155] leading-snug">
                  {opt.description}
                </p>
              </button>
            );
          })}
        </div>

        {activeProfileCommonErrors.length > 0 && (
          <div className="rounded-2xl border border-amber-300 bg-amber-50/75 p-4 space-y-2">
            <p className="text-xs font-extrabold text-amber-900 flex items-center gap-1.5">
              <AlertTriangle className="h-4 w-4 text-amber-700 shrink-0" />
              <span>Errores frecuentes a evitar según tus perfiles seleccionados:</span>
            </p>
            <ul className="grid grid-cols-1 md:grid-cols-2 gap-1.5 text-xs text-amber-950 list-disc pl-5">
              {activeProfileCommonErrors.map((errText, idx) => (
                <li key={idx}>{errText}</li>
              ))}
            </ul>
          </div>
        )}

        <div className="flex flex-col lg:flex-row gap-3 pt-1">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#64748B]" />
            <input
              type="search"
              value={checklistSearch}
              onChange={(e) => setChecklistSearch(e.target.value)}
              placeholder="Buscar soporte o casilla (ej. Formulario 220, predial, criptomonedas, Casilla 140, 4x1000)..."
              className="w-full rounded-xl border border-[#E2E8F0] bg-white pl-10 pr-4 py-2.5 text-sm text-[#0F172A] placeholder:text-[#64748B] focus:border-[#4C1D95] focus:outline-none min-h-[44px]"
            />
          </div>
          <button
            type="button"
            onClick={() => setExpandedAllGuides((v) => !v)}
            className="tc-btn-3d-secondary inline-flex items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-bold min-h-[44px] whitespace-nowrap"
          >
            <HelpCircle className="h-4 w-4 text-[#4C1D95]" />
            <span>
              {expandedAllGuides
                ? 'Compactar todas las fichas'
                : 'Expandir todas las instrucciones'}
            </span>
          </button>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setChecklistCategory('all')}
            className={`rounded-xl border px-3.5 py-2 text-xs font-bold transition-colors min-h-[40px] ${
              checklistCategory === 'all'
                ? 'border-[#4C1D95] bg-[#4C1D95] text-white'
                : 'border-[#E2E8F0] bg-white text-[#0F172A] hover:border-[#8B5CF6]'
            }`}
          >
            Todas las categorías ({MASTER_DOCUMENT_CHECKLIST.length})
          </button>
          {MASTER_DOCUMENT_CATEGORIES.map((cat) => (
            <button
              key={cat.key}
              type="button"
              onClick={() => setChecklistCategory(cat.key)}
              className={`rounded-xl border px-3.5 py-2 text-xs font-bold transition-colors min-h-[40px] ${
                checklistCategory === cat.key
                  ? 'border-[#4C1D95] bg-[#4C1D95] text-white'
                  : 'border-[#E2E8F0] bg-white text-[#0F172A] hover:border-[#8B5CF6]'
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>
      </div>

      {/* Fichas Paso a Paso (Sin botones de estado "Ya lo tengo / Preparado") */}
      <div className="space-y-3">
        {filteredMasterChecklist.map((item) => {
          const isGuideOpen = expandedAllGuides || expandedGuideId === item.id;

          return (
            <article
              key={item.id}
              className="tc-glass-card rounded-2xl p-4 sm:p-5 space-y-3"
            >
              <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                <div className="min-w-0 space-y-1.5 flex-1">
                  <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold">
                    <span className="rounded-md border border-[#DDD6FE] bg-[#F5F3FF] px-2 py-0.5 font-tabular font-bold text-[#4C1D95]">
                      Guía #{item.order}
                    </span>
                    <span className="text-[#2E1065] font-bold">
                      {item.categoryLabel}
                    </span>
                    <span className="text-[#64748B] font-tabular">
                      · Plazo sugerido: {item.recommendedTiming}
                    </span>
                  </div>
                  <h3 className="text-sm sm:text-base font-extrabold text-[#0F172A]">
                    {item.name}
                  </h3>
                  <p className="text-xs text-[#334155] leading-relaxed">
                    <strong className="text-[#0F172A]">1. ¿Qué es?</strong>{' '}
                    {item.whatIs}
                  </p>
                </div>

                {!expandedAllGuides && (
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedGuideId((prev) => (prev === item.id ? null : item.id))
                    }
                    className="tc-btn-3d-secondary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold min-h-[40px] shrink-0"
                  >
                    <BookOpen className="h-3.5 w-3.5 text-[#4C1D95]" />
                    <span>Ver instrucciones</span>
                    {isGuideOpen ? (
                      <ChevronUp className="h-3.5 w-3.5" />
                    ) : (
                      <ChevronDown className="h-3.5 w-3.5" />
                    )}
                  </button>
                )}
              </div>

              {isGuideOpen && (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 rounded-2xl border border-[#DDD6FE] bg-[#F5F3FF]/45 p-4 text-xs">
                  <div className="rounded-xl border border-[#E2E8F0] bg-white p-3.5">
                    <p className="font-bold text-[#4C1D95]">1. ¿Qué es?</p>
                    <p className="mt-1 text-[#0F172A] leading-relaxed">{item.whatIs}</p>
                  </div>
                  <div className="rounded-xl border border-[#E2E8F0] bg-white p-3.5">
                    <p className="font-bold text-[#4C1D95]">2. ¿Para qué sirve?</p>
                    <p className="mt-1 text-[#0F172A] leading-relaxed">{item.purpose}</p>
                  </div>
                  <div className="rounded-xl border border-[#DDD6FE] bg-white p-3.5">
                    <p className="font-bold text-[#2E1065]">3. ¿Cómo y dónde conseguirlo?</p>
                    <p className="mt-1 text-[#0F172A] leading-relaxed">{item.guideWhereHow}</p>
                  </div>
                  <div className="rounded-xl border border-[#E2E8F0] bg-white p-3.5 md:col-span-1 lg:col-span-2">
                    <p className="font-bold text-[#0F172A]">4. ¿Qué información debe contener?</p>
                    <p className="mt-1 text-[#334155] leading-relaxed">{item.requirements}</p>
                  </div>
                  <div className="rounded-xl border border-[#DDD6FE] bg-[#F5F3FF] p-3.5">
                    <p className="font-bold text-[#4C1D95] flex items-center gap-1.5">
                      <Scale className="h-3.5 w-3.5 shrink-0" />
                      <span>5. ¿En qué renglón/sección impacta?</span>
                    </p>
                    <p className="mt-1 text-[#0F172A] font-medium leading-relaxed">
                      {item.declarationImpactLine}
                    </p>
                  </div>
                </div>
              )}
            </article>
          );
        })}

        {filteredMasterChecklist.length === 0 && (
          <div className="rounded-2xl border border-[#E2E8F0] bg-white p-8 text-center text-xs text-[#334155]">
            No hay documentos de la guía que coincidan con tu búsqueda o fuentes seleccionadas.
          </div>
        )}
      </div>

      {/* Aviso de Privacidad Cero-Subida + Enlace directo a Bóveda / Contador */}
      <div className="rounded-3xl border border-[#DDD6FE] bg-[#F5F3FF]/60 p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1 max-w-2xl">
          <p className="text-xs font-bold text-[#4C1D95]">
            Privacidad Cero-Subida en Soportes Personales · Bóveda exclusiva para Declaración de Renta y Recibo 490
          </p>
          <p className="text-xs text-[#334155] leading-relaxed">
            Para proteger tus extractos bancarios y certificados personales, el Checklist funciona como una guía interactiva sin carga de documentos. Si necesitas archivar tus archivos PDF o XML de Declaración de Renta o Recibo 490 oficial, hazlo en la sección <strong className="text-[#0F172A]">Mis Declaraciones</strong>.
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenContact}
          className="tc-btn-3d inline-flex items-center justify-center gap-2 rounded-full px-5 py-3 text-xs font-bold whitespace-nowrap shrink-0 min-h-[44px]"
        >
          <Sparkles className="h-4 w-4" />
          <span>Agendar con Contador Público</span>
        </button>
      </div>

      <FlagshipChecklistPdfModal
        open={pdfModalOpen}
        onClose={() => setPdfModalOpen(false)}
        taxYear={effectiveYear}
        userProfile={userProfile}
        fiscalProfile={fiscalProfile}
        selectedSourceIds={selectedSources}
        items={filteredMasterChecklist}
      />
    </div>
  );
}
