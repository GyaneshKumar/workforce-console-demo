import { it } from 'vitest';
import { appendFileSync, writeFileSync } from 'node:fs';
const log = (...a: unknown[]) => appendFileSync('/tmp/int11/walk.txt', a.join(' ') + '\n');
import { TOUR_TRACKS } from './data/mockData';
import { isSetupTourAction, startSetup, SETUP_TOUR_ALSO_EMPLOYEE_IDS, SETUP_TOUR_EMPLOYEE_ID } from './data/setupData';
import { isSetupTourMove, runTourStepAction } from './data/setupTourMoves';
import { openSetupInboxItems } from './domain/setupInbox';
it('walk', () => {
  writeFileSync('/tmp/int11/walk.txt', '');
  const t = TOUR_TRACKS.find((x) => x.id === 'new-organisation')!;
  let s = startSetup();
  log('emp', SETUP_TOUR_EMPLOYEE_ID, SETUP_TOUR_ALSO_EMPLOYEE_IDS);
  t.steps.forEach((step) => {
    const items = openSetupInboxItems(s).map((i) => `${i.id}:${i.kind}->${i.deciderIds.join('+')}`);
    log(`#${step.stepNumber} stage=${s.stage} [${step.personaId ?? t.personaId}] ${step.action ?? ''} :: ${items.join(' | ')}`);
    const a = step.action;
    if (a && (isSetupTourAction(a) || isSetupTourMove(a))) {
      const r = runTourStepAction(s, a, step.personaId ?? t.personaId);
      if (!r.ok) log('   FAIL', r.reason); else s = r.next;
    }
  });
});
