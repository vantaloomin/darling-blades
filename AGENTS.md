# Darling Blades — Codex session guide

Single-player MTG-style (8th/9th/10th-edition feel) collectible card game.
Phaser 3 (pinned, never v4) + TypeScript + Vite + Vitest. **Under git** (`main`);
the main session owns commits — parallel sub-agents don't run git.

## Before doing anything

Read [docs/claude-playbook.md](docs/claude-playbook.md) — the orchestration
playbook: how to think through steps (orient → baseline → decompose →
delegate → review → adversarially verify → measure honestly → sync docs),
how to write agent prompts as contracts, the verification ladder, the
preview-probe recipe for the hidden-tab dev server, and the known-traps
registry. Sessions on this repo follow that loop.

"What's next" is defined by [docs/roadmap.md](docs/roadmap.md)'s Planned
section — the docs are the spec. Locked design decisions (documented in the
session memory and docs) are never relitigated.

## Git & deploys

Public repo (`vantaloomin/darling-blades`); **`main` auto-deploys** to GitHub
Pages on every green push, so treat `main` as production. The main session owns
all git; sub-agents never run it. Branch non-trivial work, run the ladder
locally before pushing, and land risky changes via a PR (CI gates it). Full
branch / commit / PR / merge flow: [docs/git-workflow.md](docs/git-workflow.md).

## Commands

| Command | Purpose |
| --- | --- |
| `npm run dev` / `npm run build` | dev server (:5173) / typecheck + production build |
| `npm run verify:quick` | generate art manifest, typecheck and run focused tests after `npm ci` on Node 24 |
| `npm test` | full suite including win-rate gates (allow about half an hour on a four-core cloud host) |
| `npm run test:web` | run the production mouse and touch checks after `npm run build` ([setup](README.md#getting-started)) |
| `npm run lint` | ESLint over src, tests, scripts (enforces layer purity) |
| `npm run verify:docs` | doc anti-rot checkers including story and release notes (must be green, zero warnings) |
| `npm run verify:release` | local Pages verification including full tests, required half-resolution art and browser checks ([setup](README.md#getting-started)) |
| `npx tsx scripts/balance-matrix.ts --avatars --seeds 40` | balance matrices (call tsx directly — PowerShell eats `--` via npm run) |
| `npm run app:build` / `npm run app:dev` | Tauri desktop app — NSIS installer / dev window (needs Rust + MSVC; see [docs/desktop-build.md](docs/desktop-build.md)) |
| `npx tsx scripts/showcase-match.ts` / `node scripts/showcase-capture.mjs` | trailer footage: pick a seeded AI-vs-AI showcase duel, then film it frame by frame from the dev server (`?showcase=<name>`); trailers are cut in `trailer/` with HyperFrames. See [docs/trailers.md](docs/trailers.md) |

## Iron invariants

- `src/engine|ai|data|meta|config` never import Phaser or browser APIs;
  tests never import Phaser. The engine is headless and seeded-deterministic.
- AI reads only the redacted `PlayerView` — never hidden state.
- Save schema changes bump `SaveData.version` with a real `migrate()` +
  test; the storage key `darlingblades.save.v1` is a slot name, not a version
  (the legacy `waifutcg.save.v1` key is still read once for save migration).
- Test gate floors only ratchet upward, with fresh measured numbers.
- Never `setInteractive` a scaled Container; more traps in the playbook §11.

## Project map

Start with [Planned](docs/roadmap.md#planned) and the current [release notes](docs/release-notes/).
Older roadmap snapshots describe their named releases. Private session memory
(`MEMORY.md`) can supplement this checkout when available.

| Area | Start here | Tests |
| --- | --- | --- |
| Startup, tab ownership, storage errors | `src/main.ts`, `src/gameBoot.ts`, `src/platform/` | `tests/platform/`, `npm run test:web` |
| Profiles, migration and imports | `src/meta/SaveManager.ts`, `SaveCode.ts`, `src/ui/saveImport.ts` | `tests/meta/`, `tests/ui/saveImport.test.ts` |
| Rules, decisions and replays | `src/config/rules.ts`, `src/engine/types.ts` (`Awaiting`), `src/meta/Replay.ts` | `tests/engine/`, `tests/meta/` |
| AI and balance | `src/ai/`, `src/data/opponents.ts` (baseline), `src/ai/determinize.ts` (past experiments) | `tests/ai/` |
| Layout and controls | `src/scenes/`, `src/ui/`, [design system](docs/design-system.md) | `tests/ui/`, `npm run test:web` |
| Cards and art | `src/data/catalog.ts`, `src/art/`, [art pipeline](docs/art-pipeline.md) | `tests/data/`, `tests/art/` |
| A new expansion | [expansion checklist](docs/expansion-checklist.md): copy it into the set's brief before the owner approves it | listed per step in the checklist |

New games start at 25 life. Replay logs before v17 retain 20. Save schema
v38 and the replay log have separate version numbers. Regenerate the ignored
art manifest with `npm run gen-art-manifest` before calling bare `tsc` or
Vitest in a clean checkout.
