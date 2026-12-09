import type { S2PStageWorkflow } from '../../../data/s2pStageWorkflows';
import { workspaceStorageKey, type WorkspaceId } from '../../../workspace/workspace';

/**
 * FE-04 autosave: the draft of one stage, kept per workspace (K19: storage keys carry the
 * workspace). A draft remembers the published version it started from; a draft whose base is no
 * longer the latest version is not offered again.
 */

export interface SavedDraft {
  baseVersion: number;
  stage: S2PStageWorkflow;
  /** "10:42", local wall-clock time of the last save. */
  savedAt: string;
}

export interface DraftPersistence {
  load(): SavedDraft | null;
  save(stage: S2PStageWorkflow): string;
  clear(): void;
}

function storage(): Storage | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage;
  } catch {
    return null;
  }
}

export function draftStorageKey(workspaceId: WorkspaceId, stageIndex: number): string {
  return workspaceStorageKey(workspaceId, `flow_draft_stage${stageIndex}`);
}

/** [decide] "saved 10:42" reads the wall clock: a draft save is not case time, which reads the demo clock. */
export function clockLabel(date = new Date()): string {
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
}

export function draftPersistence(workspaceId: WorkspaceId, stageIndex: number, baseVersion: number): DraftPersistence {
  const key = draftStorageKey(workspaceId, stageIndex);
  return {
    load() {
      try {
        const raw = storage()?.getItem(key);
        if (!raw) return null;
        const parsed = JSON.parse(raw) as SavedDraft;
        if (
          !parsed ||
          parsed.baseVersion !== baseVersion ||
          !parsed.stage ||
          parsed.stage.stageIndex !== stageIndex ||
          !Array.isArray(parsed.stage.nodes) ||
          !Array.isArray(parsed.stage.connectors)
        ) {
          return null;
        }
        return parsed;
      } catch {
        return null;
      }
    },
    save(stage) {
      const savedAt = clockLabel();
      try {
        storage()?.setItem(key, JSON.stringify({ baseVersion, stage, savedAt } satisfies SavedDraft));
      } catch {
        // Storage full or blocked: the draft stays in memory for this visit.
      }
      return savedAt;
    },
    clear() {
      try {
        storage()?.removeItem(key);
      } catch {
        // Ignore
      }
    },
  };
}

/** Reset demo: forget every flow draft of a workspace. */
export function clearFlowDrafts(workspaceId: WorkspaceId, stageCount = 6): void {
  for (let i = 1; i <= stageCount; i += 1) draftPersistence(workspaceId, i, 0).clear();
}
