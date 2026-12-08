import React, { useState } from 'react';
import { setupPersonWithLabel, SETUP_ORGANISATION_NAME, type SetupState } from '../../data/setupData';
import { setupWhyLine, type SetupInboxItem } from '../../domain/setupInbox';
import { muted } from './SetupCaseParts';

interface SetupInboxProps {
  setup: SetupState;
  personId: string;
  /** The set-up items waiting for this person (`setupInboxFor`), the same list the badge counts. */
  items: SetupInboxItem[];
  /** "For your information" (`setupInformationFor`): listed, never counted. */
  information?: SetupInboxItem[];
  onOpenCase: (caseId: string) => void;
}

const countWord = (n: number) => (n === 1 ? 'One' : n === 2 ? 'Two' : n === 3 ? 'Three' : String(n));

/**
 * IN-01: the set-up part of the one Inbox, shown above the daily items whenever set-up items
 * wait for this person (during set-up, after go-live and in the daily story alike). Every
 * approval is a row with four parts: the question, who sent it and when, why it came to them,
 * and the time left before it goes to the role above. The decision is made on the case page.
 */
export const SetupInbox: React.FC<SetupInboxProps> = ({ setup, personId, items, information = [], onOpenCase }) => {
  const [readIds, setReadIds] = useState<ReadonlySet<string>>(() => new Set());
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
            {i.id} · {i.record?.type ?? (i.inboxKind === 'decision' ? 'Decision' : 'Request')} · sent by {i.sentLine}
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
    <section className="space-y-4 min-w-0" aria-labelledby="setup-inbox-title">
      <div className="space-y-1">
        <h2 id="setup-inbox-title" className="font-display text-[24px] leading-tight wc-wrap-anywhere" style={{ color: 'var(--wc-ink)' }}>
          Set-up of {SETUP_ORGANISATION_NAME}
        </h2>
        <p className="text-[13.5px]" style={muted}>
          Signed in as {setupPersonWithLabel(setup, personId)}. {headline}
        </p>
      </div>
      {/* The onboarding tour points at the decisions when a step lands on the Inbox after a switch of person. */}
      <div data-tour="tour-setup-inbox-row">
        {section('setup-inbox-decide', 'Set-up · needs a decision', decisions, 'Set-up approvals that are yours to make appear here. They count towards the Inbox number.')}
      </div>
      {requests.length > 0 && section('setup-inbox-requests', 'Set-up · requests', requests, '')}
      {information.length > 0 && (
        <section className="wc-card min-w-0 overflow-hidden" style={{ padding: 0 }} aria-labelledby="setup-inbox-info">
          <div className="px-6 py-4">
            <h2 id="setup-inbox-info" className="wc-card-title">
              Set-up · for your information · <span className="tabular-nums">{information.filter((i) => !readIds.has(i.id)).length}</span>
            </h2>
          </div>
          <ul>
            {information.map((i) => (
              <li key={i.id} className="px-6 py-4 flex flex-wrap items-center justify-between gap-3" style={{ borderTop: '1px solid var(--wc-line)' }}>
                <div className="min-w-0 space-y-1">
                  <a
                    href={`#/setup/case/${encodeURIComponent(i.id)}`}
                    onClick={(e) => {
                      e.preventDefault();
                      onOpenCase(i.id);
                    }}
                    className={`text-[15px] hover:underline underline-offset-4 ${readIds.has(i.id) ? '' : 'font-semibold'}`}
                    style={{ color: 'var(--wc-ink)' }}
                  >
                    {i.question}
                  </a>
                  <div className="text-[13.5px]" style={muted}>
                    {i.id} · sent by {i.sentLine} · {setupWhyLine(i)}
                  </div>
                </div>
                {readIds.has(i.id) ? (
                  <span className="wc-chip wc-chip-neutral">Read</span>
                ) : (
                  <button type="button" onClick={() => setReadIds((prev) => new Set(prev).add(i.id))} className="px-3.5 py-1.5 text-[13.5px] font-semibold wc-btn-secondary cursor-pointer">
                    Mark as read<span className="sr-only">: {i.question}</span>
                  </button>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
    </section>
  );
};
