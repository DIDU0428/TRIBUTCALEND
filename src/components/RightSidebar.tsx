import { useEffect } from 'react';
import {
  Award,
  BookOpen,
  Sparkles,
  GraduationCap,
  Bot,
  CalendarDays,
  ClipboardCheck,
  CreditCard,
  Crown,
  ExternalLink,
  FileSpreadsheet,
  Home,
  LifeBuoy,
  LogOut,
  Menu,
  Newspaper,
  PhoneCall,
  Wrench,
  X,
  type LucideIcon,
} from 'lucide-react';
import {
  formatDateShortEs,
  getSubscriptionRemainingDays,
} from '../utils/taxEngine';
import { PwaInstallButton } from './PwaInstallButton';
import type {
  MenuSectionId,
  SimulationViewMode,
  SubscriptionState,
} from '../types';

interface NavItem {
  id: MenuSectionId;
  label: string;
  icon: LucideIcon;
  aliases?: MenuSectionId[];
}

const BASE_NAV_ITEMS: NavItem[] = [
  { id: 'inicio', label: 'Inicio', icon: Home },
  {
    id: 'calendario',
    label: 'Vencimientos',
    icon: CalendarDays,
    aliases: ['vencimientos'],
  },
  {
    id: 'declaraciones',
    label: 'Mis Declaraciones',
    icon: FileSpreadsheet,
  },
  {
    id: 'documentos',
    label: 'Checklist Documentos',
    icon: ClipboardCheck,
  },
  {
    id: 'inteligencia',
    label: 'Herramientas',
    icon: Wrench,
    aliases: ['debo-declarar'],
  },
  { id: 'asistente-ia', label: 'DIDU IA', icon: Bot },
  { id: 'noticias', label: 'Noticias', icon: Newspaper },
  { id: 'conocimiento', label: 'Conocimiento', icon: BookOpen },
      { id: 'planeador', label: 'Planeador Fiscal', icon: Sparkles },
      { id: 'entrenamiento', label: 'Entrenamiento', icon: GraduationCap },
  { id: 'suscripcion', label: 'Planes', icon: CreditCard },
  { id: 'ayuda', label: 'Ayuda', icon: LifeBuoy },
  { id: 'quienes-somos', label: 'Nosotros', icon: Award },
];

