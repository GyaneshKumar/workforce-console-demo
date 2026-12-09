import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  BadgeCheck,
  BadgeDollarSign,
  Bot,
  Building2,
  CopyCheck,
  Database,
  FileCheck,
  Flag,
  Gavel,
  GitFork,
  Hourglass,
  Info,
  ListChecks,
  Mail,
  PhoneCall,
  ScanSearch,
  Search,
  Send,
  ShieldCheck,
  Split,
  Square,
  Timer,
  User,
  UserCheck,
  Workflow,
  type LucideIcon,
} from 'lucide-react';
import { DIGITAL_EMPLOYEES_ROSTER } from '../../../data/employeeRoster';
import { allFlowObjects, createFromObject, type FlowObject, type FlowObjectContext } from '../../../data/flowObjects';
import type { S2PConnectorRouting, S2PStageNode, S2PStageWorkflow } from '../../../data/s2pStageWorkflows';
import { boxShape, boxWidth, BOX_ESTIMATED_H, PILL_MIN_H } from './boxGeometry';
import { addConnector, connectVerdict, type VerdictOptions } from './connectorOps';
import { arrivalSideToward, boxOriginForSide, type Pt, type Side } from './connectorPath';
import { addNodes } from './stageOps';

/**
 * "Add next" (FE-03): a connector dropped on empty canvas opens this small menu at that point,
 * with the six most used objects and "More…". Choosing one creates the box there, connected, as
 * one undo step. Escape closes it and discards the line.
 */

export interface AddNextItem {
  id: string;
  name: string;
  line: string;
  icon: LucideIcon | null;
  /** Initials shown instead of an icon (digital employees). */
  initials?: string;
  /** The box this object makes, at a point; null when it cannot be made here. */
  create: (stage: S2PStageWorkflow, at: Pt) => S2PStageNode | null;
}

const ICONS: Record<string, LucideIcon> = {
  User,
  UserCheck,
  Gavel,
  PhoneCall,
  Building2,
  Split,
  BadgeDollarSign,
  ListChecks,
  CopyCheck,
  ScanSearch,
  FileCheck,
  ShieldCheck,
  Hourglass,
  Timer,
  Info,
  Send,
  Mail,
  GitFork,
  Workflow,
  Flag,
  Database,
  BadgeCheck,
};

/** Rohan 15.1's most used objects in Source to Pay today, in the order "Add next" lists them. [decide] */
export const ADD_NEXT_DEFAULT_IDS: readonly string[] = ['person', 'approval-gate', 'condition', 'wait-event', 'external', 'end'];

/**
 * The context the default lists are read with: the live digital employees of the sample
 * organisation count as enabled, and no system as connected (those appear once connected, in the
 * page's own list). Pass `items` and `more` to AddNextMenu for the workspace's real lists.
 */
function defaultContext(stage: S2PStageWorkflow): FlowObjectContext {
  const live = new Set(DIGITAL_EMPLOYEES_ROSTER.filter((p) => p.state === 'Live').map((p) => p.id));
  return { isEnabled: (id) => live.has(id), connectedSystems: [], workflow: stage };
}

const initialsOf = (name: string): string =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? '')
    .join('');

/** The workspace's context without the stage: the stage is read when the box is made. */
export type AddNextContext = Omit<FlowObjectContext, 'workflow'>;

/** An "Add next" row for an object of Rohan's list, made with the workspace's context. */
export function addNextItemFromObject(o: FlowObject, ctx?: AddNextContext): AddNextItem {
  return {
    id: o.id,
    name: o.name,
    line: o.description,
    icon: o.group === 'digital' ? Bot : ICONS[o.icon] ?? Square,
    initials: o.group === 'digital' ? initialsOf(o.name) : undefined,
    create: (stage, at) => {
      const context = ctx ? { ...ctx, workflow: stage } : defaultContext(stage);
      const made = createFromObject(o.id, { x: Math.round(at.x), y: Math.round(at.y), stageIndex: stage.stageIndex }, context);
      return made.refused || made.nodes.length !== 1 ? null : made.nodes[0];
    },
  };
}

/** Objects that can be the next box on a connector: not Start, groups, notes or attachments. */
function canFollow(o: FlowObject): boolean {
  return o.available && !o.template && !o.freeStanding && !o.attaches && o.objectKind !== 'start' && o.objectKind !== 'note';
}

