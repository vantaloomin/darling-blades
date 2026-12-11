/* global process, console, window, localStorage, Storage */
// Takes the still captures the whole-game trailer (trailer/launch) is cut from:
// every main screen at 2560x1440, the phone layout of a few of them, and a set
// of card faces from the Card Showcase scene. It writes PNGs under
// showcase/trailer/ (gitignored); trailer/launch/prepare.mjs picks them up.
//
//   npm run dev                                   (in another shell)
//   node scripts/trailer-capture.mjs [--url http://localhost:5173] [--only desktop|phone|cards] [--cards id,id]
//
// The page runs on a throwaway save that owns every card, built in the page
// from the accessibility probe's fixture (src/dev/deckCollectionFixtures.ts)
// and never written back: the script blocks the page's own saves. Screens that
// need a set-up state (a Story map, a draft pick, a Gauntlet rung) open through
// the probe's scene list (src/dev/a11yProbe.ts), found by label.
//
// Needs Playwright where Node can find it (`npm i -g playwright`, or NODE_PATH
// pointing at an install). It is not a dependency of the game.
import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';

const args = process.argv.slice(2);
const opt = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : fallback;
};
const origin = opt('url', 'http://localhost:5173');
const only = opt('only', 'all');
const outDir = resolve('showcase/trailer');
/** `--cards a,b` retakes only those card faces. */
const wanted = opt('cards', '') ? opt('cards', '').split(',') : null;

let chromium;
try {
  ({ chromium } = createRequire(import.meta.url)('playwright'));
} catch {
  console.error('Playwright was not found. Install it (npm i -g playwright) or set NODE_PATH to an install.');
  process.exit(1);
}

/** Scenes opened by key on the fixture save. */
const DESKTOP_SCENES = ['Play', 'Collection', 'DeckBuilder', 'Shop'];
const PHONE_SCENES = ['Play', 'Collection', 'Shop'];
/** Scenes opened through the accessibility probe's fixtures: [file name, probe label]. */
const DESKTOP_PROBES = [
  ['gauntlet', 'Gauntlet / rung 21'],
  ['story-select', 'Story / select with endless'],
  ['story-map', 'Story / map'],
  ['story-dialogue', 'Story / dialogue'],
  ['draft', 'Limited draft / first pick'],
  ['pack-revealed', 'Pack Opening / revealed'],
  ['darlings79', 'Deck Builder / Darlings 79'],
];
const PHONE_PROBES = [
  ['story-map', 'Story / map'],
  ['duel-board', 'Duel / full-board'],
  ['story-dialogue', 'Story / dialogue'],
  ['draft', 'Limited draft / first pick'],
  ['gauntlet', 'Gauntlet / rung 21'],
];
/** Card faces as `id:frame`, then `:fa:holo` for a Full Art render with a holo finish. */
const CARDS = `tk-shu-guanyu:gold tk-wei-caocao:black tk-other-lubu:red tk-shu-liubei:white tk-wu-sunquan:blue gk-zeus:gold gk-athena:white gk-gaia:rainbow
rg-hel:black rg-freya:gold rg-fenrir:red cf-titania-silver-court:white cf-morrigan-black-wing:black ac-artoria-once-future:gold ac-morgan-thorn-crown:black
gm-carmilla-crimson-host:red gm-luna-wolf-matriarch:white dt-glass-coffin-queen:blue dt-midnight-glass-runner:black yn-kitsune-neon-tyrant:rainbow
yn-queen-of-the-lanterned-roof:red sd-bastet-mistress-of-the-ninth-return:gold sd-anubis-who-holds-the-scale:black sb-eclipse-red-queen:red
sb-constellation-matriarch:blue dd-mother-hydra:blue dd-agathe-vane:white fd-oru-tyrant-queen:gold fd-ashka-fire-walker:red cs2-yutu:white cs2-hippolyta:gold
cs2-circe:rainbow cs2-nuwa:gold cs2-cerberus:black gk-persephone:black
tk-shu-guanyu:black:fa:void gk-zeus:rainbow:fa:fractal cs2-yutu:gold:fa:pearlescent rg-hel:black:fa:rainbow yn-kitsune-neon-tyrant:rainbow:fa:void
ac-artoria-once-future:gold:fa:shiny`
  .split(/\s+/)
  .map((entry) => {
    const [id, frame, fa, holo] = entry.split(':');
    return { id, frame, fullArt: fa === 'fa', holo: holo ?? 'none' };
  })
  .filter((card) => !wanted || wanted.includes(card.id));

