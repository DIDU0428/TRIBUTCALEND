import { useState, type ChangeEvent, type FormEvent } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Bot,
  Brain,
  Code2,
  CreditCard,
  Eye,
  EyeOff,
  FileText,
  Layout,
  Loader2,
  Plus,
  RefreshCw,
  Save,
  Trash2,
  Upload,
} from 'lucide-react';
import type {
  AppGlobalConfig,
  SiteBuilderConfig,
  SiteBuilderSectionId,
  TrainingDocumentRecord,
} from '../../types';

interface AdminBuilderAndAiTrainingSectionProps {
  appConfig: AppGlobalConfig;
  onSaveAppConfig: (partial: Partial<AppGlobalConfig>) => Promise<void>;
  onFeedback: (msg: string) => void;
  onError: (msg: string) => void;
}

const DEFAULT_SECTION_ORDER: SiteBuilderSectionId[] = [
  'hero',
  'proposito',
  'topes',
  'experiencia',
  'planes',
  'video',
  'noticias',
];

const SECTION_LABELS: Record<SiteBuilderSectionId, string> = {
  hero: 'Hero Principal TRIBUTCALEND + Reloj Esmeralda',
  proposito: 'Propósito y Fundador (Aldair Didu Mercado Navarro)',
  topes: 'Topes Oficiales y UVT Dinámicos',
  experiencia: 'Experiencia Inteligente y Herramientas',
  planes: 'Planes, Precios y Wompi',
  video: 'Video y Recorrido TRIBUTCALEND',
  noticias: 'Noticias y Actualidad Tributaria',
};

const DOC_CATEGORIES: Array<{
  value: TrainingDocumentRecord['category'];
  label: string;
}> = [
  { value: 'decreto', label: 'Decreto Nacional' },
  { value: 'resolucion', label: 'Resolución DIAN' },
  { value: 'concepto_dian', label: 'Concepto DIAN' },
  { value: 'guia_anual', label: 'Guía Normativa Anual' },
  { value: 'estrategia', label: 'Estrategia Legal PN' },
];

