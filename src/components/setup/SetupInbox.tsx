import React from 'react';
import { setupPersonWithLabel, SETUP_ORGANISATION_NAME, type SetupState } from '../../data/setupData';
import { setupWhyLine, type SetupInboxItem } from '../../domain/setupInbox';
import { muted } from './SetupCaseParts';

interface SetupInboxProps {
  setup: SetupState;
  personId: string;
  /** The set-up items waiting for this person (`setupInboxFor`), the same list the badge counts. */
  items: SetupInboxItem[];
  onOpenCase: (caseId: string) => void;
}

const countWord = (n: number) => (n === 1 ? 'One' : n === 2 ? 'Two' : n === 3 ? 'Three' : String(n));

/**
 * IN-01: the Inbox while Norvik is being set up. Every approval that waits for this person is a
 * row with four parts: the question, who sent it and when, why it came to them, and the time left
 * before it goes to the role above. The decision is made on the case page the row opens.
 */
export const SetupInbox: React.FC<SetupInboxProps> = ({ setup, personId, items, onOpenCase }) => {
  const decisions = items.filter((i) => i.inboxKind === 'decision');
  const requests = items.filter((i) => i.inboxKind === 'request');
  const n = items.length;
  const headline = n === 0 ? 'Nothing in set-up waits for you right now.' : `${countWord(n)} set-up ${n === 1 ? 'item waits' : 'items wait'} for you.`;

  const renderRow = (i: SetupInboxItem) => (
    <li
      key={i.id}
      className="px-6 py-5 space-y-2"
      style={{ borderTop: '1px solid var(--wc-line)', boxShadow: 'inset 3px 0 0 var(--wc-accent)' }}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1 space-y-1">
          <a
            href={`#/setup/case/${encodeURIComponent(i.id)}`}
            onClick={(e) => {
              e.preventDefault();
              onOpenCase(i.id);
            }}
            className="text-[17px] font-semibold hover:underline underline-offset-4 wc-wrap-anywhere"
            style={{ color: 'var(--wc-ink)' }}
          >
            {i.question}
          </a>
          <div className="text-[13.5px] wc-wrap-anywhere" style={muted}>
            {i.id} · {i.record?.type ?? 'Request'} · sent by {i.sentLine}
          </div>
        </div>
        <div className="flex items-center gap-2.5 shrink-0">
          {i.timer && (
            <span className="wc-chip wc-chip-amber">
              <span className="wc-dot wc-dot-amber" aria-hidden="true" />
              {i.timer}
            </span>
          )}
          <button type="button" onClick={() => onOpenCase(i.id)} className="px-4 py-2 text-[14px] font-semibold wc-btn-primary cursor-pointer">
            Open the case<span className="sr-only"> {i.id}</span>
          </button>
        </div>
      </div>
      <p className="text-[14.5px] wc-wrap-anywhere">{setupWhyLine(i)}</p>
    </li>
  );

  const section = (id: string, title: string, list: SetupInboxItem[], empty: string) => (
    <section className="wc-card min-w-0 overflow-hidden" style={{ padding: 0 }} aria-labelledby={id}>
      <div className="px-6 py-4">
        <h2 id={id} className="wc-card-title">
          {title} · <span className="tabular-nums">{list.length}</span>
        </h2>
      </div>
      {list.length === 0 ? (
        <p className="px-6 py-4 text-[14.5px]" style={{ borderTop: '1px solid var(--wc-line)', ...muted }}>
          {empty}
        </p>
      ) : (
        <ul>{list.map(renderRow)}</ul>
      )}
    </section>
  );

  return (
    <div id="inbox-main" className="space-y-5 min-w-0 max-w-[1100px]">
      <div className="space-y-2">
        <div className="wc-label" style={muted}>
          Set-up of {SETUP_ORGANISATION_NAME} · signed in as {setupPersonWithLabel(setup, personId)}
        </div>
        <h1 className="font-display text-[34px] leading-tight wc-wrap-anywhere" style={{ color: 'var(--wc-ink)' }}>
          {headline}
        </h1>
      </div>
      {/* The onboarding tour points at the decisions when a step lands on the Inbox after a switch of person. */}
      <div data-tour="tour-setup-inbox-row">
        {section('setup-inbox-decide', 'Needs a decision', decisions, 'Set-up approvals that are yours to make appear here. They count towards the Inbox number.')}
      </div>
      {section('setup-inbox-requests', 'Requests', requests, 'A request an owner sends back to you appears here. It counts towards the Inbox number.')}
      <section className="wc-card min-w-0 overflow-hidden" style={{ padding: 0 }} aria-labelledby="setup-inbox-info">
        <div className="px-6 py-4">
          <h2 id="setup-inbox-info" className="wc-card-title">
            For your information · <span className="tabular-nums">0</span>
          </h2>
        </div>
        <p className="px-6 py-4 text-[14.5px]" style={{ borderTop: '1px solid var(--wc-line)', ...muted }}>
          Things you are told about and need not decide appear here. They never count towards the Inbox number.
        </p>
      </section>
    </div>
  );
};
