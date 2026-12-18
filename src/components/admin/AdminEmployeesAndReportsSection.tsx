import { useMemo, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  BellRing,
  CheckCircle2,
  Loader2,
  Mail,
  MessageCircle,
  Plus,
  RefreshCw,
  Save,
  ShieldCheck,
  Trash2,
  TrendingUp,
  UserCheck,
  Users,
} from 'lucide-react';
import { reactivateUserAlerts } from '../../config/firebase';
import {
  buildColombiaWaMeUrl,
  enviarCorreoAppsScript,
} from '../../utils/appsScriptEngine';
import {
  calculateDianDeadlines,
  getAutoFiscalYears,
} from '../../utils/taxEngine';
import type {
  AdminEmployeeRecord,
  AdminEmployeeRoleTitle,
  AppGlobalConfig,
  FiscalProfile,
  TaxCalendarTable,
  UserProfile,
} from '../../types';

interface AdminEmployeesAndReportsSectionProps {
  users: UserProfile[];
  appConfig: AppGlobalConfig;
  taxCalendars: TaxCalendarTable[];
  onSaveAppConfig: (partial: Partial<AppGlobalConfig>) => Promise<void>;
  onRefreshUsers: () => Promise<void>;
  onFeedback: (msg: string) => void;
  onError: (msg: string) => void;
}

const EMPLOYEE_ROLES: AdminEmployeeRoleTitle[] = [
  'Revisor Tributario',
  'Gestor de Clientes',
  'Soporte',
  'Editor Normativo',
];

const EMPLOYEE_PERMISSION_OPTIONS = [
  'Seguimiento vencimientos Premium',
  'Soporte WhatsApp y Correo',
  'Revisión de declaraciones',
  'Publicar noticias y normativa',
  'Gestión de citas y CRM',
  'Auditar alertas automáticas',
];

function userToMinimalFiscalProfile(u: UserProfile): FiscalProfile {
  return {
    fullName: u.displayName || u.email,
    documentNumber: u.documentNumber || '',
    lastNitDigits: u.lastNitDigits || '00',
    email: u.email,
    phone: u.phone || u.whatsapp || '',
    whatsapp: u.whatsapp || u.phone || '',
    taxpayerType: 'persona_natural',
    regime: u.regime || 'ordinario',
    ivaPeriodicity: u.ivaPeriodicity || 'cuatrimestral',
    responsibilities:
      u.responsibilities && u.responsibilities.length > 0
        ? u.responsibilities
        : ['renta'],
    completedObligationIds: [],
    updatedAt: new Date().toISOString(),
  };
}

