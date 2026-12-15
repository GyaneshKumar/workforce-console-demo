import React, { createContext, useContext } from 'react';
import { CalendarClock, UserCog } from 'lucide-react';

/** One onboarding demo control: its label, what it does, and why it is not open now (or null). */
export interface OnboardingDemoControl {
  id: string;
  label: string;
  help: string;
  why: string | null;
  run: () => void;
}

/**
 * EO-04 and EO-05 Demo controls ("Jump to the first review"; a person joins, leaves, changes
 * category). App provides them; Demo controls mounts <OnboardingDemoControls /> with no props.
 */
export const OnboardingDemoContext = createContext<readonly OnboardingDemoControl[]>([]);

const mutedStyle: React.CSSProperties = { color: 'var(--wc-navy-muted)' };

export const OnboardingDemoControls: React.FC = () => {
  const controls = useContext(OnboardingDemoContext);
  if (controls.length === 0) return null;
  return (
    <section className="space-y-3 min-w-0" aria-labelledby="demo-onboarding-title" data-tour="tour-demo-onboarding">
      <h3 id="demo-onboarding-title" className="text-[15px] font-medium flex items-center gap-2">
        <UserCog size={18} />
        <span>Onboarding after go-live</span>
      </h3>
      {controls.map((c) => (
        <div key={c.id} className="space-y-1.5 min-w-0">
          <p className="text-[13px] wc-wrap-anywhere" style={mutedStyle}>
            {c.help}
          </p>
          <button
            type="button"
            onClick={c.run}
            disabled={c.why !== null}
            aria-describedby={c.why ? `demo-${c.id}-why` : undefined}
            className={`px-4 py-2 text-[13px] font-medium inline-flex items-center gap-2 ${c.why === null ? 'wc-btn-primary cursor-pointer' : 'wc-btn-unavailable'}`}
          >
            {c.id === 'first-review' && <CalendarClock size={15} aria-hidden="true" />}
            {c.label}
          </button>
          {c.why && (
            <p id={`demo-${c.id}-why`} className="text-[13px] wc-wrap-anywhere" style={mutedStyle}>
              {c.why}
            </p>
          )}
        </div>
      ))}
    </section>
  );
};
