import React, { useEffect, useRef, useState } from 'react';
import {
  Activity,
  Bot,
  Boxes,
  ChevronDown,
  ChevronRight,
  Compass,
  FileText,
  FolderKanban,
  GitBranch,
  Home,
  Inbox,
  Layers,
  Menu,
  MessageSquareText,
  Plug,
  Receipt,
  Scale,
  ScrollText,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import { ROUTE_PATHS, ROUTE_TITLES } from '../data/mockData';
import {
  PersonProfile,
  ProcessScope,
  RouteId,
  TourTrackConfig,
  TourTrackId,
} from '../types/console';
import { PersonAvatar } from './PersonAvatar';
import { ProcessSwitcher } from './ProcessSwitcher';

interface ShellProps {
  currentRoute: RouteId;
  onNavigate: (route: RouteId) => void;
  currentUser: PersonProfile;
  businessDay: number;
  inboxCount: number;
  emergencyStop: boolean;
  processScope: ProcessScope;
  processLocked: boolean;
  onChangeProcessScope: (next: ProcessScope) => void;
  tourTracks: TourTrackConfig[];
  tourMenuOpen: boolean;
  onToggleTourMenu: () => void;
  onCloseTourMenu: () => void;
  onSelectTour: (trackId: TourTrackId) => void;
  onOpenDemoControls: () => void;
  children: React.ReactNode;
}

interface SubNavItem {
  id: RouteId;
  label: string;
  icon: React.ReactNode;
}

const INVENTORY_ITEMS: SubNavItem[] = [
  { id: 'inventory-flow', label: 'Flow', icon: <GitBranch size={18} /> },
  { id: 'inventory-cases', label: 'Cases', icon: <FolderKanban size={18} /> },
  { id: 'inventory-employees', label: 'Digital employees', icon: <Bot size={18} /> },
  { id: 'inventory-brief', label: 'Brief', icon: <FileText size={18} /> },
];

const S2P_ITEMS: SubNavItem[] = [
  { id: 's2p-flow', label: 'Flow', icon: <GitBranch size={18} /> },
  { id: 's2p-cases', label: 'Cases', icon: <FolderKanban size={18} /> },
  { id: 's2p-employees', label: 'Digital employees', icon: <Bot size={18} /> },
  { id: 's2p-brief', label: 'Brief', icon: <FileText size={18} /> },
];

const TC_ITEMS: SubNavItem[] = [
  { id: 'tc-flow', label: 'Flow', icon: <GitBranch size={18} /> },
  { id: 'tc-cases', label: 'Cases', icon: <FolderKanban size={18} /> },
  { id: 'tc-employees', label: 'Digital employees', icon: <Bot size={18} /> },
  { id: 'tc-brief', label: 'Brief', icon: <FileText size={18} /> },
];

const OVERSIGHT_ITEMS: SubNavItem[] = [
  { id: 'supervisor', label: 'Supervisor', icon: <Activity size={18} /> },
  { id: 'directory', label: 'Directory', icon: <Users size={18} /> },
  { id: 'governance', label: 'Governance', icon: <ShieldCheck size={18} /> },
  { id: 'integrations', label: 'Integrations', icon: <Plug size={18} /> },
  { id: 'change-requests', label: 'Change requests', icon: <Wrench size={18} /> },
  { id: 'logs', label: 'Logs', icon: <ScrollText size={18} /> },
];

const SCOPED_ROUTES = new Set<RouteId>([
  'inbox',
  'supervisor',
  'directory',
  'governance',
  'integrations',
  'change-requests',
  'logs',
]);

const RESET_TO_ALL_ROUTES = new Set<RouteId>([
  'home',
  'supervisor',
  'directory',
  'governance',
  'integrations',
  'change-requests',
  'logs',
]);

export const Shell: React.FC<ShellProps> = ({
  currentRoute,
  onNavigate,
  currentUser,
  inboxCount,
  emergencyStop,
  processScope,
  processLocked,
  onChangeProcessScope,
  tourTracks,
  tourMenuOpen,
  onToggleTourMenu,
  onCloseTourMenu,
  onSelectTour,
  onOpenDemoControls,
  children,
}) => {
  const [inventoryOpen, setInventoryOpen] = useState(true);
  const [s2pOpen, setS2pOpen] = useState(true);
  const [tcOpen, setTcOpen] = useState(true);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const tourMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!tourMenuOpen) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (tourMenuRef.current && !tourMenuRef.current.contains(e.target as Node)) {
        onCloseTourMenu();
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onCloseTourMenu();
      }
    };
    window.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [tourMenuOpen, onCloseTourMenu]);

  const handleNav = (route: RouteId) => {
    if (!processLocked && RESET_TO_ALL_ROUTES.has(route)) {
      onChangeProcessScope('all');
    }
    onNavigate(route);
    setMobileMenuOpen(false);
  };

  const scopeLineLabel =
    processScope === 'all'
      ? 'Showing all processes'
      : processScope === 'inventory'
        ? 'Showing Inventory'
        : processScope === 'source-to-pay'
          ? 'Showing Source to Pay'
          : 'Showing Trade compliance';

  const renderNavItem = (
    route: RouteId,
    label: string,
    icon: React.ReactNode,
    badge?: number,
    compact?: boolean
  ) => {
    const active = currentRoute === route;
    return (
      <a
        key={route}
        href={ROUTE_PATHS[route]}
        onClick={(e) => {
          e.preventDefault();
          handleNav(route);
        }}
        className={`relative flex items-center justify-between gap-2.5 ${
          compact ? 'pl-8 pr-3 py-2 text-[14px]' : 'px-3.5 py-2.5 text-[15px]'
        } wc-control transition-colors duration-150 whitespace-nowrap overflow-hidden hover:bg-[var(--wc-hover)]`}
        style={{
          backgroundColor: active ? 'var(--wc-nav-active-bg)' : 'transparent',
          color: active ? 'var(--wc-primary)' : 'var(--wc-ink)',
          fontWeight: active ? 600 : 400,
        }}
        aria-current={active ? 'page' : undefined}
      >
        {active && (
          <span
            aria-hidden="true"
            className="absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-r-sm"
            style={{ backgroundColor: 'var(--wc-primary)' }}
          />
        )}
        <span className="flex items-center gap-2.5 min-w-0">
          <span className="shrink-0 opacity-80">{icon}</span>
          <span className="truncate">{label}</span>
        </span>
        {typeof badge === 'number' && (
          <span className="wc-badge tabular-nums shrink-0 py-0.5 px-2">
            {badge > 0 && <span className="wc-dot wc-dot-tan" />}
            <span>{badge}</span>
          </span>
        )}
      </a>
    );
  };

  const navContent = (
    <div className="flex flex-col h-full">
      {/* Brand Header */}
      <div
        className="flex items-center gap-3 px-4 pt-5 pb-4"
        style={{ borderBottom: '1px solid var(--wc-border)' }}
      >
        <a
          href={ROUTE_PATHS.home}
          onClick={(e) => {
            e.preventDefault();
            handleNav('home');
          }}
          className="flex items-center gap-3 min-w-0"
        >
          <span
            className="w-9 h-9 wc-control flex items-center justify-center shrink-0"
            style={{
              backgroundColor: 'transparent',
              border: '1px solid var(--wc-border-strong)',
              color: 'var(--wc-navy)',
            }}
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <rect x="3" y="4" width="7" height="7" rx="2" stroke="currentColor" strokeWidth="1.75" />
              <rect x="14" y="4" width="7" height="7" rx="2" stroke="currentColor" strokeWidth="1.75" />
              <rect x="3" y="14" width="7" height="7" rx="2" stroke="currentColor" strokeWidth="1.75" />
              <path
                d="M14 17.5H21M17.5 14V21"
                stroke="currentColor"
                strokeWidth="1.75"
                strokeLinecap="round"
              />
            </svg>
          </span>
          <span className="font-display text-[20px] font-medium leading-tight tracking-tight truncate">
            Workforce Console
          </span>
        </a>
      </div>

      {/* Navigation Links */}
      <nav aria-label="Primary" className="flex-1 overflow-y-auto px-3 py-3.5 space-y-5">
        <div className="space-y-1">
          {renderNavItem('home', 'Home', <Home size={18} />)}
          {renderNavItem('inbox', 'Inbox', <Inbox size={18} />, inboxCount)}
          {renderNavItem('ask', 'Ask', <MessageSquareText size={18} />)}
        </div>

        {/* Process flows */}
        <div className="space-y-1.5">
          <div
            className="px-3 text-[13px] font-medium"
            style={{ color: 'var(--wc-navy-muted)' }}
          >
            Process flows
          </div>

          {/* Collapsible Inventory */}
          <div>
            <button
              type="button"
              onClick={() => setInventoryOpen((prev) => !prev)}
              aria-expanded={inventoryOpen}
              className="w-full flex items-center justify-between px-3 py-2 text-[15px] font-medium wc-control transition-colors hover:bg-[var(--wc-hover)] cursor-pointer"
              style={{ color: 'var(--wc-navy)' }}
            >
              <span className="flex items-center gap-2 min-w-0">
                <Boxes size={18} className="shrink-0 opacity-80" />
                <span className="truncate">Inventory</span>
              </span>
              {inventoryOpen ? <ChevronDown size={18} /> : <ChevronRight size={18} />}
            </button>
            {inventoryOpen && (
              <div className="mt-0.5 space-y-0.5">
                {INVENTORY_ITEMS.map((item) =>
                  renderNavItem(item.id, item.label, item.icon, undefined, true)
                )}
              </div>
            )}
          </div>

          {/* Collapsible Source to Pay */}
          <div>
            <button
              type="button"
              onClick={() => setS2pOpen((prev) => !prev)}
              aria-expanded={s2pOpen}
              className="w-full flex items-center justify-between px-3 py-2 text-[15px] font-medium wc-control transition-colors hover:bg-[var(--wc-hover)] cursor-pointer"
              style={{ color: 'var(--wc-navy)' }}
            >
              <span className="flex items-center gap-2 min-w-0">
                <Receipt size={18} className="shrink-0 opacity-80" />
                <span className="truncate">Source to Pay</span>
              </span>
              {s2pOpen ? <ChevronDown size={18} /> : <ChevronRight size={18} />}
            </button>
            {s2pOpen && (
              <div className="mt-0.5 space-y-0.5">
                {S2P_ITEMS.map((item) =>
                  renderNavItem(item.id, item.label, item.icon, undefined, true)
                )}
              </div>
            )}
          </div>

          {/* Collapsible Trade compliance */}
          <div>
            <button
              type="button"
              onClick={() => setTcOpen((prev) => !prev)}
              aria-expanded={tcOpen}
              className="w-full flex items-center justify-between px-3 py-2 text-[15px] font-medium wc-control transition-colors hover:bg-[var(--wc-hover)] cursor-pointer"
              style={{ color: 'var(--wc-navy)' }}
            >
              <span className="flex items-center gap-2 min-w-0">
                <Scale size={18} className="shrink-0 opacity-80" />
                <span className="truncate">Trade compliance</span>
              </span>
              {tcOpen ? <ChevronDown size={18} /> : <ChevronRight size={18} />}
            </button>
            {tcOpen && (
              <div className="mt-0.5 space-y-0.5">
                {TC_ITEMS.map((item) =>
                  renderNavItem(item.id, item.label, item.icon, undefined, true)
                )}
              </div>
            )}
          </div>
        </div>

        {/* Oversight */}
        <div className="space-y-1">
          <div
            className="px-3 text-[13px] font-medium"
            style={{ color: 'var(--wc-navy-muted)' }}
          >
            Oversight
          </div>
          {OVERSIGHT_ITEMS.filter((item) => {
            if (item.id !== 'integrations') return true;
            const role = currentUser.role.toLowerCase();
            return (
              role === 'admin' ||
              role === 'engineer' ||
              role === 'auditor' ||
              role === 'cfo'
            );
          }).map((item) => renderNavItem(item.id, item.label, item.icon))}
        </div>

        {/* Architecture */}
        <div className="pt-2" style={{ borderTop: '1px solid var(--wc-border)' }}>
          {renderNavItem('architecture', 'Architecture', <Layers size={18} />)}
        </div>
      </nav>

      {/* Bottom Sign-in Switcher link */}
      <div className="p-3" style={{ borderTop: '1px solid var(--wc-border)' }}>
        <a
          href={ROUTE_PATHS['sign-in']}
          onClick={(e) => {
            e.preventDefault();
            handleNav('sign-in');
          }}
          className="flex items-center justify-between gap-2 px-3 py-2 text-[13px] font-medium wc-control transition-colors hover:bg-[var(--wc-hover)] min-w-0"
          style={{
            backgroundColor:
              currentRoute === 'sign-in' ? 'var(--wc-nav-active-bg)' : 'transparent',
            border: '1px solid var(--wc-border)',
            color: 'var(--wc-navy)',
          }}
        >
          <span className="truncate">Switch signed-in person</span>
          <ChevronRight size={18} className="shrink-0" />
        </a>
      </div>
    </div>
  );

  return (
    <div
      className="min-h-screen flex p-3 lg:p-5 gap-5"
      style={{ backgroundColor: 'var(--wc-ground)', color: 'var(--wc-navy)' }}
    >
      {/* Desktop Left Nav Card (248px) */}
      <aside
        aria-label="Console navigation"
        className="hidden lg:flex flex-col w-[248px] shrink-0 wc-nav-card sticky top-5 max-h-[calc(100vh-2.5rem)]"
      >
        {navContent}
      </aside>

      {/* Mobile Nav Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div
            className="fixed inset-0"
            style={{ backgroundColor: 'var(--wc-overlay-scrim)' }}
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-50 w-[264px] max-w-[85vw] m-3 wc-nav-card flex flex-col">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              aria-label="Close navigation"
              className="absolute right-3 top-4 p-1.5 wc-control cursor-pointer"
              style={{ color: 'var(--wc-navy)' }}
            >
              <X size={18} />
            </button>
            {navContent}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col gap-5">
        {/* Top Bar */}
        <header className="wc-card px-4 sm:px-6 py-4 flex flex-wrap items-center justify-between gap-3 sm:gap-4">
          <div className="flex items-center gap-3 min-w-0 flex-1 basis-[220px]">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation"
              className="lg:hidden p-2 wc-btn-outline cursor-pointer shrink-0"
            >
              <Menu size={18} />
            </button>
            <div className="min-w-0">
              <h1 className="font-display text-[26px] sm:text-[28px] font-medium leading-tight wc-wrap-anywhere">
                {ROUTE_TITLES[currentRoute]}
              </h1>
              {SCOPED_ROUTES.has(currentRoute) && (
                <div className="text-[13px] mt-0.5 wc-wrap-anywhere" style={{ color: 'var(--wc-navy-muted)' }}>
                  Scope: <span className="font-medium">{scopeLineLabel}</span>
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 sm:gap-2.5 max-w-full min-w-0">
            {/* Process filter only on cross-process pages (Inbox, Supervisor, Directory, Governance, Change requests, Logs, Integrations) */}
            {SCOPED_ROUTES.has(currentRoute) && (
              <ProcessSwitcher
                value={processScope}
                locked={processLocked}
                onChange={onChangeProcessScope}
              />
            )}

            {/* Tour menu dropdown (neutral outline style) */}
            <div ref={tourMenuRef} className="relative shrink-0">
              <button
                type="button"
                onClick={onToggleTourMenu}
                aria-expanded={tourMenuOpen}
                aria-haspopup="menu"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-[13px] font-medium wc-btn-outline transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                style={{
                  borderColor: tourMenuOpen ? 'var(--wc-primary)' : 'var(--wc-border)',
                  backgroundColor: tourMenuOpen ? 'var(--wc-nav-active-bg)' : undefined,
                }}
              >
                <Compass size={18} />
                <span>Tour</span>
                <ChevronDown size={15} />
              </button>

              {tourMenuOpen && (
                <div
                  role="menu"
                  aria-label="Guided tours"
                  className="absolute right-0 top-full mt-2 w-[348px] max-w-[calc(100vw-2rem)] z-50 wc-card p-1.5 divide-y"
                  style={{
                    backgroundColor: 'var(--wc-card)',
                    borderColor: 'var(--wc-border-strong)',
                    boxShadow: 'var(--wc-shadow-hover)',
                  }}
                >
                  {tourTracks.map((track) => (
                    <button
                      key={track.id}
                      type="button"
                      role="menuitem"
                      onClick={() => onSelectTour(track.id)}
                      className="w-full text-left px-3 py-2.5 rounded-[8px] transition-colors hover:bg-[var(--wc-hover)] cursor-pointer space-y-0.5 block"
                      style={{ borderColor: 'var(--wc-border)' }}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span
                            className="text-[13.5px] font-semibold truncate"
                            style={{ color: 'var(--wc-navy)' }}
                          >
                            {track.name}
                          </span>
                          {track.recommended && (
                            <span
                              className="text-[11px] font-medium px-1.5 py-0.5 rounded-full shrink-0"
                              style={{
                                backgroundColor: 'var(--wc-nav-active-bg)',
                                color: 'var(--wc-navy)',
                                border: '1px solid var(--wc-border)',
                              }}
                            >
                              Recommended
                            </span>
                          )}
                        </div>
                        <span
                          className="text-[11.5px] whitespace-nowrap shrink-0"
                          style={{ color: 'var(--wc-navy-muted)' }}
                        >
                          {track.duration}
                        </span>
                      </div>
                      <p
                        className="text-[12px] leading-snug"
                        style={{ color: 'var(--wc-navy-muted)' }}
                      >
                        {track.description}
                      </p>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Demo controls button (neutral outline style) */}
            <button
              type="button"
              onClick={onOpenDemoControls}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-[13px] font-medium wc-btn-outline transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              style={{ borderColor: 'var(--wc-border)' }}
            >
              <SlidersHorizontal size={18} />
              <span>Demo controls</span>
            </button>

            {/* Signed-in user chip (neutral outline style with small avatar) */}
            <button
              type="button"
              onClick={() => handleNav('sign-in')}
              title="Switch signed-in person"
              className="inline-flex items-center gap-2 pl-2 pr-3.5 py-1.5 wc-btn-outline transition-colors max-w-full min-w-0 cursor-pointer"
              style={{ borderColor: 'var(--wc-border)' }}
            >
              <PersonAvatar person={currentUser} size="sm" />
              <span className="text-[13px] font-medium truncate">{currentUser.name}</span>
              <span className="text-[13px] truncate" style={{ color: 'var(--wc-navy-muted)' }}>
                · {currentUser.role}
              </span>
            </button>
          </div>
        </header>

        {/* Emergency Stop Alert Banner */}
        {emergencyStop && (
          <div
            role="alert"
            className="wc-card px-4 sm:px-6 py-4 flex flex-wrap items-center justify-between gap-4"
            style={{ color: 'var(--wc-navy)', borderColor: 'var(--wc-border-strong)' }}
          >
            <div className="flex items-start gap-2.5 text-[15px] font-medium min-w-0 flex-1">
              <span className="wc-dot wc-dot-brick mt-2 shrink-0" />
              <Sparkles size={18} className="shrink-0 mt-0.5" />
              <span className="wc-wrap-anywhere">
                All digital employees are currently stopped by Governance emergency control. No automated actions will run.
              </span>
            </div>
            <button
              type="button"
              onClick={() => handleNav('governance')}
              className="px-3.5 py-2 text-[13px] font-medium wc-btn-outline cursor-pointer shrink-0"
            >
              Open Governance
            </button>
          </div>
        )}

        {/* Active Page Canvas */}
        <main className="flex-1 min-w-0 pb-6">{children}</main>
      </div>
    </div>
  );
};
