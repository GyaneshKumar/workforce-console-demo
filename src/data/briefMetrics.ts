import { S2P_STORY, money } from './s2pStory';
import { countLabel } from '../utils/countLabel';

// Rohan R9 step 4: the Brief leads with four figures, all from S2P_STORY.

export interface BriefMetric {
  id: string;
  value: string;
  label: string;
  note: string;
}

const tiles = S2P_STORY.homeTiles;

export const BRIEF_METRICS: readonly BriefMetric[] = [
  { id: 'touchless', value: tiles.touchless.value, label: 'touchless rate', note: tiles.touchless.note },
  { id: 'cost', value: tiles.costPerInvoice.value, label: 'cost per invoice', note: `${tiles.costPerInvoice.period}, ${tiles.costPerInvoice.note}` },
  { id: 'duplicates', value: String(S2P_STORY.weeklyInvoices.duplicatesStopped), label: countLabel(S2P_STORY.weeklyInvoices.duplicatesStopped, 'duplicate invoices stopped'), note: 'this week' },
  { id: 'duty-claims', value: '1', label: countLabel(1, 'duty refund claims open'), note: money(S2P_STORY.po4471.entrySummary.duty) },
];
