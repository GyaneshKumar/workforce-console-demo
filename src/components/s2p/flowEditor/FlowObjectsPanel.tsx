import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlarmClock,
  BadgeCheck,
  BadgeDollarSign,
  Bot,
  Building2,
  CalendarClock,
  Check,
  ChevronDown,
  ChevronsLeft,
  ChevronsRight,
  Circle,
  ClipboardList,
  Columns3,
  CopyCheck,
  Database,
  DatabaseZap,
  Diamond,
  FileCheck,
  Flag,
  Gavel,
  GitFork,
  Globe,
  Hourglass,
  Info,
  Landmark,
  ListChecks,
  Lock,
  Mail,
  PenLine,
  PhoneCall,
  Play,
  RectangleHorizontal,
  Repeat,
  Rows3,
  Scale,
  ScanSearch,
  Search,
  Send,
  ShieldCheck,
  Ship,
  Sparkles,
  Split,
  StickyNote,
  Timer,
  User,
  UserCheck,
  Workflow,
  X,
  type LucideIcon,
} from 'lucide-react';
import { ROUTE_PATHS } from '../../../data/mockData';
import { OBJECT_REFUSED_EVENT, type FlowObjectGroup, type FlowObjectItem, type ObjectRefusedDetail } from './objectTypes';
import './flowObjectsUi.css';

interface FlowObjectsPanelProps {
  groups: FlowObjectGroup[];
  collapsed: boolean;
  onToggleCollapsed: () => void;
  onItemPointerDown: (item: FlowObjectItem, e: React.PointerEvent) => void;
  /** Click or Enter: add to the right of the selected box, connected, or at the centre of the view. */
  onActivateItem: (item: FlowObjectItem) => void;
  suppressClick: React.MutableRefObject<boolean>;
  /** FE-06 "Ask to enable" on a digital employee that is not enabled. The link shows only when given. */
  onAskToEnable?: (employeeId: string) => void;
  /** FE-06 "Enable", for a person who may enable: opens that digital employee's switch. Wins over "Ask to enable". */
  onEnableEmployee?: (employeeId: string) => void;
}

/** The catalogue's icon names (src/data/flowObjects.ts), mapped to lucide icons. */
const ICONS: Record<string, LucideIcon> = {
  AlarmClock,
  BadgeCheck,
  BadgeDollarSign,
  Building2,
  CalendarClock,
  ClipboardList,
  Columns3,
  CopyCheck,
  Database,
  DatabaseZap,
  FileCheck,
  Flag,
  Gavel,
  GitFork,
  Globe,
  Hourglass,
  Info,
  Landmark,
  ListChecks,
  Mail,
  PenLine,
  PhoneCall,
  Play,
  Repeat,
  Rows3,
  Scale,
  ScanSearch,
  Send,
  ShieldCheck,
  Ship,
  Sparkles,
  Split,
  StickyNote,
  Timer,
  User,
  UserCheck,
  Workflow,
};

/** A tint per group, so the list reads at a glance (tokens only). */
const GROUP_TONE: Record<string, string> = {
  'start-end': 'ink',
  people: 'primary',
  digital: 'primary',
  checks: 'amber',
  systems: 'ink',
  waiting: 'amber',
  telling: 'ok',
  structure: 'ink',
  'ready-made': 'primary',
};

function ItemIcon({ item }: { item: FlowObjectItem }) {
  if (item.disabled && item.disabledKind !== 'not-connected') return <Lock size={14} aria-hidden="true" />;
  if (item.initials) return <span className="fe-obj-initials">{item.initials}</span>;
  const Named = item.icon ? ICONS[item.icon] : undefined;
  if (Named) return <Named size={15} aria-hidden="true" />;
  if (item.id === 'start' || item.id === 'end') return <Circle size={14} aria-hidden="true" />;
  switch (item.kind) {
    case 'decision':
      return <Diamond size={15} aria-hidden="true" />;
    case 'approval':
      return <Check size={15} aria-hidden="true" />;
    case 'invoke-digital':
      return <Bot size={15} aria-hidden="true" />;
    default:
      return <RectangleHorizontal size={15} aria-hidden="true" />;
  }
}

const bare = (s: string) => s.replace(/\.\s*$/, '');

