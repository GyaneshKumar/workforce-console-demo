import React, { useEffect, useRef, useState } from 'react';
import {
  Boxes,
  ChevronDown,
  ChevronUp,
  MessageSquareText,
  Receipt,
  RotateCcw,
  Send,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { FLOWS } from '../data/mockData';
import { FlowId, LlmMode, RouteId } from '../types/console';

interface AskPageProps {
  flowId?: FlowId;
  llmMode: LlmMode;
  tourTargetId?: string;
  onOpenEmployeeProfile?: (employeeIdOrTitle: string) => void;
  onNavigate?: (route: RouteId) => void;
}

export type AskProcess = 'Inventory' | 'Source to Pay' | 'Trade compliance';

interface SuggestedQuestion {
  id: string;
  question: string;
  process: AskProcess;
}

interface ChatMessage {
  id: string;
  sender: 'user' | 'assistant';
  text: string;
  timestamp: string;
  process?: AskProcess;
  sourceNote?: string;
  actorName?: string;
}

interface RecordedAnswer {
  keywords: string[];
  process: AskProcess;
  prompt: string;
  answer: string;
  sourceNote: string;
  actorName: string;
}

const SUGGESTED_QUESTIONS: SuggestedQuestion[] = [
  {
    id: 'sq-1',
    question: 'Why is NVK-IC-2207 short at Plant North?',
    process: 'Inventory',
  },
  {
    id: 'sq-2',
    question: 'Which invoices are on hold and why?',
    process: 'Source to Pay',
  },
  {
    id: 'sq-3',
    question: 'What duty did we not expect this month?',
    process: 'Trade compliance',
  },
  {
    id: 'sq-4',
    question: 'Which suppliers are blocked for payment?',
    process: 'Source to Pay',
  },
  {
    id: 'sq-5',
    question: 'What stock is at risk in the next 3 weeks?',
    process: 'Inventory',
  },
  {
    id: 'sq-6',
    question: 'Which parts have no origin declaration?',
    process: 'Trade compliance',
  },
  {
    id: 'sq-7',
    question: 'Which steps in Trade compliance are live today?',
    process: 'Trade compliance',
  },
  {
    id: 'sq-8',
    question: 'What is in this week’s trade compliance brief?',
    process: 'Trade compliance',
  },
];

const RECORDED_ANSWERS: RecordedAnswer[] = [
  {
    keywords: ['short at plant north', 'nvk-ic-2207 short', 'why is nvk', 'shortage requisition'],
    process: 'Inventory',
    prompt: 'Why is NVK-IC-2207 short at Plant North?',
    answer:
      'Inventory risk analyst projected that Plant North will exhaust safety stock for NVK-IC-2207 driver chips (for the NX-800 module) in 3 weeks because the incumbent supplier is on allocation. Replenishment planner raised a shortage requisition for 10,000 units ($42,000 illustrative) and handed off to Source to Pay 1.2 to secure second-source allocation from Tembusu Microdevices.',
    sourceNote: 'Answered by Inventory enquiries assistant · Grounded in Plant North stock positions & Inventory risk analyst cover model',
    actorName: 'Inventory risk analyst',
  },
  {
    keywords: ['invoices are on hold', 'invoices on hold', 'which invoices', 'hold and why'],
    process: 'Source to Pay',
    prompt: 'Which invoices are on hold and why?',
    answer:
      '1 invoice is currently held: PO-4471 from Tembusu Microdevices Sdn Bhd ($42,000 illustrative) on lot L-2211. While the PO, goods receipt (10,000 units), and invoice amounts match cleanly, the customs entry carried an unexpected $10,500 (illustrative) duty charge under HTS 8542.39 due to wafer fabrication in China. The invoice is held for David Patel (AP lead) to approve the broker correction.',
    sourceNote: 'Answered from Pay 6.1 four-way match register & customs variance audit',
    actorName: 'Exceptions analyst',
  },
  {
    keywords: ['duty did we not expect', 'duty not expect', 'unexpected duty', 'customs duty', '10,500'],
    process: 'Trade compliance',
    prompt: 'What duty did we not expect this month?',
    answer:
      '$10,500 of unexpected additional customs duty was assessed on customs entry for PO-4471 / Lot L-2211 (10,000 × NVK-IC-2207 driver chips). Norvik\'s landed cost model anticipated $0 duty under Malaysia origin, but the customs broker filed country of origin as China because the raw silicon wafer was manufactured in Wuxi. Trade compliance analyst has drafted a broker correction dossier to recover or adjust the duty.',
    sourceNote: 'Answered from Trade compliance customs entry audit (HTS 8542.39)',
    actorName: 'Trade compliance analyst',
  },
  {
    keywords: ['suppliers are blocked', 'blocked for payment', 'tembusu blocked', 'supplier blocked'],
    process: 'Source to Pay',
    prompt: 'Which suppliers are blocked for payment?',
    answer:
      'Tembusu Microdevices Sdn Bhd is currently marked "Payment blocked" on supplier onboarding (Source 2.7, case S2P-6104). They completed sanctions, tax, and adverse media checks, but payment release remains strictly blocked until Rafael Costa (Supplier master lead) completes bank account callback verification.',
    sourceNote: 'Answered from Source 2.7 supplier master & segregation-of-duties policy',
    actorName: 'Onboarding specialist',
  },
  {
    keywords: ['stock is at risk', 'stock at risk', 'next 3 weeks', 'risk in the next'],
    process: 'Inventory',
    prompt: 'What stock is at risk in the next 3 weeks?',
    answer:
      'NVK-IC-2207 driver chips for the NX-800 module are the primary critical stock at risk, with Plant North days-of-cover dropping below the 14-day safety threshold in 3 weeks ($186,000 value at risk). Plant Central and Plant South currently maintain 28+ days of cover with no stockout risk detected.',
    sourceNote: 'Answered from Inventory risk analyst 30-day projected cover model',
    actorName: 'Inventory risk analyst',
  },
  {
    keywords: ['no origin declaration', 'origin declaration', 'which parts have no origin', 'parts have no origin'],
    process: 'Trade compliance',
    prompt: 'Which parts have no origin declaration?',
    answer:
      'Lot L-2211 (10,000 units of NVK-IC-2207 driver chips at Plant North) had an origin discrepancy where supplier Tembusu Microdevices declared Malaysia assembly, but the wafer lacked a certified country-of-origin certificate for its sub-tier fabrication. Trade compliance analyst requested formal wafer fab origin documentation to resolve the conflict.',
    sourceNote: 'Answered from Trade compliance origin dossier & lot stewardship hold (Mei Tanaka)',
    actorName: 'Trade compliance analyst',
  },
  {
    keywords: ['replenishment planner release without a person', 'release without a person', 'without a person today'],
    process: 'Inventory',
    prompt: 'What did the Replenishment planner release without a person today?',
    answer:
      'When a cycle runs, the Replenishment planner auto-releases routine replenishment orders under $4,000 that pass Inventory data quality analyst and Inventory risk analyst checks—typically 3 standard consumables orders per cycle totaling ~$5,840 (illustrative).',
    sourceNote: 'Answered by Inventory enquiries assistant · Grounded in Replenishment planner autonomy policy',
    actorName: 'Replenishment planner',
  },
  {
    keywords: ['steps in norvik source to pay are live', 'steps are live', 'live right now'],
    process: 'Source to Pay',
    prompt: 'Which steps in Norvik Source to Pay are live right now?',
    answer:
      'Two of the sixteen steps are live today: Source 2.7 (Supplier onboarding, run by Onboarding specialist) and Pay 6.1 (Four-way match: PO, receipt, invoice, customs entry, run by Exceptions analyst). The remaining 14 steps are marked Not onboarded yet.',
    sourceNote: 'Answered from Norvik Technologies flow registry',
    actorName: 'Exceptions analyst',
  },
  {
    keywords: ['savings are projected', 'pay 6.2 onboarded', 'early-payment discount'],
    process: 'Source to Pay',
    prompt: 'What savings are projected when Pay 6.2 is onboarded?',
    answer:
      'Onboarding Payments & close analyst on Pay 6.2 is projected at ~$48,000/yr in early-payment discount capture (illustrative), subject to Controller sign-off.',
    sourceNote: 'Projection labelled illustrative · Norvik Technologies business case',
    actorName: 'Exceptions analyst',
  },
  {
    keywords: ['trade compliance are live', 'steps in trade compliance', '11 steps', 'trade stages'],
    process: 'Trade compliance',
    prompt: 'Which steps in Trade compliance are live today?',
    answer:
      'Three of the eleven Trade compliance steps across four stages (Classify, Screen, Import and duty, Watch and report) are live today: 2.2 Ownership screening (50% rule), 2.3 Country-of-origin declaration from supplier, and 3.2 Duty variance review (linked to Source to Pay 2.4, 2.7, and 6.1) — all run by the shared Trade compliance analyst. The other 8 steps — including Classification assistant (1.1, 4.2), Screening specialist (2.1, 4.1), and Customs entry checker (3.1) — are designed.',
    sourceNote: 'Answered from Trade compliance flow registry (Priya Raman, Trade compliance lead)',
    actorName: 'Trade compliance analyst',
  },
  {
    keywords: ['trade compliance brief', 'weekly trade', '37 screenings', 'tariff watch'],
    process: 'Trade compliance',
    prompt: 'What is in this week’s trade compliance brief?',
    answer:
      'This week’s Trade compliance brief records 37 beneficial-ownership & origin screenings cleared, 0 restricted-party hits, 1 duty variance caught before payment ($10,500 illustrative on PO-4471 / Lot L-2211, case TC-3101), and 1 active tariff watch item (TC-4101 monitoring HTS 8542 semiconductor subheadings).',
    sourceNote: 'Answered from Trade compliance weekly brief · Verified by Supervisor',
    actorName: 'Trade compliance analyst',
  },
  {
    keywords: ['tc-3101', 'tc-4101', 'tc-1102', 'tc-2104', 'tc-2105', 'tc-3102', 'broker correction'],
    process: 'Trade compliance',
    prompt: 'What open Trade compliance cases need attention?',
    answer:
      'Two Trade compliance cases are open: TC-3101 (Needs a person, High — Priya Raman) covers the $10,500 (illustrative) Lot L-2211 China wafer-origin duty variance and broker correction above $1,000; TC-4101 (In progress, Medium) tracks an HTS 8542 semiconductor tariff change watch. Four historical cases (TC-1102, TC-2104, TC-2105, TC-3102) are resolved.',
    sourceNote: 'Answered from Trade compliance case register (TC-3101, TC-4101)',
    actorName: 'Trade compliance analyst',
  },
];

const INITIAL_MESSAGES: ChatMessage[] = [
  {
    id: 'm-welcome',
    sender: 'assistant',
    text: "Good morning. I answer questions across Inventory, Source to Pay, and Trade compliance, using this week's records. Ask a question below or choose from the suggested questions.",
    timestamp: '08:30',
    sourceNote: "Answer from this week's records",
    actorName: 'Workforce Console',
  },
];

export const AskPage: React.FC<AskPageProps> = ({
  llmMode,
  tourTargetId,
}) => {
  const [messages, setMessages] = useState<ChatMessage[]>(INITIAL_MESSAGES);
  const [inputValue, setInputValue] = useState('');
  const [activeProcessFilter, setActiveProcessFilter] = useState<'All' | AskProcess>('All');
  const [builderOpen, setBuilderOpen] = useState(false);

  // Structured query builder state
  const [builderSubject, setBuilderSubject] = useState('Days of cover');
  const [builderScope, setBuilderScope] = useState('Plant North');
  const [builderTimeframe, setBuilderTimeframe] = useState('Current cycle');

  const chatBottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    chatBottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleAsk = (query: string, explicitProcess?: AskProcess) => {
    const trimmed = query.trim();
    if (!trimmed) return;

    const userMessage: ChatMessage = {
      id: `u-${Date.now()}`,
      sender: 'user',
      text: trimmed,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };

    if (llmMode === 'Off') {
      const assistantMessage: ChatMessage = {
        id: `a-${Date.now() + 1}`,
        sender: 'assistant',
        text: 'Language model is currently set to Off in Demo controls. Deterministic ledger lookups remain available via "Build the query yourself" or by switching Language model to Recorded or Live.',
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        process: explicitProcess ?? 'Inventory',
        sourceNote: 'Deterministic policy notice',
        actorName: 'Workforce Console',
      };
      setMessages((prev) => [...prev, userMessage, assistantMessage]);
      setInputValue('');
      return;
    }

    const lower = trimmed.toLowerCase();

    // Match against recorded answers
    const matched = RECORDED_ANSWERS.find(
      (rec) =>
        rec.keywords.some((kw) => lower.includes(kw)) ||
        rec.prompt.toLowerCase().includes(lower) ||
        lower.includes(rec.prompt.toLowerCase().slice(0, 16))
    );

    let assistantMessage: ChatMessage;

    if (matched) {
      assistantMessage = {
        id: `a-${Date.now() + 1}`,
        sender: 'assistant',
        text: matched.answer,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        process: matched.process,
        sourceNote: matched.sourceNote,
        actorName: matched.actorName,
      };
    } else {
      // Intelligent fallback grounded in the Norvik multi-process operational state
      let inferredProcess: AskProcess = explicitProcess ?? 'Inventory';
      let answerText = '';
      let sourceNote = '';
      let actorName = 'Workforce Console';

      if (
        lower.includes('duty') ||
        lower.includes('tariff') ||
        lower.includes('customs') ||
        lower.includes('origin') ||
        lower.includes('china') ||
        lower.includes('malaysia') ||
        lower.includes('hts') ||
        lower.includes('trade') ||
        lower.includes('screening') ||
        lower.includes('50% rule') ||
        lower.includes('tc-') ||
        lower.includes('classification assistant') ||
        lower.includes('priya')
      ) {
        inferredProcess = 'Trade compliance';
        actorName = 'Trade compliance analyst';
        answerText =
          'Trade compliance records cover 4 stages (Classify, Screen, Import and duty, Watch and report) with 37 screenings cleared, 0 restricted-party hits, 1 tariff watch (TC-4101 on HTS 8542), and 1 open duty variance (TC-3101: $10,500 illustrative on Lot L-2211, awaiting Priya Raman / AP broker correction sign-off above $1,000).';
        sourceNote = 'Grounded in Trade compliance ledger & weekly brief';
      } else if (
        lower.includes('invoice') ||
        lower.includes('po') ||
        lower.includes('supplier') ||
        lower.includes('tembusu') ||
        lower.includes('pay') ||
        lower.includes('match')
      ) {
        inferredProcess = 'Source to Pay';
        actorName = 'Exceptions analyst';
        answerText =
          'Norvik Source to Pay records confirm Source 2.7 (Onboarding specialist) and Pay 6.1 (Exceptions analyst four-way match) are live. 148 routine invoices were matched and paid touchless within tolerance; PO-4471 remains held for the $10,500 duty variance approval.';
        sourceNote = 'Grounded in Pay 6.1 four-way match ledger';
      } else {
        inferredProcess = 'Inventory';
        actorName = 'Inventory risk analyst';
        answerText =
          'Inventory ledgers confirm 212 stock checks completed across Plant North, Plant Central, and Plant South. Plant North maintains safety cover with a 10,000-unit NVK-IC-2207 driver chip shortage requisition raised for Source to Pay 1.2 hand-off.';
        sourceNote = 'Grounded in trusted plant inventory balances';
      }

      assistantMessage = {
        id: `a-${Date.now() + 1}`,
        sender: 'assistant',
        text: answerText,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        process: inferredProcess,
        sourceNote,
        actorName,
      };
    }

    setMessages((prev) => [...prev, userMessage, assistantMessage]);
    setInputValue('');
  };

  const handleStructuredSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const query = `${builderSubject} · ${builderScope} · ${builderTimeframe}`;

    let process: AskProcess = 'Inventory';
    let answer = '';
    if (builderSubject.includes('Duty') || builderSubject.includes('Customs')) {
      process = 'Trade compliance';
      answer = `Deterministic trade query for ${builderSubject} in ${builderScope} (${builderTimeframe}): $10,500 additional duty assessed under HTS 8542.39 on PO-4471. Sub-tier wafer origin in China requires broker correction sign-off.`;
    } else if (builderSubject.includes('Invoice') || builderSubject.includes('Supplier')) {
      process = 'Source to Pay';
      answer = `Deterministic procurement query for ${builderSubject} in ${builderScope} (${builderTimeframe}): Source 2.7 shows supplier Tembusu Microdevices cleared sanctions; Pay 6.1 shows 148 matched invoices and 1 duty hold.`;
    } else {
      process = 'Inventory';
      answer = `Deterministic inventory query for ${builderSubject} in ${builderScope} (${builderTimeframe}): 1,420 SKU-plant positions validated; Plant North 3-week shortage detected for NVK-IC-2207; Replenishment planner auto-released routine orders under $4,000.`;
    }

    const userMessage: ChatMessage = {
      id: `u-${Date.now()}`,
      sender: 'user',
      text: `Structured query: ${query}`,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };

    const assistantMessage: ChatMessage = {
      id: `a-${Date.now() + 1}`,
      sender: 'assistant',
      text: answer,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      process,
      sourceNote: 'Structured ledger query · Deterministic output',
      actorName: 'Workforce Console',
    };

    setMessages((prev) => [...prev, userMessage, assistantMessage]);
    setBuilderOpen(false);
  };

  const filteredSuggested = SUGGESTED_QUESTIONS.filter(
    (q) => activeProcessFilter === 'All' || q.process === activeProcessFilter
  );

  const getProcessChip = (proc?: AskProcess) => {
    if (!proc) return null;
    let dotClass = 'wc-dot-sage';
    if (proc === 'Source to Pay') dotClass = 'wc-dot-navy';
    if (proc === 'Trade compliance') dotClass = 'wc-dot-tan';

    return (
      <span className="wc-badge shrink-0 py-0.5 px-2.5 text-[11px] font-medium">
        <span className={`wc-dot ${dotClass}`} />
        <span>{proc}</span>
      </span>
    );
  };

  const highlightStyle =
    tourTargetId === 'ask-region'
      ? { outline: '3px solid var(--wc-primary)', outlineOffset: '4px' }
      : undefined;

  return (
    <div id="ask-region" style={highlightStyle} className="max-w-5xl mx-auto space-y-5">
      {/* Header Card */}
      <section className="wc-card p-5 sm:p-6 space-y-3 min-w-0">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <div className="flex items-center gap-2 text-[12px] font-medium" style={{ color: 'var(--wc-navy-muted)' }}>
              <span>Workforce Console</span>
              <span>·</span>
              <span>Cross-process intelligence</span>
            </div>
            <h1 className="font-display text-[26px] font-medium leading-tight">Ask</h1>
            <p className="text-[14px]" style={{ color: 'var(--wc-navy-muted)' }}>
              Read-only answers across Inventory, Source to Pay, and Trade compliance, using this week&apos;s records.
            </p>
          </div>

          <button
            type="button"
            onClick={() => setMessages(INITIAL_MESSAGES)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[12px] font-medium wc-btn-outline cursor-pointer self-start sm:self-auto shrink-0"
            title="Reset conversation"
          >
            <RotateCcw size={14} />
            <span>Clear thread</span>
          </button>
        </div>

        {/* Suggested Questions Section */}
        <div className="pt-3 space-y-2.5" style={{ borderTop: '1px solid var(--wc-border)' }}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-[12px] font-semibold tracking-wide uppercase" style={{ color: 'var(--wc-navy-muted)' }}>
              Suggested questions
            </div>
            {/* Filter pills */}
            <div className="flex flex-wrap gap-1 text-[11px]">
              {(['All', 'Inventory', 'Source to Pay', 'Trade compliance'] as const).map((filter) => {
                const active = activeProcessFilter === filter;
                return (
                  <button
                    key={filter}
                    type="button"
                    onClick={() => setActiveProcessFilter(filter)}
                    className="px-2.5 py-1 rounded-full font-medium transition-colors cursor-pointer"
                    style={{
                      backgroundColor: active ? 'var(--wc-primary)' : 'transparent',
                      color: active ? 'var(--wc-card)' : 'var(--wc-navy-muted)',
                      border: active ? '1px solid var(--wc-primary)' : '1px solid var(--wc-border)',
                    }}
                  >
                    {filter}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {filteredSuggested.map((sq) => (
              <button
                key={sq.id}
                type="button"
                onClick={() => handleAsk(sq.question, sq.process)}
                className="text-left p-3 wc-tile-cream flex flex-col justify-between gap-2 cursor-pointer transition-all hover:bg-[var(--wc-hover)] min-w-0"
              >
                <div className="text-[13px] font-medium leading-snug line-clamp-2">
                  {sq.question}
                </div>
                <div className="flex items-center justify-between gap-2">
                  {getProcessChip(sq.process)}
                  <span className="text-[11px]" style={{ color: 'var(--wc-navy-muted)' }}>
                    Ask →
                  </span>
                </div>
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Chat Messages Thread */}
      <section className="wc-card p-5 sm:p-6 space-y-4 min-w-0">
        <div className="space-y-4 min-h-[280px] max-h-[520px] overflow-y-auto pr-1">
          {messages.map((msg) => {
            if (msg.sender === 'user') {
              return (
                <div key={msg.id} className="flex justify-end">
                  <div
                    className="max-w-[85%] sm:max-w-[75%] p-3.5 wc-control space-y-1"
                    style={{
                      backgroundColor: 'var(--wc-surface-subtle)',
                      border: '1px solid var(--wc-border-strong)',
                      color: 'var(--wc-navy)',
                    }}
                  >
                    <div className="text-[14px] leading-relaxed font-medium">
                      {msg.text}
                    </div>
                    <div className="text-[11px] text-right" style={{ color: 'var(--wc-navy-muted)' }}>
                      {msg.timestamp}
                    </div>
                  </div>
                </div>
              );
            }

            return (
              <div key={msg.id} className="flex justify-start">
                <div className="max-w-[95%] sm:max-w-[85%] wc-tile-blue p-4 space-y-2.5 min-w-0">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      {getProcessChip(msg.process)}
                      <span className="text-[12px] font-medium truncate" style={{ color: 'var(--wc-navy)' }}>
                        {msg.actorName ?? 'Digital employee'}
                      </span>
                    </div>
                    <span className="text-[11px] tabular-nums shrink-0" style={{ color: 'var(--wc-navy-muted)' }}>
                      {msg.timestamp}
                    </span>
                  </div>

                  <p className="text-[14px] leading-relaxed">{msg.text}</p>

                  {msg.sourceNote && (
                    <div
                      className="pt-2 flex items-center gap-2 text-[12px]"
                      style={{ borderTop: '1px solid var(--wc-border)', color: 'var(--wc-navy-muted)' }}
                    >
                      <span className="wc-dot wc-dot-sage shrink-0" />
                      <span className="truncate">{msg.sourceNote}</span>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
          <div ref={chatBottomRef} />
        </div>

        {/* Input Bar */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleAsk(inputValue);
          }}
          className="pt-3 flex flex-col sm:flex-row gap-2.5"
          style={{ borderTop: '1px solid var(--wc-border)' }}
        >
          <div className="relative flex-1 min-w-0">
            <input
              type="text"
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              placeholder="Ask about inventory cover, invoice holds, supplier status, or customs duty..."
              className="w-full px-4 py-2.5 pr-9 text-[14px] wc-control"
              style={{
                backgroundColor: 'var(--wc-card)',
                border: '1px solid var(--wc-border-strong)',
                color: 'var(--wc-navy)',
              }}
            />
            {inputValue && (
              <button
                type="button"
                onClick={() => setInputValue('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[13px] text-gray-400 hover:text-gray-600"
                aria-label="Clear input"
              >
                ×
              </button>
            )}
          </div>
          <button
            type="submit"
            disabled={!inputValue.trim()}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-[13px] font-medium wc-btn-primary cursor-pointer disabled:opacity-50 shrink-0"
          >
            <Send size={16} />
            <span>Ask</span>
          </button>
        </form>
      </section>

      {/* Collapsible Deterministic Structured Query Builder */}
      <section className="wc-card p-5 space-y-3">
        <button
          type="button"
          onClick={() => setBuilderOpen((prev) => !prev)}
          className="w-full flex items-center justify-between text-left cursor-pointer"
        >
          <div>
            <h3 className="font-display text-[18px] font-medium leading-snug">
              Build the query yourself
            </h3>
            <p className="text-[12px]" style={{ color: 'var(--wc-navy-muted)' }}>
              Pick a process, a measure and a filter
            </p>
          </div>
          <span className="p-1 rounded text-gray-500">
            {builderOpen ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
          </span>
        </button>

        {builderOpen && (
          <form onSubmit={handleStructuredSubmit} className="pt-2 grid grid-cols-1 sm:grid-cols-3 gap-3">
            <label className="space-y-1 text-[12px]">
              <span className="font-medium block" style={{ color: 'var(--wc-navy-muted)' }}>
                Subject
              </span>
              <select
                value={builderSubject}
                onChange={(e) => setBuilderSubject(e.target.value)}
                className="w-full px-3 py-2 text-[13px] font-medium wc-control"
                style={{
                  backgroundColor: 'var(--wc-card)',
                  border: '1px solid var(--wc-border-strong)',
                  color: 'var(--wc-navy)',
                }}
              >
                <option value="Days of cover">Days of cover (Inventory)</option>
                <option value="Lot origin holds">Lot origin holds (Trade)</option>
                <option value="Shortage requisitions">Shortage requisitions (Inventory)</option>
                <option value="Supplier onboarding">Supplier onboarding (Source to Pay)</option>
                <option value="Four-way match">Four-way match (Source to Pay)</option>
                <option value="Customs duty variances">Customs duty variances (Trade)</option>
              </select>
            </label>

            <label className="space-y-1 text-[12px]">
              <span className="font-medium block" style={{ color: 'var(--wc-navy-muted)' }}>
                Scope
              </span>
              <select
                value={builderScope}
                onChange={(e) => setBuilderScope(e.target.value)}
                className="w-full px-3 py-2 text-[13px] font-medium wc-control"
                style={{
                  backgroundColor: 'var(--wc-card)',
                  border: '1px solid var(--wc-border-strong)',
                  color: 'var(--wc-navy)',
                }}
              >
                <option value="All plants">All plants</option>
                <option value="Plant North">Plant North</option>
                <option value="Plant Central">Plant Central</option>
                <option value="Plant South">Plant South</option>
                <option value="Source 2.7">Source 2.7</option>
                <option value="Pay 6.1">Pay 6.1</option>
              </select>
            </label>

            <label className="space-y-1 text-[12px]">
              <span className="font-medium block" style={{ color: 'var(--wc-navy-muted)' }}>
                Timeframe
              </span>
              <select
                value={builderTimeframe}
                onChange={(e) => setBuilderTimeframe(e.target.value)}
                className="w-full px-3 py-2 text-[13px] font-medium wc-control"
                style={{
                  backgroundColor: 'var(--wc-card)',
                  border: '1px solid var(--wc-border-strong)',
                  color: 'var(--wc-navy)',
                }}
              >
                <option value="Current cycle">Current cycle</option>
                <option value="Today">Today</option>
                <option value="Last 7 days">Last 7 days</option>
                <option value="Last 30 days">Last 30 days</option>
              </select>
            </label>

            <div className="sm:col-span-3 flex justify-end pt-1">
              <button
                type="submit"
                className="px-4 py-2 text-[12px] font-medium wc-btn-outline cursor-pointer"
              >
                Run structured query
              </button>
            </div>
          </form>
        )}
      </section>
    </div>
  );
};
