import Phaser from 'phaser';
import { RARITY_NAMES } from '../data/glossary';
import type { Rarity } from '../engine/types';
import { DROPS } from '../config/rules';
import { SET_TITLES } from '../data/setTitles';
import type { BoosterSku } from '../meta/boosterSkus';
import { modalGuardTarget } from './Modal';
import { OverlayCoordinator } from './OverlayCoordinator';
import { measuredRowsLayout } from './layout';
import { fitMenuName } from './menuText';
import { shopModalLayout } from './shopPresentation';
import { theme } from './theme';
import { modalShell, themedButton, type ModalShell } from './themeWidgets';

export type { BoosterSku } from '../meta/boosterSkus';

interface PackOddsMeta {
  packName: string;
  setName: string;
}

export interface OddsSection {
  heading: string;
  rows: ReadonlyArray<readonly [string, number]>;
  labelFor: (value: string) => string;
  colorFor: (value: string) => string;
}

const PACK_ODDS_META: Record<BoosterSku, PackOddsMeta> = {
  base: { packName: SET_TITLES.base, setName: SET_TITLES.base },
  ragnarok: { packName: SET_TITLES.ragnarok, setName: SET_TITLES.ragnarok },
  'celtic-fae': { packName: SET_TITLES['celtic-fae'], setName: SET_TITLES['celtic-fae'] },
  'arthurian-court': { packName: SET_TITLES['arthurian-court'], setName: SET_TITLES['arthurian-court'] },
  'gothic-monsters': { packName: SET_TITLES['gothic-monsters'], setName: SET_TITLES['gothic-monsters'] },
  'dark-tales': { packName: SET_TITLES['dark-tales'], setName: SET_TITLES['dark-tales'] },
  'yokai-nights': { packName: SET_TITLES['yokai-nights'], setName: SET_TITLES['yokai-nights'] },
  'sands-of-the-duat': { packName: SET_TITLES['sands-of-the-duat'], setName: SET_TITLES['sands-of-the-duat'] },
  starborne: { packName: SET_TITLES.starborne, setName: SET_TITLES.starborne },
  'drowned-deep': { packName: SET_TITLES['drowned-deep'], setName: SET_TITLES['drowned-deep'] },
  'first-dawn': { packName: SET_TITLES['first-dawn'], setName: SET_TITLES['first-dawn'] },
  'core-set-2': { packName: SET_TITLES['core-set-2'], setName: SET_TITLES['core-set-2'] },
  'pearls-and-plunder': { packName: SET_TITLES['pearls-and-plunder'], setName: SET_TITLES['pearls-and-plunder'] },
  'brass-court': { packName: SET_TITLES['brass-court'], setName: SET_TITLES['brass-court'] },
  'broken-sky': { packName: SET_TITLES['broken-sky'], setName: SET_TITLES['broken-sky'] },
};

const FRAME_LABELS: Record<string, string> = {
  white: 'White',
  blue: 'Blue',
  red: 'Red',
  gold: 'Gold',
  rainbow: 'Rainbow',
  black: 'Black',
};
const HOLO_LABELS: Record<string, string> = {
  none: 'None',
  shiny: 'Shiny',
  rainbow: 'Rainbow',
  pearlescent: 'Pearlescent',
  fractal: 'Fractal',
  void: 'Void',
};
const FULL_ART_LABELS: Record<string, string> = { 'full-art': 'Full Art' };

const cap = (value: string): string => value.charAt(0).toUpperCase() + value.slice(1);
const percent = (weight: number): string => `${weight}%`;

/** The four odds tables every booster shares: rarity, frame, holo finish and Full Art. */
export function oddsSections(): readonly OddsSection[] {
  return [
    {
      heading: 'RARITY',
      rows: DROPS.tier,
      labelFor: (value) => RARITY_NAMES[value as Rarity] ?? value,
      colorFor: (value) => theme.rarity[value as keyof typeof theme.rarity] ?? theme.colors.body,
    },
    {
      heading: 'FRAME',
      rows: DROPS.frame,
      labelFor: (value) => FRAME_LABELS[value] ?? cap(value),
      colorFor: () => theme.colors.body,
    },
    {
      heading: 'HOLO FINISH',
      rows: DROPS.holo,
      labelFor: (value) => HOLO_LABELS[value] ?? cap(value),
      colorFor: () => theme.colors.body,
    },
    {
      heading: 'FULL ART',
      rows: DROPS.fullArt.filter(([value]) => value === 'full-art'),
      labelFor: (value) => FULL_ART_LABELS[value] ?? cap(value),
      colorFor: () => theme.colors.body,
    },
  ];
}

