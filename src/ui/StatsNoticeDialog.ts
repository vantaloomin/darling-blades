/**
 * The first-run anonymous-stats notice: a blocking dialog on the main menu,
 * carrying the sharing toggle. `menuArrivalSteps` owns when it shows: for a new
 * player, after the tutorial has been offered.
 *
 * **It is not a consent request and must never grow into one.** The legal basis
 * for sending by default is the audience-measurement exemption plus legitimate
 * interest, not consent (docs/legal/README.md, finding 2); one condition of
 * that exemption is an easy way to object, which is why the toggle is a SETTING
 * shown in its saved state and the dismiss button is `Continue`. Nothing here
 * approves anything, and `tests/ui/statsPrivacyPresentation.test.ts` fails on
 * the words "agree", "accept", "consent", "allow" and "permission".
 *
 * Every string comes from `statsPrivacyPresentation.ts` and nothing is authored
 * here; the same test reads this file and fails if a line of copy is spelled
 * out in it. All the behaviour lives in `createStatsNoticeController`, which is
 * Phaser-free and therefore actually tested; this module only draws it.
 *
 * Note the layering: `src/ui` may not import `src/net` (the gate's importer
 * list is pinned by tests/net/harnessTrap.test.ts), so the caller evaluates the
 * gate and hands the state-aware line in as a string.
 */

import Phaser from 'phaser';
import { bindMenuScroll } from './menuScroll';
import { ModalGuard } from './Modal';
import { createStatsPrivacyPanel } from './StatsPrivacyPanel';
import {
  STATS_NOTICE_COPY,
  STATS_NOTICE_LAYOUT,
  statsNoticeBodyStack,
  statsNoticeColumns,
  STATS_NOTICE_COMPACT_WIDTH,
  statsNoticeContentWidth,
  statsNoticeFooterCenters,
  statsNoticeFrame,
  statsNoticeLabelWrapWidth,
  statsNoticeToggleCenterX,
  statsToggleLabel,
  type StatsNoticeController,
} from './statsPrivacyPresentation';
import { sceneStage } from './SceneBackdrop';
import { theme } from './theme';
import { modalShell, themedButton, type ModalShell } from './themeWidgets';

export interface StatsNoticeDialogOptions {
  /** The caller's guard, opened over `guardTargets` while the dialog is up. */
  guard: ModalGuard;
  /** The controls underneath that the dialog deadens. */
  guardTargets: readonly Phaser.GameObjects.GameObject[];
  /** The dialog's whole behaviour, built by the caller from its save. */
  controller: StatsNoticeController;
  /**
   * The line under the toggle, from `statsNoticeNoteText`, or null when nothing
   * other than the player's own switch is stopping the sends.
   */
  note: string | null;
  /**
   * Do Not Track or GPC is stopping the sends (`StatsRowNoteState.browserSignal`),
   * so a saved "on" reads "Blocked by browser", as in Settings.
   */
  browserBlocks: boolean;
  /**
   * Runs after `Continue` (or Escape, or Enter) has stamped and the dialog is
   * gone. This is where the menu continues its arrival chain.
   */
  onContinue: () => void;
}

