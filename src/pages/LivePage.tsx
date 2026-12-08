import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  CircleAlert,
  ExternalLink,
  Loader2,
  OctagonPause,
  Play,
  PlayCircle,
  RotateCcw,
  User,
  X,
  XCircle,
} from 'lucide-react';
import {
  live,
  odooLink,
  usd,
  type LiveAudit,
  type LiveCase,
  type LiveOverview,
  type LivePerson,
} from '../integrations/liveClient';

// Live operations: the six digital employees working on Norvik's records in the Odoo
// sandbox. Every figure on this page is read from Odoo or from the agents' own audit;
// hours returned are illustrative (minutes a person would spend by hand).

const muted: React.CSSProperties = { color: 'var(--wc-muted)' };

const TIER_CHIP: Record<string, string> = {
  'Acts within policy': 'wc-chip wc-chip-ok',
  'Recommends, person approves': 'wc-chip wc-chip-primary',
  'People decide': 'wc-chip wc-chip-amber',
};

const STATUS_CHIP: Record<string, string> = {
  'Done by agent': 'wc-chip wc-chip-ok',
  'Waiting on supplier': 'wc-chip wc-chip-neutral',
  'To decide': 'wc-chip wc-chip-amber',
  Approved: 'wc-chip wc-chip-primary',
  Rejected: 'wc-chip wc-chip-neutral',
  Failed: 'wc-chip wc-chip-bad',
};

const AGENT_ORDER = ['sourcing-analyst', 'onboarding-specialist', 'buying-assistant', 'receiving-clerk', 'exceptions-analyst', 'payments-analyst'];

const timeOf = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

const CheckIcon: React.FC<{ result: 'pass' | 'fail' | 'warn' }> = ({ result }) =>
  result === 'pass' ? (
    <CheckCircle2 size={16} style={{ color: 'var(--wc-ok)' }} aria-label="Passed" />
  ) : result === 'warn' ? (
    <CircleAlert size={16} style={{ color: 'var(--wc-accent)' }} aria-label="Warning" />
  ) : (
    <XCircle size={16} style={{ color: 'var(--wc-bad)' }} aria-label="Failed" />
  );

const Kpi: React.FC<{ label: string; value: string; note: string }> = ({ label, value, note }) => (
  <div className="wc-card p-4 min-w-0">
    <div className="text-[12.5px] font-medium" style={muted}>
      {label}
    </div>
    <div className="text-[24px] font-semibold tabular-nums mt-1 wc-wrap-anywhere">{value}</div>
    <div className="text-[12px] mt-1 wc-wrap-anywhere" style={muted}>
      {note}
    </div>
  </div>
);

interface CasePanelProps {
  c: LiveCase;
  odooUrl: string | null;
  person: LivePerson | null;
  busy: boolean;
  error: string | null;
  onDecide: (optionId: string, note: string) => void;
  onClose: () => void;
  agentName: string;
}