interface RightSidebarProps {
  activeSection: MenuSectionId;
  onSelectSection: (section: MenuSectionId) => void;
  subscription: SubscriptionState;
  isAdmin: boolean;
  isSuperAdmin?: boolean;
  simulateClientView?: boolean;
  simulationMode?: SimulationViewMode;
  wompiMonthlyUrl?: string;
  disabledModules?: string[];
  profileCompletionPct?: number;
  onLogout: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

function SidebarContent({
  activeSection,
  onSelectSection,
  subscription,
  isAdmin,
  isSuperAdmin = false,
  simulateClientView = false,
  simulationMode,
  wompiMonthlyUrl = 'https://checkout.wompi.co/l/7owNkD',
  disabledModules = [],
  onLogout,
  onCloseMobile,
  isDrawer = false,
}: Omit<RightSidebarProps, 'mobileOpen'> & { isDrawer?: boolean }) {
  const isTrial =
    subscription.tier === 'trial_7d' || subscription.tier === 'trial_15d';
  const trialDaysLeft = isTrial
    ? getSubscriptionRemainingDays(subscription.expiresAt)
    : 0;
  const hasPaidPremium = subscription.isPremium;
  const hasAnyActiveTier = hasPaidPremium || (isTrial && trialDaysLeft > 0);

  const planTitle =
    subscription.tier === 'premium_annual'
      ? 'Premium Anual'
      : subscription.tier === 'premium_monthly'
        ? 'Premium Mensual'
        : isTrial
          ? `Prueba 7D (${trialDaysLeft}d)`
          : 'Plan Gratuito';

  const navItems: NavItem[] = isAdmin
    ? BASE_NAV_ITEMS
    : BASE_NAV_ITEMS.filter((item) => !disabledModules.includes(item.id));

  const isSimulatingClient = simulationMode
    ? simulationMode !== 'admin'
    : simulateClientView;
  const showSuperAdminButton = isSuperAdmin && !isSimulatingClient;

  return (
    <div className="flex min-h-full flex-col justify-between p-4 bg-white">
      <div>
        {isDrawer && (
          <div className="flex items-center justify-between pb-3 mb-3 border-b border-[#E2E8F0]">
            <span className="text-sm font-bold text-[#0F172A]">
              Navegación
            </span>
            <button
              type="button"
              onClick={onCloseMobile}
              aria-label="Cerrar menú"
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#64748B] hover:bg-[#F8FAFC] hover:text-[#0F172A]"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        )}

        {showSuperAdminButton && (
          <div className="mb-3 pb-3 border-b border-[#DDD6FE]">
            <button
              type="button"
              onClick={() => {
                onSelectSection('admin');
                onCloseMobile();
              }}
              className={`w-full min-h-[44px] flex items-center justify-between gap-2 rounded-2xl px-3.5 py-2.5 text-left transition-all ${
                activeSection === 'admin'
                  ? 'tc-btn-3d text-white'
                  : 'border border-[#DDD6FE] bg-[#F5F3FF] text-[#2E1065] hover:border-[#6D28D9]'
              }`}
            >
              <span className="flex items-center gap-2 min-w-0">
                <Crown
                  className={`h-4 w-4 shrink-0 ${
                    activeSection === 'admin' ? 'text-white' : 'text-[#6D28D9]'
                  }`}
                />
                <span className="text-xs font-bold truncate">
                  Super Panel Admin
                </span>
              </span>
            </button>
          </div>
        )}

        <nav aria-label="Menú principal" className="space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive =
              activeSection === item.id ||
              Boolean(item.aliases?.includes(activeSection));

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onSelectSection(item.id);
                  onCloseMobile();
                }}
                className={`w-full min-h-[40px] flex items-center justify-between gap-2.5 rounded-xl px-3.5 py-2 text-xs sm:text-[13px] font-semibold transition-all whitespace-nowrap ${
                  isActive
                    ? 'bg-gradient-to-r from-[#2E1065] via-[#4C1D95] to-[#6D28D9] text-white shadow-[0_8px_20px_-8px_rgba(76,29,149,0.55)]'
                    : 'text-[#334155] hover:bg-[#F5F3FF] hover:text-[#4C1D95]'
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <Icon
                    className={`h-4 w-4 shrink-0 ${
                      isActive ? 'text-white' : 'text-[#6D28D9]'
                    }`}
                  />
                  <span className="truncate">{item.label}</span>
                </span>
                {item.id === 'asistente-ia' && (
                  <span
                    className={`text-[10px] font-bold px-1.5 py-0.5 rounded-md shrink-0 ${
                      isActive
                        ? 'bg-white/20 text-white'
                        : 'bg-[#F5F3FF] text-[#4C1D95] border border-[#DDD6FE]'
                    }`}
                  >
                    24/7
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="mt-4 pt-3 border-t border-[#E2E8F0]">
          <button
            type="button"
            onClick={() => {
              onSelectSection('contacto');
              onCloseMobile();
            }}
            className={`w-full min-h-[48px] flex items-center justify-between gap-2 rounded-2xl px-3.5 py-3 text-left transition-all ${
              activeSection === 'contacto'
                ? 'tc-btn-3d text-white'
                : 'tc-glass-card border border-[#DDD6FE] text-[#2E1065] hover:border-[#6D28D9]'
            }`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div
                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${
                  activeSection === 'contacto'
                    ? 'bg-white/20 text-white'
                    : 'bg-gradient-to-br from-[#4C1D95] to-[#6D28D9] text-white'
                }`}
              >
                <PhoneCall className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold leading-tight truncate">
                  Cita Única con Contador
                </p>
                <p
                  className={`text-[10px] truncate font-tabular ${
                    activeSection === 'contacto'
                      ? 'text-white/85'
                      : 'text-[#6D28D9]'
                  }`}
                >
                  Asesoría 1 a 1 · $75.000 COP
                </p>
              </div>
            </div>
          </button>
        </div>
      </div>

      <div className="mt-5 space-y-3 pt-4 border-t border-[#E2E8F0]">
        <div className="tc-glass-card rounded-2xl p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[#64748B]">
              Plan activo
            </span>
            <Sparkles className="h-4 w-4 text-[#6D28D9]" />
          </div>
          <p className="mt-1 text-sm font-bold text-[#0F172A]">{planTitle}</p>
          <p className="mt-0.5 text-[11px] text-[#64748B] font-tabular">
            {hasPaidPremium
              ? subscription.expiresAt
                ? `Vence: ${formatDateShortEs(subscription.expiresAt)}`
                : 'DIDU IA 24/7 + 5 Herramientas activas'
              : hasAnyActiveTier
                ? `100% Premium activo · Vence ${subscription.expiresAt ? formatDateShortEs(subscription.expiresAt) : 'pronto'}`
                : 'Más Popular: $5.000 COP/mes'}
          </p>
          {hasPaidPremium ? (
            <button
              type="button"
              onClick={() => {
                onSelectSection('suscripcion');
                onCloseMobile();
              }}
              className="tc-btn-3d mt-3 w-full min-h-[38px] px-3 py-2 text-xs whitespace-nowrap"
            >
              Ver suscripción
            </button>
          ) : (
            <div className="mt-3 space-y-1.5">
              <button
                type="button"
                onClick={() => {
                  onSelectSection('suscripcion');
                  onCloseMobile();
                }}
                className="tc-btn-3d w-full min-h-[38px] inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs whitespace-nowrap"
              >
                <span>{isTrial ? 'Pasar a Premium' : 'Activar Premium'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onSelectSection('suscripcion');
                  onCloseMobile();
                }}
                className="w-full py-1 text-center text-[11px] font-semibold text-[#4C1D95] hover:underline"
              >
                Ver planes Mensual y Anual
              </button>
            </div>
          )}
        </div>

        <PwaInstallButton compact className="w-full" />

        <button
          type="button"
          onClick={onLogout}
          className="tc-btn-3d-secondary w-full min-h-[42px] flex items-center justify-center gap-2 px-3.5 py-2 text-xs whitespace-nowrap"
        >
          <LogOut className="h-4 w-4 shrink-0 text-[#4C1D95]" />
          <span>Cerrar sesión</span>
        </button>
      </div>
    </div>
  );
}

