import { createContext, useContext, useSyncExternalStore } from 'react';
import type { Verdict } from './connectorOps';

/**
 * Short-lived state of connector gestures (FE-03), shared by the canvas, the boxes and the
 * connectors: which boxes may take the connector being drawn or re-attached (cobalt outline) and
 * which may not (dimmed), the box under the pointer, the refusal shown beside the pointer, and
 * the connector whose label is being typed. Never saved, never undone.
 */

export interface ConnectDrag {
  /** The box the connector stays attached to while the other end moves. */
  fixedId: string;
  verdicts: Map<string, Verdict>;
  hoverId: string | null;
}

export interface Refusal {
  /** Screen position, relative to the canvas element. */
  x: number;
  y: number;
  text: string;
  key: number;
}

interface ConnectorUiState {
  drag: ConnectDrag | null;
  refusal: Refusal | null;
  editingLabelId: string | null;
}

export interface ConnectorUi {
  getState(): ConnectorUiState;
  subscribe(listener: () => void): () => void;
  startDrag(fixedId: string, verdicts: Map<string, Verdict>): void;
  setHover(nodeId: string | null): void;
  endDrag(): void;
  /** Shows a message beside the pointer for two seconds. Coordinates are client (viewport) ones. */
  refuse(clientX: number, clientY: number, text: string): void;
  clearRefusal(): void;
  editLabel(connectorId: string | null): void;
  /** The canvas element, for placing the refusal. */
  setCanvas(el: HTMLElement | null): void;
}

export const REFUSAL_MS = 2000;

export function createConnectorUi(): ConnectorUi {
  let state: ConnectorUiState = { drag: null, refusal: null, editingLabelId: null };
  const listeners = new Set<() => void>();
  let canvas: HTMLElement | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let key = 0;
  const set = (patch: Partial<ConnectorUiState>) => {
    state = { ...state, ...patch };
    listeners.forEach((l) => l());
  };
  return {
    getState: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    startDrag(fixedId, verdicts) {
      set({ drag: { fixedId, verdicts, hoverId: null } });
    },
    setHover(nodeId) {
      if (!state.drag || state.drag.hoverId === nodeId) return;
      set({ drag: { ...state.drag, hoverId: nodeId } });
    },
    endDrag() {
      if (state.drag) set({ drag: null });
    },
    refuse(clientX, clientY, text) {
      const box = canvas?.getBoundingClientRect();
      key += 1;
      set({ refusal: { x: clientX - (box?.left ?? 0), y: clientY - (box?.top ?? 0), text, key } });
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        timer = null;
        set({ refusal: null });
      }, REFUSAL_MS);
    },
    clearRefusal() {
      if (timer) clearTimeout(timer);
      timer = null;
      if (state.refusal) set({ refusal: null });
    },
    editLabel(connectorId) {
      if (state.editingLabelId !== connectorId) set({ editingLabelId: connectorId });
    },
    setCanvas(el) {
      canvas = el;
    },
  };
}

export const ConnectorUiContext = createContext<ConnectorUi | null>(null);

const NOOP_UI = createConnectorUi();

export function useConnectorUi(): ConnectorUi {
  return useContext(ConnectorUiContext) ?? NOOP_UI;
}

export function useConnectorUiState<T>(selector: (s: ConnectorUiState) => T): T {
  const ui = useConnectorUi();
  return useSyncExternalStore(
    ui.subscribe,
    () => selector(ui.getState()),
    () => selector(ui.getState())
  );
}

/**
 * How a box should look while a connector is drawn: '' (no gesture, or it is the fixed box),
 * 'can' (cobalt outline), 'cannot' (dimmed), with '-hover' when the pointer is over it.
 */
export function useConnectTargetLook(nodeId: string): string {
  return useConnectorUiState((s) => {
    const drag = s.drag;
    if (!drag || drag.fixedId === nodeId) return '';
    const v = drag.verdicts.get(nodeId);
    if (!v) return '';
    return `${v.ok ? 'can' : 'cannot'}${drag.hoverId === nodeId ? '-hover' : ''}`;
  });
}