/** The six most used objects, read with the workspace's context (enabled digital employees, connected systems). */
export function addNextItemsFor(stage: S2PStageWorkflow, ctx?: AddNextContext): AddNextItem[] {
  const all = allFlowObjects(ctx ? { ...ctx, workflow: stage } : defaultContext(stage));
  return ADD_NEXT_DEFAULT_IDS.map((id) => all.find((o) => o.id === id))
    .filter((o): o is FlowObject => Boolean(o && canFollow(o)))
    .map((o) => addNextItemFromObject(o, ctx));
}

/** What "More…" searches: every object of the workspace that can follow a connector. */
export function moreItemsFor(stage: S2PStageWorkflow, ctx?: AddNextContext): AddNextItem[] {
  return allFlowObjects(ctx ? { ...ctx, workflow: stage } : defaultContext(stage))
    .filter(canFollow)
    .map((o) => addNextItemFromObject(o, ctx));
}

export const defaultAddNextItems = (stage: S2PStageWorkflow): AddNextItem[] => addNextItemsFor(stage);
export const defaultMoreItems = (stage: S2PStageWorkflow): AddNextItem[] => moreItemsFor(stage);

export interface AddNextRequest {
  sourceId: string;
  sourceSide: Side;
  /** The side's midpoint, where the line starts. */
  sourcePoint: Pt;
  outcome?: string;
  /** Where the line was dropped, in canvas units. */
  at: Pt;
  routing: S2PConnectorRouting;
}

/**
 * The stage with the new box placed at the drop point (its side facing the source on the point)
 * and connected; or the refusal message.
 */
export function placeNext(
  stage: S2PStageWorkflow,
  req: AddNextRequest,
  item: AddNextItem,
  opts: VerdictOptions = {}
): { stage: S2PStageWorkflow; nodeId: string; connectorId: string } | { refused: string } {
  const source = stage.nodes.find((n) => n.id === req.sourceId);
  const probe = item.create(stage, { x: 0, y: 0 });
  if (!source || !probe) return { refused: 'This object cannot be added here.' };
  const side = arrivalSideToward(req.sourcePoint, req.at);
  const h = boxShape(probe) === 'pill' ? PILL_MIN_H : BOX_ESTIMATED_H;
  const origin = boxOriginForSide(req.at, side, boxWidth(probe), h);
  const node = { ...probe, x: Math.round(origin.x), y: Math.round(origin.y) };
  const withNode = addNodes(stage, [node]);
  const verdict = connectVerdict(withNode, source, node, { ...opts, outcome: req.outcome });
  if (!verdict.ok) return { refused: verdict.message };
  const result = addConnector(withNode, {
    sourceId: source.id,
    targetId: node.id,
    sourceSide: req.sourceSide,
    targetSide: side,
    routing: req.routing,
    verdict,
  });
  if (!result.connectorId) return { refused: 'This object cannot be added here.' };
  return { stage: result.stage, nodeId: node.id, connectorId: result.connectorId };
}

interface AddNextMenuProps {
  stage: S2PStageWorkflow;
  request: AddNextRequest;
  /** Screen position relative to the canvas element. */
  x: number;
  y: number;
  /** The six most used objects. Default: ADD_NEXT_DEFAULT_IDS from src/data/flowObjects.ts. */
  items?: AddNextItem[];
  /** What "More…" searches. Default: every object that can follow a connector. */
  more?: AddNextItem[];
  verdictOptions?: VerdictOptions;
  onChoose: (item: AddNextItem) => void;
  onClose: () => void;
}