export function createStatsNoticeDialog(
  scene: Phaser.Scene,
  opts: StatsNoticeDialogOptions,
): ModalShell {
  const { controller } = opts;

  // Measure-then-place, and then SIZE: the body is wrapped and measured before
  // the shell exists (its wrap width depends on the dialog's width alone), so
  // the shell can be exactly as tall as what it holds. Wrap counts are
  // font-fallback dependent on Windows, so no line count is assumed.
  // A compact scene (the phone's main menu) gets a narrower dialog in the
  // compact type ramp, inside its content box; desktop is unchanged.
  const stage = sceneStage(scene);
  const type = stage.compact ? theme.compactType : theme.type;
  const dialogWidth = stage.compact ? Math.min(STATS_NOTICE_COMPACT_WIDTH, stage.content.width) : STATS_NOTICE_LAYOUT.width;
  const maxHeight = stage.compact ? stage.content.height : STATS_NOTICE_LAYOUT.maxHeight;
  const wrapWidth = statsNoticeContentWidth(dialogWidth);
  const paragraph = (text: string): Phaser.GameObjects.Text =>
    scene.add
      .text(0, 0, text, {
        fontFamily: theme.fonts.ui,
        fontSize: `${type.body}px`,
        color: theme.colors.body,
        wordWrap: { width: wrapWidth },
        lineSpacing: 4,
      })
      .setOrigin(0, 0);
  const lead = paragraph(STATS_NOTICE_COPY.bodyLead);
  const assurance = paragraph(STATS_NOTICE_COPY.bodyAssurance);
  // The state-aware line joins the stack only when there is one.
  const noteText =
    opts.note === null
      ? null
      : scene.add
          .text(0, 0, opts.note, {
            fontFamily: theme.fonts.ui,
            fontSize: `${type.caption}px`,
            color: theme.colors.muted,
            wordWrap: { width: wrapWidth },
            lineSpacing: 2,
          })
          .setOrigin(0, 0);
  const stack = statsNoticeBodyStack({
    paragraph1: lead.height,
    paragraph2: assurance.height,
    note: noteText === null ? null : noteText.height,
  });
  const frame = statsNoticeFrame(stack.height, dialogWidth, stage.content.width, maxHeight);

  // `mandatory`: no close X, no dim dismissal, no shell-owned Esc. The only
  // ways out are the three this module binds, and all three stamp.
  const shell = modalShell(scene, {
    width: frame.width,
    height: frame.height,
    dimAlpha: STATS_NOTICE_LAYOUT.dimAlpha,
    depth: STATS_NOTICE_LAYOUT.depth,
    dismissal: 'mandatory',
    onClose: () => opts.guard.close(),
  });
  opts.guard.open(opts.guardTargets);

  const container = shell.container;
  const content = shell.tracks.contentBounds;
  const titleTrack = shell.tracks.titleTrack;

  container.add(
    scene.add
      .text(titleTrack.x, titleTrack.y + titleTrack.height / 2, STATS_NOTICE_COPY.title, {
        fontFamily: theme.fonts.display,
        fontSize: `${type.h1}px`,
        color: theme.colors.gold,
      })
      .setOrigin(0, 0.5),
  );

  const footer = shell.tracks.footerTrack;
  const label = scene.add.text(0, 0, STATS_NOTICE_COPY.toggleLabel, {
    fontFamily: theme.fonts.ui, fontSize: `${type.body}px`, color: theme.colors.body,
  });
  const columns = frame.split ? statsNoticeColumns(content, footer, label.width) : null;
  if (columns) {
    // Match the compact dialog's whole-line scroll. Only copy moves; the
    // sharing setting and both actions stay reachable at every offset.
    const view = columns.copy;
    const paragraphs = [lead.text, assurance.text];
    if (noteText) paragraphs.push(noteText.text);
    assurance.destroy();
    noteText?.destroy();
    lead.setText(paragraphs.join('\n\n')).setWordWrapWidth(view.width - theme.space(2)).setPosition(view.x, 0);
    const lines = lead.getWrappedText().length;
    const linePitch = (lead.height + lead.lineSpacing) / lines;
    lead.setData('a11yWholeLines', { lineHeight: linePitch - lead.lineSpacing, linePitch });
    const visible = Math.floor((view.height + lead.lineSpacing) / linePitch);
    const column = scene.add.container(0, view.y, [lead]);
    container.add(column);
    bindMenuScroll(scene, column, { ...view, height: visible * linePitch - lead.lineSpacing },
      lead.height, undefined, undefined, linePitch, shell);
    label.setOrigin(0.5, 1).setPosition(columns.centerX, columns.labelBottom);
  } else {
    lead.setPosition(content.x, content.y);
    assurance.setPosition(content.x, content.y + stack.paragraph2Y);
    container.add([lead, assurance]);
    if (noteText && stack.noteY !== null) {
      noteText.setPosition(content.x, content.y + stack.noteY);
      container.add(noteText);
    }
  }
  const rowCenterY = columns?.toggleY ?? content.y + stack.toggleRowCenterY;

  // The toggle: the same look, the same two words and the same immediate write
  // as the Settings row. It shows the SAVED choice even when a browser signal
  // or a development build is what is actually stopping the sends, which is
  // what the line underneath is for.
  const toggle = themedButton(
    scene,
    statsNoticeToggleCenterX(content.x + content.width, STATS_NOTICE_LAYOUT.toggleMinWidth),
    rowCenterY,
    statsToggleLabel(controller.sharing(), opts.browserBlocks),
    {
      variant: controller.sharing() ? 'selected' : 'ghost',
      size: 'sm',
      minWidth: columns?.width ?? STATS_NOTICE_LAYOUT.toggleMinWidth,
      onTap: () => {
        const on = controller.toggle();
        toggle.setLabel(statsToggleLabel(on, opts.browserBlocks));
        toggle.setVariant(on ? 'selected' : 'ghost');
        alignToggle();
      },
    },
  );
  // Right-align to the measured hit box, which a wider fallback font (or the
  // longer "Blocked by browser") grows.
  const alignToggle = (): void => {
    const hitWidth = toggle.getMeasuredSize().hit.width;
    toggle.container.setX(columns?.centerX ?? statsNoticeToggleCenterX(content.x + content.width, hitWidth));
    if (!columns) label.setOrigin(0, 0.5).setPosition(content.x, rowCenterY)
      .setWordWrapWidth(statsNoticeLabelWrapWidth(content.width, hitWidth));
  };
  alignToggle();
  container.add([toggle.container, label]);
  shell.interactiveChildren.push(toggle.inputZone);

  // ---------------------------------------------------------------------
  // The one exit, and the one thing that stamps.
  // ---------------------------------------------------------------------

  /** Set while the "What is sent" panel is over us, so Esc/Enter belong to it. */
  let panel: ModalShell | null = null;

  const finish = (): void => {
    if (panel) return;
    // The controller stamps exactly once; a second Escape costs nothing.
    controller.dismiss();
    shell.close();
    opts.onContinue();
  };

  const footerY = footer.y + footer.height / 2;
  const secondary = themedButton(scene, footer.x, columns?.secondaryY ?? footerY, STATS_NOTICE_COPY.secondaryLabel, {
    variant: 'ghost',
    minWidth: columns?.width ?? STATS_NOTICE_LAYOUT.secondaryMinWidth,
    onTap: () => openPanel(),
  });
  const primary = themedButton(scene, footer.x, footerY, STATS_NOTICE_COPY.primaryLabel, {
    variant: 'primary',
    minWidth: columns?.width ?? STATS_NOTICE_LAYOUT.primaryMinWidth,
    onTap: () => finish(),
  });
  const centers = statsNoticeFooterCenters(
    footer,
    secondary.getMeasuredSize().hit.width,
    primary.getMeasuredSize().hit.width,
  );
  secondary.container.setX(columns?.centerX ?? centers.secondaryX);
  primary.container.setX(columns?.centerX ?? centers.primaryX);
  container.add([secondary.container, primary.container]);
  shell.interactiveChildren.push(secondary.inputZone, primary.inputZone);

  /**
   * Open the existing "What is sent" panel over the dialog.
   *
   * It gets a guard of its own rather than the caller's: `ModalGuard.close()`
   * releases every lease on that guard, so sharing one would re-enable the main
   * menu underneath a dialog that is still up when the panel closes. Nothing of
   * the dialog's state is touched, so the toggle comes back exactly as it was.
   */
  function openPanel(): void {
    if (panel) return;
    const panelGuard = new ModalGuard();
    const opened = createStatsPrivacyPanel(scene, panelGuard, [
      toggle.inputZone,
      secondary.inputZone,
      primary.inputZone,
    ]);
    panel = opened;
    opened.container.once('destroy', () => {
      if (panel === opened) panel = null;
    });
  }

  // Escape and Enter do exactly what Continue does. The shell is `mandatory`,
  // so it binds no Esc of its own and these are the only keyboard routes; both
  // stand down while the panel is open, which owns Esc for itself.
  const keyboard = scene.input.keyboard;
  const onKey = (): void => finish();
  keyboard?.on('keydown-ESC', onKey);
  keyboard?.on('keydown-ENTER', onKey);
  container.once('destroy', () => {
    keyboard?.off('keydown-ESC', onKey);
    keyboard?.off('keydown-ENTER', onKey);
  });

  return shell;
}
