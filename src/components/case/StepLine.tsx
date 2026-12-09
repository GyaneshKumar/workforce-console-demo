import React from 'react';
import { Check } from 'lucide-react';
import type { StepView } from '../../utils/caseView';

/** Five-step line: done is cobalt with a tick, current is amber, later is outlined, not needed is struck. */
export const StepLine: React.FC<{ steps: StepView[] }> = ({ steps }) => (
  <ol className="wc-card px-5 py-3.5 grid gap-3 grid-cols-2 md:grid-cols-3 xl:flex xl:gap-2.5" aria-label="Case steps">
    {steps.map((step, i) => {
      const circle =
        step.state === 'done'
          ? { backgroundColor: 'var(--wc-primary)', color: 'var(--wc-card)', border: '2px solid var(--wc-primary)' }
          : step.state === 'current'
            ? { backgroundColor: 'var(--wc-accent)', color: 'var(--wc-card)', border: '2px solid var(--wc-accent)' }
            : { backgroundColor: 'var(--wc-card)', color: 'var(--wc-muted)', border: '2px solid var(--wc-line-strong)' };
      const stateWords =
        step.state === 'done' ? 'done' : step.state === 'current' ? 'current step' : step.state === 'not-needed' ? 'not needed' : 'not yet';
      const muted = step.state === 'later' || step.state === 'not-needed';
      return (
        <li key={step.label} className="flex-1 min-w-0" aria-current={step.state === 'current' ? 'step' : undefined}>
          <div className="flex items-center gap-2">
            <span
              className="w-[22px] h-[22px] rounded-full inline-flex items-center justify-center text-[11.5px] font-semibold shrink-0"
              style={circle}
              aria-hidden="true"
            >
              {step.state === 'done' ? <Check size={13} strokeWidth={3} /> : i + 1}
            </span>
            <span
              className="text-[14.5px] font-semibold"
              style={{ color: muted ? 'var(--wc-muted)' : 'var(--wc-ink)', textDecoration: step.state === 'not-needed' ? 'line-through' : undefined }}
            >
              {step.label}
              <span className="sr-only">, {stateWords}</span>
            </span>
          </div>
          {step.detail && (
            <div className="text-[13px] mt-0.5 ml-[30px]" style={{ color: 'var(--wc-muted)' }}>
              {step.detail}
            </div>
          )}
        </li>
      );
    })}
  </ol>
);