export function AdminBuilderAndAiTrainingSection({
  appConfig,
  onSaveAppConfig,
  onFeedback,
  onError,
}: AdminBuilderAndAiTrainingSectionProps) {
  // 1. DIDU IA Master Prompt & Training Documents
  const [masterPrompt, setMasterPrompt] = useState(
    appConfig.diduMasterPrompt ||
      'Eres DIDU IA, el asistente tributario conversacional de TRIBUTCALEND para Personas Naturales no obligadas a llevar contabilidad en Colombia. Habla de forma cálida, cercana y clara, citando el Estatuto Tributario y cifras en UVT/COP.'
  );
  const [trainingDocs, setTrainingDocs] = useState<TrainingDocumentRecord[]>(
    appConfig.trainingDocuments || []
  );
  const [docTitle, setDocTitle] = useState('');
  const [docYear, setDocYear] = useState<number>(new Date().getFullYear());
  const [docCategory, setDocCategory] =
    useState<TrainingDocumentRecord['category']>('guia_anual');
  const [docSummary, setDocSummary] = useState('');
  const [docKeyRules, setDocKeyRules] = useState('');
  const [docFileName, setDocFileName] = useState('');

  // 2. Configuración General, Wompi, Año Automático y Chatbot HTML
  const [autoSyncFiscalYear, setAutoSyncFiscalYear] = useState<boolean>(
    appConfig.autoSyncFiscalYear ?? true
  );
  const [wompiPublicKey, setWompiPublicKey] = useState<string>(
    appConfig.wompiPublicKey || ''
  );
  const [wompiAutoDebitEnabled, setWompiAutoDebitEnabled] = useState<boolean>(
    appConfig.wompiAutoDebitEnabled ?? true
  );
  const [customChatbotEnabled, setCustomChatbotEnabled] = useState<boolean>(
    appConfig.customChatbotEnabled ?? false
  );
  const [customChatbotTitle, setCustomChatbotTitle] = useState<string>(
    appConfig.customChatbotTitle || 'Asistente TRIBUTCALEND'
  );
  const [customChatbotHtml, setCustomChatbotHtml] = useState<string>(
    appConfig.customChatbotHtml || ''
  );

  // 3. Constructor Visual de Portada (siteBuilder)
  const initialBuilder: SiteBuilderConfig = {
    layoutOrder:
      appConfig.siteBuilder?.layoutOrder && appConfig.siteBuilder.layoutOrder.length > 0
        ? appConfig.siteBuilder.layoutOrder
        : DEFAULT_SECTION_ORDER,
    hiddenSections: appConfig.siteBuilder?.hiddenSections || [],
    brandTitle: appConfig.siteBuilder?.brandTitle || 'TRIBUTCALEND',
    heroSubtitle:
      appConfig.siteBuilder?.heroSubtitle ||
      'Tu Calendario Tributario Inteligente para Personas Naturales en Colombia',
    heroDescription:
      appConfig.siteBuilder?.heroDescription ||
      'Conoce tu fecha exacta DIAN desde el primer minuto y recibe alertas automáticas por WhatsApp y correo durante todo el año para declarar a tiempo y sin sanciones.',
    calendarPromiseText:
      appConfig.siteBuilder?.calendarPromiseText ||
      'Alertas automáticas activas desde 180 días antes hasta el día de tu vencimiento.',
    whyBornTitle:
      appConfig.siteBuilder?.whyBornTitle ||
      '¿Por qué nació TRIBUTCALEND?',
    whyBornBody:
      appConfig.siteBuilder?.whyBornBody ||
      'Creamos una plataforma independiente, clara y cercana para que ninguna Persona Natural en Colombia vuelva a pagar sanciones por olvidar su fecha DIAN.',
    plansTitle:
      appConfig.siteBuilder?.plansTitle ||
      'Planes transparentes para proteger tu bolsillo todo el año',
    plansSubtitle:
      appConfig.siteBuilder?.plansSubtitle ||
      'Comienza con 7 días de prueba gratis o activa Premium desde $5.000 COP/mes.',
  };

  const [siteBuilder, setSiteBuilder] = useState<SiteBuilderConfig>(initialBuilder);
  const [savingAll, setSavingAll] = useState(false);

  const handleUploadTextDocFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setDocFileName(file.name);
    if (!docTitle.trim()) {
      setDocTitle(file.name.replace(/\.[^.]+$/, ''));
    }
    try {
      const text = await file.text();
      if (text && text.trim()) {
        setDocSummary(text.slice(0, 800).trim());
        setDocKeyRules(text.slice(0, 6000).trim());
        onFeedback(`Contenido cargado desde ${file.name}. Haz clic en Agregar Documento para entrenar a DIDU IA.`);
      }
    } catch {
      onError('No pudimos leer el archivo de texto. Puedes pegar las reglas manualmente.');
    } finally {
      e.target.value = '';
    }
  };

  const handleAddTrainingDoc = async (e: FormEvent) => {
    e.preventDefault();
    if (!docTitle.trim() || (!docSummary.trim() && !docKeyRules.trim())) {
      onError('Ingresa un título y el contenido o reglas clave del documento normativo.');
      return;
    }
    const newDoc: TrainingDocumentRecord = {
      id: `doc_${Date.now()}`,
      title: docTitle.trim(),
      year: Number(docYear) || new Date().getFullYear(),
      category: docCategory,
      fileName: docFileName || undefined,
      contentSummary: docSummary.trim(),
      keyRules: docKeyRules.trim(),
      uploadedAtIso: new Date().toISOString(),
      active: true,
    };
    const nextDocs = [newDoc, ...trainingDocs];
    setTrainingDocs(nextDocs);
    try {
      await onSaveAppConfig({ trainingDocuments: nextDocs });
      setDocTitle('');
      setDocSummary('');
      setDocKeyRules('');
      setDocFileName('');
      onFeedback(`Documento "${newDoc.title}" agregado al cerebro de DIDU IA.`);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Error guardando documento.');
    }
  };

  const handleToggleDocActive = async (id: string) => {
    const nextDocs = trainingDocs.map((d) =>
      d.id === id ? { ...d, active: !d.active } : d
    );
    setTrainingDocs(nextDocs);
    try {
      await onSaveAppConfig({ trainingDocuments: nextDocs });
      onFeedback('Estado del documento normativo actualizado.');
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Error actualizando documento.');
    }
  };

  const handleDeleteDoc = async (id: string) => {
    const nextDocs = trainingDocs.filter((d) => d.id !== id);
    setTrainingDocs(nextDocs);
    try {
      await onSaveAppConfig({ trainingDocuments: nextDocs });
      onFeedback('Documento normativo eliminado.');
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Error eliminando documento.');
    }
  };

  const moveSection = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= siteBuilder.layoutOrder.length) return;
    const nextOrder = [...siteBuilder.layoutOrder];
    const [moved] = nextOrder.splice(index, 1);
    nextOrder.splice(target, 0, moved);
    setSiteBuilder((prev) => ({ ...prev, layoutOrder: nextOrder }));
  };

  const toggleSectionVisibility = (sectionId: SiteBuilderSectionId) => {
    setSiteBuilder((prev) => {
      const exists = prev.hiddenSections.includes(sectionId);
      return {
        ...prev,
        hiddenSections: exists
          ? prev.hiddenSections.filter((s) => s !== sectionId)
          : [...prev.hiddenSections, sectionId],
      };
    });
  };

  const handleSaveAllSettings = async () => {
    setSavingAll(true);
    try {
      await onSaveAppConfig({
        diduMasterPrompt: masterPrompt.trim(),
        trainingDocuments: trainingDocs,
        autoSyncFiscalYear,
        wompiPublicKey: wompiPublicKey.trim(),
        wompiAutoDebitEnabled,
        customChatbotEnabled,
        customChatbotTitle: customChatbotTitle.trim() || 'Asistente TRIBUTCALEND',
        customChatbotHtml,
        siteBuilder,
      });
      onFeedback(
        'Configuración general, entrenamiento DIDU IA, Chatbot HTML y Constructor Visual guardados en vivo.'
      );
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Error guardando configuración.');
    } finally {
      setSavingAll(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* 1. ENTRENAMIENTO DIDU IA Y DOCUMENTOS NORMATIVOS */}
      <div className="rounded-3xl border border-[#DDD6FE] bg-white p-6 space-y-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] pb-3">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#6D28D9] flex items-center gap-1.5">
              <Brain className="h-3.5 w-3.5" />
              <span>Cerebro Normativo · DIDU IA Conversacional</span>
            </p>
            <h2 className="text-base font-extrabold text-[#0F172A]">
              Entrenamiento Avanzado de DIDU IA y Guías Normativas Anuales
            </h2>
          </div>
          <span className="rounded-xl border border-[#DDD6FE] bg-[#F5F3FF] px-3 py-1 text-xs font-bold text-[#4C1D95]">
            {trainingDocs.filter((d) => d.active).length} documento(s) activo(s)
          </span>
        </div>

        <div>
          <label className="block text-xs font-bold text-[#0F172A] mb-1">
            Prompt Maestro de Personalidad y Reglas de DIDU IA
          </label>
          <textarea
            rows={3}
            value={masterPrompt}
            onChange={(e) => setMasterPrompt(e.target.value)}
            className="w-full rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] px-4 py-3 text-xs text-[#0F172A] leading-relaxed focus:bg-white focus:border-[#6D28D9] focus:outline-none"
          />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <form
            onSubmit={(e) => void handleAddTrainingDoc(e)}
            className="lg:col-span-6 rounded-2xl border border-[#DDD6FE] bg-[#F5F3FF]/40 p-4 space-y-3 text-xs"
          >
            <div className="flex items-center justify-between gap-2">
              <p className="font-extrabold text-[#2E1065] flex items-center gap-1.5">
                <FileText className="h-4 w-4 text-[#4C1D95]" />
                <span>Cargar Documento / Guía Normativa</span>
              </p>
              <label className="tc-btn-3d-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-bold cursor-pointer">
                <Upload className="h-3.5 w-3.5" />
                <span>Importar .txt / .md</span>
                <input
                  type="file"
                  accept=".txt,.md,.json,.csv"
                  onChange={(e) => void handleUploadTextDocFile(e)}
                  className="hidden"
                />
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <input
                type="text"
                value={docTitle}
                onChange={(e) => setDocTitle(e.target.value)}
                placeholder="Título (ej. Decreto 0449/2026)"
                className="sm:col-span-2 rounded-xl border border-[#DDD6FE] bg-white px-3 py-2 text-xs text-[#0F172A]"
              />
              <input
                type="number"
                value={docYear}
                onChange={(e) => setDocYear(Number(e.target.value) || 2026)}
                className="rounded-xl border border-[#DDD6FE] bg-white px-3 py-2 font-tabular text-xs font-bold text-[#0F172A]"
              />
            </div>

            <select
              value={docCategory}
              onChange={(e) =>
                setDocCategory(e.target.value as TrainingDocumentRecord['category'])
              }
              className="w-full rounded-xl border border-[#DDD6FE] bg-white px-3 py-2 text-xs font-semibold text-[#0F172A]"
            >
              {DOC_CATEGORIES.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </select>

            <input
              type="text"
              value={docSummary}
              onChange={(e) => setDocSummary(e.target.value)}
              placeholder="Resumen corto del documento..."
              className="w-full rounded-xl border border-[#DDD6FE] bg-white px-3 py-2 text-xs text-[#0F172A]"
            />

            <textarea
              rows={3}
              value={docKeyRules}
              onChange={(e) => setDocKeyRules(e.target.value)}
              placeholder="Pega aquí los artículos, topes UVT, cambios normativos o reglas clave que DIDU IA debe aplicar..."
              className="w-full rounded-xl border border-[#DDD6FE] bg-white px-3 py-2 text-xs text-[#0F172A]"
            />

            <button
              type="submit"
              className="tc-btn-3d inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Agregar Documento a DIDU IA</span>
            </button>
          </form>

          <div className="lg:col-span-6 space-y-2.5 max-h-[340px] overflow-y-auto pr-1">
            {trainingDocs.length === 0 ? (
              <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-6 text-center text-xs text-[#64748B]">
                No has cargado documentos normativos adicionales aún. Los documentos que agregues aquí se inyectarán directamente en las respuestas de DIDU IA.
              </div>
            ) : (
              trainingDocs.map((doc) => (
                <div
                  key={doc.id}
                  className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC]/70 p-3.5 flex items-start justify-between gap-3"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="rounded bg-[#F5F3FF] border border-[#DDD6FE] px-2 py-0.5 font-tabular text-[10px] font-bold text-[#4C1D95]">
                        {doc.year} · {doc.category}
                      </span>
                      <span
                        className={`rounded px-2 py-0.5 text-[10px] font-bold ${
                          doc.active
                            ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                            : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {doc.active ? 'Activo en DIDU IA' : 'Inactivo'}
                      </span>
                    </div>
                    <p className="text-xs font-extrabold text-[#0F172A] truncate">
                      {doc.title}
                    </p>
                    <p className="text-[11px] text-[#475569] line-clamp-2">
                      {doc.contentSummary || doc.keyRules}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => void handleToggleDocActive(doc.id)}
                      className="tc-btn-3d-secondary px-2.5 py-1 text-[10px] font-bold"
                    >
                      {doc.active ? 'Desactivar' : 'Activar'}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDeleteDoc(doc.id)}
                      aria-label="Eliminar documento"
                      className="rounded-xl border border-red-200 bg-red-50 p-1.5 text-red-700 hover:bg-red-100"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* 2. CONFIGURACIÓN GENERAL, WOMPI, AÑO AUTOMÁTICO Y CHATBOT FLOTANTE HTML */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="rounded-3xl border border-[#DDD6FE] bg-white p-6 space-y-4 shadow-xs">
          <h3 className="text-sm font-extrabold text-[#0F172A] flex items-center gap-2">
            <CreditCard className="h-4 w-4 text-[#4C1D95]" />
            <span>Wompi y Sincronización Automática de Año Gravable</span>
          </h3>

          <label className="flex items-center justify-between gap-3 rounded-2xl border border-[#DDD6FE] bg-[#F5F3FF]/50 px-4 py-3 cursor-pointer">
            <div>
              <p className="text-xs font-bold text-[#0F172A] flex items-center gap-1.5">
                <RefreshCw className="h-3.5 w-3.5 text-[#4C1D95]" />
                <span>Sincronización Automática Año Fiscal (Y → Topes Y-1)</span>
              </p>
              <p className="text-[11px] text-[#475569]">
                Actualiza automáticamente los topes y vigencia según el año calendario en curso.
              </p>
            </div>
            <input
              type="checkbox"
              checked={autoSyncFiscalYear}
              onChange={(e) => setAutoSyncFiscalYear(e.target.checked)}
              className="h-4 w-4 accent-[#4C1D95]"
            />
          </label>

          <div className="space-y-3 text-xs">
            <div>
              <label className="block font-bold text-[#0F172A] mb-1">
                Llave Pública Wompi (pub_prod_... o pub_test_...)
              </label>
              <input
                type="text"
                value={wompiPublicKey}
                onChange={(e) => setWompiPublicKey(e.target.value)}
                placeholder="pub_prod_..."
                className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 font-mono text-xs text-[#0F172A]"
              />
            </div>

            <label className="flex items-center justify-between gap-3 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] px-4 py-3 cursor-pointer">
              <span className="text-xs font-bold text-[#0F172A]">
                Habilitar Débito Automático / Suscripción Recurrente Wompi
              </span>
              <input
                type="checkbox"
                checked={wompiAutoDebitEnabled}
                onChange={(e) => setWompiAutoDebitEnabled(e.target.checked)}
                className="h-4 w-4 accent-[#4C1D95]"
              />
            </label>
          </div>
        </div>

        {/* Chatbot Flotante HTML Personalizado */}
        <div className="rounded-3xl border border-[#DDD6FE] bg-white p-6 space-y-4 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-extrabold text-[#0F172A] flex items-center gap-2">
              <Bot className="h-4 w-4 text-[#6D28D9]" />
              <span>Chatbot Flotante HTML Personalizado</span>
            </h3>
            <label className="inline-flex items-center gap-2 text-xs font-bold text-[#4C1D95] cursor-pointer">
              <input
                type="checkbox"
                checked={customChatbotEnabled}
                onChange={(e) => setCustomChatbotEnabled(e.target.checked)}
                className="h-4 w-4 accent-[#4C1D95]"
              />
              <span>{customChatbotEnabled ? 'Activo' : 'Desactivado'}</span>
            </label>
          </div>

          <div className="space-y-3 text-xs">
            <div>
              <label className="block font-bold text-[#0F172A] mb-1">
                Título del botón / ventana del chatbot
              </label>
              <input
                type="text"
                value={customChatbotTitle}
                onChange={(e) => setCustomChatbotTitle(e.target.value)}
                placeholder="Asistente TRIBUTCALEND"
                className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs text-[#0F172A]"
              />
            </div>

            <div>
              <label className="block font-bold text-[#0F172A] mb-1 flex items-center gap-1.5">
                <Code2 className="h-3.5 w-3.5 text-[#4C1D95]" />
                <span>Código HTML / Widget / Iframe embebido del Chatbot</span>
              </label>
              <textarea
                rows={4}
                value={customChatbotHtml}
                onChange={(e) => setCustomChatbotHtml(e.target.value)}
                placeholder='<iframe src="https://tu-chatbot.ejemplo.com" style="width:100%;height:100%;border:0;"></iframe>'
                className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 font-mono text-[11px] text-[#0F172A]"
              />
            </div>
          </div>
        </div>
      </div>

      {/* 3. SECCIÓN DE DESARROLLO / CONSTRUCTOR VISUAL DE PORTADA */}
      <div className="rounded-3xl border border-[#DDD6FE] bg-white p-6 space-y-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] pb-3">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#6D28D9] flex items-center gap-1.5">
              <Layout className="h-3.5 w-3.5" />
              <span>Sección de Desarrollo · Constructor Visual en Vivo</span>
            </p>
            <h2 className="text-base font-extrabold text-[#0F172A]">
              Editor Visual de Textos, Orden y Visibilidad de la Página Principal
            </h2>
          </div>
          <button
            type="button"
            disabled={savingAll}
            onClick={() => void handleSaveAllSettings()}
            className="tc-btn-3d inline-flex items-center gap-2 px-5 py-2.5 text-xs font-bold disabled:opacity-60"
          >
            {savingAll ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Save className="h-4 w-4" />
            )}
            <span>Guardar Todos los Cambios en Vivo</span>
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 text-xs">
          {/* Textos en vivo */}
          <div className="lg:col-span-7 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-bold text-[#0F172A] mb-1">
                  Título Monumental de Marca
                </label>
                <input
                  type="text"
                  value={siteBuilder.brandTitle}
                  onChange={(e) =>
                    setSiteBuilder((p) => ({ ...p, brandTitle: e.target.value }))
                  }
                  className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs font-bold text-[#0F172A]"
                />
              </div>
              <div>
                <label className="block font-bold text-[#0F172A] mb-1">
                  Promesa de Alertas del Calendario
                </label>
                <input
                  type="text"
                  value={siteBuilder.calendarPromiseText}
                  onChange={(e) =>
                    setSiteBuilder((p) => ({
                      ...p,
                      calendarPromiseText: e.target.value,
                    }))
                  }
                  className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs text-[#0F172A]"
                />
              </div>
            </div>

            <div>
              <label className="block font-bold text-[#0F172A] mb-1">
                Subtítulo Principal del Hero
              </label>
              <input
                type="text"
                value={siteBuilder.heroSubtitle}
                onChange={(e) =>
                  setSiteBuilder((p) => ({ ...p, heroSubtitle: e.target.value }))
                }
                className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs text-[#0F172A]"
              />
            </div>

            <div>
              <label className="block font-bold text-[#0F172A] mb-1">
                Descripción del Hero
              </label>
              <textarea
                rows={2}
                value={siteBuilder.heroDescription}
                onChange={(e) =>
                  setSiteBuilder((p) => ({ ...p, heroDescription: e.target.value }))
                }
                className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs text-[#0F172A]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-bold text-[#0F172A] mb-1">
                  Título Sección Propósito
                </label>
                <input
                  type="text"
                  value={siteBuilder.whyBornTitle}
                  onChange={(e) =>
                    setSiteBuilder((p) => ({ ...p, whyBornTitle: e.target.value }))
                  }
                  className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs text-[#0F172A]"
                />
              </div>
              <div>
                <label className="block font-bold text-[#0F172A] mb-1">
                  Título Sección Planes
                </label>
                <input
                  type="text"
                  value={siteBuilder.plansTitle}
                  onChange={(e) =>
                    setSiteBuilder((p) => ({ ...p, plansTitle: e.target.value }))
                  }
                  className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs text-[#0F172A]"
                />
              </div>
            </div>

            <div>
              <label className="block font-bold text-[#0F172A] mb-1">
                Texto Sección Propósito
              </label>
              <textarea
                rows={2}
                value={siteBuilder.whyBornBody}
                onChange={(e) =>
                  setSiteBuilder((p) => ({ ...p, whyBornBody: e.target.value }))
                }
                className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs text-[#0F172A]"
              />
            </div>
          </div>

          {/* Orden y visibilidad de secciones */}
          <div className="lg:col-span-5 rounded-2xl border border-[#DDD6FE] bg-[#F5F3FF]/40 p-4 space-y-2.5">
            <p className="text-xs font-extrabold text-[#2E1065]">
              Orden y Visibilidad de Bloques de la Portada
            </p>
            <div className="space-y-2">
              {siteBuilder.layoutOrder.map((secId, idx) => {
                const isHidden = siteBuilder.hiddenSections.includes(secId);
                return (
                  <div
                    key={secId}
                    className={`rounded-xl border px-3 py-2.5 flex items-center justify-between gap-2 ${
                      isHidden
                        ? 'border-slate-200 bg-slate-100/70 opacity-65'
                        : 'border-[#DDD6FE] bg-white'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="text-[11px] font-bold text-[#0F172A] truncate">
                        {idx + 1}. {SECTION_LABELS[secId] || secId}
                      </p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => moveSection(idx, -1)}
                        aria-label="Subir sección"
                        className="rounded-lg border border-[#E2E8F0] bg-white p-1 text-[#4C1D95] disabled:opacity-35"
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === siteBuilder.layoutOrder.length - 1}
                        onClick={() => moveSection(idx, 1)}
                        aria-label="Bajar sección"
                        className="rounded-lg border border-[#E2E8F0] bg-white p-1 text-[#4C1D95] disabled:opacity-35"
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleSectionVisibility(secId)}
                        aria-label={isHidden ? 'Mostrar sección' : 'Ocultar sección'}
                        className={`rounded-lg border p-1 ${
                          isHidden
                            ? 'border-slate-300 bg-slate-200 text-slate-600'
                            : 'border-emerald-200 bg-emerald-50 text-emerald-700'
                        }`}
                      >
                        {isHidden ? (
                          <EyeOff className="h-3.5 w-3.5" />
                        ) : (
                          <Eye className="h-3.5 w-3.5" />
                        )}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
