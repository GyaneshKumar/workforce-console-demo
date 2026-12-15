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
import { answerFor, matchAnswer, visibleFacts, type AskReply } from '../access/askFilter';
import { describeAccess } from '../access/describe';
import { ASK_QUERY_SUBJECTS, RECORDED_ANSWERS } from '../data/askAnswers';
import { FlowId, LlmMode, OperationalCase, PersonProfile, RouteId } from '../types/console';

interface AskPageProps {
  /** K11 (R9): Ask answers as this person, from what they may see. */
  currentUser: PersonProfile;
  cases: readonly OperationalCase[];
  flowId?: FlowId;
  llmMode: LlmMode;
  tourTargetId?: string;
  onOpenEmployeeProfile?: (employeeIdOrTitle: string) => void;
  onNavigate?: (route: RouteId) => void;
  /** "A new person joins" tour: a question asked once, as the signed-in person, when the step opens. */
  tourQuestion?: string;
}

export type AskProcess = 'Source to Pay';

interface ChatMessage {
  id: string;
  sender: 'user' | 'assistant';
  text: string;
  timestamp: string;
  process?: AskProcess;
  sourceNote?: string;
  actorName?: string;
  /** K11: "Answered as David Patel, AP lead". */
  answeredAs?: string;
}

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
  currentUser,
  cases,
  llmMode,
  tourTargetId,
  tourQuestion,
}) => {
  const [messages, setMessages] = useState<ChatMessage[]>(INITIAL_MESSAGES);
  const [inputValue, setInputValue] = useState('');
  const [builderOpen, setBuilderOpen] = useState(false);
  const [builderSubject, setBuilderSubject] = useState(ASK_QUERY_SUBJECTS[0].answerId);

  const chatBottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    chatBottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const now = () => new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  const answeredAs = `Answered as ${currentUser.name}, ${describeAccess(currentUser).roleNames}`;

  /** K11: the reply as a message. A refusal names nothing and offers nothing. */
  const replyMessage = (reply: AskReply): ChatMessage => {
    const base: ChatMessage =
      reply.kind === 'answer'
        ? {
            id: `a-${Date.now() + 1}`,
            sender: 'assistant',
            text: reply.text,
            timestamp: now(),
            process: 'Source to Pay',
            sourceNote: reply.sourceNote,
            actorName: reply.actorName,
            answeredAs,
          }
        : { id: `a-${Date.now() + 1}`, sender: 'assistant', text: reply.text, timestamp: now(), actorName: 'Workforce Console', answeredAs };
    // No model is connected in the demo: say so, and reply with the recorded answer.
    return llmMode === 'Live' && base.sourceNote ? { ...base, sourceNote: `Live model not connected in this demo · ${base.sourceNote}` } : base;
  };

  const handleAsk = (query: string) => {
    const trimmed = query.trim();
    if (!trimmed) return;
    const userMessage: ChatMessage = { id: `u-${Date.now()}`, sender: 'user', text: trimmed, timestamp: now() };
    if (llmMode === 'Off') {
      const assistantMessage: ChatMessage = {
        id: `a-${Date.now() + 1}`,
        sender: 'assistant',
        text: 'Language model is currently set to Off in Demo controls. "Build the query yourself" still answers, or switch Language model to Recorded or Live.',
        timestamp: now(),
        sourceNote: 'Deterministic policy notice',
        actorName: 'Workforce Console',
      };
      setMessages((prev) => [...prev, userMessage, assistantMessage]);
      setInputValue('');
      return;
    }
    setMessages((prev) => [...prev, userMessage, replyMessage(answerFor(currentUser, matchAnswer(trimmed), cases))]);
    setInputValue('');
  };

  // The tour asks its question once per step; the same filter as any typed question.
  const askedRef = useRef<string | null>(null);
  useEffect(() => {
    if (!tourQuestion || askedRef.current === tourQuestion) return;
    askedRef.current = tourQuestion;
    handleAsk(tourQuestion);
    // Asked once per question; `handleAsk` reads the current person and cases.
  }, [tourQuestion]);

  const handleStructuredSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const subject = ASK_QUERY_SUBJECTS.find((q) => q.answerId === builderSubject) ?? ASK_QUERY_SUBJECTS[0];
    const answer = RECORDED_ANSWERS.find((a) => a.id === subject.answerId);
    const userMessage: ChatMessage = { id: `u-${Date.now()}`, sender: 'user', text: `Structured query: ${subject.label}`, timestamp: now() };
    setMessages((prev) => [...prev, userMessage, replyMessage(answerFor(currentUser, answer, cases))]);
    setBuilderOpen(false);
  };

  // K11: only questions with something the person may see are suggested, so the list hints at nothing else.
  const filteredSuggested = RECORDED_ANSWERS.filter((a) => visibleFacts(currentUser, a, cases).length > 0);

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
            <h2 className="font-display text-[26px] font-medium leading-tight">Ask</h2>
            <p className="text-[14px]" style={{ color: 'var(--wc-navy-muted)' }}>
              Read-only answers about Source to Pay, using this week&apos;s records. Each answer uses only what you may see.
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

          {filteredSuggested.length === 0 && (
            <p className="text-[13px]" style={{ color: 'var(--wc-navy-muted)' }}>
              No suggested questions for your access.
            </p>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {filteredSuggested.map((sq) => (
              <button
                key={sq.id}
                type="button"
                onClick={() => handleAsk(sq.prompt)}
                className="text-left p-3 wc-tile-cream flex flex-col justify-between gap-2 cursor-pointer transition-all hover:bg-[var(--wc-hover)] min-w-0"
              >
                <div className="text-[13px] font-medium leading-snug line-clamp-2">
                  {sq.prompt}
                </div>
                <div className="flex items-center justify-between gap-2">
                  {getProcessChip('Source to Pay')}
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

                  {msg.answeredAs && (
                    <div className="text-[12px]" style={{ color: 'var(--wc-navy-muted)' }}>
                      {msg.answeredAs}
                    </div>
                  )}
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
              placeholder="Ask about invoices, suppliers, orders or sourcing in your scope"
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
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[13px] text-[var(--wc-muted)] hover:text-[var(--wc-ink)] cursor-pointer"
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
          aria-expanded={builderOpen}
          className="w-full flex items-center justify-between text-left cursor-pointer"
        >
          <div>
            <h3 className="font-display text-[18px] font-medium leading-snug">
              Build the query yourself
            </h3>
            <p className="text-[12px]" style={{ color: 'var(--wc-navy-muted)' }}>
              Pick a subject; the answer uses only what you may see
            </p>
          </div>
          <span className="p-1 rounded" style={{ color: 'var(--wc-muted)' }} aria-hidden="true">
            {builderOpen ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
          </span>
        </button>

        {builderOpen && (
          <form onSubmit={handleStructuredSubmit} className="pt-2 grid grid-cols-1 sm:grid-cols-3 gap-3">
            <label className="space-y-1 text-[12px] sm:col-span-2">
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
                {ASK_QUERY_SUBJECTS.map((q) => (
                  <option key={q.answerId} value={q.answerId}>
                    {q.label} (Source to Pay)
                  </option>
                ))}
              </select>
            </label>

            <div className="flex items-end justify-end">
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