/** The row's tooltip: its whole name and description, then what it does. */
export function objectRowTitle(item: FlowObjectItem): string {
  const head = `${item.name}: ${bare(item.line)}${item.hint ? `. ${bare(item.hint)}` : ''}.`;
  if (item.disabled) return `${head} ${item.disabledReason ?? ''}`.trim();
  const how = item.hint && item.employeeId
    ? 'Dropping it in this stage is refused.'
    : item.readyMade
      ? 'Drag onto the canvas, or press Enter to add the whole group.'
      : 'Drag onto the canvas, or press Enter to add.';
  return `${head} ${how}`;
}

/** Rows and group headers the arrow keys move between, in list order. */
const NAV_SELECTOR = '[data-obj-row], [data-obj-head]:not(:disabled)';

const normalise = (s: string) => s.toLowerCase().replace(/[^a-z0-9$.%& ]+/g, ' ').replace(/\s+/g, ' ').trim();

function matches(item: FlowObjectItem, group: FlowObjectGroup, words: string[]): number | null {
  const name = normalise(item.name);
  const hay = normalise([item.name, item.line, item.hint ?? '', group.title, ...(item.keywords ?? [])].join(' '));
  if (!words.every((w) => hay.includes(w))) return null;
  const q = words.join(' ');
  return name.startsWith(q) ? 0 : name.includes(q) ? 1 : words.every((w) => name.includes(w)) ? 2 : 3;
}

const COLLAPSE_KEY = 'wc_flow_objects_closed_v1';

