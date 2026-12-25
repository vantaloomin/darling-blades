/**
 * The browser's Back (its button, a mouse's thumb key, a phone's edge swipe)
 * leaves the page, which nobody means to do mid-duel (the duel is saved, but
 * where storage is refused a run's duel is lost). While a duel is open one
 * spare history entry sits on top of the game's own: Back uses it up instead of
 * the page, the duel answers, and another takes its place.
 *
 * The entry outlives the duel. Taking it off again would mean calling
 * `history.back()`, which leaves the game if the player presses Back in the
 * same moment; left there, it costs one Back that does nothing.
 */
export interface BackGuardPage {
  history: Pick<History, 'pushState'>;
  addEventListener(type: 'popstate', listener: () => void): void;
}

export interface BackGuard {
  /**
   * Answer Back with `onBack` until the returned release runs, or until it
   * returns false (the duel is over). A new hold replaces the last.
   */
  hold(onBack: () => boolean): () => void;
}

export function createBackGuard(page: BackGuardPage): BackGuard {
  let spare = false;
  let answer: (() => boolean) | null = null;
  const arm = (): void => {
    if (spare) return;
    page.history.pushState({ darlingBlades: 'duel' }, '');
    spare = true;
  };
  page.addEventListener('popstate', () => {
    spare = false;
    if (answer?.()) arm();
  });
  return {
    hold(onBack) {
      answer = onBack;
      arm();
      return () => {
        if (answer === onBack) answer = null;
      };
    },
  };
}

let shared: BackGuard | null = null;

/** The page's one guard. */
export function backGuard(): BackGuard {
  return (shared ??= createBackGuard(window));
}
