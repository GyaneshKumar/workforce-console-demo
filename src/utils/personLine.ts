import { shortPersonLine } from '../access/describe';
import type { AccessPerson } from '../access/can';

/** Separators that may follow a role at the start of a scope text, as in "CFO · all of Source to Pay". */
const SEPARATORS = ['·', ':', ',', '-', '–', '|', '/'];

/**
 * The person line under a name: the role, then the scope, never the role twice.
 * If the scope text already starts with the role followed by a separator, the scope text is shown alone;
 * otherwise "role · scope". An empty part is left out.
 */
export function personLine(role: string, scope: string): string {
  const r = role.trim();
  const s = scope.trim();
  if (!r) return s;
  if (!s) return r;
  if (s.toLowerCase().startsWith(r.toLowerCase())) {
    const rest = s.slice(r.length).trimStart();
    if (SEPARATORS.some((sep) => rest.startsWith(sep))) return s;
  }
  return `${r} · ${s}`;
}

/**
 * The person line from the access data (Iris I3): role, then scope, at most two lines.
 * Screens use this; `personLine` above stays for text that is not about a seeded person.
 */
export function personLineFor(person: AccessPerson): string {
  return shortPersonLine(person);
}
