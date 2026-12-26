import type Phaser from 'phaser';
import { todayString } from '../meta/Economy';
import { isSavedDuel, type SavedDuel, type SavedDuelLaunch } from '../meta/savedDuel';
import { Services } from '../meta/services';
import { compactDialog } from './compactWidgets';
import { resumeLabel, savedDuelInTheWayCopy, type SavedDuelMode } from './duelCopy';

/** Go back to the duel in progress. */
export function resumeSavedDuel(scene: Phaser.Scene): void {
  scene.scene.start('Duel', { resume: true });
}

function savedMode(saved: SavedDuel): SavedDuelMode {
  return saved.launch.deckCode ? 'deckCode' : saved.log.context.mode;
}

/** The saved duel's button on the main menu, and on its own mode's screen instead of Fight. */
export function resumeDuelLabel(): string {
  const saved = Services.savedDuel.current;
  return resumeLabel(saved ? savedMode(saved) : 'deckCode');
}

/** Whether the saved duel is this Story run's open stop. */
export function savedStoryDuel(run: { runId: string }, openNode: { id: string } | null): boolean {
  const saved = Services.savedDuel.current;
  return !!saved && !!openNode && isSavedDuel(saved, { story: { runId: run.runId, nodeId: openNode.id } });
}

/**
 * Every way into a new duel goes through here, because only one duel is
 * kept. Asking for the saved duel itself resumes it; asking
 * for another offers to resume the saved one or give it up first. `start` runs
 * only when nothing is in the way.
 */
export function startDuel(scene: Phaser.Scene, launch: SavedDuelLaunch, start: () => void, onStay: () => void = () => undefined): void {
  const saved = Services.savedDuel.current;
  if (!saved) return start();
  if (isSavedDuel(saved, launch)) return resumeSavedDuel(scene);
  const { opponentName } = saved.log.context;
  let chosen = false;
  compactDialog(scene, {
    ...savedDuelInTheWayCopy(savedMode(saved), opponentName, saved.turn),
    secondary: {
      label: 'Start new duel',
      variant: 'danger',
      onTap: (close) => {
        chosen = true;
        close();
        Services.savedDuel.giveUp(todayString());
        Services.save.flush();
        start();
      },
    },
    primary: {
      label: resumeDuelLabel(),
      onTap: (close) => {
        chosen = true;
        close();
        resumeSavedDuel(scene);
      },
    },
    dismissal: 'dismissible',
    onClose: () => {
      if (!chosen) onStay();
    },
  });
}
