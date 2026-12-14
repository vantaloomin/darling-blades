import { showBlockingNotice } from './platform/blockingNotice';
import {
  claimBrowserTabSession,
  removeTabGuard,
  showTabGuard,
  type TabSession,
} from './platform/tabGuard';
import { reloadForNewBuild } from './platform/staleBuild';

async function bootIfExclusive(): Promise<boolean> {
  const session = await claimBrowserTabSession();
  if (!session.acquired) {
    showTabGuard(bootIfExclusive);
    return false;
  }

  removeTabGuard();
  await startGame(session);
  return true;
}

function showStartupFailure(error: unknown, phase: 'load' | 'start'): void {
  console.error('Darling Blades could not start', error);
  showBlockingNotice({
    id: 'darlingblades-startup-error',
    title: phase === 'load' ? 'Game could not load' : 'Game could not start',
    body: phase === 'load'
      ? 'Check your connection, then reload Darling Blades.'
      : 'Reload Darling Blades to try again. If the problem continues, try restarting your browser or app.',
    actionLabel: 'Reload',
    onAction: () => window.location.reload(),
  });
}

async function startGame(session: TabSession): Promise<void> {
  let leaving = false;
  // Release synchronously on navigation so a reload can reacquire instead of
  // briefly seeing its previous document's session lock.
  window.addEventListener('pagehide', () => {
    leaving = true;
    session.release();
  }, { once: true });
  // A page restored from the back/forward cache has given its session up at
  // pagehide, and another tab may have played since, so its in-memory save is
  // stale. Reload: the save was written at pagehide, and the reload claims the
  // session again (or shows the guard if another tab holds it).
  window.addEventListener('pageshow', (event) => {
    if (event.persisted) window.location.reload();
  });
  let game;
  try {
    // Vite also rejects this import for failed preloads. Let it reject:
    // cancelling vite:preloadError would resolve the import to undefined.
    game = await import('./gameBoot');
  } catch (error) {
    if (leaving) return;
    // No game or save listeners started. Another tab can safely take over.
    // A new deploy may have replaced this page's scripts, so try once.
    session.release();
    if (!reloadForNewBuild()) showStartupFailure(error, 'load');
    return;
  }
  if (leaving) return;
  try {
    // A deliberate stop before any writer starts (such as a storage error)
    // leaves a read-only notice. Its Reload action claims a fresh session.
    if (game.bootGame() === false) session.release();
  } catch (error) {
    // A partial boot may already have installed save writers. Keep exclusive
    // ownership until pagehide, including when the player chooses Reload.
    showStartupFailure(error, 'start');
  }
}

void bootIfExclusive().catch((error: unknown) => showStartupFailure(error, 'start'));
