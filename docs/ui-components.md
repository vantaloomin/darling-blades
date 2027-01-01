<!-- source-of-truth: src/ui/themeWidgets.ts, src/ui/modalDismissPresentation.ts, src/ui/Toast.ts, src/ui/toastQueue.ts, src/ui/StatsPrivacyPanel.ts, src/ui/StatsNoticeDialog.ts, src/ui/statsPrivacyPresentation.ts, src/ui/LegalPanel.ts, src/ui/legalPresentation.ts, src/ui/openExternalPage.ts, src/ui/navigation.ts, src/ui/deckBuilderHelpers.ts, src/ui/Dropdown.ts, src/ui/CardView.ts, src/ui/ManaText.ts, src/ui/CardThumbCache.ts, src/ui/CardZoomPreview.ts, src/ui/ZoneContentsModal.ts, src/ui/inspectHotkeys.ts, src/ui/OverlayCoordinator.ts, src/ui/CoachMark.ts, src/ui/KeywordGlossaryPanel.ts, src/ui/KeywordIcons.ts, src/scenes/GlossaryScene.ts, src/ui/MultilineInput.ts, src/platform/gestures.ts, src/ui/layout.ts, src/ui/theme.ts, src/ui/controlStyle.ts · last-verified: 2026-09-28
     If you change those files, update this doc or re-verify the date. -->

# Reusable UI components

The catalog of shared presentation building blocks. **Check here before
building new UI**: if a scene needs a button, modal, dropdown, card
rendering, tap handling, or inspect behavior, one of these already does
it with the design-system rules (docs/design-system.md) baked in. When
you extract a new reusable piece, add its row here in the same commit -
this doc is the discovery surface that keeps five scenes from growing
five slightly different modals (which is exactly how the pre-1.3 inspect
hotkeys drifted apart).

All components read tokens from `src/ui/theme.ts` (colors, spacing grid,
type scale, depths, hit floors). Never hand-roll a color or a hit size a
token already names.

## Buttons, panels, modals - `src/ui/themeWidgets.ts`

