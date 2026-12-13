/* global process, console */
// Builds trailer/launch/assets/ (gitignored) for the whole-game trailer and its
// vertical shorts: the duel footage, the screen and card captures that
// scripts/trailer-capture.mjs took, art and fonts from public/, and one mixed
// soundtrack per composition (the game's own CC0 music and sounds plus a few
// synthesized hits, placed by audio-cues.json).
//
//   node trailer/launch/prepare.mjs [--footage showcase/tk-vs-caocao.mp4] [--captures showcase/trailer]
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..', '..');
const assets = join(here, 'assets');
const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return resolve(root, i >= 0 ? process.argv[i + 1] : fallback);
};
const footage = arg('footage', 'showcase/tk-vs-caocao.mp4');
const captures = arg('captures', 'showcase/trailer');

const run = (tool, args) => {
  const result = spawnSync(tool, args, { encoding: 'utf8' });
  if (result.status !== 0) throw new Error(`${tool} ${args.join(' ')}\n${result.stderr}`);
  return result.stdout;
};
const ffmpeg = (...args) => run('ffmpeg', ['-y', '-loglevel', 'error', '-nostdin', ...args]);
const out = (rel) => {
  const path = join(assets, rel);
  mkdirSync(dirname(path), { recursive: true });
  return path;
};

for (const need of [footage, join(captures, 'stills'), join(captures, 'cards')]) {
  if (!existsSync(need)) {
    console.error(`Missing ${need}. Film the duel (scripts/showcase-capture.mjs) and take the captures (scripts/trailer-capture.mjs) first; see docs/trailers.md.`);
    process.exit(1);
  }
}

// Art and fonts straight from the game.
const ART = 'public/assets/art';
const PACKS = ['pack-art', 'pack-art-ragnarok', 'pack-art-celtic-fae', 'pack-art-arthurian-court', 'pack-art-gothic-monsters', 'pack-art-dark-tales',
  'pack-art-yokai-nights', 'pack-art-sands-of-the-duat', 'pack-art-starborne', 'pack-art-drowned-deep', 'pack-art-first-dawn', 'pack-art-core-set-2'];
const STORY = ['pt-guanyu-fierce', 'pt-guanyu-steady', 'pt-persephone-wry', 'pt-persephone-cold', 'pt-yutu-grin', 'pt-simayi-composed', 'pt-gongsun-zan-charge', 'pt-penthesilea-eager',
  'pt-shanjun-hunting', 'bg-mandate-sky', 'bg-crater-dawn', 'bg-crater', 'bg-moon-palace', 'bg-underworld-gate', 'bg-yellow-river-night', 'bg-white-horse-road', 'bg-milestone-road',
  'bg-mountain-path'];
const SCENES = ['scene-mainmenu', 'scene-duel', 'scene-gauntlet', 'scene-packopening', 'scene-shop', 'scene-collection', 'card-back'];
const BOSSES = ['tk-wei-caocao', 'rg-hel', 'gm-carmilla-crimson-host', 'dt-glass-coffin-queen', 'yn-kitsune-neon-tyrant', 'sd-anubis-who-holds-the-scale',
  'ac-artoria-once-future', 'cf-titania-silver-court', 'fd-oru-tyrant-queen', 'tk-jin-simayi', 'gk-hera', 'ac-morgan-thorn-crown'];
const copies = [
  ...PACKS.map((n) => [`${ART}/scenes/${n}.webp`, `packs/${n}.webp`]),
  ...STORY.map((n) => [`${ART}/story/${n}.webp`, `story/${n}.webp`]),
  ...SCENES.map((n) => [`${ART}/scenes/${n}.webp`, `scenes/${n}.webp`]),
  ...BOSSES.map((n) => [`${ART}/cards/${n}.webp`, `art/${n}.webp`]),
  ['public/assets/fonts/cinzel-latin-var.woff2', 'fonts/cinzel-latin-var.woff2'],
  ['public/assets/fonts/inter-latin-var.woff2', 'fonts/inter-latin-var.woff2'],
];
for (const [from, to] of copies) copyFileSync(join(root, from), out(to));

// Screens: full-frame captures, kept sharp enough to push in on.
for (const file of readdirSync(join(captures, 'stills')).filter((f) => f.endsWith('.png'))) {
  ffmpeg('-i', join(captures, 'stills', file), '-q:v', '2', out(`ui/${basename(file, '.png')}.jpg`));
}
// Card faces: the capture pads each card by 16px of backdrop; trim it.
for (const file of readdirSync(join(captures, 'cards')).filter((f) => f.endsWith('.png'))) {
  ffmpeg('-i', join(captures, 'cards', file), '-vf', 'crop=iw-32:ih-32:16:16', '-quality', '92', out(`cards/${basename(file, '.png')}.webp`));
}
copyFileSync(footage, out('footage.mp4'));