/** The odds disclosure's words for one pack: its title, the lead, the pool line, where the pack pulls from, and the notes. */
export function oddsCopy(sku: BoosterSku, pool: { poolSize: number; ownedDistinct: number }): {
  title: string;
  lead: string;
  pool: string;
  source: string;
  notes: readonly string[];
} {
  const meta = PACK_ODDS_META[sku];
  return {
    title: `${meta.packName} Drop Rates`,
    lead: 'Per card. Each slot rolls rarity, frame, holo finish, and Full Art independently.',
    pool: `Pool: ${pool.poolSize} cards · You own ${pool.ownedDistinct} of ${pool.poolSize}`,
    source: sku === 'base'
      ? 'Drop rates are the same in every booster. This pack pulls only Base Set cards.'
      : `Drop rates are the same in every booster. This pack pulls only ${meta.setName} cards.`,
    notes: [
      'Super Rare and higher slots only roll cards you own fewer than 4 copies of, until the whole tier is complete.',
      'If a set has no cards in a rolled tier, the slot falls back to the next lower tier.',
    ],
  };
}

/** Build the shared, SKU-parameterized odds disclosure used by every booster plate. */
export function createOddsModal(
  scene: Phaser.Scene,
  coordinator: OverlayCoordinator,
  sku: BoosterSku,
  pool: { poolSize: number; ownedDistinct: number },
  guardTargets: readonly Phaser.GameObjects.GameObject[],
  onClose: () => void,
): ModalShell {
  const sections = oddsSections();
  const copy = oddsCopy(sku, pool);
  const measure = scene.add.text(0, 0, 'Ag', { fontFamily: theme.fonts.ui, fontSize: `${theme.type.caption}px` });
  const rowHeight = Math.max(theme.space(5), measure.height + theme.space(1));
  measure.destroy();
  const columnGap = theme.space(3);
  const content = { x: 0, y: 0, width: 812, height: theme.design.safeHeight };
  const container = scene.add.container(0, 0);
  const title = scene.add.text(0, 0, copy.title, {
    fontFamily: theme.fonts.display, fontSize: `${theme.type.h1}px`, color: theme.colors.gold, align: 'center',
  }).setOrigin(0.5);
  fitMenuName(title, 740, 2);

  const lead = scene.add
    .text(content.x, content.y, copy.lead, {
      fontFamily: theme.fonts.ui,
      fontSize: `${theme.type.body}px`,
      color: theme.colors.body,
      wordWrap: { width: content.width },
    })
    .setOrigin(0, 0);
  // Pool-first summary band: rates are global, the pool is what differs.
  const poolLine = scene.add
    .text(
      content.x,
      content.y + lead.height + theme.space(1),
      copy.pool,
      {
        fontFamily: theme.fonts.ui,
        fontSize: `${theme.type.body}px`,
        fontStyle: theme.weight.w700,
        color: theme.colors.gold,
        wordWrap: { width: content.width },
      },
    )
    .setOrigin(0, 0);
  const source = scene.add
    .text(
      content.x,
      poolLine.y + poolLine.height + theme.space(1),
      copy.source,
      {
        fontFamily: theme.fonts.ui,
        fontSize: `${theme.type.caption}px`,
        color: theme.colors.muted,
        wordWrap: { width: content.width },
      },
    )
    .setOrigin(0, 0);
  container.add([lead, poolLine, source]);

  const sectionTop = source.y + source.height + theme.space(3);
  const columnWidth = (content.width - columnGap * (sections.length - 1)) / sections.length;
  const sectionLayouts = sections.map((section) => {
    const heading = scene.add
      .text(0, 0, section.heading, {
        fontFamily: theme.fonts.ui,
        fontSize: `${theme.type.label}px`,
        fontStyle: theme.weight.w700,
        color: theme.colors.gold,
      })
      .setOrigin(0, 0);
    const layout = measuredRowsLayout(
      [{ primaryHeight: heading.height, secondaryHeight: section.rows.length * rowHeight }],
      columnWidth,
      content.height,
      {
        horizontalPadding: 0,
        rowGap: 0,
        rowPadding: 0,
        textGap: theme.space(1),
        contentTopPadding: 0,
        contentBottomPadding: 0,
      },
    );
    return { section, heading, layout };
  });

  sectionLayouts.forEach(({ section, heading, layout }, column) => {
    const x = content.x + column * (columnWidth + columnGap);
    const sectionRow = layout.rows[0];
    if (!sectionRow) return;
    heading.setPosition(x, sectionTop + sectionRow.primaryY);
    container.add(heading);
    const rowTop = sectionTop + sectionRow.secondaryY;
    section.rows.forEach(([value, weight], index) => {
      const y = rowTop + index * rowHeight;
      const band = scene.add.graphics();
      band.fillStyle(theme.graphics.rowFill, theme.alpha.subtle);
      band.fillRoundedRect(x, y, columnWidth, rowHeight, theme.radius.control);
      const label = scene.add
        .text(x + theme.space(2), y + rowHeight / 2, section.labelFor(value), {
          fontFamily: theme.fonts.ui,
          fontSize: `${theme.type.caption}px`,
          color: section.colorFor(value),
        })
        .setOrigin(0, 0.5);
      const odds = scene.add
        .text(x + columnWidth - theme.space(2), y + rowHeight / 2, percent(weight), {
          fontFamily: theme.fonts.ui,
          fontSize: `${theme.type.caption}px`,
          color: theme.colors.heading,
        })
        .setOrigin(1, 0.5);
      container.add([band, label, odds]);
    });
  });

  const tallestSection = Math.max(...sectionLayouts.map(({ layout }) => layout.contentHeight));
  const notesTop = sectionTop + tallestSection + theme.space(3);
  const notesLabel = scene.add
    .text(content.x, notesTop, 'NOTES', {
      fontFamily: theme.fonts.ui,
      fontSize: `${theme.type.label}px`,
      fontStyle: theme.weight.w700,
      color: theme.colors.gold,
    })
    .setOrigin(0, 0);
  const noteOne = scene.add
    .text(content.x, notesTop + notesLabel.height + theme.space(1), copy.notes[0], {
      fontFamily: theme.fonts.ui,
      fontSize: `${theme.type.caption}px`,
      color: theme.colors.muted,
      wordWrap: { width: content.width },
    })
    .setOrigin(0, 0);
  const noteTwo = scene.add
    .text(
      content.x,
      noteOne.y + noteOne.height + theme.space(1),
      copy.notes[1],
      {
        fontFamily: theme.fonts.ui,
        fontSize: `${theme.type.caption}px`,
        color: theme.colors.muted,
        wordWrap: { width: content.width },
      },
    )
    .setOrigin(0, 0);
  container.add([notesLabel, noteOne, noteTwo]);
  for (const text of [lead, poolLine, source, noteOne, noteTwo]) fitMenuName(text, content.width, 4);

  const shell = modalShell(scene, {
    ...shopModalLayout(860, 360, noteTwo.y + noteTwo.height, title.height),
    dimAlpha: 0.52,
    depth: theme.depth.modal,
    showClose: false,
    tapDimToClose: true,
    escToClose: false,
    coordinator,
    registration: {
      dismissible: true,
      guardTargets: guardTargets.map(modalGuardTarget),
    },
    onClose,
  });

  container.setPosition(shell.tracks.contentBounds.x, shell.tracks.contentBounds.y);
  const track = shell.tracks.centredTitleTrack;
  title.setPosition(track.x + track.width / 2, track.y + track.height / 2);
  shell.container.add([container, title]);
  const footer = shell.tracks.footerTrack;
  const close = themedButton(scene, footer.x + footer.width - theme.space(15), footer.y + footer.height / 2, 'Close', {
    variant: 'ghost',
    minWidth: 90,
    onTap: () => shell.close(),
  });
  // Right edge on the content's right edge, like every other modal footer.
  close.container.x = footer.x + footer.width - close.getMeasuredBounds().visual.width / 2;
  shell.container.add(close.container);
  shell.interactiveChildren.push(close.inputZone);
  return shell;
}
