import { useEffect, useRef, useState } from 'react';
import {
  Bell,
  CalendarClock,
  CheckCheck,
  ChevronDown,
  Clock,
  Eye,
  EyeOff,
  LogOut,
  Menu,
  Search,
  Settings,
  X,
} from 'lucide-react';
import { getSubscriptionRemainingDays } from '../utils/taxEngine';
import type {
  MenuSectionId,
  NotificationItem,
  SimulationViewMode,
  SubscriptionState,
  UserProfile,
} from '../types';
import { Logo } from './Logo';

interface TopbarProps {
  userProfile: UserProfile;
  subscription: SubscriptionState;
  sessionStartedAt: Date;
  isAdmin?: boolean;
  isSuperAdmin?: boolean;
  simulationMode?: SimulationViewMode;
  onChangeSimulationMode?: (mode: SimulationViewMode) => void;
  profileCompletionPct?: number;
  logoUrl?: string;
  searchQuery: string;
  onSearchChange: (value: string) => void;
  notifications: NotificationItem[];
  onMarkNotificationRead: (id: string) => void;
  onToggleNotificationRead?: (id: string) => void;
  onMarkAllNotificationsRead: () => void;
  onTriggerTestNotification?: () => void;
  onNavigate: (section: MenuSectionId) => void;
  onLogout: () => void;
  onToggleMobileMenu: () => void;
}

