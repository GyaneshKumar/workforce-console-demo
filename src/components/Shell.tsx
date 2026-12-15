import React, { useEffect, useRef, useState } from 'react';
import {
  Activity,
  Bot,
  Building2,
  Check,
  ChevronDown,
  FileText,
  FolderKanban,
  GitBranch,
  Home,
  Inbox,
  Menu,
  MessageSquareText,
  Plug,
  Receipt,
  Boxes,
  ScrollText,
  ShieldCheck,
  LayoutGrid,
  Sparkles,
  Users,
  X,
  TrendingUp,
  GitPullRequest,
  Lock,
  Radio,
} from 'lucide-react';
import { ROUTE_PATHS, ROUTE_TITLES, PEOPLE } from '../data/mockData';
import { findSetupStage, SetupStageId } from '../data/setupData';
import { personLineFor } from '../utils/personLine';
import { canOpenRoute } from '../access/screens';
import { PersonProfile, RouteId, TourTrackConfig, TourTrackId } from '../types/console';

interface ShellProps {
  currentRoute: RouteId;
  /** Set-up stage open at #/setup/<stage>; null or absent on the stage list. */
  setupStageId?: SetupStageId | null;
  /** Case page (#/cases/<id>): the case id is the last crumb. */
  caseCrumb?: string | null;
  onNavigate: (route: RouteId) => void;
  currentUser: PersonProfile;
  businessDay: number;
  inboxCount: number;
  /** Source to Pay cases whose status is "Needs a person". */
  caseCount: number;
  /** Open Supervisor incidents in Source to Pay. */
  supervisorCount: number;
  /** Configuration changes waiting for an approver (review item M3). */
  changesWaitingCount?: number;
  emergencyStop: boolean;
  tourTracks: TourTrackConfig[];
  tourMenuOpen: boolean;
  onToggleTourMenu: () => void;
  onCloseTourMenu: () => void;
  onSelectTour: (trackId: TourTrackId) => void;
  onOpenDemoControls: () => void;
  onSwitchPerson: (person: PersonProfile) => void;
  /** SU-01: chip on "Organisation" while set-up is under way ("Stage 2"); null after go-live or outside set-up. */
  organisationChip?: string | null;
  /** K19: the workspace pill at the left of the top bar, before the breadcrumb, with its menu. */
  orgStateChip?: React.ReactNode;
  /** K19: the right-hand data pill: "Sample data" in the sample organisation, none in the new one. */
  dataPill?: string | null;
  /** OP-01: the one-line first-open strip under the top bar, or null once dismissed. */
  topStrip?: React.ReactNode;
  /** K13: the people Switch person offers during set-up (only those with an account); null offers everyone. */
  switchablePeople?: PersonProfile[] | null;
  /** K13: the line under a person's name during set-up ("First administrator · ..."), or null for the usual line. */
  setupPersonLine?: (person: PersonProfile) => string | null;
  children: React.ReactNode;
}

interface SubNavItem {
  id: RouteId;
  label: string;
  icon: React.ReactNode;
}

const ICON_SIZE = 17;

const MY_WORK_ITEMS: SubNavItem[] = [
  { id: 'home', label: 'Home', icon: <Home size={ICON_SIZE} /> },
  { id: 'value', label: 'Value', icon: <TrendingUp size={ICON_SIZE} /> },
  { id: 'inbox', label: 'Inbox', icon: <Inbox size={ICON_SIZE} /> },
  { id: 'ask', label: 'Ask', icon: <MessageSquareText size={ICON_SIZE} /> },
];

const S2P_ITEMS: SubNavItem[] = [
  { id: 's2p-workflows', label: 'Workflows', icon: <LayoutGrid size={ICON_SIZE} /> },
  { id: 's2p-flow', label: 'Flow', icon: <GitBranch size={ICON_SIZE} /> },
  { id: 's2p-cases', label: 'Cases', icon: <FolderKanban size={ICON_SIZE} /> },
  { id: 's2p-employees', label: 'Digital employees', icon: <Bot size={ICON_SIZE} /> },
  { id: 's2p-brief', label: 'Brief', icon: <FileText size={ICON_SIZE} /> },
  { id: 's2p-live', label: 'Live operations', icon: <Radio size={ICON_SIZE} /> },
];

