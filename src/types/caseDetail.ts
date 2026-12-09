import type { CaseAccessFields, RoleId } from './access';

// What the case page shows beyond the fields of `OperationalCase` (iris-ui-ux.md section 4).
// Every part is optional: where a case has no value for a part, the page hides that line.

/** Text with bold runs: a plain string, or `{ strong }` for a bold run. */
export type RichText = readonly (string | { strong: string })[];

/**
 * Access and routing facts of a case, until `OperationalCase` carries them itself (Kiran K4).
 * Fields set on the case record win over these (see `caseFacts()` in src/utils/caseView.ts).
 */
export type CaseFacts = Partial<Omit<CaseAccessFields, 'status'>>;

export type CaseChipTone = 'ok' | 'bad' | 'amber' | 'neutral';

/** One document card under "What was compared". */
export interface CaseDocumentCard {
  kind: string;
  headline: string;
  detail?: string;
  chip: string;
  tone: CaseChipTone;
}

/** Who did something on the case, by id; the page reads names from src/data. */
export type CaseActor =
  | { kind: 'digital'; employeeId: string; runningUnderRoleId: RoleId }
  | { kind: 'person'; personId: string; roleId: RoleId };

export interface CaseActivityLine {
  at: string;
  /** Left out for a line that records an effect, not an action: "Landed cost ... updated". */
  actor?: CaseActor;
  text: string;
}

export interface CaseDocumentRow {
  title: string;
  status: string;
  outstanding?: boolean;
}

export interface CaseRelatedRecord {
  title: string;
  lines: string[];
}

export interface CaseNote {
  by: string;
  text: string;
}

export interface CaseStepLabel {
  label: string;
  detail?: string;
}

/** R8: one toned row under a case type's checks ("What the Onboarding specialist checked"). */
export interface CaseCheckRow {
  text: string;
  tone: CaseChipTone;
  /** The call-back row: once a person confirms the call-back, the page shows who and when instead. */
  callBack?: true;
  /**
   * QA cycle fix: what the row says once a person has chosen an outcome (by outcome id); null
   * removes the row. A row with no entry for the outcome stays as it is.
   */
  after?: Partial<Record<string, { text: string; tone: CaseChipTone } | null>>;
}

/** R8: one of two invoices compared side by side (duplicate invoice). */
export interface CasePairCard {
  kind: string;
  lines: string[];
}

export interface CaseDetail {
  facts: CaseFacts;
  /** "Invoice 5.4 · Landed cost check". Without it the page shows the case's `scope`. */
  stageCheck?: string;
  /** Business date chips, e.g. "Duty paid Fri 20 Nov as declared". */
  businessDates?: string[];
  /**
   * PR 17: the chips once a person has chosen an outcome (by outcome id). An outcome not listed
   * removes every chip. A chip is neutral unless it names its tone.
   */
  businessDatesAfter?: Partial<Record<string, (string | { text: string; tone: CaseChipTone })[]>>;
  /** Steps 4 and 5 of the step line, named by the case type. */
  laterSteps?: readonly [CaseStepLabel, CaseStepLabel];
  compared?: { note?: string; documents: CaseDocumentCard[] };
  reasons?: {
    items: RichText[];
    /** The amber "Not yet known" note, without its bold lead. */
    notYetKnown?: string;
    /** Case type words for the authority chip: "duty claim". */
    authorityLabel?: string;
  };
  activity?: CaseActivityLine[];
  documents?: CaseDocumentRow[];
  /**
   * R6: the evidence the case type waits for. `complete` is the seeded state; `received`
   * replaces every outstanding document row once the evidence is on the case.
   */
  evidence?: {
    complete: boolean;
    received: CaseDocumentRow;
    /** The green "Now known" note, without its bold lead. */
    nowKnown: string;
    /** The green line at the top of the page when the case comes back with the evidence. */
    backWithYou: string;
  };
  related?: CaseRelatedRecord[];
  notes?: CaseNote[];
  /** R8: toned evidence rows under their own heading, then a plain line (the why or business line). */
  checks?: { title: string; rows: CaseCheckRow[]; line?: string; authorityLabel?: string };
  /** R8: two cards side by side with a chip between them, then a plain line. */
  comparedPair?: { left: CasePairCard; right: CasePairCard; chip: string; line?: string };
  /** R8: a case with no decision shows this panel in place of the decision card. */
  panel?: { title: string; sentence: string };
}
