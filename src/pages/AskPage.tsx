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

export type AskProcess = 'Source to Pay';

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
    id: 'sq-2',
    question: 'Which invoices are on hold and why?',
    process: 'Source to Pay',
  },
  {
    id: 'sq-4',
    question: 'Which suppliers are blocked for payment?',
    process: 'Source to Pay',
  },
];

const RECORDED_ANSWERS: RecordedAnswer[] = [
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
    keywords: ['suppliers are blocked', 'blocked for payment', 'tembusu blocked', 'supplier blocked'],
    process: 'Source to Pay',
    prompt: 'Which suppliers are blocked for payment?',
    answer:
      'Tembusu Microdevices Sdn Bhd is currently marked "Payment blocked" on supplier onboarding (Source 2.7, case S2P-6104). They completed sanctions, tax, and adverse media checks, but payment release remains strictly blocked until Rafael Costa (Supplier master lead) completes bank account callback verification.',
    sourceNote: 'Answered from Source 2.7 supplier master & segregation-of-duties policy',
    actorName: 'Onboarding specialist',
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
];

const INITIAL_MESSAGES: ChatMessage[] = [
  {
    id: 'm-welcome',
    sender: 'assistant',
    text: "Good morning. I answer questions about Source to Pay, using this week's records. Ask a question below or choose from the suggested questions.",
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
  const [builderOpen, setBuilderOpen] = useState(false);

  // Structured query builder state
  const [builderSubject, setBuilderSubject] = useState('Supplier onboarding');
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
        process: explicitProcess,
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
      // No recorded answer: the Source to Pay summary for invoice and supplier questions,
      // otherwise the unmatched response.
      let answerText =
        'No recorded answer matches this question. Try one of the suggested questions, or build the query yourself below.';
      let sourceNote = 'No matching record';
      let actorName = 'Workforce Console';

      if (
        lower.includes('invoice') ||
        lower.includes('po') ||
        lower.includes('supplier') ||
        lower.includes('tembusu') ||
        lower.includes('pay') ||
        lower.includes('match')
      ) {
        actorName = 'Exceptions analyst';
        answerText =
          'Norvik Source to Pay records confirm Source 2.7 (Onboarding specialist) and Pay 6.1 (Exceptions analyst four-way match) are live. 148 routine invoices were matched and paid touchless within tolerance; PO-4471 remains held for the $10,500 duty variance approval.';
        sourceNote = 'Grounded in Pay 6.1 four-way match ledger';
      }

      assistantMessage = {
        id: `a-${Date.now() + 1}`,
        sender: 'assistant',
        text: answerText,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        process: actorName === 'Workforce Console' ? undefined : 'Source to Pay',
        sourceNote,
        actorName,
      };
    }

    if (llmMode === 'Live') {
      // No model is connected in the demo: say so, and reply with the seeded answer.
      assistantMessage = {
        ...assistantMessage,
        sourceNote: `Live model not connected in this demo · ${assistantMessage.sourceNote ?? ''}`,
      };
    }

    setMessages((prev) => [...prev, userMessage, assistantMessage]);
    setInputValue('');
  };

  const handleStructuredSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const query = `${builderSubject} · ${builderScope} · ${builderTimeframe}`;

    const process: AskProcess = 'Source to Pay';
    const answer = `Deterministic procurement query for ${builderSubject} in ${builderScope} (${builderTimeframe}): Source 2.7 shows supplier Tembusu Microdevices cleared sanctions; Pay 6.1 shows 148 matched invoices and 1 duty hold.`;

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

  // The demo runs Source to Pay only; questions seeded for other processes are not offered.
  const filteredSuggested = SUGGESTED_QUESTIONS.filter((q) => q.process === 'Source to Pay');

  const getProcessChip = (proc?: AskProcess) => {
    // Only Source to Pay is named as a process on screen.
    if (proc !== 'Source to Pay') return null;

    return (
      <span className="wc-badge shrink-0 py-0.5 px-2.5 text-[11px] font-medium">
        <span className="wc-dot wc-dot-navy" />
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
              <span>Source to Pay</span>
            </div>
            <h1 className="font-display text-[26px] font-medium leading-tight">Ask</h1>
            <p className="text-[14px]" style={{ color: 'var(--wc-navy-muted)' }}>
              Read-only answers about Source to Pay, using this week&apos;s records.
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
              placeholder="Ask about invoice holds, supplier status or live steps..."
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
              Pick a subject, a scope and a timeframe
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
                <option value="Supplier onboarding">Supplier onboarding (Source to Pay)</option>
                <option value="Four-way match">Four-way match (Source to Pay)</option>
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
