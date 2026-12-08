import React from 'react';
import { SetupStageId, SetupState, whoActs } from '../../data/setupData';

interface StageWhoActsProps {
  setup: Pick<SetupState, 'stage' | 'accounts'>;
  stageId: SetupStageId;
}

/**
 * K13, SU-02: "Done by" and "Approved by" of a stage, computed from who exists now. A person not
 * named yet reads as the role and the stage that names them; a role with no holder is amber.
 */
export const StageWhoActs: React.FC<StageWhoActsProps> = ({ setup, stageId }) => {
  const { lines } = whoActs(setup, stageId);
  return (
    <p className="text-[13px] mt-0.5" style={{ color: 'var(--wc-muted)' }}>
      {lines.map((line, i) => (
        <React.Fragment key={line.label}>
          {i > 0 && <span aria-hidden="true">{' · '}</span>}
          <span className="whitespace-normal">
            {line.label}{' '}
            {line.parts.map((part, j) => (
              <React.Fragment key={part.text}>
                {j > 0 && (j === line.parts.length - 1 ? ' and ' : ', ')}
                {part.noHolder ? (
                  <span className="wc-chip wc-chip-amber">{part.text}</span>
                ) : (
                  <span style={{ color: part.named ? 'var(--wc-ink)' : undefined }}>{part.text}</span>
                )}
              </React.Fragment>
            ))}
          </span>
        </React.Fragment>
      ))}
    </p>
  );
};
