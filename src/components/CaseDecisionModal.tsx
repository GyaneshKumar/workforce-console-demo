import React, { useEffect } from 'react';
import { FileCheck2, ShieldCheck, UserCheck, X } from 'lucide-react';
import { CaseDecisionOutcome, OperationalCase, PersonProfile } from '../types/console';
import { formatProcessLabel } from '../utils/format';

interface MatchDocCard {
  label: string;
  content: string;
  status: string;
  matches: boolean;
}

interface CaseDecisionSpec {
  docsHeading: string;
  documents: MatchDocCard[];
  evidenceTitle: string;
  evidenceBody: string;
  draftedBy: string;
  whoDecides: string;
  approveLabel: string;
}

function getCaseDecisionSpec(operationalCase: OperationalCase): CaseDecisionSpec {
  switch (operationalCase.id) {
    case 'S2P-6105':
      return {
        docsHeading: 'Four-way match',
        documents: [
          {
            label: 'Purchase order',
            content: 'PO-4471 $42,000 (illustrative)',
            status: 'Matches',
            matches: true,
          },
          {
            label: 'Goods receipt',
            content: 'Receipt 10,000 units Lot L-2211',
            status: 'Matches',
            matches: true,
          },
          {
            label: 'Supplier invoice',
            content: 'Invoice $42,000 (illustrative) Tembusu Microdevices',
            status: 'Matches, paid',
            matches: true,
          },
          {
            label: 'Customs entry',
            content: 'Customs entry: China origin, additional duty $10,500 illustrative',
            status: 'Does not match landed cost',
            matches: false,
          },
        ],
        evidenceTitle: 'Wafer-origin evidence & broker correction',
        evidenceBody:
          'Supplier wafer-origin evidence request sent to Tembusu Microdevices Sdn Bhd for Lot L-2211 (10,000 × NVK-IC-2207, HTS 8542.39 illustrative) and proposed customs broker correction reconciling China wafer fabrication against the $0 illustrative landed cost model.',
        draftedBy: 'Trade compliance analyst',
        whoDecides: 'David Patel, AP lead',
        approveLabel: 'Approve correction',
      };

    case 'S2P-6104':
      return {
        docsHeading: 'Onboarding verification pack (Source 2.7)',
        documents: [
          {
            label: 'Supplier entity',
            content: 'Tembusu Microdevices Sdn Bhd, Penang',
            status: 'Sanctions & tax clear',
            matches: true,
          },
          {
            label: 'Trade screening',
            content: 'Beneficial ownership & Malaysia origin',
            status: 'Matches declaration',
            matches: true,
          },
          {
            label: 'Commercial demand',
            content: '10,000 × NVK-IC-2207 ($42,000 illustrative)',
            status: 'Matches shortage req',
            matches: true,
          },
          {
            label: 'Bank control',
            content: 'Payment block pending bank callback',
            status: 'Held until verified',
            matches: false,
          },
        ],
        evidenceTitle: 'Second-source onboarding summary',
        evidenceBody:
          'Sanctions, tax, duplicate-vendor, insurance, beneficial ownership, and Malaysia country-of-origin checks cleared. Bank-letter callback remains held under Source 2.7 dual control until verified.',
        draftedBy: 'Onboarding specialist',
        whoDecides: 'Rafael Costa, Supplier master lead',
        approveLabel: 'Approve supplier',
      };

    case 'S2P-3102':
      return {
        docsHeading: 'Purchase order comparison (Order 3.1)',
        documents: [
          {
            label: 'Inventory requisition',
            content: '10,000 × NVK-IC-2207 for Plant North',
            status: 'Matches need',
            matches: true,
          },
          {
            label: 'Supplier quote',
            content: 'Tembusu Microdevices $4.20 / unit ($42,000 illustrative)',
            status: 'Matches RFQ',
            matches: true,
          },
          {
            label: 'Landed cost model',
            content: 'Expected customs duty $0 illustrative',
            status: 'Baseline logged',
            matches: true,
          },
          {
            label: 'Buyer authority',
            content: 'PO-4471 value $42,000 illustrative vs $25,000 limit',
            status: 'Exceeds buyer cap',
            matches: false,
          },
        ],
        evidenceTitle: 'Buyer limit escalation summary',
        evidenceBody:
          'Drafted PO-4471 for 10,000 × NVK-IC-2207 at $4.20 ($42,000 illustrative) to cover the 3-week Plant North NX-800 shortage. Requires Procurement operations lead sign-off because it exceeds the $25,000 buyer cap.',
        draftedBy: 'Buying assistant',
        whoDecides: 'Owen Carter, Procurement operations lead',
        approveLabel: 'Approve PO limit',
      };

    case 'STK-2042':
      return {
        docsHeading: 'Replenishment evidence (Inventory Act)',
        documents: [
          {
            label: 'Plant position',
            content: 'Plant Central NX-800 module',
            status: 'Below 7-day policy Tuesday',
            matches: true,
          },
          {
            label: 'Data quality check',
            content: 'Plant Central bin & ERP position verified',
            status: 'Trusted position',
            matches: true,
          },
          {
            label: 'Proposed order',
            content: '$11,200 standard replenishment (illustrative)',
            status: 'Ready for release',
            matches: true,
          },
          {
            label: 'Planner authority',
            content: '$11,200 illustrative vs $4,000 single-PO cap',
            status: 'Exceeds planner limit',
            matches: false,
          },
        ],
        evidenceTitle: 'Replenishment proposal',
        evidenceBody:
          'NX-800 module cover at Plant Central drops below the 7-day policy next Tuesday. Replenishment planner staged the $11,200 (illustrative) order and escalated because it exceeds the $4,000 digital cap.',
        draftedBy: 'Replenishment planner',
        whoDecides: 'Dana Whitfield, Supply planner',
        approveLabel: 'Approve restock',
      };

      case 'TC-3101':
      return {
        docsHeading: 'Customs entry & origin dossier (Import 3.2 & 3.3)',
        documents: [
          {
            label: 'Purchase order',
            content: 'PO-4471 $42,000 (illustrative)',
            status: 'Matches',
            matches: true,
          },
          {
            label: 'Origin declaration',
            content: 'Malaysia assembly · Wuxi wafer origin flagged',
            status: 'Wafer evidence requested',
            matches: false,
          },
          {
            label: 'Customs entry',
            content: 'China origin assessed · $10,500 duty illustrative',
            status: 'Exceeds $1,000 cap',
            matches: false,
          },
          {
            label: 'Linked Pay 6.1',
            content: 'Four-way match exception S2P-6105 held',
            status: 'Synced',
            matches: true,
          },
        ],
        evidenceTitle: 'Broker correction dossier (above $1,000)',
        evidenceBody:
          'Trade compliance analyst matched customs entry HTS 8542.39 against PO-4471 landed cost and drafted the broker correction above the $1,000 automated threshold for Priya Raman approval.',
        draftedBy: 'Trade compliance analyst',
        whoDecides: 'Priya Raman, Trade compliance lead',
        approveLabel: 'Approve correction',
      };

    default:
      return {
        docsHeading: 'Supporting evidence',
        documents: [
          {
            label: 'Case reference',
            content: `${operationalCase.id} · ${operationalCase.scope}`,
            status: operationalCase.type,
            matches: true,
          },
          {
            label: 'Summary',
            content: operationalCase.summary,
            status: 'Logged',
            matches: true,
          },
          {
            label: 'Proposed action',
            content: operationalCase.proposedAction,
            status: 'Awaiting person',
            matches: false,
          },
        ],
        evidenceTitle: 'Proposal & rationale',
        evidenceBody: operationalCase.summary,
        draftedBy: operationalCase.digitalEmployee,
        whoDecides: operationalCase.assignedTo,
        approveLabel: 'Approve & resolve',
      };
  }
}