const SUPPLY_CHAIN_ITEMS: SubNavItem[] = [
  { id: 'supply-chain', label: 'Processes', icon: <LayoutGrid size={ICON_SIZE} /> },
];

const OVERSIGHT_ITEMS: SubNavItem[] = [
  // SU-01, K18: set-up is a page of the console, first under Oversight, before and after go-live.
  { id: 'setup', label: 'Organisation', icon: <Building2 size={ICON_SIZE} /> },
  { id: 'supervisor', label: 'Supervisor', icon: <Activity size={ICON_SIZE} /> },
  { id: 'directory', label: 'People and access', icon: <Users size={ICON_SIZE} /> },
  { id: 'governance', label: 'Governance', icon: <ShieldCheck size={ICON_SIZE} /> },
  { id: 'change-requests', label: 'Changes', icon: <GitPullRequest size={ICON_SIZE} /> },
  { id: 'integrations', label: 'Integrations', icon: <Plug size={ICON_SIZE} /> },
  { id: 'logs', label: 'Logs', icon: <ScrollText size={ICON_SIZE} /> },
  { id: 'trust', label: 'Trust and security', icon: <Lock size={ICON_SIZE} /> },
];

const S2P_CRUMB = 'Source to Pay';
const SETUP_CRUMB = 'Organisation';

/** Breadcrumb segments for the top bar; the last one is the current page. */
function breadcrumbFor(route: RouteId, setupStageId?: SetupStageId | null): string[] {
  switch (route) {
    case 'setup': {
      const stage = setupStageId ? findSetupStage(setupStageId) : undefined;
      return stage ? [SETUP_CRUMB, stage.name] : [SETUP_CRUMB];
    }
    case 's2p-workflows':
      return [S2P_CRUMB, 'Workflows'];
    case 's2p-flow':
      return [S2P_CRUMB, 'Flow'];
    case 's2p-cases':
      return [S2P_CRUMB, 'Cases'];
    case 's2p-employees':
      return [S2P_CRUMB, 'Digital employees'];
    case 's2p-live':
      return [S2P_CRUMB, 'Live operations'];
    case 's2p-brief':
      return [S2P_CRUMB, 'Brief'];
    case 's2p-ask':
      return ['Ask'];
    case 'supply-chain':
      return ['Supply chain', 'Processes'];
    case 'employee-profile':
      return [S2P_CRUMB, 'Digital employees', ROUTE_TITLES[route]];
    default:
      return [ROUTE_TITLES[route]];
  }
}

/**
 * The page's h1 when the page brings none of its own (I7): its menu label. The case page and
 * the set-up screens, Home, Inbox, Cases, Logs and People and access open with their own h1, so the Shell adds none there.
 */
function pageTitleFor(route: RouteId, hasCaseCrumb: boolean): string | null {
  if (route === 'setup' || route === 'welcome' || route === 'people-changes' || route === 'home' || route === 'inbox' || route === 's2p-cases' || route === 'logs' || route === 'directory' || hasCaseCrumb) return null;
  const crumbs = breadcrumbFor(route);
  return crumbs[crumbs.length - 1];
}

/** Role and scope line for a person: the role once, then the scope. */
function roleAndScope(person: PersonProfile): string {
  return personLineFor(person);
}

/** Pages that sit under a menu item without being one: the item stays highlighted. */
const NAV_PARENT: Partial<Record<RouteId, RouteId>> = {
  'employee-profile': 's2p-employees',
};

const PILL_CLASS =
  'inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[12.5px] whitespace-nowrap shrink-0';

