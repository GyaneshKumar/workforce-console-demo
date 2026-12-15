import type { CaseType } from '../../types/access';

// Every case type has a display name, so no slug ("supplier-claim") reaches a screen.
export const CASE_TYPE_LABELS: Readonly<Record<CaseType, string>> = {
  'duty-correction': 'Duty refund claim',
  'supplier-bank-change': 'Bank detail change',
  'supplier-activation': 'Supplier activation',
  'po-above-buyer-cap': 'Purchase order approval',
  'invoice-match-exception': 'Invoice match exception',
  'duplicate-invoice': 'Duplicate invoice',
  'supplier-claim': 'Supplier claim',
  'sourcing-recommendation': 'Sourcing recommendation',
  'supplier-award': 'Supplier award',
  'invoice-without-po': 'Invoice without a purchase order',
  'payment-run-release': 'Payment run release',
  'config-change': 'Configuration change',
  'access-request': 'Access request',
  'agent-assignment': 'Digital employee assignment',
  'agent-move-up': 'Digital employee move-up',
  'go-live': 'Go-live of a stage',
  'draft-po-confirmation': 'Draft purchase order confirmation',
  'agent-incident': 'Supervisor incident',
};
