import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import artLookupHandlesLateArt from './eslint-rules/art-lookup-handles-late-art.js';

export default tseslint.config(
  { ignores: ['dist/**', 'node_modules/**', 'scripts/art-tracker/dist/**'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    // Hard boundary: the headless core must never touch Phaser or presentation code.
    files: ['src/engine/**', 'src/ai/**', 'src/data/**', 'src/meta/**', 'src/power/**', 'src/config/**'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [
            { name: 'phaser', message: 'engine/ai/data/meta/power/config must stay Phaser-free (headless in Vitest).' },
          ],
          patterns: [
            {
              group: ['**/scenes/*', '**/duel/*', '**/ui/*', '**/art/*', '**/audio/*'],
              message: 'engine/ai/data/meta/power/config must not depend on presentation code.',
            },
            {
              // The harness trap, enforced by machine: the balance matrices and
              // the metagame sweep walk the same duel-completion code thousands
              // of times, so a signals emit reachable from the headless core
              // would burn the daily quota in one sweep. src/net is the scene
              // layer's alone.
              group: ['**/net/*'],
              message: 'engine/ai/data/meta/power/config must never reach the network (src/net is scene-layer only).',
            },
          ],
        },
      ],
    },
  },
  {
    // The Forge's headless half (docs/forge.md): the power scorer, and the
    // builder's state, hint, store, vocabulary, ledger, validation, set,
    // share-link, autosave and markup modules. They run in the browser page, in
    // Vitest, and (the scorer) in the local balance CLI, so on top of the block
    // above they take no Node built-ins and no DOM. This block's import rule
    // replaces the one above for src/power, so it repeats that block's
    // restrictions.
    files: [
      'src/power/**',
      'src/forge/logic.ts',
      'src/forge/hints.ts',
      'src/forge/store.ts',
      'src/forge/vocab.ts',
      'src/forge/ledger.ts',
      'src/forge/validate.ts',
      'src/forge/setModel.ts',
      'src/forge/share.ts',
      'src/forge/storage.ts',
      'src/forge/markup.ts',
      'src/forge/framing.ts',
      'src/forge/customArt.ts',
      'src/forge/printSheet.ts',
    ],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [
            { name: 'phaser', message: 'The scorer and the Forge logic must stay Phaser-free (headless in Vitest).' },
          ],
          patterns: [
            {
              group: ['**/scenes/*', '**/duel/*', '**/ui/*', '**/art/*', '**/audio/*', '**/net/*', './scene', './main'],
              message: 'The scorer and the Forge logic must not depend on presentation or network code.',
            },
            {
              group: ['node:*'],
              message: 'The scorer and the Forge logic also run in the browser: no Node built-ins.',
            },
          ],
        },
      ],
      'no-restricted-globals': [
        'error',
        { name: 'window', message: 'Headless module: no DOM.' },
        { name: 'document', message: 'Headless module: no DOM.' },
        { name: 'navigator', message: 'Headless module: no DOM.' },
        { name: 'localStorage', message: 'Headless module, and the Forge never touches storage.' },
        { name: 'sessionStorage', message: 'Headless module, and the Forge never touches storage.' },
      ],
    },
  },
  {
    // Card art streams in late (1.8): every getArt lookup where the game draws
    // must redraw, or refuse the stand-in, when the real file lands (1.9, I9).
    // The resolver and the loader (src/art, ArtLoaderScene) produce the
    // stand-in rather than draw from it, so they are outside the rule.
    files: ['src/scenes/**', 'src/ui/**'],
    ignores: ['src/scenes/ArtLoaderScene.ts'],
    plugins: { darling: { rules: { 'art-lookup-handles-late-art': artLookupHandlesLateArt } } },
    rules: {
      'darling/art-lookup-handles-late-art': 'error',
    },
  },
);