const PILL_STYLE: React.CSSProperties = {
  backgroundColor: 'var(--wc-card)',
  border: '1px solid var(--wc-line-strong)',
  color: 'var(--wc-ink)',
};

const Initials: React.FC<{ person: PersonProfile; size: number }> = ({ person, size }) => (
  <span
    aria-hidden="true"
    className="inline-flex items-center justify-center rounded-full font-semibold shrink-0 select-none text-[12px]"
    style={{
      width: size,
      height: size,
      backgroundColor: 'var(--wc-side-active)',
      color: 'var(--wc-ink)',
    }}
  >
    {person.initials}
  </span>
);

export const Shell: React.FC<ShellProps> = ({
  currentRoute,
  setupStageId,
  caseCrumb,
  onNavigate,
  currentUser,
  inboxCount,
  caseCount,
  supervisorCount,
  changesWaitingCount = 0,
  emergencyStop,
  tourTracks,
  tourMenuOpen,
  onToggleTourMenu,
  onCloseTourMenu,
  onSelectTour,
  onOpenDemoControls,
  onSwitchPerson,
  organisationChip = null,
  orgStateChip = null,
  dataPill = 'Demo · fictional company, illustrative figures',
  topStrip = null,
  switchablePeople = null,
  setupPersonLine,
  children,
}) => {
  const people = switchablePeople ?? PEOPLE;
  const lineOf = (person: PersonProfile) => setupPersonLine?.(person) ?? roleAndScope(person);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [personMenuOpen, setPersonMenuOpen] = useState(false);
  const tourMenuRef = useRef<HTMLDivElement | null>(null);
  const personMenuRef = useRef<HTMLDivElement | null>(null);
  const personPillRef = useRef<HTMLButtonElement | null>(null);
  const personItemRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const menuButtonRef = useRef<HTMLButtonElement | null>(null);
  const drawerCloseRef = useRef<HTMLButtonElement | null>(null);
  const drawerRef = useRef<HTMLElement | null>(null);
  const drawerWasOpen = useRef(false);

  // Mobile nav drawer: focus moves into it on open, Tab stays within it, Escape closes it, focus
  // returns to the menu button.
  useEffect(() => {
    if (!mobileMenuOpen) {
      if (drawerWasOpen.current) menuButtonRef.current?.focus();
      drawerWasOpen.current = false;
      return;
    }
    drawerWasOpen.current = true;
    drawerCloseRef.current?.focus();
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setMobileMenuOpen(false);
        return;
      }
      if (e.key !== 'Tab' || !drawerRef.current) return;
      const focusable = Array.from(
        drawerRef.current.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])'
        )
      ).filter((el) => el.offsetParent !== null);
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active = document.activeElement;
      const inside = active instanceof Node && drawerRef.current.contains(active);
      if (e.shiftKey && (active === first || !inside)) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && (active === last || !inside)) {
        e.preventDefault();
        first.focus();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [mobileMenuOpen]);

  useEffect(() => {
    if (!tourMenuOpen) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (tourMenuRef.current && !tourMenuRef.current.contains(e.target as Node)) {
        onCloseTourMenu();
      }
    };
    // Keyboard: focus starts on the first tour; arrows, Home and End move; Escape closes and
    // returns focus to the Tour pill; Tab closes and moves on.
    const items = () => [...(tourMenuRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [])];
    const focusTimer = window.setTimeout(() => items()[0]?.focus(), 0);
    const handleKeyDown = (e: KeyboardEvent) => {
      const list = items();
      const at = list.indexOf(document.activeElement as HTMLElement);
      if (e.key === 'Escape') {
        onCloseTourMenu();
        tourMenuRef.current?.querySelector<HTMLElement>('[data-tour-entry]')?.focus();
      } else if (e.key === 'Tab') {
        onCloseTourMenu();
      } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Home' || e.key === 'End') {
        if (list.length === 0) return;
        e.preventDefault();
        const next =
          e.key === 'Home' ? 0
          : e.key === 'End' ? list.length - 1
          : e.key === 'ArrowDown' ? (at + 1) % list.length
          : (at - 1 + list.length) % list.length;
        list[next]?.focus();
      }
    };
    window.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      window.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [tourMenuOpen, onCloseTourMenu]);

  // Switch person list: focus the signed-in person on open, close on a click outside.
  useEffect(() => {
    if (!personMenuOpen) return;
    const currentIndex = people.findIndex((p) => p.id === currentUser.id);
    personItemRefs.current[Math.max(0, currentIndex)]?.focus();
    const handlePointerDown = (e: MouseEvent) => {
      if (personMenuRef.current && !personMenuRef.current.contains(e.target as Node)) {
        setPersonMenuOpen(false);
      }
    };
    window.addEventListener('mousedown', handlePointerDown);
    return () => window.removeEventListener('mousedown', handlePointerDown);
    // Runs only when the list opens, not when the person changes underneath it.
  }, [personMenuOpen]);

  const closePersonMenu = (returnFocus: boolean) => {
    setPersonMenuOpen(false);
    if (returnFocus) personPillRef.current?.focus();
  };

  const handlePersonMenuKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const items = personItemRefs.current.filter((el): el is HTMLButtonElement => el !== null);
    const index = items.findIndex((el) => el === document.activeElement);
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      closePersonMenu(true);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      items[(index + 1) % items.length]?.focus();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      items[(index - 1 + items.length) % items.length]?.focus();
    } else if (e.key === 'Home') {
      e.preventDefault();
      items[0]?.focus();
    } else if (e.key === 'End') {
      e.preventDefault();
      items[items.length - 1]?.focus();
    } else if (e.key === 'Tab') {
      setPersonMenuOpen(false);
    }
  };

  const handlePickPerson = (person: PersonProfile) => {
    closePersonMenu(true);
    setMobileMenuOpen(false);
    onSwitchPerson(person);
  };

  const handleNav = (route: RouteId) => {
    onNavigate(route);
    setMobileMenuOpen(false);
  };

  const renderBadge = (count: number, amberWhenAboveZero: boolean, noun: string) => {
    const amber = amberWhenAboveZero && count > 0;
    return (
      <span
        className="ml-auto shrink-0 rounded-full px-[7px] text-[12px] font-semibold leading-[18px] tabular-nums"
        style={
          amber
            ? {
                backgroundColor: 'var(--wc-accent-soft)',
                color: 'var(--wc-accent-ink)',
                border: '1px solid var(--wc-accent)',
              }
            : {
                backgroundColor: 'transparent',
                color: 'var(--wc-muted)',
                border: '1px solid var(--wc-line-strong)',
              }
        }
      >
        {count}
        <span className="sr-only"> {noun}</span>
      </span>
    );
  };

  const renderNavItem = (
    route: RouteId,
    label: string,
    icon: React.ReactNode,
    badge?: React.ReactNode,
    nested?: boolean
  ) => {
    const exact = currentRoute === route;
    const active = exact || NAV_PARENT[currentRoute] === route;
    return (
      <a
        key={route}
        href={ROUTE_PATHS[route]}
        onClick={(e) => {
          e.preventDefault();
          handleNav(route);
        }}
        className={`flex items-center gap-2.5 rounded-[8px] ${
          nested ? 'px-2.5 py-1.5 text-[14px]' : 'px-2.5 py-2 text-[14.5px]'
        } transition-colors duration-150 whitespace-nowrap hover:bg-[var(--wc-hover)]`}
        style={{
          backgroundColor: active ? 'var(--wc-side-active)' : undefined,
          color: active ? 'var(--wc-primary)' : 'var(--wc-ink)',
          fontWeight: active ? 600 : 400,
        }}
        aria-current={exact ? 'page' : active ? 'true' : undefined}
      >
        <span className="shrink-0 opacity-80" aria-hidden="true">
          {icon}
        </span>
        <span className="truncate">{label}</span>
        {badge}
      </a>
    );
  };

  // The pane lists only pages the person can open; a group with none loses its label (Iris, 8 Dec).
  const canOpen = (item: SubNavItem) => canOpenRoute(currentUser, item.id).allowed;
  const myWorkItems = MY_WORK_ITEMS.filter(canOpen);
  const s2pItems = S2P_ITEMS.filter(canOpen);
  const supplyChainItems = SUPPLY_CHAIN_ITEMS.filter(canOpen);
  const oversightItems = OVERSIGHT_ITEMS.filter(canOpen);

  // In the mobile drawer the brand row leaves room on the right for the close button.
  const renderNavContent = (inDrawer: boolean) => (
    <div className="flex flex-col h-full min-h-0">
      {/* Brand */}
      <div className={`${inDrawer ? 'pl-4 pr-14' : 'px-4'} pt-5 pb-3`}>
        <a
          href={ROUTE_PATHS.home}
          onClick={(e) => {
            e.preventDefault();
            handleNav('home');
          }}
          className="flex items-center gap-2.5 min-w-0 rounded-[8px]"
        >
          <span
            className="w-8 h-8 wc-control flex items-center justify-center shrink-0"
            style={{
              border: '1px solid var(--wc-line-strong)',
              color: 'var(--wc-ink)',
            }}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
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
          <span className="font-display text-[19px] leading-tight truncate">Workforce Console</span>
        </a>
      </div>

      <nav aria-label="Primary" className="flex-1 min-h-0 overflow-y-auto px-3.5 pb-3">
        {/* My work */}
        {myWorkItems.length > 0 && (
          <>
            <div className="wc-label px-2.5 pt-1 pb-1.5">My work</div>
            <div className="space-y-0.5">
              {myWorkItems.map((item) =>
                renderNavItem(
                  item.id,
                  item.label,
                  item.icon,
                  item.id === 'inbox' ? renderBadge(inboxCount, true, 'waiting for you') : undefined
                )
              )}
            </div>
          </>
        )}

        {/* Process flow */}
        {s2pItems.length > 0 && (
          <>
        <div className="wc-label px-2.5 pt-5 pb-1.5">Process flow</div>
        <div
          className="rounded-[10px] px-1.5 pt-1.5 pb-2"
          style={{ backgroundColor: 'var(--wc-side-group)' }}
        >
          <div
            className="flex items-center gap-2.5 px-1.5 py-1.5 text-[14.5px] font-semibold"
            style={{ color: 'var(--wc-ink)' }}
          >
            <Receipt size={ICON_SIZE} className="shrink-0" style={{ color: 'var(--wc-ink)' }} aria-hidden="true" />
            <span className="truncate">Source to Pay</span>
          </div>
          {/* Four pages indented on a vertical guide line */}
          <div
            className="ml-3.5 pl-2 space-y-px"
            style={{ borderLeft: '1px solid var(--wc-line-strong)' }}
          >
            {s2pItems.map((item) =>
              renderNavItem(
                item.id,
                item.label,
                item.icon,
                item.id === 's2p-cases' ? renderBadge(caseCount, false, 'need a person') : undefined,
                true
              )
            )}
          </div>
        </div>
          </>
        )}

        {/* Supply chain offering: manufacturing and semiconductors */}
        {supplyChainItems.length > 0 && (
          <div
            className="rounded-[10px] px-1.5 pt-1.5 pb-2 mt-2"
            style={{ backgroundColor: 'var(--wc-side-group)' }}
          >
            <div
              className="flex items-center gap-2.5 px-1.5 py-1.5 text-[14.5px] font-semibold"
              style={{ color: 'var(--wc-ink)' }}
            >
              <Boxes size={ICON_SIZE} className="shrink-0" style={{ color: 'var(--wc-ink)' }} aria-hidden="true" />
              <span className="truncate">Supply chain</span>
            </div>
            <div className="ml-3.5 pl-2 space-y-px" style={{ borderLeft: '1px solid var(--wc-line-strong)' }}>
              {supplyChainItems.map((item) => renderNavItem(item.id, item.label, item.icon, undefined, true))}
            </div>
          </div>
        )}

        {/* Oversight */}
        {oversightItems.length > 0 && (
          <>
            <div className="wc-label px-2.5 pt-5 pb-1.5">Oversight</div>
            <div className="space-y-0.5">
              {oversightItems.map((item) =>
                renderNavItem(
                  item.id,
                  item.label,
                  item.icon,
                  item.id === 'supervisor'
                    ? renderBadge(supervisorCount, false, 'open incident')
                    : item.id === 'change-requests'
                      ? renderBadge(changesWaitingCount, true, 'waiting for approval')
                    : item.id === 'setup' && organisationChip
                      ? <span className="ml-auto wc-chip wc-chip-primary shrink-0">{organisationChip}</span>
                      : undefined
                )
              )}
            </div>
          </>
        )}
      </nav>

      {/* Signed-in person */}
      <div
        className="mx-3.5 px-2 pt-3.5 pb-4 flex items-center gap-2.5 min-w-0"
        style={{ borderTop: '1px solid var(--wc-line)' }}
        aria-label="Signed in"
        role="group"
      >
        <Initials person={currentUser} size={32} />
        <div className="min-w-0">
          <div className="text-[14px] font-semibold truncate" style={{ color: 'var(--wc-ink)' }}>
            {currentUser.name}
          </div>
          <div className="text-[12px] leading-snug" style={{ color: 'var(--wc-muted)' }}>
            {lineOf(currentUser)}
          </div>
          {/* EO-02: the welcome page stays as "My role". */}
          <button
            type="button"
            onClick={() => onNavigate('welcome')}
            aria-current={currentRoute === 'welcome' ? 'page' : undefined}
            className="mt-1 text-[12.5px] font-semibold cursor-pointer hover:underline"
            style={{ color: 'var(--wc-primary)' }}
          >
            My role
          </button>
        </div>
      </div>
    </div>
  );

  const crumbs = caseCrumb
    ? [...breadcrumbFor(currentRoute, setupStageId), caseCrumb]
    : breadcrumbFor(currentRoute, setupStageId);
  const pageTitle = pageTitleFor(currentRoute, Boolean(caseCrumb));

  return (
    <div
      className="min-h-screen flex"
      style={{ backgroundColor: 'var(--wc-ground)', color: 'var(--wc-ink)' }}
    >
      {/* Desktop left pane */}
      <aside
        aria-label="Console navigation"
        className="hidden lg:flex flex-col w-[248px] xl:w-[256px] shrink-0 sticky top-0 h-screen"
        style={{ backgroundColor: 'var(--wc-card)', borderRight: '1px solid var(--wc-line)' }}
      >
        {renderNavContent(false)}
      </aside>

      {/* Mobile nav drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div
            className="fixed inset-0"
            style={{ backgroundColor: 'var(--wc-overlay-scrim)' }}
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside
            ref={drawerRef}
            aria-label="Console navigation"
            role="dialog"
            aria-modal="true"
            className="relative z-50 w-[264px] max-w-[85vw] h-full flex flex-col"
            style={{ backgroundColor: 'var(--wc-card)', borderRight: '1px solid var(--wc-line)' }}
          >
            <button
              ref={drawerCloseRef}
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              aria-label="Close navigation"
              className="absolute right-3 top-5 p-1.5 wc-control cursor-pointer"
              style={{ color: 'var(--wc-ink)' }}
            >
              <X size={18} />
            </button>
            {renderNavContent(true)}
          </aside>
        </div>
      )}

      {/* Main content */}
      <div className="flex-1 min-w-0 flex flex-col px-4 sm:px-6 xl:px-8">
        {/* Top bar: breadcrumb left, four pills right */}
        {/* From lg up the bar stays on one line: the breadcrumb truncates before the pills wrap. */}
        <header className="min-h-[52px] py-2.5 flex flex-wrap lg:flex-nowrap items-center justify-between gap-x-4 gap-y-2">
          <div className="flex items-center gap-2.5 min-w-0 lg:flex-1">
            <button
              ref={menuButtonRef}
              type="button"
              aria-expanded={mobileMenuOpen}
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation"
              className="lg:hidden p-1.5 wc-btn-outline cursor-pointer shrink-0"
            >
              <Menu size={18} />
            </button>
            {/* Breadcrumb only, never a heading (I7). The last crumb stays whole; parent crumbs
                shorten first with an ellipsis and keep their full text in a title. Below xl, a
                long trail shows only the immediate parent and the last crumb (Iris, 8 Dec). */}
            {orgStateChip}
            <nav aria-label="Breadcrumb" className="min-w-0">
              <ol className="flex items-center gap-x-2 min-w-0 text-[13.5px]" style={{ color: 'var(--wc-muted)' }}>
                {crumbs.map((crumb, i) => {
                  const last = i === crumbs.length - 1;
                  if (last) {
                    return (
                      <li key={`${crumb}-${i}`} className="shrink-0 whitespace-nowrap">
                        <span className="font-semibold" style={{ color: 'var(--wc-ink)' }} aria-current="page">
                          {crumb}
                        </span>
                      </li>
                    );
                  }
                  const immediateParent = i === crumbs.length - 2;
                  return (
                    <li
                      key={`${crumb}-${i}`}
                      className={`${immediateParent ? 'flex' : 'hidden xl:flex'} items-center gap-2 min-w-[3ch] shrink`}
                    >
                      <span className="truncate" title={crumb}>
                        {crumb}
                      </span>
                      <span aria-hidden="true" className="shrink-0">
                        /
                      </span>
                    </li>
                  );
                })}
              </ol>
            </nav>
          </div>

          <div className="flex flex-wrap lg:flex-nowrap items-center justify-end gap-1.5 min-w-0 lg:shrink-0">
            {dataPill && (
              // Below xl the breadcrumb needs the room; the workspace pill already names the sample.
              <span className="hidden xl:contents">
                <span className={PILL_CLASS} style={{ ...PILL_STYLE, color: 'var(--wc-muted)' }}>
                  {dataPill}
                </span>
              </span>
            )}

            {/* Tour */}
            <div ref={tourMenuRef} className="relative shrink-0">
              <button
                type="button"
                onClick={onToggleTourMenu}
                aria-expanded={tourMenuOpen}
                aria-haspopup="menu"
                data-tour-entry=""
                className={`${PILL_CLASS} cursor-pointer transition-colors hover:bg-[var(--wc-ground)]`}
                style={{
                  ...PILL_STYLE,
                  borderColor: tourMenuOpen ? 'var(--wc-primary)' : 'var(--wc-line-strong)',
                }}
              >
                Tour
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
                      className="w-full text-left px-3 py-2.5 rounded-[8px] transition-colors hover:bg-[var(--wc-ground)] focus-visible:bg-[var(--wc-ground)] cursor-pointer space-y-0.5 block"
                      style={{ borderColor: 'var(--wc-border)' }}
                    >
                      <span
                        className="block text-[13.5px] font-semibold leading-snug"
                        style={{ color: 'var(--wc-ink)' }}
                      >
                        {track.name}
                      </span>
                      <span className="block text-[12.5px] leading-snug" style={{ color: 'var(--wc-muted)' }}>
                        {track.description}
                      </span>
                      <span className="flex flex-wrap items-center gap-1.5 pt-0.5">
                        {track.recommended && <span className="wc-chip wc-chip-primary">Recommended</span>}
                        <span className="text-[12px] whitespace-nowrap" style={{ color: 'var(--wc-muted)' }}>
                          {track.duration}
                          {track.steps.length > 0 ? ` · ${track.steps.length} steps` : ''}
                        </span>
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Demo controls */}
            <button
              type="button"
              onClick={onOpenDemoControls}
              className={`${PILL_CLASS} cursor-pointer transition-colors hover:bg-[var(--wc-ground)]`}
              style={PILL_STYLE}
            >
              Demo controls
            </button>

            {/* Switch person: the only way to change persona inside the shell */}
            <div ref={personMenuRef} className="relative shrink-0">
              <button
                ref={personPillRef}
                type="button"
                data-tour="tour-switch-person"
                onClick={() => setPersonMenuOpen((prev) => !prev)}
                onKeyDown={(e) => {
                  if (e.key === 'ArrowDown' && !personMenuOpen) {
                    e.preventDefault();
                    setPersonMenuOpen(true);
                  } else if (e.key === 'Escape' && personMenuOpen) {
                    e.preventDefault();
                    closePersonMenu(true);
                  }
                }}
                aria-expanded={personMenuOpen}
                aria-haspopup="menu"
                aria-controls="switch-person-menu"
                className={`${PILL_CLASS} cursor-pointer transition-colors hover:bg-[var(--wc-ground)]`}
                style={{
                  ...PILL_STYLE,
                  borderColor: personMenuOpen ? 'var(--wc-primary)' : 'var(--wc-line-strong)',
                }}
              >
                Switch person
                <ChevronDown size={14} aria-hidden="true" />
              </button>

              {personMenuOpen && (
                <div
                  id="switch-person-menu"
                  role="menu"
                  aria-label="Switch person"
                  onKeyDown={handlePersonMenuKeyDown}
                  className="absolute right-0 top-full mt-2 w-[360px] max-w-[calc(100vw-2rem)] max-h-[min(70vh,560px)] overflow-y-auto z-50 wc-card p-1.5"
                  style={{
                    backgroundColor: 'var(--wc-card)',
                    borderColor: 'var(--wc-border-strong)',
                    boxShadow: 'var(--wc-shadow-hover)',
                  }}
                >
                  {people.map((person, i) => {
                    const isCurrent = person.id === currentUser.id;
                    return (
                      <button
                        key={person.id}
                        ref={(el) => {
                          personItemRefs.current[i] = el;
                        }}
                        type="button"
                        role="menuitemradio"
                        aria-checked={isCurrent}
                        onClick={() => handlePickPerson(person)}
                        className="w-full text-left px-2.5 py-2 rounded-[8px] flex items-center gap-2.5 transition-colors hover:bg-[var(--wc-hover)] cursor-pointer"
                        style={{
                          backgroundColor: isCurrent ? 'var(--wc-side-active)' : undefined,
                        }}
                      >
                        <Initials person={person} size={30} />
                        <span className="min-w-0 flex-1">
                          <span
                            className="block text-[13.5px] font-semibold truncate"
                            style={{ color: isCurrent ? 'var(--wc-primary)' : 'var(--wc-ink)' }}
                          >
                            {person.name}
                          </span>
                          <span className="block text-[12px] leading-snug" style={{ color: 'var(--wc-muted)' }}>
                            {lineOf(person)}
                          </span>
                        </span>
                        {isCurrent && (
                          <span className="shrink-0 flex items-center gap-1 text-[12px] font-semibold" style={{ color: 'var(--wc-primary)' }}>
                            <Check size={14} aria-hidden="true" />
                            Signed in
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </header>

        {topStrip}

        {/* Emergency stop banner */}
        {emergencyStop && (
          <div
            role="alert"
            className="wc-card mb-5 px-4 sm:px-6 py-4 flex flex-wrap items-center justify-between gap-4"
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

        {/* Active page */}
        <main className="flex-1 min-w-0 pt-2 pb-8">
          {pageTitle && (
            <h1 className="font-display text-[34px] leading-tight mb-4 wc-wrap-anywhere" style={{ color: 'var(--wc-ink)' }}>
              {pageTitle}
            </h1>
          )}
          {children}
        </main>
      </div>
    </div>
  );
};