function loadClosed(): string[] {
  try {
    const raw = window.localStorage.getItem(COLLAPSE_KEY);
    const v: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

/**
 * "Objects" (264 px, collapsible): search, groups with counts that open and close, one row per
 * object with its icon, name and one line. Rows drag onto the canvas, or click (or Enter) to add.
 * Digital employees that are not enabled sit greyed under "Not enabled for Norvik", a sub-group
 * that starts closed with its count; they cannot be used by mouse or keyboard (FE-06), and each
 * offers "Enable" (a person who may enable) or "Ask to enable" (a person who may edit only).
 * Up and Down move between rows and group headers; Enter adds a row, Enter or Space toggles a
 * header. A refused drop says why at the foot of the list.
 */
export const FlowObjectsPanel: React.FC<FlowObjectsPanelProps> = ({
  groups,
  collapsed,
  onToggleCollapsed,
  onItemPointerDown,
  onActivateItem,
  suppressClick,
  onAskToEnable,
  onEnableEmployee,
}) => {
  const [query, setQuery] = useState('');
  const [closed, setClosed] = useState<string[]>(loadClosed);
  /** Groups whose "Not enabled" (or "Not connected") part is open: all start closed. */
  const [openUnavailable, setOpenUnavailable] = useState<string[]>([]);
  const toggleUnavailable = (id: string) =>
    setOpenUnavailable((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  const [refusal, setRefusal] = useState<string | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let timer: number | undefined;
    const onRefused = (e: Event) => {
      const detail = (e as CustomEvent<ObjectRefusedDetail>).detail;
      if (!detail?.message) return;
      setRefusal(detail.message);
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setRefusal(null), 5000);
    };
    window.addEventListener(OBJECT_REFUSED_EVENT, onRefused);
    return () => {
      window.removeEventListener(OBJECT_REFUSED_EVENT, onRefused);
      window.clearTimeout(timer);
    };
  }, []);

  const toggleGroup = (id: string) => {
    setClosed((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
      try {
        window.localStorage.setItem(COLLAPSE_KEY, JSON.stringify(next));
      } catch {
        // A convenience only.
      }
      return next;
    });
  };

  const searching = query.trim().length > 0;
  const filtered = useMemo(() => {
    const words = normalise(query).split(' ').filter(Boolean);
    if (!words.length) return groups;
    const rank = (items: FlowObjectItem[] | undefined, g: FlowObjectGroup) =>
      (items ?? [])
        .map((item, i) => ({ item, i, score: matches(item, g, words) }))
        .filter((r): r is { item: FlowObjectItem; i: number; score: number } => r.score !== null)
        .sort((a, b) => a.score - b.score || a.i - b.i)
        .map((r) => r.item);
    return groups
      .map((g) => ({ ...g, items: rank(g.items, g), unavailable: rank(g.unavailable, g) }))
      .filter((g) => g.items.length + (g.unavailable?.length ?? 0) > 0);
  }, [groups, query]);
  const total = filtered.reduce((n, g) => n + g.items.length + (g.unavailable?.length ?? 0), 0);

  /** Up and Down move between rows and group headers; Home and End jump; "/" is handled by the editor. */
  const onListKeyDown = (e: React.KeyboardEvent) => {
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) return;
    const rows = Array.from(listRef.current?.querySelectorAll<HTMLElement>(NAV_SELECTOR) ?? []);
    if (!rows.length) return;
    const at = rows.indexOf(document.activeElement as HTMLElement);
    let next = at;
    if (e.key === 'ArrowDown') next = Math.min(rows.length - 1, at + 1);
    else if (e.key === 'ArrowUp') next = at <= 0 ? -1 : at - 1;
    else if (e.key === 'Home') next = 0;
    else next = rows.length - 1;
    e.preventDefault();
    if (next < 0) searchRef.current?.focus();
    else rows[next].focus();
  };

  if (collapsed) {
    return (
      <ObjectsRail
        groups={groups}
        onExpand={onToggleCollapsed}
        onItemPointerDown={onItemPointerDown}
        onActivateItem={onActivateItem}
        suppressClick={suppressClick}
        refusal={refusal}
        onCloseRefusal={() => setRefusal(null)}
      />
    );
  }

  const row = (item: FlowObjectItem, group: FlowObjectGroup) => {
    const tone = GROUP_TONE[group.id] ?? 'ink';
    const text = (
      <>
        <span className={`fe-obj-icon fe-obj-tone-${tone} ${item.initials ? 'is-avatar' : ''}`}>
          <ItemIcon item={item} />
        </span>
        <span className="fe-obj-text">
          <span className="fe-obj-name-row">
            <span className="fe-obj-name">{item.name}</span>
            {item.chip && <span className="fe-obj-chip">{item.chip}</span>}
          </span>
          <span className="fe-obj-line">{item.line}</span>
          {item.hint && <span className={`fe-obj-hint ${item.employeeId ? 'is-warn' : ''}`}>{item.hint}</span>}
        </span>
      </>
    );
    if (item.disabled) {
      const describedBy = `fe-obj-why-${item.id.replace(/[^a-z0-9-]/gi, '-')}`;
      const employeeId = item.disabledKind === 'not-enabled' ? item.employeeId : undefined;
      const fix = employeeId ? (onEnableEmployee ? 'enable' : onAskToEnable ? 'ask' : null) : null;
      return (
        <div key={item.id} className={`fe-obj-disabled-wrap ${fix ? 'has-fix' : ''}`}>
          <div
            className="fe-obj is-disabled"
            role="button"
            tabIndex={0}
            data-obj-row=""
            aria-disabled="true"
            aria-describedby={describedBy}
            title={objectRowTitle(item)}
            onKeyDown={(e) => {
              // Not addable by keyboard: Enter and Space do nothing.
              if (e.key === 'Enter' || e.key === ' ') e.preventDefault();
            }}
          >
            {text}
            <span id={describedBy} className="sr-only">
              {item.disabledReason}
            </span>
          </div>
          {fix === 'enable' && employeeId && onEnableEmployee && (
            <a
              href={ROUTE_PATHS['s2p-employees']}
              className="fe-obj-ask"
              aria-label={`Enable the ${item.name}`}
              onClick={(e) => {
                e.preventDefault();
                onEnableEmployee(employeeId);
              }}
            >
              Enable
            </a>
          )}
          {fix === 'ask' && employeeId && onAskToEnable && (
            <button type="button" className="fe-obj-ask" aria-label={`Ask to enable the ${item.name}`} onClick={() => onAskToEnable(employeeId)}>
              Ask to enable
            </button>
          )}
        </div>
      );
    }
    return (
      <button
        key={item.id}
        type="button"
        data-obj-row=""
        className={`fe-obj ${item.readyMade ? 'is-ready-made' : ''}`}
        title={objectRowTitle(item)}
        onPointerDown={(e) => onItemPointerDown(item, e)}
        onClick={() => {
          if (suppressClick.current) return;
          onActivateItem(item);
        }}
      >
        {text}
      </button>
    );
  };

  return (
    <aside aria-label="Objects" data-tour="tour-s2p-editor-palette" className="fe-objects fe-objects-rich">
      <div className="fe-panel-head">
        <h3 className="fe-panel-title">Objects</h3>
        <button type="button" className="fe-icon-btn" onClick={onToggleCollapsed} title="Hide objects" aria-label="Hide objects">
          <ChevronsLeft size={16} />
        </button>
      </div>
      <label className="fe-search">
        <Search size={14} aria-hidden="true" />
        <input
          ref={searchRef}
          type="search"
          placeholder="Search objects"
          aria-label="Search objects"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              setQuery('');
              searchRef.current?.blur();
            } else if (e.key === 'ArrowDown') {
              e.preventDefault();
              listRef.current?.querySelector<HTMLElement>('[data-obj-row]')?.focus();
            } else if (e.key === 'Enter') {
              // Enter in the search adds the first match that can be added.
              const first = filtered.flatMap((g) => g.items)[0];
              if (first && searching) {
                e.preventDefault();
                onActivateItem(first);
              }
            }
          }}
        />
        {searching ? (
          <button type="button" className="fe-search-clear" aria-label="Clear search" onClick={() => setQuery('')}>
            <X size={13} />
          </button>
        ) : (
          <kbd className="fe-search-key" aria-hidden="true">
            /
          </kbd>
        )}
      </label>
      <p className="fe-objects-hint" id="fe-objects-hint">
        Drag onto the canvas, or press Enter to add
      </p>
      {searching && (
        <p className="fe-objects-count" aria-live="polite">
          {total === 1 ? '1 object' : `${total} objects`}
        </p>
      )}
      <div className="fe-objects-list" ref={listRef} onKeyDown={onListKeyDown} aria-describedby="fe-objects-hint">
        {filtered.length === 0 && <p className="fe-objects-empty">No object matches "{query}".</p>}
        {filtered.map((group) => {
          const count = group.items.length + (group.unavailable?.length ?? 0);
          const open = searching || !closed.includes(group.id);
          const headId = `fe-obj-group-${group.id}`;
          return (
            <section key={group.id} className={`fe-obj-group ${group.muted ? 'is-muted' : ''}`} aria-labelledby={headId}>
              <button
                type="button"
                id={headId}
                className="fe-obj-group-head fe-obj-group-toggle"
                data-obj-head=""
                aria-expanded={open}
                onClick={() => toggleGroup(group.id)}
                disabled={searching}
              >
                <span className="fe-obj-group-title">
                  <ChevronDown size={13} className={`fe-obj-chevron ${open ? '' : 'is-closed'}`} aria-hidden="true" />
                  {group.title}
                </span>
                <span className="tabular-nums">{count}</span>
              </button>
              {open && (
                <div className="fe-obj-rows">
                  {group.items.map((item) => row(item, group))}
                  {group.unavailable && group.unavailable.length > 0 && (() => {
                    const subOpen = searching || openUnavailable.includes(group.id);
                    return (
                      <div className="fe-obj-unavailable">
                        <button
                          type="button"
                          className="fe-obj-subhead fe-obj-subhead-toggle"
                          data-obj-head=""
                          aria-expanded={subOpen}
                          onClick={() => toggleUnavailable(group.id)}
                          disabled={searching}
                        >
                          <span className="fe-obj-group-title">
                            <ChevronDown size={12} className={`fe-obj-chevron ${subOpen ? '' : 'is-closed'}`} aria-hidden="true" />
                            {group.unavailableHeading ?? 'Not available'}
                          </span>
                          <span className="tabular-nums">{group.unavailable.length}</span>
                        </button>
                        {subOpen && <div className="fe-obj-rows">{group.unavailable.map((item) => row(item, group))}</div>}
                      </div>
                    );
                  })()}
                </div>
              )}
            </section>
          );
        })}
      </div>
      <div className="sr-only" role="status">
        {refusal ?? ''}
      </div>
      {refusal && <RefusalToast message={refusal} onClose={() => setRefusal(null)} anchor={listRef.current} />}
    </aside>
  );
};

