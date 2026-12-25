/* global process, console, Buffer, window, document */
// Captures finished card faces (600x840, transparent corners) from the card
// proof page, which draws them with the game's own CardView. Start it first:
//   npx vite --config vite.cardproof.config.ts --port 5198
// Playwright is not a game dependency, so say where it is and which browser:
//   PLAYWRIGHT=<path to playwright-core> CHROME=<chrome.exe> node trailer/pearls/faces.mjs
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT ?? 'playwright-core');
const out = join(dirname(fileURLToPath(import.meta.url)), 'assets', 'faces');
mkdirSync(out, { recursive: true });

const CARDS = [
  ['pp-ao-guang', 'Ao Guang'],
  ['pp-zheng-yi-sao', 'Zheng Yi Sao'],
  ['pp-festival-dragon', 'The Festival Dragon'],
  ['pp-kraken', 'The Kraken'],
  ['pp-calypso-of-ogygia', 'Calypso of Ogygia'],
  ['pp-sinbad-of-the-seven-voyages', 'Sinbad of'],
  ['pp-turtle-who-carries-penglai', 'The Turtle Who'],
  ['pp-whale-with-a-beach-on-her-back', 'Whale with'],
  ['pp-otohime', 'Otohime'],
  ['pp-ao-bing', 'Ao Bing'],
  ['pp-teuta', 'Teuta'],
  ['pp-anne-bonny', 'Anne Bonny'],
  ['pp-mary-read', 'Mary Read'],
  ['pp-grace-omalley', "Grace O'Malley"],
  ['pp-raft-racing-islander', 'Raft-Racing'],
  ['pp-ball-balancing-seal', 'Ball-Balancing'],
  ['pp-coconut-grove-castaway', 'Coconut-Grove'],
  ['pp-roc-of-the-high-nest', 'Roc of'],
  ['pp-island-that-moves-at-night', 'Island That Moves'],
  ['pp-dragon-palace', 'Dragon Palace'],
];

const browser = await chromium.launch({
  executablePath: process.env.CHROME,
  args: ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--enable-gpu'],
});
const page = await browser.newPage({ viewport: { width: 1600, height: 1300 } });
// The proof config defines localStorage away, which a dev server can only do if it is writable.
await page.addInitScript(() => Object.defineProperty(window, 'localStorage', { value: undefined, writable: true, configurable: true }));
page.on('pageerror', (e) => console.log('[pageerror]', e.message));
await page.goto(process.env.PROOF_URL ?? 'http://localhost:5198/');
await page.waitForFunction(() => {
  const s = window.__game?.scene?.getScene('CardProof');
  return !!s && s.sys.isActive() && s.views.length > 0;
}, null, { timeout: 45000, polling: 250 });

// The set is hidden until 2.1 ships, so switch it on for this page only.
await page.evaluate(async () => {
  (await import('/src/config/features.ts')).FEATURES.pearlsAndPlunderLive = true;
});

for (const [id, search] of CARDS) {
  const show = () => page.evaluate(({ id, search }) => {
    const g = window.__game;
    g.registry.get('cardproof-store').update((s) => ({
      ...s,
      filter: { ...s.filter, search, set: 'pearls-and-plunder' },
      includeTokens: false, scale: 1, frame: 'default', holo: 'default', fullArt: false, page: 0,
    }));
    const scene = g.scene.getScene('CardProof');
    const view = scene.views.find((x) => x.card?.id === id);
    if (!view) return scene.views.map((x) => x.card?.id);
    for (const x of scene.views) x.setVisible(x === view);
    scene.cameras.main.setZoom(2);
    scene.cameras.main.centerOn(view.x, view.y);
    return null;
  }, { id, search });
  const missing = await show();
  if (missing) throw new Error(`${id} not on the proof page; saw ${missing.slice(0, 8)}`);
  await page.waitForTimeout(900); // its art streams in
  await show();
  const png = await page.evaluate(() => {
    const g = window.__game;
    const cam = g.scene.getScene('CardProof').cameras.main;
    const read = (color) => {
      cam.setBackgroundColor(color);
      g.loop.step(g.loop.lastTime);
      const c = document.createElement('canvas');
      c.width = 600;
      c.height = 840;
      const x = c.getContext('2d', { willReadFrequently: true });
      x.drawImage(g.canvas, g.canvas.width / 2 - 300, g.canvas.height / 2 - 420, 600, 840, 0, 0, 600, 840);
      return { c, x, d: x.getImageData(0, 0, 600, 840) };
    };
    // Solve alpha from the same frame over black and over white.
    const black = read(0x000000);
    const white = read(0xffffff).d.data;
    const b = black.d.data;
    for (let i = 0; i < b.length; i += 4) {
      let a = 1 - (white[i] + white[i + 1] + white[i + 2] - b[i] - b[i + 1] - b[i + 2]) / 765;
      if (a > 0.94) a = 1;
      for (let k = 0; k < 3; k++) b[i + k] = a > 0.004 ? Math.min(255, b[i + k] / a) : 0;
      b[i + 3] = Math.max(0, a) * 255;
    }
    black.x.putImageData(black.d, 0, 0);
    return black.c.toDataURL('image/png');
  });
  writeFileSync(join(out, `${id}.png`), Buffer.from(png.split(',')[1], 'base64'));
  console.log(id);
}
await browser.close();
