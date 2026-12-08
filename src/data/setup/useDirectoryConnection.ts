import { useEffect, useState } from 'react';
import {
  clearDirectoryConnection,
  initialDirectoryConnection,
  loadDirectoryConnection,
  storeDirectoryConnection,
  type ConnectionStep,
  type DirectoryConnectionState,
} from './directoryConfig';

function browserStorage(): Storage | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage;
  } catch {
    return null;
  }
}

export type ConnectionLog = ConnectionStep['logs'][number];

/**
 * K14: the directory connection of set-up stage 1, kept in the browser across a refresh (only
 * references, never a secret) and cleared by Reset demo or a new organisation.
 */
export function useDirectoryConnection(writeLog: (log: ConnectionLog) => void) {
  const [state, setState] = useState<DirectoryConnectionState>(() => loadDirectoryConnection(browserStorage()));

  useEffect(() => {
    storeDirectoryConnection(browserStorage(), state);
  }, [state]);

  /** A change that writes nothing to the log (typing, ticking). */
  const update = (change: (s: DirectoryConnectionState) => DirectoryConnectionState) => setState(change);

  /** A change computed from the current state that writes its log lines. */
  const apply = (step: ConnectionStep) => {
    setState(step.next);
    for (const log of step.logs) writeLog(log);
  };

  const reset = () => {
    clearDirectoryConnection(browserStorage());
    setState(initialDirectoryConnection());
  };

  return { state, update, apply, reset };
}

export type DirectoryConnectionStore = ReturnType<typeof useDirectoryConnection>;
