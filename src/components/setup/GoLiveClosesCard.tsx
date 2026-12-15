import React from 'react';
import { goLiveClosesLine } from '../../workspace/workspace';

/** K19 (Kiran 11.2, Iris item 3): "What go-live closes", above the sign buttons and on the go-live record. */
export const GoLiveClosesCard: React.FC<{ count: number; signed: boolean }> = ({ count, signed }) => (
  <section className="wc-card wc-card-pad" aria-labelledby="go-live-closes-title" data-testid="go-live-closes">
    <h3 id="go-live-closes-title" className="wc-card-title">
      {signed ? 'What go-live closed' : 'What go-live closes'}
    </h3>
    <p className="mt-1.5 text-[14px] leading-relaxed" style={{ color: 'var(--wc-ink)' }}>
      {goLiveClosesLine(count, signed)}
    </p>
  </section>
);