const CasePanel: React.FC<CasePanelProps> = ({ c, odooUrl, person, busy, error, onDecide, onClose, agentName }) => {
  const [note, setNote] = useState('');
  const open = c.status === 'To decide';
  const canDecide = open && person && person.roleId === c.decidingRoleId;
  return (
    <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-labelledby="live-case-title">
      <button type="button" className="absolute inset-0" style={{ background: 'var(--wc-tour-scrim)' }} aria-label="Close" onClick={onClose} />
      <div className="relative h-full w-full max-w-[640px] overflow-y-auto" style={{ background: 'var(--wc-card)', borderLeft: '1px solid var(--wc-line)' }}>
        <div className="p-6 space-y-5">
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-1 min-w-0">
              <div className="text-[12.5px]" style={muted}>
                {c.id} · {c.stageLine} · raised by {agentName} at {timeOf(c.createdAt)}
              </div>
              <h2 id="live-case-title" className="font-display text-[22px] font-medium wc-wrap-anywhere">
                {c.title}
              </h2>
              <div className="flex flex-wrap gap-2 pt-1">
                <span className={STATUS_CHIP[c.status]}>{c.status}</span>
                <span className={TIER_CHIP[c.tier]}>{c.tier}</span>
                {c.amount !== undefined && <span className="wc-badge-data">{usd(c.amount, 2)}</span>}
              </div>
            </div>
            <button type="button" className="wc-btn-outline p-2" onClick={onClose} aria-label="Close case">
              <X size={16} />
            </button>
          </div>

          <p className="text-[14.5px] wc-wrap-anywhere">{c.summary}</p>

          <section className="space-y-2" aria-label="Checks">
            <h3 className="text-[13px] font-semibold" style={muted}>
              What the digital employee checked
            </h3>
            <ul className="space-y-2">
              {c.checks.map((k, i) => (
                <li key={`${k.label}-${i}`} className="flex gap-2 items-start">
                  <span className="mt-[2px]">
                    <CheckIcon result={k.result} />
                  </span>
                  <span className="min-w-0">
                    <span className="text-[14px] font-medium">{k.label}</span>
                    <span className="block text-[13px] wc-wrap-anywhere" style={muted}>
                      {k.detail}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          </section>

          {c.facts.length > 0 && (
            <section aria-label="Facts">
              <table className="wc-table">
                <tbody>
                  {c.facts.map((f, i) => (
                    <tr key={`${f.label}-${i}`}>
                      <td className="py-2 pr-4 text-[13px]" style={muted}>
                        {f.label}
                      </td>
                      <td className="py-2 text-[14px] tabular-nums wc-wrap-anywhere">{f.value}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          )}

          <section className="space-y-2" aria-label="Records in Odoo">
            <h3 className="text-[13px] font-semibold" style={muted}>
              Records in Odoo
            </h3>
            <div className="flex flex-wrap gap-2">
              {c.records.map((r) => {
                const href = odooLink(odooUrl, r);
                return href ? (
                  <a key={`${r.model}-${r.id}`} className="wc-badge-data hover:underline" href={href} target="_blank" rel="noreferrer">
                    {r.label} <ExternalLink size={12} />
                  </a>
                ) : (
                  <span key={`${r.model}-${r.id}`} className="wc-badge-data">
                    {r.label}
                  </span>
                );
              })}
            </div>
          </section>

          {open ? (
            <section className="wc-banner-blue p-4 space-y-3" aria-label="Decision">
              <div>
                <div className="text-[12.5px] font-semibold" style={{ color: 'var(--wc-primary)' }}>
                  Recommendation
                </div>
                <div className="text-[15px] font-medium wc-wrap-anywhere">{c.recommendation}</div>
                <div className="text-[13px] mt-1" style={muted}>
                  Decided by the {c.decidingRoleName}
                  {c.requestedBy ? `. Raised by ${c.requestedBy.name}, who may not decide it.` : '.'}
                </div>
              </div>
              {!canDecide && (
                <div className="text-[13px] flex gap-2 items-start">
                  <AlertTriangle size={15} style={{ color: 'var(--wc-accent)' }} className="mt-[2px] shrink-0" />
                  <span>
                    {person ? `You are acting as ${person.name} (${person.roleName}).` : 'Choose who you are acting as.'} Switch to the{' '}
                    {c.decidingRoleName} at the top of the page to decide this case.
                  </span>
                </div>
              )}
              <label className="block text-[13px]">
                <span style={muted}>Note (optional)</span>
                <textarea
                  className="wc-control w-full mt-1 p-2 text-[14px]"
                  rows={2}
                  value={note}
                  maxLength={500}
                  onChange={(e) => setNote(e.target.value)}
                />
              </label>
              <div className="space-y-2">
                {c.options?.map((o) => (
                  <button
                    key={o.id}
                    type="button"
                    disabled={!canDecide || busy}
                    className={`${o.id === c.recommendedOptionId ? 'wc-btn-primary' : 'wc-btn-outline'} w-full text-left px-3 py-2`}
                    onClick={() => onDecide(o.id, note)}
                  >
                    <span className="block text-[14px] font-semibold">{o.label}</span>
                    <span className="block text-[12.5px] opacity-80">{o.effect}</span>
                  </button>
                ))}
              </div>
              {busy && (
                <div className="text-[13px] flex items-center gap-2" style={muted}>
                  <Loader2 size={14} className="animate-spin" /> Writing to Odoo…
                </div>
              )}
              {error && <div className="wc-banner-brick p-3 text-[13px]">{error}</div>}
            </section>
          ) : (
            <section className="wc-banner-sage p-4 space-y-1" aria-label="Outcome">
              <div className="text-[12.5px] font-semibold" style={{ color: 'var(--wc-ok)' }}>
                {c.decidedBy ? `Decided by ${c.decidedBy.name} (${c.decidedBy.roleName})` : 'Done within policy'}
                {c.decidedAt ? ` at ${timeOf(c.decidedAt)}` : ''}
              </div>
              {c.decision && <div className="text-[14px] font-medium">{c.decision}</div>}
              {c.outcome && <div className="text-[14px] wc-wrap-anywhere">{c.outcome}</div>}
              {c.decisionNote && (
                <div className="text-[13px]" style={muted}>
                  Note: {c.decisionNote}
                </div>
              )}
            </section>
          )}
        </div>
      </div>
    </div>
  );
};

export const LivePage: React.FC<{ currentUserName: string }> = ({ currentUserName }) => {
  const [overview, setOverview] = useState<LiveOverview | null>(null);
  const [cases, setCases] = useState<LiveCase[]>([]);
  const [audit, setAudit] = useState<LiveAudit[]>([]);
  const [people, setPeople] = useState<LivePerson[]>([]);
  const [personId, setPersonId] = useState<string>('');
  const [loadError, setLoadError] = useState<string | null>(null);
  const [running, setRunning] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [decideBusy, setDecideBusy] = useState(false);
  const [decideError, setDecideError] = useState<string | null>(null);
  const [filter, setFilter] = useState<string>('all');
  const [showAll, setShowAll] = useState(false);

  const refresh = useCallback(async () => {
    try {
      const [o, cs, a] = await Promise.all([live.overview(), live.cases(), live.audit(40)]);
      setOverview(o);
      setCases(cs);
      setAudit(a);
      setLoadError(null);
    } catch (err) {
      setLoadError((err as Error).message);
    }
  }, []);

  useEffect(() => {
    void refresh();
    live
      .people()
      .then((ps) => {
        setPeople(ps);
        const me = ps.find((p) => p.name === currentUserName);
        setPersonId((prev) => prev || me?.personId || 'david-patel');
      })
      .catch(() => undefined);
    const t = window.setInterval(() => void refresh(), 15_000);
    return () => window.clearInterval(t);
  }, [refresh, currentUserName]);

  const person = people.find((p) => p.personId === personId) ?? null;
  const agentName = (id: string) => overview?.agents.find((a) => a.id === id)?.name ?? id;
  const waiting = cases.filter((c) => c.status === 'To decide');
  const mine = waiting.filter((c) => person && c.decidingRoleId === person.roleId);
  const openCase = cases.find((c) => c.id === openId) ?? null;
  const shown = useMemo(
    () => cases.filter((c) => filter === 'all' || c.agentId === filter),
    [cases, filter],
  );

  const runOne = async (id: string) => {
    setRunning(id);
    setMessage(null);
    try {
      if (id === 'cycle') await live.cycle();
      else await live.runAgent(id);
      await refresh();
      setMessage(id === 'cycle' ? 'All six digital employees ran.' : `${agentName(id)} ran.`);
    } catch (err) {
      setMessage((err as Error).message);
    } finally {
      setRunning(null);
    }
  };

  const decide = async (optionId: string, note: string) => {
    if (!openCase || !person) return;
    setDecideBusy(true);
    setDecideError(null);
    try {
      await live.decide(openCase.id, optionId, person.personId, note || undefined);
      await refresh();
    } catch (err) {
      setDecideError((err as Error).message);
    } finally {
      setDecideBusy(false);
    }
  };

  const togglePause = async () => {
    if (!overview) return;
    await live.pause(!overview.paused).catch((e) => setMessage((e as Error).message));
    await refresh();
  };

  const reset = async () => {
    setRunning('reset');
    setMessage('Restoring the Norvik sandbox…');
    try {
      await live.reset();
      await refresh();
      setMessage('Demo reset: Odoo is back to the starting records.');
    } catch (err) {
      setMessage((err as Error).message);
    } finally {
      setRunning(null);
    }
  };

  if (!overview) {
    return (
      <div className="wc-card p-6 space-y-2 max-w-2xl">
        <h2 className="font-display text-[20px] font-medium">Live operations</h2>
        {loadError ? (
          <>
            <p className="text-[14px]">{loadError}</p>
            <p className="text-[13px]" style={muted}>
              Live operations need the Odoo sandbox and the gateway: npm run demo:build once, then npm run gateway.
            </p>
          </>
        ) : (
          <p className="text-[14px] flex items-center gap-2" style={muted}>
            <Loader2 size={15} className="animate-spin" /> Connecting to Odoo…
          </p>
        )}
      </div>
    );
  }

  const k = overview.kpis;
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="wc-chip wc-chip-ok">
              <span className="wc-dot wc-dot-ok" /> Connected to Odoo · Norvik sandbox
            </span>
            {overview.paused && <span className="wc-chip wc-chip-bad">Emergency stop on</span>}
            <span className="text-[12.5px]" style={muted}>
              Fictional data. Every action below reads or writes real records in Odoo.
            </span>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label className="text-[13px] flex items-center gap-2">
            <User size={15} style={muted} />
            <span style={muted}>Acting as</span>
            <select className="wc-control px-2 py-1.5 text-[13.5px]" value={personId} onChange={(e) => setPersonId(e.target.value)}>
              {people.map((p) => (
                <option key={p.personId} value={p.personId}>
                  {p.name} · {p.roleName}
                </option>
              ))}
            </select>
          </label>
          <button type="button" className="wc-btn-primary px-3 py-1.5 text-[13.5px] flex items-center gap-1.5" disabled={Boolean(running) || overview.paused} onClick={() => void runOne('cycle')}>
            {running === 'cycle' ? <Loader2 size={15} className="animate-spin" /> : <PlayCircle size={15} />} Run all digital employees
          </button>
          <button type="button" className="wc-btn-outline px-3 py-1.5 text-[13.5px] flex items-center gap-1.5" onClick={() => void togglePause()}>
            <OctagonPause size={15} /> {overview.paused ? 'Lift emergency stop' : 'Emergency stop'}
          </button>
          {overview.resetAvailable && (
            <button type="button" className="wc-btn-outline px-3 py-1.5 text-[13.5px] flex items-center gap-1.5" disabled={Boolean(running)} onClick={() => void reset()}>
              {running === 'reset' ? <Loader2 size={15} className="animate-spin" /> : <RotateCcw size={15} />} Reset demo
            </button>
          )}
        </div>
      </div>

      {message && (
        <div className="wc-banner-blue px-4 py-2 text-[13.5px] flex justify-between gap-3">
          <span>{message}</span>
          <button type="button" aria-label="Dismiss" onClick={() => setMessage(null)}>
            <X size={14} />
          </button>
        </div>
      )}

      <section aria-label="Measures" className="grid gap-3" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(190px, 1fr))' }}>
        <Kpi label="Touchless rate" value={`${k.touchlessPct}%`} note={`${k.billsLast90d} approved bills, last 90 days`} />
        <Kpi label="Waiting for a person" value={String(k.openExceptions)} note={`${mine.length} for ${person?.roleName ?? 'you'}`} />
        <Kpi label="Approved, not yet paid" value={usd(k.approvedUnpaid)} note={`${k.approvedUnpaidCount} bills · ${usd(k.dueNext7d)} due in 7 days`} />
        <Kpi label="Spend, last 90 days" value={usd(k.spend90d)} note={`${k.suppliers} suppliers on record`} />
        <Kpi label="Work in Odoo now" value={`${k.draftBills} bills`} note={`${k.openOrders} open orders · ${k.purchaseRequests} requests`} />
        <Kpi label="Hours returned" value={`${k.hoursReturned} h`} note={`${k.doneByAgent} items done within policy · illustrative`} />
      </section>

      <section aria-labelledby="live-agents" className="space-y-3">
        <h2 id="live-agents" className="font-display text-[20px] font-medium">
          Digital employees
        </h2>
        <div className="grid gap-3" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))' }}>
          {AGENT_ORDER.map((id) => overview.agents.find((a) => a.id === id))
            .filter((a): a is NonNullable<typeof a> => Boolean(a))
            .map((a) => (
              <div key={a.id} className="wc-card p-4 flex flex-col gap-3 min-w-0">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <Bot size={16} style={{ color: 'var(--wc-primary)' }} />
                      <span className="text-[15px] font-semibold">{a.name}</span>
                    </div>
                    <div className="text-[12.5px] mt-0.5" style={muted}>
                      {a.department} · {a.does}
                    </div>
                  </div>
                  <button
                    type="button"
                    className="wc-btn-outline px-2.5 py-1 text-[13px] flex items-center gap-1 shrink-0"
                    disabled={Boolean(running) || overview.paused}
                    onClick={() => void runOne(a.id)}
                  >
                    {running === a.id ? <Loader2 size={14} className="animate-spin" /> : <Play size={14} />} Run
                  </button>
                </div>
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-md py-2" style={{ background: 'var(--wc-ok-soft)' }}>
                    <div className="text-[18px] font-semibold tabular-nums" style={{ color: 'var(--wc-ok)' }}>
                      {a.doneByAgent}
                    </div>
                    <div className="text-[11.5px]" style={muted}>
                      done within policy
                    </div>
                  </div>
                  <div className="rounded-md py-2" style={{ background: 'var(--wc-accent-soft)' }}>
                    <div className="text-[18px] font-semibold tabular-nums" style={{ color: 'var(--wc-accent-ink)' }}>
                      {a.waiting}
                    </div>
                    <div className="text-[11.5px]" style={muted}>
                      waiting for a person
                    </div>
                  </div>
                  <div className="rounded-md py-2" style={{ background: 'var(--wc-ground)' }}>
                    <div className="text-[18px] font-semibold tabular-nums">{a.hoursReturned} h</div>
                    <div className="text-[11.5px]" style={muted}>
                      returned
                    </div>
                  </div>
                </div>
                <div className="text-[12.5px]" style={muted}>
                  {a.lastRun ? `Last run ${timeOf(a.lastRun.at)}: looked at ${a.lastRun.looked}, ${a.lastRun.note}.` : 'Not run yet.'}
                </div>
              </div>
            ))}
        </div>
      </section>

      <div className="grid gap-4" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(380px, 1fr))' }}>
        <section aria-labelledby="live-waiting" className="wc-card p-4 space-y-3 min-w-0">
          <h2 id="live-waiting" className="font-display text-[18px] font-medium">
            Waiting for a decision ({waiting.length})
          </h2>
          {waiting.length === 0 ? (
            <p className="text-[13.5px]" style={muted}>
              Nothing is waiting. Run the digital employees to pick up new work from Odoo.
            </p>
          ) : (
            <ul className="divide-y" style={{ borderColor: 'var(--wc-line)' }}>
              {waiting.map((c) => (
                <li key={c.id}>
                  <button type="button" className="w-full text-left py-2.5 flex items-start justify-between gap-3 hover:bg-[var(--wc-hover)] px-1 rounded" onClick={() => { setDecideError(null); setOpenId(c.id); }}>
                    <span className="min-w-0">
                      <span className="block text-[14px] font-medium wc-wrap-anywhere">{c.title}</span>
                      <span className="block text-[12.5px] wc-wrap-anywhere" style={muted}>
                        {agentName(c.agentId)} · {c.recommendation} · {c.decidingRoleName}
                      </span>
                    </span>
                    <span className="flex flex-col items-end gap-1 shrink-0">
                      {c.amount !== undefined && <span className="text-[13px] tabular-nums font-semibold">{usd(c.amount)}</span>}
                      {person && c.decidingRoleId === person.roleId && <span className="wc-chip wc-chip-primary">Yours</span>}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section aria-labelledby="live-feed" className="wc-card p-4 space-y-3 min-w-0">
          <h2 id="live-feed" className="font-display text-[18px] font-medium">
            What happened
          </h2>
          {audit.length === 0 ? (
            <p className="text-[13.5px]" style={muted}>
              No activity yet.
            </p>
          ) : (
            <ol className="space-y-2.5 max-h-[420px] overflow-y-auto pr-1">
              {audit.map((e) => (
                <li key={e.seq} className="flex gap-2.5 items-start">
                  <span className="mt-[3px] shrink-0">
                    {e.actor.kind === 'person' ? <User size={14} style={{ color: 'var(--wc-primary)' }} /> : <Bot size={14} style={muted} />}
                  </span>
                  <span className="min-w-0 text-[13px]">
                    <span className="font-semibold">{e.actor.name}</span> · {e.action}
                    <span className="block wc-wrap-anywhere" style={muted}>
                      {timeOf(e.at)}
                      {e.system ? ` · ${e.system}` : ''} · {e.detail}
                      {e.caseId && (
                        <>
                          {' · '}
                          <button type="button" className="underline" onClick={() => setOpenId(e.caseId!)}>
                            {e.caseId}
                          </button>
                        </>
                      )}
                    </span>
                  </span>
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>

      <section aria-labelledby="live-all" className="wc-card p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="live-all" className="font-display text-[18px] font-medium">
            All work ({shown.length})
          </h2>
          <select className="wc-control px-2 py-1.5 text-[13.5px]" value={filter} onChange={(e) => setFilter(e.target.value)} aria-label="Filter by digital employee">
            <option value="all">All digital employees</option>
            {overview.agents.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
        </div>
        <div className="wc-table-wrap">
          <table className="wc-table">
            <thead>
              <tr>
                <th className="py-2 pr-3">Case</th>
                <th className="py-2 pr-3">Work</th>
                <th className="py-2 pr-3">Digital employee</th>
                <th className="py-2 pr-3">Tier</th>
                <th className="py-2 pr-3">Status</th>
                <th className="py-2 pr-3 text-right">Amount</th>
              </tr>
            </thead>
            <tbody>
              {(showAll ? shown : shown.slice(0, 20)).map((c) => (
                <tr key={c.id} className="wc-row-clickable cursor-pointer" onClick={() => { setDecideError(null); setOpenId(c.id); }}>
                  <td className="py-2 pr-3 text-[13px] whitespace-nowrap" style={muted}>
                    {c.id}
                  </td>
                  <td className="py-2 pr-3">
                    <span className="block text-[14px]">{c.title}</span>
                    <span className="block text-[12.5px]" style={muted}>
                      {c.outcome ?? c.recommendation}
                    </span>
                  </td>
                  <td className="py-2 pr-3 text-[13px] whitespace-nowrap">{agentName(c.agentId)}</td>
                  <td className="py-2 pr-3">
                    <span className={TIER_CHIP[c.tier]}>{c.tier}</span>
                  </td>
                  <td className="py-2 pr-3">
                    <span className={STATUS_CHIP[c.status]}>{c.status}</span>
                  </td>
                  <td className="py-2 pr-3 text-right tabular-nums text-[13.5px] whitespace-nowrap">{c.amount !== undefined ? usd(c.amount) : ''}</td>
                </tr>
              ))}
              {shown.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-4 text-[13.5px]" style={muted}>
                    No work yet. Press Run all digital employees.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        {shown.length > 20 && (
          <button type="button" className="wc-btn-outline px-3 py-1.5 text-[13px]" onClick={() => setShowAll((v) => !v)}>
            {showAll ? 'Show the latest 20' : `Show all ${shown.length}`}
          </button>
        )}
      </section>

      {openCase && (
        <CasePanel
          c={openCase}
          odooUrl={overview.odooUrl}
          person={person}
          busy={decideBusy}
          error={decideError}
          agentName={agentName(openCase.agentId)}
          onDecide={(o, n) => void decide(o, n)}
          onClose={() => setOpenId(null)}
        />
      )}
    </div>
  );
};
