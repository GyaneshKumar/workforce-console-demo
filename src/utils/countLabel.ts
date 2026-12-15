// QA (plurals): a label shown beside a count agrees with it: "1 duplicate invoice stopped",
// "3 duplicate invoices stopped", "0 supervisor incidents open". The story keeps one form of each
// label (src/data/s2pStory.ts is read-only); the other form is listed here.

/** Each figure label with its other form, both ways. */
const FORMS: readonly [singular: string, plural: string][] = [
  ['duplicate invoice stopped', 'duplicate invoices stopped'],
  ['duty refund claim open', 'duty refund claims open'],
  ['segregation-of-duties break', 'segregation-of-duties breaks'],
  ['bank detail change waiting for call-back', 'bank detail changes waiting for call-back'],
  ['supervisor incident open', 'supervisor incidents open'],
];

/** The label in the form that agrees with `count`; a label not listed is returned as it is. */
export function countLabel(count: number, label: string): string {
  const pair = FORMS.find(([one, many]) => one === label || many === label);
  if (!pair) return label;
  return count === 1 ? pair[0] : pair[1];
}