interface CaseDecisionModalProps {
  operationalCase: OperationalCase | null;
  currentUser: PersonProfile;
  onClose: () => void;
  onDecide: (caseId: string, decision: CaseDecisionOutcome) => void;
  onOpenEmployeeProfile: (employeeIdOrTitle: string) => void;
}

export const CaseDecisionModal: React.FC<CaseDecisionModalProps> = ({
  operationalCase,
  currentUser,
  onClose,
  onDecide,
  onOpenEmployeeProfile,
}) => {
  useEffect(() => {
    if (!operationalCase) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [operationalCase, onClose]);

  if (!operationalCase) return null;

  const spec = getCaseDecisionSpec(operationalCase);
  const alreadyResolved = operationalCase.status === 'Resolved';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label={`Case decision for ${operationalCase.id}`}
    >
      <div
        className="fixed inset-0"
        style={{ backgroundColor: 'var(--wc-overlay-scrim)' }}
        onClick={onClose}
      />

      <div
        className="relative z-10 w-full max-w-4xl wc-card p-6 sm:p-7 space-y-5 my-auto"
        style={{
          backgroundColor: 'var(--wc-card)',
          boxShadow: 'var(--wc-shadow-drawer)',
          maxHeight: 'calc(100vh - 3rem)',
          overflowY: 'auto',
        }}
      >
        {/* Header */}
        <div
          className="flex items-start justify-between gap-4 pb-4"
          style={{ borderBottom: '1px solid var(--wc-border)' }}
        >
          <div className="space-y-1.5 min-w-0">
            <div
              className="flex flex-wrap items-center gap-2 text-[13px] font-medium"
              style={{ color: 'var(--wc-navy-muted)' }}
            >
              <span className="wc-badge-data">
                {formatProcessLabel(operationalCase.process)}
              </span>
              <span>
                {operationalCase.id} · {operationalCase.scope} · {operationalCase.type}
              </span>
            </div>
            <h2 className="font-display text-[24px] font-medium leading-snug wc-wrap-anywhere">
              {operationalCase.title}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close case view"
            className="p-2 wc-btn-outline cursor-pointer shrink-0"
          >
            <X size={18} />
          </button>
        </div>

        {/* Side-by-side match documents */}
        <section className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-[14px] font-medium">
              <FileCheck2 size={17} className="shrink-0" />
              <span>{spec.docsHeading}</span>
            </div>
            <span className="text-[12px]" style={{ color: 'var(--wc-navy-muted)' }}>
              {spec.documents.length} documents compared
            </span>
          </div>

          <div
            className={`grid grid-cols-1 sm:grid-cols-2 ${
              spec.documents.length >= 4 ? 'lg:grid-cols-4' : 'lg:grid-cols-3'
            } gap-3`}
          >
            {spec.documents.map((doc) => (
              <div
                key={doc.label}
                className={`${doc.matches ? 'wc-tile-green' : 'wc-tile-tan'} p-4 flex flex-col justify-between gap-3 min-w-0`}
              >
                <div className="space-y-1.5">
                  <div
                    className="text-[12px] font-medium uppercase tracking-wide"
                    style={{ color: 'var(--wc-navy-muted)' }}
                  >
                    {doc.label}
                  </div>
                  <div className="text-[14px] font-medium leading-snug wc-wrap-anywhere">
                    {doc.content}
                  </div>
                </div>
                <div className="pt-2" style={{ borderTop: '1px solid var(--wc-border)' }}>
                  <span className="inline-flex items-center gap-1.5 text-[12px] font-medium">
                    <span className={`wc-dot ${doc.matches ? 'wc-dot-sage' : 'wc-dot-tan'}`} />
                    <span>{doc.status}</span>
                  </span>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Evidence + Who decides */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <section className="wc-tile-blue p-4 space-y-2 min-w-0">
            <div className="flex items-center gap-2 text-[14px] font-medium">
              <ShieldCheck size={16} className="shrink-0" />
              <span>{spec.evidenceTitle}</span>
            </div>
            <p className="text-[14px] leading-relaxed wc-wrap-anywhere" style={{ color: 'var(--wc-navy-muted)' }}>
              {spec.evidenceBody}
            </p>
            <div className="text-[13px] pt-1" style={{ color: 'var(--wc-navy-muted)' }}>
              Drafted by{' '}
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenEmployeeProfile(spec.draftedBy);
                }}
                className="font-medium underline underline-offset-4 cursor-pointer"
                style={{ color: 'var(--wc-navy)' }}
              >
                {spec.draftedBy}
              </button>
            </div>
          </section>

          <section className="wc-tile-cream p-4 space-y-2 min-w-0 flex flex-col justify-between">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 text-[14px] font-medium">
                <UserCheck size={16} className="shrink-0" />
                <span>Who decides</span>
              </div>
              <div className="text-[14px] font-medium leading-relaxed wc-wrap-anywhere">
                {spec.whoDecides}
              </div>
              <div className="text-[13px] wc-wrap-anywhere" style={{ color: 'var(--wc-navy-muted)' }}>
                Approving as {currentUser.name} ({currentUser.role}) for this demo
              </div>
            </div>
          </section>
        </div>

        {/* Actions */}
        <div
          className="pt-4 flex flex-wrap items-center justify-between gap-3"
          style={{ borderTop: '1px solid var(--wc-border)' }}
        >
          <span className="text-[13px]" style={{ color: 'var(--wc-navy-muted)' }}>
            Decisions record immediately in Inbox, Home, and the Supervisor audit trail.
          </span>
          {alreadyResolved ? (
            <div className="flex items-center gap-3">
              <span className="wc-badge">
                <span className="wc-dot wc-dot-sage" />
                <span>Already decided</span>
              </span>
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-[13px] font-medium wc-btn-outline cursor-pointer"
              >
                Close
              </button>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => {
                  onDecide(operationalCase.id, 'rejected');
                  onClose();
                }}
                className="px-4 py-2.5 text-[14px] font-medium wc-btn-outline cursor-pointer"
              >
                Reject
              </button>
              <button
                type="button"
                onClick={() => {
                  onDecide(operationalCase.id, 'approved');
                  onClose();
                }}
                className="px-5 py-2.5 text-[14px] font-medium wc-btn-primary cursor-pointer"
              >
                {spec.approveLabel}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
