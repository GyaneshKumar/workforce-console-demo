import React, { useMemo, useRef, useState } from 'react';
import { Bot, Check, ChevronsLeft, ChevronsRight, Circle, Diamond, Lock, RectangleHorizontal, Search } from 'lucide-react';
import type { FlowObjectGroup, FlowObjectItem } from './objectTypes';

interface FlowObjectsPanelProps {
  groups: FlowObjectGroup[];
  collapsed: boolean;
  onToggleCollapsed: () => void;
  onItemPointerDown: (item: FlowObjectItem, e: React.PointerEvent) => void;
  /** Click or Enter: add to the right of the selected box, connected, or at the centre of the view. */
  onActivateItem: (item: FlowObjectItem) => void;
  suppressClick: React.MutableRefObject<boolean>;
}

function ItemIcon({ item }: { item: FlowObjectItem }) {
  if (item.disabled) return <Lock size={14} aria-hidden="true" />;
  if (item.initials) return <span className="fe-obj-initials">{item.initials}</span>;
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

/** "Objects" (264 px, collapsible): search, groups with counts, one row per object. */
export const FlowObjectsPanel: React.FC<FlowObjectsPanelProps> = ({
  groups,
  collapsed,
  onToggleCollapsed,
  onItemPointerDown,
  onActivateItem,
  suppressClick,
}) => {
  const [query, setQuery] = useState('');
  const searchRef = useRef<HTMLInputElement>(null);
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return groups;
    return groups
      .map((g) => ({
        ...g,
        items: g.items.filter((i) => i.name.toLowerCase().includes(q) || i.line.toLowerCase().includes(q)),
      }))
      .filter((g) => g.items.length > 0);
  }, [groups, query]);

  if (collapsed) {
    return (
      <aside aria-label="Objects" data-tour="tour-s2p-editor-palette" className="fe-objects is-collapsed">
        <button type="button" className="fe-icon-btn" onClick={onToggleCollapsed} title="Show objects" aria-label="Show objects">
          <ChevronsRight size={16} />
        </button>
      </aside>
    );
  }

  return (
    <aside aria-label="Objects" data-tour="tour-s2p-editor-palette" className="fe-objects">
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
            }
          }}
        />
      </label>
      <div className="fe-objects-list">
        {filtered.length === 0 && <p className="fe-objects-empty">No object matches "{query}".</p>}
        {filtered.map((group) => (
          <section key={group.id} className={`fe-obj-group ${group.muted ? 'is-muted' : ''}`} aria-label={group.title}>
            <div className="fe-obj-group-head">
              <span>{group.title}</span>
              <span className="tabular-nums">{group.items.length}</span>
            </div>
            {group.items.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`fe-obj ${item.disabled ? 'is-disabled' : ''}`}
                aria-disabled={item.disabled || undefined}
                title={item.disabled ? item.disabledReason : `Drag onto the canvas, or click to add`}
                onPointerDown={(e) => onItemPointerDown(item, e)}
                onClick={() => {
                  if (suppressClick.current || item.disabled) return;
                  onActivateItem(item);
                }}
              >
                <span className="fe-obj-icon">
                  <ItemIcon item={item} />
                </span>
                <span className="fe-obj-text">
                  <span className="fe-obj-name">{item.name}</span>
                  <span className="fe-obj-line">{item.disabled && item.disabledReason ? item.disabledReason : item.line}</span>
                </span>
              </button>
            ))}
          </section>
        ))}
      </div>
    </aside>
  );
};
