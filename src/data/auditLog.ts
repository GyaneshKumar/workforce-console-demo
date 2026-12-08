import type { CaseActor } from '../types/caseDetail';
import type { LogEntry } from '../types/console';
import { getCaseDetail } from './caseDetails';
import { getDigitalEmployeeProfile } from './employeeRoster';
import { LOG_ENTRIES_BASE, LOG_ENTRIES_POST_CYCLE, PEOPLE, TOOL_CALLS_INITIAL } from './mockData';
import { ROLES_BY_ID } from './access/roles';
import { chainLog, type ChainedLogEntry } from '../utils/auditChain';

// One audit log for the whole console (review item M4): the seeded log rows, every seeded case
// Activity line, every digital employee tool call, and whatever happened in this session
// (case decisions, claims, configuration changes). Chained oldest first by utils/auditChain.

/** Cases whose seeded Activity lines belong in the log. */
const CASES_WITH_SEEDED_ACTIVITY = ['S2P-6105', 'S2P-6104', 'S2P-3102', 'S2P-6106', 'S2P-6107'];

function actorFields(actor: CaseActor | undefined): Pick<LogEntry, 'actor' | 'actorType' | 'actorRole'> {
  if (!actor) return { actor: 'System', actorType: 'System' };
  if (actor.kind === 'digital') {
    return {
      actor: getDigitalEmployeeProfile(actor.employeeId)?.name ?? actor.employeeId,
      actorType: 'Digital',
      actorRole: `running under ${ROLES_BY_ID[actor.runningUnderRoleId].name}`,
    };
  }
  return {
    actor: PEOPLE.find((p) => p.id === actor.personId)?.name ?? actor.personId,
    actorType: 'Person',
    actorRole: ROLES_BY_ID[actor.roleId].name,
  };
}

/** A seeded case's Activity lines as log rows; "08:22" is today, "Mon" the day before. */
export function caseActivityLogEntries(): LogEntry[] {
  return CASES_WITH_SEEDED_ACTIVITY.flatMap((caseId) =>
    (getCaseDetail(caseId)?.activity ?? []).map((line, i): LogEntry => ({
      id: `log-case-${caseId}-${i}`,
      tab: 'Activity',
      timestamp: /^\d/.test(line.at) ? `${line.at}:00` : line.at,
      flow: 'Source to Pay',
      process: 'source-to-pay',
      department: 'Trade compliance',
      ...actorFields(line.actor),
      event: `${caseId}: ${line.text}`,
      outcome: 'Completed',
      checksum: '',
    }))
  );
}

/** Every digital employee tool call as a log row, blocked calls included. */
export function toolCallLogEntries(): LogEntry[] {
  return TOOL_CALLS_INITIAL.map((call): LogEntry => ({
    id: `log-tool-${call.id}`,
    tab: 'Activity',
    timestamp: call.time,
    flow: 'Source to Pay',
    process: call.process,
    department: call.department,
    actor: call.employee,
    actorType: 'Digital',
    event: `Tool call ${call.server}.${call.tool} (${call.mode}) on ${call.linkedCase}: ${call.result}`,
    outcome: call.result === 'Blocked' ? 'Blocked' : call.result === 'Error' ? 'Escalated' : 'Completed',
    checksum: '',
  }));
}

/** The whole log, chained oldest first. */
export function buildAuditLog(cycleRan: boolean, sessionEntries: readonly LogEntry[] = []): ChainedLogEntry[] {
  return chainLog([
    ...(cycleRan ? [...LOG_ENTRIES_BASE, ...LOG_ENTRIES_POST_CYCLE] : LOG_ENTRIES_BASE),
    ...caseActivityLogEntries(),
    ...toolCallLogEntries(),
    // Session entries were written newest first; the chain orders by time anyway.
    ...[...sessionEntries].reverse(),
  ]);
}

/** The log rows about one case: its id appears in the event text. */
export function logEntriesForCase(chain: readonly ChainedLogEntry[], caseId: string): ChainedLogEntry[] {
  return chain.filter((e) => e.event.includes(caseId));
}