export function RightSidebar({
  activeSection,
  onSelectSection,
  subscription,
  isAdmin,
  isSuperAdmin = false,
  simulateClientView = false,
  simulationMode,
  wompiMonthlyUrl,
  disabledModules = [],
  profileCompletionPct,
  onLogout,
  mobileOpen,
  onCloseMobile,
}: RightSidebarProps) {
  useEffect(() => {
    if (!mobileOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseMobile();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [mobileOpen, onCloseMobile]);

  return (
    <>
      <aside className="hidden lg:block w-[272px] shrink-0 border-r border-[#E2E8F0] bg-white">
        <div className="sticky top-16 min-h-[calc(100dvh-4rem)] flex flex-col">
          <SidebarContent
            activeSection={activeSection}
            onSelectSection={onSelectSection}
            subscription={subscription}
            isAdmin={isAdmin}
            isSuperAdmin={isSuperAdmin}
            simulateClientView={simulateClientView}
            simulationMode={simulationMode}
            wompiMonthlyUrl={wompiMonthlyUrl}
            disabledModules={disabledModules}
            profileCompletionPct={profileCompletionPct}
            onLogout={onLogout}
            onCloseMobile={onCloseMobile}
          />
        </div>
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex justify-end">
          <div
            className="fixed inset-0 bg-[#0F172A]/30 backdrop-blur-xs"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-[290px] max-w-[88vw] h-full bg-white shadow-2xl overflow-y-auto">
            <SidebarContent
              activeSection={activeSection}
              onSelectSection={onSelectSection}
              subscription={subscription}
              isAdmin={isAdmin}
              isSuperAdmin={isSuperAdmin}
              simulateClientView={simulateClientView}
              simulationMode={simulationMode}
              wompiMonthlyUrl={wompiMonthlyUrl}
              disabledModules={disabledModules}
              profileCompletionPct={profileCompletionPct}
              onLogout={onLogout}
              onCloseMobile={onCloseMobile}
              isDrawer
            />
          </aside>
        </div>
      )}
    </>
  );
}

interface MobileBottomNavProps {
  activeSection: MenuSectionId;
  onSelectSection: (section: MenuSectionId) => void;
  onOpenDrawer: () => void;
}

export function MobileBottomNav({
  activeSection,
  onSelectSection,
  onOpenDrawer,
}: MobileBottomNavProps) {
  const quickItems: { id: MenuSectionId; label: string; icon: LucideIcon }[] = [
    { id: 'inicio', label: 'Inicio', icon: Home },
    { id: 'calendario', label: 'Vencimientos', icon: CalendarDays },
    { id: 'asistente-ia', label: 'DIDU IA', icon: Bot },
    { id: 'inteligencia', label: 'Apps', icon: Wrench },
  ];

  return (
    <nav
      aria-label="Navegación móvil rápida"
      className="lg:hidden fixed bottom-0 inset-x-0 z-40 h-14 bg-white/95 backdrop-blur-md border-t border-[#E2E8F0] px-2 grid grid-cols-5 items-center shadow-[0_-6px_20px_-10px_rgba(15,23,42,0.12)]"
    >
      {quickItems.map((item) => {
        const Icon = item.icon;
        const active =
          activeSection === item.id ||
          (item.id === 'calendario' && activeSection === 'vencimientos') ||
          (item.id === 'inteligencia' && activeSection === 'debo-declarar');
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => onSelectSection(item.id)}
            className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 rounded-xl text-[10px] font-semibold transition-colors ${
              active
                ? 'text-[#4C1D95] bg-[#F5F3FF]'
                : 'text-[#64748B] hover:text-[#0F172A]'
            }`}
          >
            <Icon className={`h-4 w-4 ${active ? 'text-[#4C1D95]' : ''}`} />
            <span className="truncate max-w-[64px]">{item.label}</span>
          </button>
        );
      })}
      <button
        type="button"
        onClick={onOpenDrawer}
        aria-label="Abrir menú completo"
        className="min-h-[44px] flex flex-col items-center justify-center gap-0.5 rounded-xl text-[10px] font-semibold text-[#64748B] hover:text-[#0F172A]"
      >
        <Menu className="h-4 w-4" />
        <span>Más</span>
      </button>
    </nav>
  );
}