| Export | What it is |
| --- | --- |
| `themedButton` | The standard button (primary / emphasis / ghost / danger variants, sm sizing, min-width, enabled state, measured bounds, inflated hit zone). |
| `roundedTrigger` | Chip-style trigger (the dropdown face): auto-sizes to its label, `setLabel` re-measures, selected/hover states. Selected draws a gold bar on the bottom edge under the label (`triggerSelectedMark` in `controlStyle.ts`: half the label's width, 2px, 3px in high contrast), so selection never rests on colour alone; a `parts` select has no bar. With `parts` it renders a muted label, a gold value (`setValue`) and a fixed chevron slot that flips while open (`setOpen`), sized once to `maxValueWidth` so a filter row never reflows on selection. |
| `modalShell` | The one modal: dim layer, panel, title/content/footer tracks, one named `dismissal` preset resolved by `modalDismissPresentation`, `onClose`, OverlayCoordinator registration, and `close()`. Presets derive Esc, tap-dim, and close-button behavior. The old flags remain deprecated only for shared helpers outside this migration. Every dialog uses this - OddsModal, deck previews, the pack-pull inspect, the touch land-styles picker. |
| `registerSceneBackNavigation` | One scene-lifetime ESC route. It dismisses the topmost registered modal, then invokes the screen's back action, and removes its keyboard listener on SHUTDOWN. |
| `createMultilineInput` | DOM textarea with selectable long text, keyboard/touch input, and OverlayCoordinator suppression support. Use it for save-code or other bounded multiline fields. |
| `pager` | The ‹ N/M › page control (deck lists, collection pages). |
| `panel` / `backButton` / `goldBadge` | Framed surface, the standard top-left destination-named back control, the gold readout with flash/shake affordance. `backButton` requires the destination label. |

## Selection - `src/ui/Dropdown.ts`, `src/ui/binder/FilterBar.ts`

`Dropdown<T>` is the compact select (trigger + popover rows, outside-click
close, sibling-close via `onOpen`). Since 2026-09-03 the popover is one
surface sized to its content (`dropdownPanelWidth`: the longer of the trigger
and the longest option label plus the check slot), rows are unpainted at rest
with `rowFill` on hover and `rowFillActive` plus a gold check on the selection,
and a list of more than seven options puts its first entry on a full-width
row above a hairline and the rest in two column-major columns
(`dropdownColumnCount`, `dropdownPopoverLayout` returns the row rects and the
separator for both shapes). The trigger is fixed to its longest value at
construction, so a row of dropdowns no longer resizes on selection; the
`hitBounds`/`setX`/`containerX` reflow path in FilterBar stays as the safety
net, keeping 8px between inflated hit rects.

## Card rendering - `CardView`, `CardThumbCache`, `CardZoomPreview`

- `CardView` is the single card renderer (frame, art, stats, set icon,
  variants, full-art, land styles via `landStyle`). Never draw a card by
  hand.
- `renderManaText` / `segmentManaText` compose brace-token mana costs into
  wrapped text with baked pip images. Use this anywhere player-facing copy
  contains `{2}{B}`-style interchange tokens; keep the returned Text and pips
  in the same container so dynamic-texture bakes retain them. Generic
  amounts are `pip-C-<n>` beads baked on demand by `ensureNumeralPip`
  (vector digits from `src/art/numeralPaths.ts`, centred on their ink box),
  never a Text laid over a bead. Round number badges (pick order, repeated
  picks "1, 2", the pile castable chip) keep their own disc and draw the same
  glyphs from `ensureNumeralBadgeInk` (`src/ui/NumeralGlyphs.ts`); count
  plates (the Mark "+2" badge, the pile counts) keep their own plate and use
  `ensureNumeralPlateInk`. The glyph set is the digits, a comma and a plus.
- `ensureCardThumb` / `makeCardThumb` bake-and-cache static thumbnails;
  the cache key includes every render-affecting input (card id + land
  style today) - extend the key when you add one, or stale thumbs leak
  across contexts.
- `CardZoomPreview` is the hold-Z zoom; `gestures.ts`'s sticky-preview
  host is the long-press equivalent on touch.
- `showZoneContents` is the shared public-zone browser. It owns paged card
  thumbnails, inspect callbacks, and optional action chips such as a graveyard
  card's Retell cost; action input lives on a child Zone, never its Container.

## Input - `src/platform/gestures.ts`, `src/ui/inspectHotkeys.ts`

- `bindTapButton` is the ONLY sanctioned tap binding (pointer-up
  discipline, touch pressed states). Never raw `setInteractive` +
  `pointerdown` - and never `setInteractive` on a scaled Container
  (playbook trap #1).
- `inflateHitArea` applies the documented minimum hit region; pair it
  with the design system's 8px/12-16px separation rules.
- `setFocusTraits` / `setFocusSceneTraits` (`focusTargets.ts`) tell the
  keyboard's focus manager what it cannot see: the gold button, a way out,
  the tiles behind one input zone. Plain buttons need nothing
  ([design system](design-system.md#interactive-controls)).
- `bindInspectHotkeys` is the shared card-inspect keyboard convention
  (LEFT/RIGHT step, ESC close). Bind when an inspect surface opens,
  call the returned unbind when it closes. PackOpening uses it;
  Collection and Shop predate it with scene-lifetime bindings of the
  same convention - migrate opportunistically, never double-bind.

## Overlays and guidance

- `OverlayCoordinator` + `Modal.modalGuardTarget`: overlay stacking,
  dismissal precedence, and input guarding for whatever sits beneath.
  Anything that floats registers here or fights the ESC ordering.
- `Toast`: the shared right-rail engraved-plaque host. It enters with a gold
  shine sweep, stacks up to three notices, collapses larger bursts to a
  caller-supplied summary, and pauses behind a `ModalGuard` or an owner-supplied
  blocking predicate. Notices persist across scene handoffs until a host can
  present them at a safe boundary. Since 2026-09-17 a notice may opt into four
  optional fields, absent for every existing caller: `holdMs` (its own hold,
  default 3200), `fitBody` (the plaque grows to fit a multi-line body instead
  of centring it on a fixed line), `neverCollapse` (survives a burst whole
  while the rest collapse to the summary) and `onShown` (called once the card,
  its timer and its tween exist). `canPresentImmediately()` reports whether the
  rail is live, unblocked and empty. The four were added for the
  anonymous-stats notice, which became a dialog on 2026-09-19 and no longer
  uses them; they stay for other callers. `tests/ui/toastQueue.test.ts` pins
  that a burst with no opted-in notice is handled byte for byte as before.
- `StatsNoticeDialog` (`createStatsNoticeDialog`): the first-run
  anonymous-stats notice, a blocking overlay on the main menu shown whenever the
  saved notice version is below `STATS_NOTICE_VERSION` (owner ruling
  2026-09-19, superseding the toast), and after the tutorial prompt when that
  is offered (2.0.9). It
  carries the sharing toggle in its SAVED state, the state-aware line only for
  a development build or a browser signal, `What is sent` (opens the panel
  below on its own `ModalGuard`, above the dialog) and `Continue`. There is no
  close corner and the backdrop does not dismiss: Continue, Escape and Enter
  are the only ways out and they do the same thing. The toggle writes the save
  at once. Nothing is stamped while it is open; Continue stamps the version,
  touches the save and calls `signals.noticeAcknowledged()`, in that order,
  whatever the toggle says. It is a SETTING, not a consent request: the legal
  basis for default-on is the audience-measurement exemption, not consent, so
  a test bans agree, accept, consent, allow and permission from its copy. The
  dialog holds no copy and no decisions; it draws the pure controller
  `createStatsNoticeController`, and `menuArrivalSteps` owns the order (notice,
  then deck repair; or tutorial, then notice).
- `StatsPrivacyPanel` (`createStatsPrivacyPanel`) with
  `statsPrivacyPresentation.ts`: the "What is sent" modal reached from the
  Settings Privacy row, and the pure module that holds every string of the
  consent surfaces (transcribed from the author's copy, no em-dashes), the
  three field-description maps keyed to `SIGNAL_FIELDS`, the layout numbers,
  and the pure decisions (which caption the Settings row shows, whether the
  notice is owed, the menu's arrival order, the dialog's controller, the stamp
  order, the toggle). The panel renders one line
  per field in allowlist order in three columns, the "Never sent" block, the
  footer promise and a `Read the privacy policy` button opening
  `./privacy.html`; it scrolls the way `KeywordGlossaryPanel` does only if it
  ever overflows, and it never shrinks its text. Tests hold each description
  map's key set equal to its allowlist in both directions, so the panel cannot
  drift from what the code sends. The presentation module takes the signals
  gate as an argument rather than importing `src/net`, which keeps `src/ui` off
  the harness-trap importer list.
- `LegalPanel` (`createLegalPanel`) with `legalPresentation.ts`: the **Legal**
  modal reached from the button in the Settings header, beside `Check for
  updates`. One row per published legal page (privacy policy, terms of service,
  notices), each with a one-line summary and a `Read` button. The panel keeps no
  list of its own: it walks `LEGAL_ENTRIES`, whose hrefs are the relative
  sibling pages `scripts/gen-legal-pages.ts` writes into `public/`, and whose
  privacy href is imported from `statsPrivacyPresentation.ts` rather than
  restated. A test holds that link set equal to the set of pages the build
  writes, so a page nothing offers or a row pointing at nothing fails. Rows are
  stacked from MEASURED text heights (`legalRowStack`), never a fixed pitch, and
  no row is shorter than the touch-target band. Escape and the dim close it;
  `ModalGuard` deadens the Settings controls beneath.
- `openExternalPage` (`openExternalPage.ts`): the one guarded `window.open`,
  shared by the Legal panel's `Read` buttons and the "What is sent" panel's
  privacy link. Relative hrefs only, so they resolve on the Pages site and
  inside the desktop bundle alike; a webview that refuses a second window
  leaves the game exactly as it was, with no throw reaching a tap handler.
- `modalShell` also participates in the scene-local modal stack used by
  `registerSceneBackNavigation`, so a modal opened after scene creation still
  wins the next ESC press. Its named dismissal preset determines whether the
  shell closes by Esc, tap-dim, or close button. A non-dismissible modal
  consumes ESC without navigating away.
- `CoachMark`: tutorial cue ring + info cards; anchors via live
  `getBounds()` so layout changes never orphan it.
- `GlossaryScene` (`src/scenes/GlossaryScene.ts`): the full rules reference.
  Category rail plus one measured, scrolling, searchable term list. Every term
  comes from `src/data/glossary.ts` and every coordinate from `glossaryFrame` /
  `glossaryRowsLayout` (`src/ui/layout.ts`), so adding a keyword changes how far
  the list scrolls and nothing else. It replaced a fixed-coordinate two-panel
  page that pinned a Y per section heading; once Combat Traits reached twelve
  entries its measured rows ran under the Mechanics heading and that section's
  two-at-a-time pager (user report 2026-08-24). Growth must never move chrome:
  `tests/ui/layout.test.ts` gates the frame ordering and row non-overlap.
- `KeywordIcons`: three total icon records baked to one shared chip helper -
  `KEYWORD_ICON_KEY` (per engine keyword), `MECHANIC_ICON_KEY` (per named
  mechanic plus the Warchest and Darlings zone terms), and `CARD_TYPE_ICON_KEY`
  (per card type). Every record is total over its union, so a new term cannot
  ship without a glyph; until 2026-08-24 only Champion Awakening had a mechanic
  glyph and the Glossary drew nineteen empty gutters beside it.
- `KeywordGlossaryPanel`: the tap-a-keyword explainer strip used by
  Collection and duels.

## Scene chrome and data display

- `SceneBackdrop.applyBackdrop`: the standard scene background + vignette.
- `layout.ts`: `measuredRowsLayout`, control-bounds types, popover
  geometry - measure-then-place, no magic offsets.
- `phaseTrack.ts`: the duel phase rows (display-only).
- `PileView`, `HistoryPanel`: duel piles and the slide-out log.
- `deckListPaging.ts`, `deckStats.ts`: pure paging math and deck
  statistics shared by builder/shop previews.
- `navigation.ts`: pure canonical destination-label mapping for back links.
- `deckBuilderHelpers.ts`: pure dirty-deck comparison over ordered cards,
  positional treatment pins, reserve lands, and hero selection. Deck Builder compares its
  working state with a snapshot of the saved record instead of a mutation
  flag, so edits made through any path remain detectable.

## Governance

1. New scene code composes these; a scene-local widget is a smell unless
   it is genuinely one-off.
2. Extracting a second copy of anything into a shared component is
   ALWAYS in scope for the PR that would have created the copy.
3. Every component obeys docs/design-system.md (isolation, hit floors,
   focus/hover clearance) internally, so composition inherits
   compliance - hand-rolled equivalents forfeit that.
4. Add the row here in the commit that adds the component; the checker
   date above anchors the anti-rot sweep.