/**
 * "Objects" collapsed (lead review, 9 December): a 48 px rail, one icon per object that can be
 * added, grouped as in the list, each with its name as a tooltip. Icons drag onto the canvas or
 * click to add, as the rows do. The top button opens the full list.
 */
const ObjectsRail: React.FC<{
  groups: FlowObjectGroup[];
  onExpand: () => void;
  onItemPointerDown: (item: FlowObjectItem, e: React.PointerEvent) => void;
  onActivateItem: (item: FlowObjectItem) => void;
  suppressClick: React.MutableRefObject<boolean>;
  refusal: string | null;
  onCloseRefusal: () => void;
}> = ({ groups, onExpand, onItemPointerDown, onActivateItem, suppressClick, refusal, onCloseRefusal }) => {
  const [tip, setTip] = useState<{ text: string; top: number; left: number } | null>(null);
  const railRef = useRef<HTMLElement>(null);
  const showTip = (text: string, el: HTMLElement) => {
    const r = el.getBoundingClientRect();
    setTip({ text, top: r.top + r.height / 2, left: r.right + 10 });
  };
  const hideTip = () => setTip(null);
  const tipProps = (text: string) => ({
    onPointerEnter: (e: React.PointerEvent<HTMLElement>) => showTip(text, e.currentTarget),
    onPointerLeave: hideTip,
    onFocus: (e: React.FocusEvent<HTMLElement>) => showTip(text, e.currentTarget),
    onBlur: hideTip,
  });
  const visible = groups.filter((g) => g.items.length > 0);
  return (
    <aside ref={railRef} aria-label="Objects" data-tour="tour-s2p-editor-palette" className="fe-objects is-collapsed">
      <button type="button" className="fe-icon-btn fe-rail-expand" onClick={onExpand} aria-label="Show objects" {...tipProps('Show objects')}>
        <ChevronsRight size={16} />
      </button>
      <div className="fe-rail-list" onScroll={hideTip}>
        {visible.map((group) => (
          <div key={group.id} className="fe-rail-group" role="group" aria-label={group.title}>
            {group.items.map((item) => {
              const tone = GROUP_TONE[group.id] ?? 'ink';
              return (
                <button
                  key={item.id}
                  type="button"
                  className={`fe-rail-item fe-obj-icon fe-obj-tone-${tone} ${item.initials ? 'is-avatar' : ''}`}
                  aria-label={`${item.name}: ${bare(item.line)}`}
                  onPointerDown={(e) => {
                    hideTip();
                    onItemPointerDown(item, e);
                  }}
                  onClick={() => {
                    if (suppressClick.current) return;
                    onActivateItem(item);
                  }}
                  {...tipProps(item.name)}
                >
                  <ItemIcon item={item} />
                </button>
              );
            })}
          </div>
        ))}
      </div>
      {tip && (
        <div className="fe-rail-tip" role="tooltip" style={{ top: tip.top, left: tip.left }}>
          {tip.text}
        </div>
      )}
      <div className="sr-only" role="status">
        {refusal ?? ''}
      </div>
      {refusal && <RefusalToast message={refusal} onClose={onCloseRefusal} anchor={railRef.current} />}
    </aside>
  );
};

/** A refused drop, said at the foot of the canvas where the eye is (or of the list when no canvas). */
const RefusalToast: React.FC<{ message: string; onClose: () => void; anchor: HTMLElement | null }> = ({ message, onClose, anchor }) => {
  const canvas = (anchor?.closest('.fe-root') ?? document).querySelector<HTMLElement>('.fe-canvas');
  const rect = canvas?.getBoundingClientRect();
  // Bottom left of the canvas, where the toasts are: clear of the minimap at the bottom right.
  const style: React.CSSProperties = rect
    ? { left: rect.left + 16, top: Math.min(rect.bottom, window.innerHeight) - 16, transform: 'translate(0, -100%)' }
    : { left: '50%', bottom: 24 };
  return createPortal(
    <div className="fe-obj-refusal" style={style} aria-hidden="true">
      <Lock size={14} aria-hidden="true" />
      <span>{message}</span>
      <button type="button" tabIndex={-1} aria-label="Close" className="fe-search-clear" onClick={onClose}>
        <X size={13} />
      </button>
    </div>,
    document.body
  );
};