function formatSessionStartEs(date: Date): string {
  const datePart = date.toLocaleDateString('es-CO', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
  const timePart = date.toLocaleTimeString('es-CO', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
  return `${datePart} · ${timePart}`;
}

export function Topbar({
  userProfile,
  subscription,
  sessionStartedAt,
  isAdmin = false,
  isSuperAdmin = false,
  simulationMode = 'admin',
  onChangeSimulationMode,
  profileCompletionPct = 100,
  logoUrl,
  searchQuery,
  onSearchChange,
  notifications,
  onMarkNotificationRead,
  onToggleNotificationRead,
  onMarkAllNotificationsRead,
  onTriggerTestNotification,
  onNavigate,
  onLogout,
  onToggleMobileMenu,
}: TopbarProps) {
  const [showNotifications, setShowNotifications] = useState(false);
  const [showNotifHistoryModal, setShowNotifHistoryModal] = useState(false);
  const [notifFilter, setNotifFilter] = useState<'all' | 'unread' | 'read'>('all');
  const [showProfileMenu, setShowProfileMenu] = useState(false);
  const [showMobileSearch, setShowMobileSearch] = useState(false);
  const notifRef = useRef<HTMLDivElement>(null);
  const profileRef = useRef<HTMLDivElement>(null);

  const unreadCount = notifications.filter((n) => !n.read).length;
  const readCount = notifications.length - unreadCount;

  useEffect(() => {
    function handleOutsideClick(event: MouseEvent) {
      if (notifRef.current && !notifRef.current.contains(event.target as Node)) {
        setShowNotifications(false);
      }
      if (profileRef.current && !profileRef.current.contains(event.target as Node)) {
        setShowProfileMenu(false);
      }
    }
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  const initials =
    userProfile.displayName
      .split(' ')
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase())
      .join('') || 'TC';

  const isTrial =
    subscription.tier === 'trial_7d' || subscription.tier === 'trial_15d';
  const trialDaysLeft = isTrial
    ? getSubscriptionRemainingDays(subscription.expiresAt)
    : 0;

  const planLabel = isSuperAdmin
    ? simulationMode === 'admin'
      ? 'Super Admin'
      : 'Cliente Premium'
    : subscription.tier === 'premium_annual'
      ? 'Premium Anual'
      : subscription.tier === 'premium_monthly'
        ? 'Premium Mensual'
        : isTrial
          ? `Prueba 7D (${trialDaysLeft}d)`
          : 'Plan Gratuito';

  const filteredModalNotifications = notifications.filter((n) => {
    if (notifFilter === 'unread') return !n.read;
    if (notifFilter === 'read') return n.read;
    return true;
  });

  return (
    <>
      <header className="fixed top-0 inset-x-0 z-40 h-16 bg-white/95 backdrop-blur-md border-b border-[#E2E8F0] px-3 sm:px-6 flex items-center justify-between gap-2 sm:gap-4 max-w-full overflow-x-clip">
        {/* Zona 1: Marca */}
        <div className="flex items-center gap-2 shrink-0 min-w-0">
          <button
            type="button"
            onClick={() => onNavigate('inicio')}
            className="min-h-[44px] flex items-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4C1D95] rounded-xl whitespace-nowrap shrink-0"
            aria-label="Ir al inicio de TRIBUTCALEND"
          >
            <Logo logoUrl={logoUrl} />
          </button>
        </div>

        {/* Zona 2: Búsqueda y Sesión */}
        <div className="hidden md:flex flex-1 max-w-2xl mx-auto items-center gap-2.5 min-w-0">
          <div
            className="hidden xl:flex items-center gap-1.5 rounded-xl border border-[#DDD6FE] bg-[#F5F3FF]/70 px-3 py-1.5 shrink-0"
            title="Fecha y hora de inicio de tu sesión actual"
          >
            <Clock className="h-3.5 w-3.5 text-[#4C1D95] shrink-0" />
            <span className="text-[11px] font-semibold text-[#4C1D95] whitespace-nowrap">
              Sesión:
            </span>
            <span className="font-tabular text-[11px] font-bold text-[#0F172A] whitespace-nowrap">
              {formatSessionStartEs(sessionStartedAt)}
            </span>
          </div>

          <div className="relative flex-1 min-w-0">
            <Search className="h-4 w-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Buscar vencimientos, alertas o herramientas..."
              aria-label="Buscar vencimientos"
              className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] pl-10 pr-9 py-2 text-sm text-[#0F172A] placeholder:text-[#64748B] focus:bg-white focus:border-[#6D28D9] focus:outline-none focus:ring-2 focus:ring-[#6D28D9]/15 transition-colors"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => onSearchChange('')}
                aria-label="Limpiar búsqueda"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-[#64748B] hover:text-[#0F172A]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Zona 3: Controles de sesión, notificaciones y perfil */}
        <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
          {isSuperAdmin && (
            <div className="flex items-center gap-0.5 rounded-xl border border-[#DDD6FE] bg-[#F8FAFC] p-0.5 shadow-xs">
              <button
                type="button"
                onClick={() => {
                  onChangeSimulationMode?.('premium');
                  onNavigate('inicio');
                }}
                className={`rounded-lg px-2 sm:px-2.5 py-1.5 text-[10px] sm:text-[11px] font-bold transition-colors whitespace-nowrap shrink-0 ${
                  simulationMode !== 'admin'
                    ? 'bg-[#6D28D9] text-white shadow-xs'
                    : 'text-[#334155] hover:text-[#0F172A]'
                }`}
              >
                <span className="hidden sm:inline">Vista Cliente</span>
                <span className="sm:hidden">Pro</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onChangeSimulationMode?.('admin');
                  onNavigate('admin');
                }}
                className={`rounded-lg px-2 sm:px-2.5 py-1.5 text-[10px] sm:text-[11px] font-bold transition-colors whitespace-nowrap shrink-0 ${
                  simulationMode === 'admin'
                    ? 'bg-[#2E1065] text-white shadow-xs'
                    : 'text-[#334155] hover:text-[#0F172A]'
                }`}
              >
                <span className="hidden sm:inline">Modo Admin</span>
                <span className="sm:hidden">Admin</span>
              </button>
            </div>
          )}

          {isTrial && !isSuperAdmin && trialDaysLeft > 0 && (
            <button
              type="button"
              onClick={() => onNavigate('suscripcion')}
              className="hidden sm:inline-flex items-center gap-1.5 rounded-xl border border-[#DDD6FE] bg-[#F5F3FF] px-3 py-1.5 text-xs font-bold text-[#4C1D95] hover:bg-[#DDD6FE]/40 transition-colors whitespace-nowrap shrink-0"
            >
              <span className="font-tabular">
                Prueba 7D · {trialDaysLeft}d
              </span>
            </button>
          )}

          {profileCompletionPct < 100 && !isAdmin && (
            <button
              type="button"
              onClick={() => onNavigate('configuracion')}
              className="hidden sm:inline-flex items-center gap-1.5 rounded-xl border border-[#8B5CF6]/40 bg-[#F5F3FF] px-3 py-1.5 text-xs font-bold text-[#4C1D95] hover:bg-[#DDD6FE]/50 transition-colors whitespace-nowrap shrink-0"
            >
              <span className="font-tabular">Perfil {profileCompletionPct}%</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              setShowMobileSearch((prev) => !prev);
              setShowNotifications(false);
              setShowProfileMenu(false);
            }}
            aria-label="Buscar en plataforma"
            className="md:hidden flex h-10 w-10 items-center justify-center rounded-xl border border-[#E2E8F0] bg-white text-[#0F172A] hover:bg-[#F8FAFC] transition-colors shrink-0"
          >
            <Search className="h-4 w-4" />
          </button>

          <div className="relative" ref={notifRef}>
            <button
              type="button"
              onClick={() => {
                setShowNotifications((prev) => !prev);
                setShowProfileMenu(false);
                setShowMobileSearch(false);
              }}
              aria-label={`Notificaciones (${unreadCount} sin leer)`}
              className="relative flex h-10 w-10 items-center justify-center rounded-xl border border-[#E2E8F0] bg-white text-[#0F172A] hover:border-[#DDD6FE] hover:bg-[#F5F3FF]/60 transition-colors shrink-0"
            >
              <Bell className="h-4 w-4 text-[#4C1D95]" />
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-[#4C1D95] px-1 text-[11px] font-bold text-white tabular-nums">
                  {unreadCount}
                </span>
              )}
            </button>

            {showNotifications && (
              <div className="fixed sm:absolute right-3 sm:right-0 top-16 sm:top-auto sm:mt-2 w-[calc(100vw-1.5rem)] max-w-sm sm:w-96 rounded-2xl border border-[#DDD6FE] bg-white p-4 shadow-xl z-50">
                <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#E2E8F0]">
                  <div>
                    <span className="text-sm font-bold text-[#0F172A]">
                      Notificaciones en vivo
                    </span>
                    <p className="text-[11px] text-[#64748B] font-tabular">
                      {unreadCount} sin leer · {readCount} leídas
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    {onTriggerTestNotification && (
                      <button
                        type="button"
                        onClick={onTriggerTestNotification}
                        className="rounded-lg border border-[#DDD6FE] bg-[#F5F3FF] px-2.5 py-1 text-[10px] font-bold text-[#4C1D95] hover:bg-[#DDD6FE]/40 whitespace-nowrap"
                      >
                        Probar alerta
                      </button>
                    )}
                    {unreadCount > 0 && (
                      <button
                        type="button"
                        onClick={onMarkAllNotificationsRead}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[#4C1D95] hover:text-[#6D28D9] whitespace-nowrap"
                      >
                        <CheckCheck className="h-3.5 w-3.5" />
                        Leídas
                      </button>
                    )}
                  </div>
                </div>
                <div className="mt-3 space-y-2 max-h-72 overflow-y-auto">
                  {notifications.length === 0 ? (
                    <p className="py-6 text-center text-xs text-[#64748B]">
                      No tienes notificaciones registradas aún.
                    </p>
                  ) : (
                    notifications.slice(0, 6).map((item) => (
                      <div
                        key={item.id}
                        className={`rounded-xl p-3 transition-colors border ${
                          item.read
                            ? 'border-[#E2E8F0] bg-white hover:bg-[#F8FAFC]'
                            : 'border-[#DDD6FE] bg-[#F5F3FF]/75 hover:bg-[#F5F3FF]'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              onMarkNotificationRead(item.id);
                              onNavigate(item.targetSection);
                              setShowNotifications(false);
                            }}
                            className="text-left flex-1 min-w-0"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-semibold text-[#0F172A] truncate">
                                {item.title}
                              </span>
                              <span className="text-[10px] text-[#64748B] shrink-0">
                                {item.timeLabel}
                              </span>
                            </div>
                            <p className="mt-1 text-xs text-[#334155] leading-relaxed line-clamp-2">
                              {item.description}
                            </p>
                          </button>
                          {onToggleNotificationRead && (
                            <button
                              type="button"
                              onClick={() => onToggleNotificationRead(item.id)}
                              title={item.read ? 'Marcar como no leída' : 'Marcar como leída'}
                              aria-label={item.read ? 'Marcar como no leída' : 'Marcar como leída'}
                              className="shrink-0 rounded-lg p-1.5 text-[#64748B] hover:bg-white hover:text-[#4C1D95]"
                            >
                              {item.read ? (
                                <EyeOff className="h-3.5 w-3.5" />
                              ) : (
                                <Eye className="h-3.5 w-3.5 text-[#4C1D95]" />
                              )}
                            </button>
                          )}
                        </div>
                      </div>
                    ))
                  )}
                </div>

                <div className="mt-3 pt-2.5 border-t border-[#E2E8F0]">
                  <button
                    type="button"
                    onClick={() => {
                      setShowNotifications(false);
                      setShowNotifHistoryModal(true);
                    }}
                    className="w-full min-h-[38px] rounded-xl bg-[#F5F3FF] px-3 py-2 text-xs font-bold text-[#4C1D95] hover:bg-[#4C1D95] hover:text-white transition-colors"
                  >
                    Abrir Centro de Notificaciones ({notifications.length})
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="relative" ref={profileRef}>
            <button
              type="button"
              onClick={() => {
                setShowProfileMenu((prev) => !prev);
                setShowNotifications(false);
                setShowMobileSearch(false);
              }}
              aria-label="Menú de usuario y cerrar sesión"
              className="flex h-10 min-w-[40px] items-center justify-center gap-2 rounded-full md:rounded-xl border border-[#DDD6FE] bg-white px-1 md:px-2.5 py-1 hover:border-[#6D28D9] hover:bg-[#F8FAFC] transition-colors shrink-0 whitespace-nowrap shadow-sm"
            >
              <div className="flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br from-[#2E1065] to-[#6D28D9] text-[12px] font-bold tracking-tight text-white shrink-0 leading-none select-none">
                {initials}
              </div>
              <div className="hidden md:block text-left max-w-[140px]">
                <p className="text-xs font-semibold text-[#0F172A] truncate">
                  {userProfile.displayName}
                </p>
                <p className="text-[11px] text-[#64748B] truncate">
                  {planLabel}
                </p>
              </div>
              <ChevronDown className="h-3.5 w-3.5 text-[#64748B] hidden sm:block" />
            </button>

            {showProfileMenu && (
              <div className="fixed sm:absolute right-3 sm:right-0 top-16 sm:top-auto sm:mt-2 w-[calc(100vw-1.5rem)] max-w-xs sm:w-64 rounded-2xl border border-[#DDD6FE] bg-white p-3 shadow-xl z-50">
                <div className="px-2 py-2 border-b border-[#E2E8F0]">
                  <p className="text-sm font-semibold text-[#0F172A] truncate">
                    {userProfile.displayName}
                  </p>
                  <p className="text-xs text-[#64748B] truncate">
                    {userProfile.email}
                  </p>
                  <p className="mt-1 font-tabular text-[10px] font-semibold text-[#4C1D95]">
                    Sesión: {formatSessionStartEs(sessionStartedAt)}
                  </p>
                </div>
                <div className="mt-2 space-y-1">
                  <button
                    type="button"
                    onClick={() => {
                      onNavigate('configuracion');
                      setShowProfileMenu(false);
                    }}
                    className="w-full min-h-[42px] flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-[#0F172A] hover:bg-[#F5F3FF] transition-colors"
                  >
                    <Settings className="h-4 w-4 text-[#4C1D95]" />
                    <span>Configuración y Perfil Fiscal</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowProfileMenu(false);
                      onLogout();
                    }}
                    className="w-full min-h-[42px] flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold text-[#2E1065] hover:bg-[#F5F3FF] transition-colors"
                  >
                    <LogOut className="h-4 w-4 text-[#6D28D9]" />
                    <span>Cerrar sesión</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={onToggleMobileMenu}
            aria-label="Abrir menú de navegación"
            className="lg:hidden flex h-10 w-10 items-center justify-center rounded-xl border border-[#DDD6FE] bg-[#F5F3FF] text-[#4C1D95] hover:bg-[#4C1D95] hover:text-white transition-colors shrink-0"
          >
            <Menu className="h-5 w-5" />
          </button>
        </div>

        {showMobileSearch && (
          <div className="md:hidden fixed top-16 inset-x-0 z-40 bg-white border-b border-[#E2E8F0] p-3 shadow-md">
            <div className="relative flex items-center gap-2">
              <Search className="h-4 w-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                autoFocus
                value={searchQuery}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder="Buscar vencimientos, obligaciones o herramientas..."
                aria-label="Buscar vencimientos móvil"
                className="w-full min-h-[44px] rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] pl-10 pr-10 py-2 text-sm text-[#0F172A] focus:bg-white focus:border-[#4C1D95] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowMobileSearch(false)}
                aria-label="Cerrar búsqueda"
                className="flex h-11 w-11 items-center justify-center rounded-xl border border-[#E2E8F0] bg-white text-[#64748B] shrink-0"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}
      </header>

      {showNotifHistoryModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Centro de Notificaciones"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/45 backdrop-blur-xs p-4"
        >
          <div className="w-full max-w-2xl rounded-3xl border border-[#DDD6FE] bg-white shadow-2xl overflow-hidden animate-tc-step-enter">
            <div className="flex items-center justify-between gap-3 border-b border-[#E2E8F0] bg-[#F5F3FF]/75 px-6 py-4">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-[#2E1065] to-[#6D28D9] text-white">
                  <CalendarClock className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-[#0F172A]">
                    Centro de Notificaciones
                  </h2>
                  <p className="text-xs text-[#64748B] font-tabular">
                    {unreadCount} sin leer · {readCount} leídas · Total {notifications.length}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowNotifHistoryModal(false)}
                aria-label="Cerrar Centro de Notificaciones"
                className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#E2E8F0] bg-white text-[#64748B] hover:text-[#0F172A]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 px-6 py-3 border-b border-[#E2E8F0] bg-white">
              <div className="flex items-center gap-1.5">
                {(['all', 'unread', 'read'] as const).map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setNotifFilter(tab)}
                    className={`rounded-xl px-3 py-1.5 text-xs font-bold transition-colors ${
                      notifFilter === tab
                        ? 'bg-[#4C1D95] text-white'
                        : 'bg-[#F8FAFC] text-[#64748B] hover:text-[#0F172A]'
                    }`}
                  >
                    {tab === 'all'
                      ? `Todas (${notifications.length})`
                      : tab === 'unread'
                        ? `No leídas (${unreadCount})`
                        : `Leídas (${readCount})`}
                  </button>
                ))}
              </div>
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={onMarkAllNotificationsRead}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#DDD6FE] bg-[#F5F3FF] px-3 py-1.5 text-xs font-bold text-[#4C1D95] hover:bg-[#DDD6FE]/40"
                >
                  <CheckCheck className="h-3.5 w-3.5" />
                  <span>Marcar todas como leídas</span>
                </button>
              )}
            </div>

            <div className="max-h-[60dvh] overflow-y-auto p-5 space-y-2.5">
              {filteredModalNotifications.length === 0 ? (
                <p className="py-10 text-center text-sm text-[#64748B]">
                  No hay notificaciones en esta categoría.
                </p>
              ) : (
                filteredModalNotifications.map((item) => (
                  <div
                    key={item.id}
                    className={`rounded-2xl border p-4 transition-colors ${
                      item.read
                        ? 'border-[#E2E8F0] bg-white'
                        : 'border-[#DDD6FE] bg-[#F5F3FF]/60'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`rounded-md px-2 py-0.5 text-[10px] font-bold ${
                              item.read
                                ? 'bg-[#F8FAFC] text-[#64748B] border border-[#E2E8F0]'
                                : 'bg-[#4C1D95] text-white'
                            }`}
                          >
                            {item.read ? 'Leída' : 'Sin leer'}
                          </span>
                          <span className="font-tabular text-[11px] text-[#64748B]">
                            {item.timeLabel}
                          </span>
                        </div>
                        <p className="mt-1.5 text-sm font-bold text-[#0F172A]">
                          {item.title}
                        </p>
                        <p className="mt-1 text-xs text-[#334155] leading-relaxed">
                          {item.description}
                        </p>
                      </div>

                      <div className="flex flex-col gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            onMarkNotificationRead(item.id);
                            onNavigate(item.targetSection);
                            setShowNotifHistoryModal(false);
                          }}
                          className="tc-btn-3d px-3 py-1.5 text-[11px]"
                        >
                          Ir ahora
                        </button>
                        {onToggleNotificationRead && (
                          <button
                            type="button"
                            onClick={() => onToggleNotificationRead(item.id)}
                            className="tc-btn-3d-secondary px-3 py-1.5 text-[11px]"
                          >
                            {item.read ? 'Marcar sin leer' : 'Marcar leída'}
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