export function AdminEmployeesAndReportsSection({
  users,
  appConfig,
  taxCalendars,
  onSaveAppConfig,
  onRefreshUsers,
  onFeedback,
  onError,
}: AdminEmployeesAndReportsSectionProps) {
  const { taxableYear: taxYear } = useMemo(() => getAutoFiscalYears(), []);

  // Contador público de usuarios
  const [showPublicCounter, setShowPublicCounter] = useState<boolean>(
    appConfig.showPublicUserCounter ?? false
  );
  const [counterBase, setCounterBase] = useState<number>(
    appConfig.publicUserCounterBase ?? 0
  );
  const [savingCounter, setSavingCounter] = useState(false);

  // Empleados y delegación
  const [employees, setEmployees] = useState<AdminEmployeeRecord[]>(
    appConfig.adminEmployees || []
  );
  const [empName, setEmpName] = useState('');
  const [empEmail, setEmpEmail] = useState('');
  const [empRole, setEmpRole] = useState<AdminEmployeeRoleTitle>('Gestor de Clientes');
  const [empPermissions, setEmpPermissions] = useState<string[]>([
    'Seguimiento vencimientos Premium',
    'Soporte WhatsApp y Correo',
  ]);
  const [empNotes, setEmpNotes] = useState('');
  const [savingEmployees, setSavingEmployees] = useState(false);

  // Delegación rápida de tarea por correo
  const [delegateTargetId, setDelegateTargetId] = useState<string>('');
  const [delegateTaskText, setDelegateTaskText] = useState<string>('');
  const [sendingDelegate, setSendingDelegate] = useState(false);
  const [reactivatingUid, setReactivatingUid] = useState<string | null>(null);

  // 1. Estadísticas de eficiencia de declaraciones
  const efficiencyStats = useMemo(() => {
    let filedOnTime = 0;
    let filedNoPenalty = 0;
    let filedWithPenalty = 0;
    let totalDeclared = 0;
    let premiumOrTrialCount = 0;

    users.forEach((u) => {
      const isPremOrTrial =
        u.isPremium ||
        u.plan === 'premium' ||
        u.subscriptionTier === 'trial_7d' ||
        u.subscriptionTier === 'trial_15d' ||
        u.subscriptionTier === 'premium_monthly' ||
        u.subscriptionTier === 'premium_annual';
      if (isPremOrTrial) premiumOrTrialCount += 1;

      const outcomeObj = u.declarationOutcomes?.[taxYear];
      const declaredSet = new Set(u.declaredTaxYears || []);
      if (outcomeObj) {
        totalDeclared += 1;
        if (outcomeObj.outcome === 'a_tiempo' || outcomeObj.filedOnTime) {
          filedOnTime += 1;
        } else if (outcomeObj.outcome === 'sin_sancion') {
          filedNoPenalty += 1;
        } else {
          filedWithPenalty += 1;
        }
      } else if (declaredSet.has(taxYear)) {
        totalDeclared += 1;
        filedOnTime += 1;
      }
    });

    const totalUsers = users.length;
    const pendingCount = Math.max(0, totalUsers - totalDeclared);
    const onTimeRatePct =
      totalDeclared > 0 ? Math.round((filedOnTime / totalDeclared) * 100) : 0;
    const globalCompletionPct =
      totalUsers > 0 ? Math.round((totalDeclared / totalUsers) * 100) : 0;

    return {
      totalUsers,
      premiumOrTrialCount,
      totalDeclared,
      filedOnTime,
      filedNoPenalty,
      filedWithPenalty,
      pendingCount,
      onTimeRatePct,
      globalCompletionPct,
    };
  }, [users, taxYear]);

  // 2. Informe de Usuarios Premium / Prueba próximos a vencer (<=30 días o vencidos)
  const upcomingPremiumUsers = useMemo(() => {
    const today = new Date();
    const rows: Array<{
      user: UserProfile;
      dueDateFormatted: string;
      daysRemaining: number;
      isSilenced: boolean;
      tierLabel: string;
    }> = [];

    users.forEach((u) => {
      const isPremOrTrial =
        u.isPremium ||
        u.plan === 'premium' ||
        u.subscriptionTier === 'trial_7d' ||
        u.subscriptionTier === 'trial_15d' ||
        u.subscriptionTier === 'premium_monthly' ||
        u.subscriptionTier === 'premium_annual';
      if (!isPremOrTrial) return;

      const alreadyDeclared =
        (u.declaredTaxYears || []).includes(taxYear) ||
        Boolean(u.declarationOutcomes?.[taxYear]);
      if (alreadyDeclared) return;

      const fp = userToMinimalFiscalProfile(u);
      const deadlines = calculateDianDeadlines(fp, taxYear, today, taxCalendars);
      const primary = deadlines[0];
      if (!primary) return;

      const days =
        typeof primary.daysRemainingRaw === 'number'
          ? primary.daysRemainingRaw
          : primary.daysRemaining;

      const isSilenced =
        Boolean(u.alertsSilenced) ||
        (u.alertsSilencedYears || []).includes(taxYear);

      if (days <= 30 || isSilenced) {
        const tierLabel =
          u.subscriptionTier === 'trial_7d' || u.subscriptionTier === 'trial_15d'
            ? 'Prueba Activa'
            : u.subscriptionTier === 'premium_annual'
              ? 'Premium Anual'
              : 'Premium Mensual';
        rows.push({
          user: u,
          dueDateFormatted: primary.formattedDate,
          daysRemaining: days,
          isSilenced,
          tierLabel,
        });
      }
    });

    return rows.sort((a, b) => a.daysRemaining - b.daysRemaining);
  }, [users, taxYear, taxCalendars]);

  const handleSavePublicCounter = async () => {
    setSavingCounter(true);
    try {
      await onSaveAppConfig({
        showPublicUserCounter: showPublicCounter,
        publicUserCounterBase: Math.max(0, Number(counterBase) || 0),
      });
      onFeedback('Configuración del contador público de usuarios guardada.');
    } catch (err) {
      onError(err instanceof Error ? err.message : 'No se pudo guardar el contador.');
    } finally {
      setSavingCounter(false);
    }
  };

  const togglePermission = (perm: string) => {
    setEmpPermissions((prev) =>
      prev.includes(perm) ? prev.filter((p) => p !== perm) : [...prev, perm]
    );
  };

  const handleAddEmployee = async (e: FormEvent) => {
    e.preventDefault();
    if (!empName.trim() || !empEmail.trim()) {
      onError('Ingresa el nombre completo y correo del empleado.');
      return;
    }
    setSavingEmployees(true);
    try {
      const nextEmployee: AdminEmployeeRecord = {
        id: `emp_${Date.now()}`,
        fullName: empName.trim(),
        email: empEmail.trim().toLowerCase(),
        roleTitle: empRole,
        permissions: empPermissions,
        active: true,
        notes: empNotes.trim(),
        createdAtIso: new Date().toISOString(),
      };
      const updated = [nextEmployee, ...employees];
      setEmployees(updated);
      await onSaveAppConfig({ adminEmployees: updated });
      setEmpName('');
      setEmpEmail('');
      setEmpNotes('');
      onFeedback(`Empleado ${nextEmployee.fullName} agregado al equipo TRIBUTCALEND.`);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'No se pudo guardar el empleado.');
    } finally {
      setSavingEmployees(false);
    }
  };

  const handleToggleEmployeeActive = async (id: string) => {
    const updated = employees.map((emp) =>
      emp.id === id ? { ...emp, active: !emp.active } : emp
    );
    setEmployees(updated);
    try {
      await onSaveAppConfig({ adminEmployees: updated });
      onFeedback('Estado del empleado actualizado.');
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Error actualizando estado.');
    }
  };

  const handleDeleteEmployee = async (id: string) => {
    const updated = employees.filter((emp) => emp.id !== id);
    setEmployees(updated);
    try {
      await onSaveAppConfig({ adminEmployees: updated });
      onFeedback('Empleado eliminado del módulo de delegación.');
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Error eliminando empleado.');
    }
  };

  const handleDelegateTaskEmail = async (e: FormEvent) => {
    e.preventDefault();
    const target = employees.find((emp) => emp.id === delegateTargetId);
    if (!target || !delegateTaskText.trim()) {
      onError('Selecciona un empleado y describe la tarea a delegar.');
      return;
    }
    setSendingDelegate(true);
    try {
      const res = await enviarCorreoAppsScript({
        to: target.email,
        subject: `[TRIBUTCALEND · Tarea Delegada] ${target.roleTitle}`,
        textBody: `Hola ${target.fullName},\n\nSe te ha asignado la siguiente tarea desde el panel administrativo de TRIBUTCALEND:\n\n${delegateTaskText.trim()}\n\nRol asignado: ${target.roleTitle}\nPermisos activos: ${target.permissions.join(', ')}\n\nGracias por tu gestión.`,
        eventType: 'admin_task_delegation',
      });
      if (res.ok) {
        onFeedback(`Tarea delegada y enviada por correo real a ${target.fullName} (${res.routedTo}).`);
        setDelegateTaskText('');
      } else {
        onError(res.detail || 'No se pudo enviar el correo de delegación.');
      }
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Error enviando tarea.');
    } finally {
      setSendingDelegate(false);
    }
  };

  const handleReactivateClientAlerts = async (u: UserProfile) => {
    setReactivatingUid(u.uid);
    try {
      await reactivateUserAlerts(u.uid, taxYear);
      await onRefreshUsers();
      onFeedback(`Alertas automáticas reactivadas para ${u.displayName || u.email}.`);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'No se pudieron reactivar las alertas.');
    } finally {
      setReactivatingUid(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* 1. ESTADÍSTICA DE EFICIENCIA + CONTADOR PÚBLICO */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-8 rounded-3xl border border-[#DDD6FE] bg-white p-6 space-y-5 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] pb-3">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#6D28D9]">
                Métricas de Cumplimiento Real · AG {taxYear}
              </p>
              <h2 className="text-base font-extrabold text-[#0F172A] flex items-center gap-2">
                <TrendingUp className="h-4 w-4 text-emerald-600" />
                <span>Estadística de Eficiencia de Declaraciones</span>
              </h2>
            </div>
            <span className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1 font-tabular text-xs font-extrabold text-emerald-800">
              {efficiencyStats.onTimeRatePct}% presentadas a tiempo
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-3.5">
              <p className="text-[10px] font-bold uppercase text-emerald-800">
                Meta A Tiempo
              </p>
              <p className="mt-1 font-tabular text-2xl font-extrabold text-emerald-900">
                {efficiencyStats.filedOnTime}
              </p>
              <p className="text-[11px] text-emerald-700">Antes del límite DIAN</p>
            </div>
            <div className="rounded-2xl border border-[#DDD6FE] bg-[#F5F3FF]/70 p-3.5">
              <p className="text-[10px] font-bold uppercase text-[#4C1D95]">
                Sin Sanción
              </p>
              <p className="mt-1 font-tabular text-2xl font-extrabold text-[#2E1065]">
                {efficiencyStats.filedNoPenalty}
              </p>
              <p className="text-[11px] text-[#4C1D95]">Cerradas sin multa</p>
            </div>
            <div className="rounded-2xl border border-red-200 bg-red-50/70 p-3.5">
              <p className="text-[10px] font-bold uppercase text-red-800">
                Con Sanción
              </p>
              <p className="mt-1 font-tabular text-2xl font-extrabold text-red-900">
                {efficiencyStats.filedWithPenalty}
              </p>
              <p className="text-[11px] text-red-700">Extemporáneas</p>
            </div>
            <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5">
              <p className="text-[10px] font-bold uppercase text-[#475569]">
                Pendientes AG {taxYear}
              </p>
              <p className="mt-1 font-tabular text-2xl font-extrabold text-[#0F172A]">
                {efficiencyStats.pendingCount}
              </p>
              <p className="text-[11px] text-[#64748B]">
                De {efficiencyStats.totalUsers} registrados
              </p>
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs font-bold text-[#334155]">
              <span>Avance global de declaraciones registradas (AG {taxYear})</span>
              <span className="font-tabular text-[#4C1D95]">
                {efficiencyStats.totalDeclared} / {efficiencyStats.totalUsers} ({efficiencyStats.globalCompletionPct}%)
              </span>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#E2E8F0]">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#4C1D95] via-[#6D28D9] to-[#10B981] transition-all"
                style={{ width: `${Math.min(100, efficiencyStats.globalCompletionPct)}%` }}
              />
            </div>
          </div>
        </div>

        {/* Contador Público de Usuarios Registrados */}
        <div className="lg:col-span-4 rounded-3xl border border-[#DDD6FE] bg-[#F5F3FF]/50 p-6 flex flex-col justify-between space-y-4">
          <div className="space-y-2">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#4C1D95] flex items-center gap-1.5">
              <Users className="h-3.5 w-3.5" />
              <span>Prueba Social en Portada</span>
            </p>
            <h3 className="text-base font-extrabold text-[#0F172A]">
              Contador Público de Usuarios Registrados
            </h3>
            <p className="text-xs text-[#334155] leading-relaxed">
              Activa o desactiva la insignia en la página principal que muestra cuántos colombianos protegen su declaración en TRIBUTCALEND.
            </p>
          </div>

          <div className="space-y-3">
            <label className="flex items-center justify-between gap-3 rounded-2xl border border-[#DDD6FE] bg-white px-4 py-3 cursor-pointer">
              <span className="text-xs font-bold text-[#0F172A]">
                Mostrar contador en Homepage
              </span>
              <input
                type="checkbox"
                checked={showPublicCounter}
                onChange={(e) => setShowPublicCounter(e.target.checked)}
                className="h-4 w-4 accent-[#4C1D95]"
              />
            </label>

            <div>
              <label className="block text-[11px] font-bold text-[#4C1D95] mb-1">
                Base adicional (opcional · usuarios reales actuales: {users.length})
              </label>
              <input
                type="number"
                min={0}
                value={counterBase}
                onChange={(e) => setCounterBase(Math.max(0, Number(e.target.value) || 0))}
                className="w-full rounded-xl border border-[#DDD6FE] bg-white px-3 py-2 font-tabular text-sm font-bold text-[#0F172A]"
              />
              <p className="mt-1 text-[11px] text-[#64748B]">
                Total visible en portada:{' '}
                <strong className="text-[#2E1065] font-tabular">
                  {(users.length + (Number(counterBase) || 0)).toLocaleString('es-CO')} usuarios
                </strong>
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={savingCounter}
            onClick={() => void handleSavePublicCounter()}
            className="tc-btn-3d w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-bold disabled:opacity-60"
          >
            {savingCounter ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Save className="h-4 w-4" />
            )}
            <span>Guardar Contador Público</span>
          </button>
        </div>
      </div>

      {/* 2. INFORME DE USUARIOS PREMIUM / PRUEBA PRÓXIMOS A VENCER (<=30 DÍAS O VENCIDOS) */}
      <div className="rounded-3xl border border-[#DDD6FE] bg-white p-6 space-y-4 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8F0] pb-4">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-red-700 flex items-center gap-1.5">
              <AlertTriangle className="h-3.5 w-3.5" />
              <span>Seguimiento Proactivo · Solo Premium y Prueba Activa</span>
            </p>
            <h2 className="text-base font-extrabold text-[#0F172A]">
              Informe de Usuarios Premium Próximos a Vencer (≤ 30 días o Vencidos)
            </h2>
            <p className="text-xs text-[#64748B]">
              Contacta en 1 clic por WhatsApp para acompañamiento o reactiva alertas si el cliente las pausó por error.
            </p>
          </div>
          <span className="rounded-xl border border-red-200 bg-red-50 px-3 py-1.5 font-tabular text-xs font-extrabold text-red-800">
            {upcomingPremiumUsers.length} cliente(s) en radar
          </span>
        </div>

        {upcomingPremiumUsers.length === 0 ? (
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-6 text-center text-xs text-emerald-900 font-semibold flex flex-col items-center gap-2">
            <CheckCircle2 className="h-6 w-6 text-emerald-600" />
            <span>
              Excelente: no hay usuarios Premium o en Prueba con vencimientos críticos (≤ 30 días) pendientes en este momento.
            </span>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] font-bold text-[#475569]">
                <tr>
                  <th className="px-4 py-3">Cliente</th>
                  <th className="px-4 py-3">Plan / Dígitos</th>
                  <th className="px-4 py-3">Fecha DIAN AG {taxYear}</th>
                  <th className="px-4 py-3">Urgencia</th>
                  <th className="px-4 py-3">Alertas</th>
                  <th className="px-4 py-3 text-right">Seguimiento</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {upcomingPremiumUsers.map((item) => {
                  const isOverdue = item.daysRemaining < 0;
                  const isToday = item.daysRemaining === 0;
                  const waMessage = `Hola ${item.user.displayName || 'contribuyente'}, te saludamos desde TRIBUTCALEND. Tu fecha límite DIAN para los dígitos ${item.user.lastNitDigits || '00'} es el ${item.dueDateFormatted} (${
                    isOverdue
                      ? `vencida hace ${Math.abs(item.daysRemaining)} día(s)`
                      : isToday
                        ? 'vence HOY'
                        : `faltan ${item.daysRemaining} día(s)`
                  }). ¿Necesitas ayuda para presentar tu Declaración de Renta sin sanciones?`;
                  const waHref = buildColombiaWaMeUrl(
                    item.user.whatsapp || item.user.phone || '',
                    waMessage
                  );

                  return (
                    <tr key={item.user.uid} className="hover:bg-[#F5F3FF]/30">
                      <td className="px-4 py-3">
                        <p className="font-bold text-[#0F172A]">
                          {item.user.displayName || 'Sin nombre'}
                        </p>
                        <p className="text-[11px] text-[#64748B]">{item.user.email}</p>
                      </td>
                      <td className="px-4 py-3 font-tabular">
                        <span className="inline-block rounded-md border border-[#DDD6FE] bg-[#F5F3FF] px-2 py-0.5 text-[10px] font-bold text-[#4C1D95]">
                          {item.tierLabel}
                        </span>
                        <p className="mt-0.5 text-[11px] font-bold text-[#0F172A]">
                          Dígitos: {item.user.lastNitDigits || '00'}
                        </p>
                      </td>
                      <td className="px-4 py-3 font-tabular font-semibold text-[#0F172A]">
                        {item.dueDateFormatted}
                      </td>
                      <td className="px-4 py-3 font-tabular">
                        <span
                          className={`inline-flex items-center rounded-lg px-2.5 py-1 text-[11px] font-extrabold border ${
                            isOverdue || isToday
                              ? 'border-red-300 bg-red-100 text-red-900'
                              : item.daysRemaining <= 7
                                ? 'border-orange-300 bg-orange-100 text-orange-900'
                                : 'border-amber-300 bg-amber-50 text-amber-900'
                          }`}
                        >
                          {isOverdue
                            ? `Vencida (+${Math.abs(item.daysRemaining)}d)`
                            : isToday
                              ? 'Vence HOY'
                              : `Faltan ${item.daysRemaining}d`}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-bold border ${
                            item.isSilenced
                              ? 'border-slate-300 bg-slate-100 text-slate-700'
                              : 'border-emerald-200 bg-emerald-50 text-emerald-800'
                          }`}
                        >
                          <BellRing className="h-3 w-3" />
                          <span>{item.isSilenced ? 'Silenciadas' : 'Activas'}</span>
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-2">
                          <a
                            href={waHref}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="tc-btn-3d inline-flex items-center gap-1 px-3 py-1.5 text-[11px] font-bold"
                          >
                            <MessageCircle className="h-3.5 w-3.5" />
                            <span>WhatsApp</span>
                          </a>
                          {item.isSilenced && (
                            <button
                              type="button"
                              disabled={reactivatingUid === item.user.uid}
                              onClick={() => void handleReactivateClientAlerts(item.user)}
                              className="tc-btn-3d-secondary inline-flex items-center gap-1 px-3 py-1.5 text-[11px] font-bold disabled:opacity-60"
                            >
                              {reactivatingUid === item.user.uid ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <RefreshCw className="h-3.5 w-3.5 text-[#4C1D95]" />
                              )}
                              <span>Reactivar Alertas</span>
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* 3. MÓDULO DE EMPLEADOS Y DELEGACIÓN DE TAREAS */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <form
          onSubmit={(e) => void handleAddEmployee(e)}
          className="lg:col-span-5 rounded-3xl border border-[#DDD6FE] bg-white p-6 space-y-4 shadow-xs"
        >
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#4C1D95]">
              Delegación Administrativa
            </p>
            <h2 className="text-base font-extrabold text-[#0F172A] flex items-center gap-2">
              <UserCheck className="h-4 w-4 text-[#6D28D9]" />
              <span>Crear Usuario Empleado</span>
            </h2>
            <p className="text-xs text-[#64748B]">
              Crea perfiles operativos dentro del equipo administrativo para delegar seguimiento, soporte y revisiones.
            </p>
          </div>

          <div className="space-y-3 text-xs">
            <div>
              <label className="block font-bold text-[#0F172A] mb-1">
                Nombre completo
              </label>
              <input
                type="text"
                required
                value={empName}
                onChange={(e) => setEmpName(e.target.value)}
                placeholder="Ej. Laura Gómez"
                className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-sm text-[#0F172A] focus:bg-white focus:border-[#6D28D9] focus:outline-none"
              />
            </div>

            <div>
              <label className="block font-bold text-[#0F172A] mb-1">
                Correo corporativo / de trabajo
              </label>
              <input
                type="email"
                required
                value={empEmail}
                onChange={(e) => setEmpEmail(e.target.value)}
                placeholder="equipo@tributcalend.com"
                className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-sm text-[#0F172A] focus:bg-white focus:border-[#6D28D9] focus:outline-none"
              />
            </div>

            <div>
              <label className="block font-bold text-[#0F172A] mb-1">
                Rol operativo
              </label>
              <select
                value={empRole}
                onChange={(e) => setEmpRole(e.target.value as AdminEmployeeRoleTitle)}
                className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-sm text-[#0F172A]"
              >
                {EMPLOYEE_ROLES.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <p className="font-bold text-[#0F172A] mb-1.5">Permisos delegados:</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                {EMPLOYEE_PERMISSION_OPTIONS.map((perm) => {
                  const checked = empPermissions.includes(perm);
                  return (
                    <label
                      key={perm}
                      className={`flex items-center gap-2 rounded-xl border px-2.5 py-2 cursor-pointer text-[11px] font-semibold ${
                        checked
                          ? 'border-[#6D28D9] bg-[#F5F3FF] text-[#2E1065]'
                          : 'border-[#E2E8F0] bg-white text-[#334155]'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => togglePermission(perm)}
                        className="accent-[#4C1D95]"
                      />
                      <span>{perm}</span>
                    </label>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="block font-bold text-[#0F172A] mb-1">
                Notas o responsabilidades asignadas
              </label>
              <textarea
                rows={2}
                value={empNotes}
                onChange={(e) => setEmpNotes(e.target.value)}
                placeholder="Ej. Seguimiento de clientes dígitos 00-49 y citas matutinas..."
                className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs text-[#0F172A] focus:bg-white focus:border-[#6D28D9] focus:outline-none"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={savingEmployees}
            className="tc-btn-3d w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-bold disabled:opacity-60"
          >
            {savingEmployees ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Plus className="h-4 w-4" />
            )}
            <span>Crear Empleado en el Equipo</span>
          </button>
        </form>

        <div className="lg:col-span-7 space-y-5">
          {/* Lista de Empleados */}
          <div className="rounded-3xl border border-[#DDD6FE] bg-white p-6 space-y-4 shadow-xs">
            <div className="flex items-center justify-between gap-2 border-b border-[#E2E8F0] pb-3">
              <h3 className="text-sm font-extrabold text-[#0F172A] flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-[#4C1D95]" />
                <span>Equipo Administrativo Activo ({employees.length})</span>
              </h3>
            </div>

            {employees.length === 0 ? (
              <p className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-5 text-center text-xs text-[#64748B]">
                Aún no has creado empleados administrativos. Crea tu primer colaborador para empezar a delegar tareas.
              </p>
            ) : (
              <div className="space-y-3">
                {employees.map((emp) => (
                  <div
                    key={emp.id}
                    className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC]/60 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-extrabold text-[#0F172A]">
                          {emp.fullName}
                        </p>
                        <span className="rounded-md border border-[#DDD6FE] bg-[#F5F3FF] px-2 py-0.5 text-[10px] font-bold text-[#4C1D95]">
                          {emp.roleTitle}
                        </span>
                        <span
                          className={`rounded-md px-2 py-0.5 text-[10px] font-bold ${
                            emp.active
                              ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                              : 'bg-slate-100 text-slate-600 border border-slate-200'
                          }`}
                        >
                          {emp.active ? 'Activo' : 'Inactivo'}
                        </span>
                      </div>
                      <p className="text-xs text-[#64748B]">{emp.email}</p>
                      <div className="flex flex-wrap gap-1 pt-0.5">
                        {emp.permissions.map((p) => (
                          <span
                            key={p}
                            className="rounded bg-white border border-[#E2E8F0] px-2 py-0.5 text-[10px] font-semibold text-[#334155]"
                          >
                            {p}
                          </span>
                        ))}
                      </div>
                      {emp.notes && (
                        <p className="text-[11px] text-[#475569] italic">{emp.notes}</p>
                      )}
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => void handleToggleEmployeeActive(emp.id)}
                        className="tc-btn-3d-secondary px-3 py-1.5 text-[11px] font-bold"
                      >
                        {emp.active ? 'Pausar' : 'Activar'}
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeleteEmployee(emp.id)}
                        aria-label={`Eliminar ${emp.fullName}`}
                        className="rounded-xl border border-red-200 bg-red-50 p-2 text-red-700 hover:bg-red-100"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Delegación directa de tarea por correo real */}
          <form
            onSubmit={(e) => void handleDelegateTaskEmail(e)}
            className="rounded-3xl border border-[#DDD6FE] bg-[#F5F3FF]/50 p-5 space-y-3"
          >
            <h3 className="text-sm font-extrabold text-[#2E1065] flex items-center gap-2">
              <Mail className="h-4 w-4 text-[#4C1D95]" />
              <span>Delegar Tarea Inmediata por Correo Real</span>
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <select
                value={delegateTargetId}
                onChange={(e) => setDelegateTargetId(e.target.value)}
                className="rounded-xl border border-[#DDD6FE] bg-white px-3 py-2 text-xs font-semibold text-[#0F172A]"
              >
                <option value="">Selecciona empleado...</option>
                {employees
                  .filter((e) => e.active)
                  .map((emp) => (
                    <option key={emp.id} value={emp.id}>
                      {emp.fullName} ({emp.roleTitle})
                    </option>
                  ))}
              </select>
              <input
                type="text"
                value={delegateTaskText}
                onChange={(e) => setDelegateTaskText(e.target.value)}
                placeholder="Ej. Contactar a clientes Premium con vencimiento esta semana..."
                className="sm:col-span-2 rounded-xl border border-[#DDD6FE] bg-white px-3 py-2 text-xs text-[#0F172A]"
              />
            </div>
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={sendingDelegate || !delegateTargetId || !delegateTaskText.trim()}
                className="tc-btn-3d inline-flex items-center gap-2 px-4 py-2 text-xs font-bold disabled:opacity-50"
              >
                {sendingDelegate ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Mail className="h-3.5 w-3.5" />
                )}
                <span>Enviar Tarea Delegada</span>
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