export const AddNextMenu: React.FC<AddNextMenuProps> = ({ stage, request, x, y, items, more, verdictOptions, onChoose, onClose }) => {
  const [searching, setSearching] = useState(false);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const menuRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [place, setPlace] = useState<{ left: number; top: number }>({ left: x + 10, top: y + 6 });

  const top = useMemo(() => items ?? defaultAddNextItems(stage), [items, stage]);
  const all = useMemo(() => more ?? defaultMoreItems(stage), [more, stage]);
  const rows = useMemo(() => {
    if (!searching) return top;
    const q = query.trim().toLowerCase();
    if (!q) return all;
    const words = q.split(/\s+/);
    return all.filter((i) => words.every((w) => `${i.name} ${i.line}`.toLowerCase().includes(w)));
  }, [searching, query, top, all]);

  // Each row says whether it may follow this source (Ravi's rules), so nothing is offered that would be refused.
  const refusals = useMemo(() => {
    const map = new Map<string, string>();
    for (const item of rows) {
      const r = placeNext(stage, request, item, verdictOptions);
      if ('refused' in r) map.set(item.id, r.refused);
    }
    return map;
  }, [rows, stage, request, verdictOptions]);

  const count = rows.length + (searching ? 0 : 1);

  useEffect(() => {
    if (searching) inputRef.current?.focus({ preventScroll: true });
    else menuRef.current?.querySelector<HTMLElement>('[data-row="0"]')?.focus({ preventScroll: true });
  }, [searching]);

  useEffect(() => {
    if (active >= count) setActive(Math.max(0, count - 1));
  }, [active, count]);

  // Keep the menu inside the canvas.
  useLayoutEffect(() => {
    const el = menuRef.current;
    const parent = el?.offsetParent as HTMLElement | null;
    if (!el || !parent) return;
    const w = el.offsetWidth;
    const h = el.offsetHeight;
    const left = Math.min(Math.max(8, x + 10), parent.clientWidth - w - 8);
    const topPx = Math.max(8, Math.min(y + 6, parent.clientHeight - h - 8));
    setPlace((p) => (p.left === left && p.top === topPx ? p : { left, top: topPx }));
  }, [x, y, searching, rows.length]);

  // Escape closes; a press outside closes. Both discard the line.
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    const down = (e: PointerEvent) => {
      if (menuRef.current && e.target instanceof Node && !menuRef.current.contains(e.target)) onClose();
    };
    window.addEventListener('keydown', key, true);
    window.addEventListener('pointerdown', down, true);
    return () => {
      window.removeEventListener('keydown', key, true);
      window.removeEventListener('pointerdown', down, true);
    };
  }, [onClose]);

  const focusRow = (i: number) => {
    setActive(i);
    if (!searching) menuRef.current?.querySelector<HTMLElement>(`[data-row="${i}"]`)?.focus({ preventScroll: true });
    else menuRef.current?.querySelector<HTMLElement>(`[data-row="${i}"]`)?.scrollIntoView({ block: 'nearest' });
  };

  const choose = (i: number) => {
    if (!searching && i === rows.length) {
      setSearching(true);
      setActive(0);
      return;
    }
    const item = rows[i];
    if (item && !refusals.has(item.id)) onChoose(item);
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      focusRow((active + 1) % Math.max(1, count));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      focusRow((active - 1 + count) % Math.max(1, count));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      choose(active);
    } else if (e.key === 'Tab') {
      e.preventDefault();
    }
    // Keys typed here are not editor shortcuts.
    e.stopPropagation();
  };

  return (
    <div
      ref={menuRef}
      className="fe-addnext nodrag nopan nowheel"
      role="dialog"
      aria-label="Add next"
      style={{ left: place.left, top: place.top }}
      onKeyDown={onKeyDown}
      onPointerDown={(e) => e.stopPropagation()}
    >
      <div className="fe-addnext-head">Add next</div>
      {searching && (
        <label className="fe-addnext-search">
          <Search size={14} aria-hidden="true" />
          <input
            ref={inputRef}
            value={query}
            placeholder="Search objects"
            aria-label="Search objects"
            onChange={(e) => {
              setQuery(e.target.value);
              setActive(0);
            }}
          />
        </label>
      )}
      <div className={`fe-addnext-list ${searching ? 'is-scroll' : ''}`} role="menu" aria-label="Objects to add">
        {rows.map((item, i) => {
          const refused = refusals.get(item.id);
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              role="menuitem"
              data-row={i}
              tabIndex={!searching && i === active ? 0 : -1}
              className={`fe-addnext-row ${i === active ? 'is-active' : ''}`}
              aria-disabled={refused ? true : undefined}
              title={refused ?? item.line}
              onMouseEnter={() => setActive(i)}
              onClick={() => choose(i)}
            >
              <span className="fe-addnext-icon" aria-hidden="true">
                {item.initials ? <span className="fe-addnext-initials">{item.initials}</span> : Icon ? <Icon size={14} /> : null}
              </span>
              <span className="fe-addnext-name">{item.name}</span>
            </button>
          );
        })}
        {searching && rows.length === 0 && <div className="fe-addnext-empty">No object matches.</div>}
        {!searching && (
          <button
            type="button"
            role="menuitem"
            data-row={rows.length}
            tabIndex={active === rows.length ? 0 : -1}
            className={`fe-addnext-row fe-addnext-more ${active === rows.length ? 'is-active' : ''}`}
            onMouseEnter={() => setActive(rows.length)}
            onClick={() => choose(rows.length)}
          >
            <span className="fe-addnext-icon" aria-hidden="true" />
            <span className="fe-addnext-name">More…</span>
          </button>
        )}
      </div>
      {refusals.size > 0 && rows[active] && refusals.get(rows[active].id) && (
        <div className="fe-addnext-why" role="status">
          {refusals.get(rows[active].id)}
        </div>
      )}
    </div>
  );
};