/** Open the game on the fixture save and wait for the main menu. */
async function open(browser, viewport, scale, context = {}) {
  const ctx = await browser.newContext({ viewport, ...context });
  const page = await ctx.newPage();
  const menu = () => page.waitForFunction(() => window.__game?.scene.isActive('MainMenu'), null, { timeout: 120_000 });
  await page.goto(`${origin}/?scale=${scale}`);
  await menu();
  await page.evaluate(async () => {
    const fixtures = await import('/src/dev/deckCollectionFixtures.ts');
    const save = fixtures.wave2BFixtureSave();
    save.gold = 12450;
    save.settings.statsNoticeVersion = 99;
    // The fixture's first three decks are stress cases; keep the real precons.
    save.decks = save.decks.slice(3);
    save.activeDeckId = save.decks[0].id;
    Storage.prototype.setItem.call(localStorage, 'darlingblades.save.v1', JSON.stringify(save));
    // Nothing the capture does may be saved over the fixture.
    Storage.prototype.setItem = () => {};
  });
  await page.reload();
  await menu();
  await page.waitForTimeout(4000);
  const stopAll = () => {
    const game = window.__game;
    for (const scene of game.scene.getScenes(true)) {
      const key = scene.sys.settings.key;
      if (key !== 'ArtLoader') game.scene.stop(key);
    }
  };
  return {
    page,
    close: () => ctx.close(),
    go: (key) => page.evaluate(`(${stopAll})(); window.__game.scene.start(${JSON.stringify(key)})`),
    probe: (label) =>
      page.evaluate(async (wanted) => {
        const probe = await import('/src/dev/a11yProbe.ts');
        const scenes = Object.values(probe).filter(Array.isArray).flat().filter((s) => s && s.label && s.key);
        const found = scenes.find((s) => s.label === wanted);
        if (!found) return false;
        const game = window.__game;
        for (const scene of game.scene.getScenes(true)) {
          const key = scene.sys.settings.key;
          if (key !== 'ArtLoader') game.scene.stop(key);
        }
        game.scene.start(found.key, found.data);
        return true;
      }, label),
  };
}

async function screens(browser, prefix, session, sceneKeys, probes) {
  const dir = join(outDir, 'stills');
  mkdirSync(dir, { recursive: true });
  const shot = async (name, settleMs) => {
    await session.page.waitForTimeout(settleMs);
    await session.page.screenshot({ path: join(dir, `${prefix}-${name}.png`) });
    console.log(`stills/${prefix}-${name}.png`);
  };
  await shot('menu', 500);
  for (const key of sceneKeys) {
    await session.go(key);
    await shot(key, 4500);
  }
  for (const [name, label] of probes) {
    if (await session.probe(label)) await shot(name, 6000);
    else console.warn(`No probe scene is labelled "${label}"; skipped ${name}.`);
  }
}

async function cards(session) {
  const dir = join(outDir, 'cards');
  mkdirSync(dir, { recursive: true });
  await session.go('Showcase');
  await session.page.waitForTimeout(4000);
  for (const { id, frame, fullArt, holo } of CARDS) {
    const found = await session.page.evaluate(async ([cardId, frameName, isFullArt, finish]) => {
      const { CARD_DB } = await import('/src/data/catalog.ts');
      const def = CARD_DB[cardId];
      if (!def) return false;
      const scene = window.__game.scene.getScene('Showcase');
      scene.picks = [def];
      scene.pickIdx = 0;
      scene.frame = frameName;
      scene.holo = finish;
      scene.fullArt = isFullArt;
      scene.apply();
      return true;
    }, [id, frame, fullArt, holo]);
    if (!found) {
      console.warn(`No card "${id}"; skipped.`);
      continue;
    }
    await session.page.waitForTimeout(2500);
    if (holo !== 'none') {
      // The holo finish follows the pointer; park it over the card.
      await session.page.mouse.move(700, 700);
      await session.page.waitForTimeout(400);
    }
    const box = await session.page.evaluate(() => {
      const b = window.__game.scene.getScene('Showcase').view.getBounds();
      return { x: b.x * 2, y: b.y * 2, width: b.width * 2, height: b.height * 2 };
    });
    // 16px of backdrop on every side; prepare.mjs trims it.
    const clip = { x: box.x - 16, y: box.y - 16, width: box.width + 32, height: box.height + 32 };
    const file = `${id}${fullArt ? '-fa' : ''}.png`;
    await session.page.screenshot({ path: join(dir, file), clip });
    console.log(`cards/${file}`);
  }
}

const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
try {
  if (only === 'all' || only === 'desktop' || only === 'cards') {
    const desktop = await open(browser, { width: 2560, height: 1440 }, 2);
    if (only !== 'cards') await screens(browser, 'd', desktop, DESKTOP_SCENES, DESKTOP_PROBES);
    if (only !== 'desktop') await cards(desktop);
    await desktop.close();
  }
  if (only === 'all' || only === 'phone') {
    const phone = await open(browser, { width: 844, height: 390 }, 1, { deviceScaleFactor: 3, hasTouch: true, isMobile: true });
    await screens(browser, 'p', phone, PHONE_SCENES, PHONE_PROBES);
    await phone.close();
  }
} finally {
  await browser.close();
}
console.log(`Captures are in ${outDir}`);
