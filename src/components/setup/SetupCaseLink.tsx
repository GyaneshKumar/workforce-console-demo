import React, { createContext, useContext } from 'react';
import { ArrowRight } from 'lucide-react';
import { setupItemWith, type SetupInboxItem } from '../../domain/setupInbox';
import { ChipDot } from './SetupStageHeader';

/**
 * IN-01: opens a set-up case (#/setup/case/<id>). Provided once by App so every set-up page can
 * link a "With <name>" chip to its case without passing a handler down each component.
 */
export const SetupCaseOpener = createContext<(caseId: string) => void>(() => undefined);

/**
 * "With Elena Marsh" or "Waiting for you": a chip that links to the case where the decision is
 * made. For anyone who may not decide it, the case opens read only. Nothing when no case is open.
 */
export const SetupCaseChip: React.FC<{ item: SetupInboxItem | undefined; personId: string; className?: string }> = ({ item, personId, className = '' }) => {
  const open = useContext(SetupCaseOpener);
  if (!item) return null;
  const mine = item.deciderIds.includes(personId);
  return (
    <a
      href={`#/setup/case/${encodeURIComponent(item.id)}`}
      onClick={(e) => {
        e.preventDefault();
        open(item.id);
      }}
      className={`wc-chip wc-chip-amber no-underline hover:underline underline-offset-2 cursor-pointer ${className}`}
    >
      <ChipDot />
      {mine ? `Waiting for you · open ${item.id}` : `With ${setupItemWith(item)} · ${item.id}`}
      <ArrowRight size={12} aria-hidden="true" />
    </a>
  );
};