// Soundtracks. Synthesized hits first, then one mix per composition.
const sfxDir = out('sfx/.keep').replace(/\.keep$/, '');
const synth = {
  boom: ['-f', 'lavfi', '-i', "aevalsrc='0.95*sin(2*PI*(38+70*exp(-t*7))*t)*exp(-t*2.6)':d=1.8:s=44100", '-af', 'afade=t=out:st=1.3:d=0.5'],
  whoosh: ['-f', 'lavfi', '-i', 'anoisesrc=d=0.7:c=pink:a=0.9:r=44100', '-af', 'highpass=f=700,lowpass=f=6000,afade=t=in:d=0.45:curve=exp,afade=t=out:st=0.47:d=0.23'],
  riser: ['-f', 'lavfi', '-i', 'anoisesrc=d=2.4:c=white:a=0.7:r=44100', '-af', 'highpass=f=1500,afade=t=in:d=2.3:curve=exp,afade=t=out:st=2.32:d=0.08'],
  drone: ['-f', 'lavfi', '-i', "aevalsrc='(0.5*sin(2*PI*55*t)+0.3*sin(2*PI*82.4*t)+0.18*sin(2*PI*110.3*t))*(0.8+0.2*sin(2*PI*0.4*t))':d=7:s=44100", '-af', 'afade=t=in:d=1.5,afade=t=out:st=5:d=2'],
  wind: ['-f', 'lavfi', '-i', 'anoisesrc=d=7:c=pink:a=0.8:r=44100', '-af', 'lowpass=f=900,highpass=f=120,tremolo=f=0.3:d=0.5,afade=t=in:d=2,afade=t=out:st=4.5:d=2.5'],
  tick: ['-f', 'lavfi', '-i', "aevalsrc='0.6*sin(2*PI*1800*t)*exp(-t*90)':d=0.12:s=44100"],
};
for (const [name, args] of Object.entries(synth)) ffmpeg(...args, '-ac', '2', join(sfxDir, `${name}.wav`));
const gameSfx = (name) => join(root, 'public/assets/audio/sfx', `${name}.ogg`);
const cues = JSON.parse(readFileSync(join(here, 'audio-cues.json'), 'utf8'));
for (const [comp, spec] of Object.entries(cues)) {
  if (comp.startsWith('_')) continue;
  const inputs = ['-ss', String(spec.musicFrom ?? 0), '-i', join(root, 'public/assets/audio/music', `${spec.music}.ogg`)];
  const fadeAt = spec.duration - spec.fadeOut;
  // `musicEnv` is a list of [time, level] points; the music level runs in straight lines between them.
  const env = spec.musicEnv
    ? `,volume='${spec.musicEnv.slice(0, -1).reduceRight((rest, [t0, g0], i) => {
        const [t1, g1] = spec.musicEnv[i + 1];
        return `if(lt(t,${t1}),${g0}+(${g1 - g0})*(t-${t0})/${t1 - t0},${rest})`;
      }, String(spec.musicEnv.at(-1)[1]))}':eval=frame`
    : '';
  const delay = spec.musicAt ? `adelay=${Math.round(spec.musicAt * 1000)}:all=1,` : '';
  const chains = [`[0:a]${delay}volume=${spec.musicGain ?? 1.6}${env},afade=t=in:d=0.05,afade=t=out:st=${fadeAt}:d=${spec.fadeOut},atrim=0:${spec.duration}[m]`];
  const labels = ['[m]'];
  spec.sfx.forEach(([at, name, gain = 1], i) => {
    inputs.push('-i', synth[name] ? join(sfxDir, `${name}.wav`) : gameSfx(name));
    chains.push(`[${i + 1}:a]aformat=channel_layouts=stereo,volume=${gain},adelay=${Math.round(at * 1000)}:all=1[s${i}]`);
    labels.push(`[s${i}]`);
  });
  chains.push(`${labels.join('')}amix=inputs=${labels.length}:normalize=0:duration=first,alimiter=limit=0.9[out]`);
  ffmpeg(...inputs, '-filter_complex', chains.join(';'), '-map', '[out]', '-t', String(spec.duration), '-c:a', 'aac', '-b:a', '256k', out(`audio/${comp}.m4a`));
  console.log(`audio/${comp}.m4a  ${spec.duration}s`);
}
console.log(`Assets ready in ${assets}`);
