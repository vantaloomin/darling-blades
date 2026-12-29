/** Release feature switches. Warchest and Darlings ship in 1.5.5. */
export const FEATURES = {
  reserveFormats: true,
  /** Sands of the Duat went live 2026-08-21 with the tuning pass; the gate stays as the pattern for the next unreleased set. */
  duatLive: true,
  /** Dark Tales companion wave; flips with its balance pass. */
  dtCompanionLive: true,
  /** Core Set II went live with 2.0.0; the gate stays as the pattern for the next unreleased set. */
  coreSet2Live: true,
  /** Pearls and Plunder went live with 2.1.0; the gate stays as the pattern for the next unreleased set. */
  pearlsAndPlunderLive: true,
  /** The Brass Court (docs/expansions/drafts/brass-court-brief.md): off until the 2.2 cut. */
  brassCourtLive: false,
  /** The Broken Sky (docs/expansions/drafts/broken-sky-brief.md): off until the 2.3 cut. */
  brokenSkyLive: false,
  /** Story Mode (docs/plan-story-mode.md) went live with 2.0.0. Gates the Play screen's Story entry. */
  storyLive: true,
  /**
   * Story Act 2, the sea voyage. While false no run can start or carry on into
   * it; flips at the 2.2 cut, once its pictures and screens are in.
   */
  storyAct2Live: false,
  /**
   * 1.6 classic retirement (2026-08-10). Warchest is now THE constructed
   * format: the Tower fields each avatar's `reserveDeck` + `landReserve`,
   * granted decks the player never edited auto-convert to their shipped
   * reserve build at migration, and the builder stops offering Constructed
   * to new decks.
   *
   * Classic decks are NOT deleted. They stay saved, visible and openable, and
   * `deckHealth` marks them invalid so the shipped flag-and-fix flow routes
   * the player to the builder to convert them. Retirement implies
   * `reserveFormats`; the two are never independently false/true.
   */
  classicRetired: true,
  // --- 1.9 lane C: the Accessibility controls' ship gates (C4) ---
  /**
   * One switch per Settings control (docs/plan-accessibility-i18n.md, "The
   * ship gate"). While a switch is false its control is hidden in production
   * builds (dev builds always show it) and a saved value is not applied, so
   * no player lands in a half-built state they have no control to undo. Each
   * flips when every player-facing scene clears the rendered probe in the
   * cells its control opens; high contrast may ship before 130% text.
   * Both flipped for 1.9.0 (owner, 2026-10-06): every WAVE_* probe list
   * read 0 findings in all six cells at the wave-5 QC.
   */
  textSizeLive: true,
  highContrastLive: true,
  // --- end lane C ship gates ---
  /**
   * 1.9 lane D (docs/plan-art-streaming.md): card art loads on demand through
   * the art store and is evicted under a memory budget by default.
   * `?artStream=on` / `?artStream=off` override it for one page load.
   * `?artStream=off` restores the 1.8 whole-manifest loader; `?artEvict=off`
   * keeps on-demand streaming and disables eviction.
   */
  artStream: true,
};

/**
 * Whether this page load streams card art through the art store. The
 * `?artStream=on|off` URL switch (developer and probe use; no player copy)
 * wins over the flag; anything else leaves the flag's answer.
 */
export function artStreamEnabled(search: string, flag: boolean = FEATURES.artStream): boolean {
  const value = new URLSearchParams(search).get('artStream');
  if (value === 'on') return true;
  if (value === 'off') return false;
  return flag;
}
