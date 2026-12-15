import { stepName, type FlowObject, type FlowObjectField } from '../../../data/flowObjects';
import type { FlowFieldValue, S2PStageNode } from '../../../data/s2pStageWorkflows';

/**
 * QA polish: an object dropped from "Objects" that still needs its role, system, limit or time
 * limit. "Things to fix" says what is missing in plain words, and Properties opens on the first
 * empty one, marked. A Decision by a person is left to rule V13, which already names its role,
 * case type and time limit.
 */

/** The value of one of an object's fields on a box (`node[key]` or `node.fields[key]`). */
export function fieldValue(node: S2PStageNode, field: FlowObjectField): FlowFieldValue | undefined {
  if (field.store === 'fields') return node.fields?.[field.key];
  const v = (node as unknown as Record<string, unknown>)[field.key];
  if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') return v;
  if (Array.isArray(v) && v.every((x) => typeof x === 'string')) return v as string[];
  return undefined;
}

/** True for a role, a system, an amount or a time limit: the fields a new box cannot run without. */
function isNeededKind(field: FlowObjectField): boolean {
  if (!field.required || field.readOnly) return false;
  if (field.input === 'role' || field.input === 'amount' || field.input === 'hours' || field.input === 'working-days') return true;
  return /system/i.test(field.key);
}

function isEmpty(field: FlowObjectField, v: FlowFieldValue | undefined): boolean {
  if (v === undefined || v === null) return true;
  if (typeof v === 'string') return v.trim() === '';
  if (typeof v === 'number') return field.input === 'amount' ? !(v >= 0) : !(v > 0);
  if (Array.isArray(v)) return v.length === 0;
  return false;
}

/** The box's empty role, system, limit and time limit fields, in the order Properties shows them. */
export function missingNeededFields(node: S2PStageNode, obj: Pick<FlowObject, 'fields' | 'objectKind'> | undefined): FlowObjectField[] {
  if (!obj || obj.objectKind === 'approval-gate') return [];
  return obj.fields.filter((f) => isNeededKind(f) && isEmpty(f, fieldValue(node, f)));
}

/** "a role", "a time limit", "an amount": what the field is, in plain words. */
export function neededWords(field: FlowObjectField): string {
  if (field.input === 'role') return field.key === 'goesTo' ? 'a role to go to' : 'a role';
  if (field.input === 'hours' || field.input === 'working-days') return 'a time limit';
  if (field.input === 'amount') return field.key === 'limitAmount' ? 'a limit amount' : `a ${field.label.toLowerCase()}`;
  return /system/i.test(field.key) ? 'a system' : `a ${field.label.toLowerCase()}`;
}

const joinAnd = (words: string[]): string =>
  words.length <= 1 ? (words[0] ?? '') : `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}`;

/** "Step 5.5 Check the bank letter needs a role. Choose it in Properties." */
export function missingFieldsMessage(node: S2PStageNode, missing: FlowObjectField[]): string {
  const words = [...new Set(missing.map(neededWords))];
  const what = joinAnd(words);
  return `${stepName(node)} needs ${what}. ${words.length === 1 ? 'Set it' : 'Set them'} in Properties.`;
}
