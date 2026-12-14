<!-- source-of-truth: .github/workflows/deploy.yml, .github/workflows/release.yml, package.json · last-verified: 2026-09-21 · process doc — re-verify when the CI workflow or branch model changes -->

# Git workflow

The repo is public on GitHub — `vantaloomin/darling-blades` — and **`main`
auto-deploys**: every push to `main` runs CI (the full verification ladder) and,
if it passes, publishes the web build to GitHub Pages
(https://bladedarlings.com/, the custom domain; the github.io address redirects there). Treat `main` as production — and
it is **branch-protected**, so nothing reaches it by direct push; every change
lands through a PR whose `verify` check has passed.

## Who runs git

The **main session owns every git operation** — branch, commit, merge, push, PR.
Parallel sub-agents never run git; they edit files under the file-set discipline
([claude-playbook.md](claude-playbook.md) §3) and hand results back for the main
session to land. Two agents committing (or editing one file) concurrently is how
working trees and history get corrupted — the file-set split plus a single git
owner is what prevents it. Git now exists to *recover* from mistakes; it is not
licence to parallelise commits.

## Branch for everything

`main` is branch-protected with a required `verify` status check, so a direct
push is rejected outright (`git push origin main` →
`GH013: Required status check "verify" is expected`). **Every change — even a
one-line typo fix — starts on a branch and lands via PR.** There is no
straight-to-`main` path.

- Cut a short-lived, single-purpose branch off whichever base the work belongs
  to — `main`, or the active `release/**` train:
  `git switch -c <type>/<slug>` — e.g. `feat/commander-mode`,
  `fix/collection-tap-band`, `ci/node-cache`, `docs/rules-resync`.
- `<type>` mirrors the commit prefixes below (`feat` / `fix` / `refactor` /
  `perf` / `ci` / `docs` / `test` / `chore`).
- Whatever you branched from is what the PR must target. Confirm with
  `git merge-base --is-ancestor origin/<base> HEAD` before opening the PR.
- If the base moves under you, rebase rather than merge it back in:
  `git fetch origin && git rebase origin/<base>`.

## Commits

- **Conventional-commit subject:** `type(scope): imperative summary`, present
  tense, no trailing period, ~72 chars — e.g.
  `fix(collection): stop hero/shard overlay chips sharing a tap band`.
- One logical change per commit; don't fold a refactor into a behaviour change.
- The body explains *why* (not what), with the measured numbers where the change
  claims a result — the repo's honesty rule ([claude-playbook.md](claude-playbook.md) §9).
- AI-assisted commits keep the `Co-Authored-By:` trailer the harness appends.
- Never `git add -f` a gitignored/generated path (`dist/`, `art-manifest.json`,
  `public/assets/art/cards-half/`, `src-tauri/target/`, `*.log`).

## Run the ladder locally before you push

After `npm ci` and [browser and image tool setup](../README.md#getting-started),
`npm run verify:release` runs the local Pages checks, including required
half-resolution art. See [test timing](../AGENTS.md#commands). To
check individual steps during development, use the following commands.

1. `npm run verify:quick` (generate the manifest, typecheck and run focused tests)
2. `npm run lint`
3. `npm test`
4. `npm run build` then `npm run test:web` ([browser setup](../README.md#getting-started))
5. `npm run check-docs`, `npm run check-art-bible`, `npm run check-story`,
   `npm run check-release-notes`, `npm run gen-docs-tables -- --check`

Full ladder + preview probes: [claude-playbook.md](claude-playbook.md) §8. A red
tree can't reach `main` anyway — `verify` fails on the PR and blocks the merge —
but catching it locally saves the slow public round-trip (the live site simply
keeps its last good build until a green squash lands).

## Pull requests

`main` is governed by the **"Simple Protect" ruleset** (blocked deletion, no
force-push, required status checks), so the PR is the practical way in. The
GitHub CLI is the standard tool (install once with
`winget install --id GitHub.cli`, then `gh auth login`; the web UI is the
fallback):

1. **`gh pr create --fill`** — open the PR into `main`, or into a `release/**`
   branch when the work belongs to a release train. **Check the base**: a branch
   cut from `release/x` must target `release/x`, or the PR diff will include
   every commit that release branch has over `main`.
2. **`gh pr checks <n> --watch`** — block until the required `verify` check goes
   green. `.github/workflows/deploy.yml` runs `verify` on pull requests to
   **`main` and `release/**`**; the `deploy` job is `main`-push-only, so nothing
   ships until a merge lands on `main`.
3. **`gh pr merge <n> --squash --delete-branch`** — merge once `verify` is green.

A draft PR cannot be merged. `gh pr ready <n>` first, or step 3 fails.

**Auto-merge is not enabled on this repo** — `gh pr merge --auto` fails with
`Auto merge is not allowed for this repository`, so you can't queue the merge
ahead of CI. Step 3 is a manual action you take *after* watching `verify` pass.

Solo-project bar: green CI plus a real self-review of the diff before you merge —
the PR is both the CI gate and the reviewable record.

## Merging

- **Squash-merge every PR** with `gh pr merge <n> --squash --delete-branch` —
  one tidy commit per landed change, keeping history linear and free of noisy
  merge commits. This is a *convention*, not something the platform enforces:
  the repo allows squash, merge, and rebase, and the ruleset only blocks
  deletion and force-pushes. Nothing stops a web-UI "Create a merge commit", so
  prefer the CLI, which does what this doc says.
- **EXCEPTION, and it is load-bearing: a `release/**` branch lands on `main`
  as a MERGE COMMIT, never a squash.** Use `gh pr merge <n> --merge`. The
  reason is the GitHub Release page: `release.yml` builds its notes with
  `generate_release_notes: true`, which asks GitHub to walk the commits between
  the previous tag and the new one and list the PRs it finds. A merge commit
  keeps every squash commit from the release branch in `main`'s ancestry, so
  each one contributes its `(#NNN)` to the changelog; squashing the release PR
  collapses an entire train into a single line. History bears this out: both
  `v1.5.0` (`8893da3`) and `v1.5.5` (`d475d01`) are two-parent merge commits,
  which is why 23 commits sit between them and 21 of those carry PR numbers.
  Tag the resulting merge commit, not the release branch tip.
- **Write the release notes BEFORE tagging.** `release.yml` resolves
  `docs/release-notes/${TAG}.md` and uses it as the release body, with the
  generated PR list appended; with no file it falls back to the generated list
  alone. `npm run check-release-notes` runs in `deploy.yml` and fails a PR that
  bumps `package.json` without one, because `release.yml` never runs on a pull
  request and a pushed tag is too late to notice. See
  [release-notes/README.md](release-notes/README.md).
- **Release branches are not protected at all.** The ruleset targets
  `~DEFAULT_BRANCH` only, so `release/**` has no required checks and no
  push restrictions — `verify` still runs on PRs into them, but nothing blocks
  a direct push or a red merge. Treat the discipline as self-imposed there.
  (History bears this out: PRs #126-#130 landed on `release/1.4` as merge
  commits rather than squashes.)
- `--delete-branch` removes the merged branch (remote, and the local copy when
  you're not sitting on it). Clean up a leftover local branch with
  `git branch -d <name>`.
- **`--delete-branch` only deletes the local copy if you're currently on some
  *other* branch than the merged one — if you'd switched away mid-session and
  come back, it can silently leave an orphaned local branch.** Right after any
  squash-merge, run `git branch -d <name>` yourself rather than trusting the
  flag; don't wait for a cleanup pass to accumulate. Periodically (or any time
  branches feel stale), run `git fetch --prune && git branch --merged <base>` to
  spot local branches already merged upstream (`<base>` being whatever the
  branch targeted — `main` or a `release/**`), and check `git log <branch>
  --oneline` against that base for branches that look ahead but were actually
  squash-merged (their content will already be on the base even though they show
  as unmerged) before force-deleting with `-D`.
- A squash onto `main` deploys — the pre-merge green `verify` is the deploy
  gate. A squash onto a `release/**` branch does **not** deploy; nothing ships
  until that release branch itself lands on `main`.

## What landing on `main` does

A squash-merge pushes to `main`, which fires the pipeline:
`push → verify (tsc · lint · vitest · build · doc checks) → if green, deploy →
GitHub Pages`. A failed `verify` skips `deploy` (live site unchanged) but leaves a
red run — fix forward promptly. Pages was enabled once by hand
(Settings → Pages → Source: GitHub Actions) and stays on; the workflow token can
deploy to it but can't create it.

### Rolling back

Fix forward. Never redeploy a build whose `CURRENT_SAVE_VERSION` is lower than
the one players have already loaded: an older build cannot read a newer save.
From 2.0 on, such a build refuses to write and shows "Newer save found" instead
of starting over (`SaveLoadStatus` in `src/meta/SaveManager.ts`), but every 1.9
build predates that guard and would replace a v38 save with a fresh one. A
rollback within one save version (2.0.2 back to 2.0.1) is safe.

The play-stats Worker has the same rule in the other direction: it only ever
gains accepted values. Old tabs and desktop installs keep sending the old
shapes, so a Worker change deploys before the game build that uses it, and
never drops a value an older client still sends.

## Desktop release tags

From 1.5.5 onward, pushing a `v*` tag runs the separate
`.github/workflows/release.yml` workflow. It builds the Windows NSIS installer
and creates or updates the matching GitHub Release with that installer
attached. The local `npm run app:build` command remains the manual path; this
tag workflow does not change the `main`-push Pages deployment.

The workflow opens the Release page with the player-facing notes in
`docs/release-notes/<tag>.md` when present. GitHub appends the generated
PR list and compare link. Use descriptive PR titles and merge the release
branch with a merge commit to preserve that history. A hyphenated tag such
as `v2.1.0-rc.1` also publishes an installer, marked as a prerelease.

A release cut therefore touches **three** version surfaces, all of which must
agree before the tag: `package.json`, `src-tauri/tauri.conf.json`, and
`src-tauri/Cargo.toml`. Miss the last two and the tag builds an installer that
identifies itself as the previous version. `src-tauri/Cargo.lock` picks the new
version up on its own the next time `npm run app:build` runs, so commit what
cargo regenerates rather than hand-editing it.

**Run the two manual balance matrices before tagging.** `npx tsx
scripts/balance-matrix.ts --floors --seeds 80` (the tower as the player meets
it) and `--avatars --seeds 200` (every boss against the starters). Neither runs
in CI: their vitest wrapper is `describe.skip`, and the CI win-rate gates cover
only rungs 14 and up. The 1.8 QC day found the top tier six points under its
band, a drop that had happened during 1.7 and gone unmeasured through that
whole cut. Both print FLAGS; a flag is either a regression to fix or a band to
re-centre with the owner's word, and the dated tables go in
`scripts/balance-matrix.ts` (floors) and `src/data/opponents.ts` (avatars).

**Smoke-test the desktop build before tagging.** `release.yml` runs ONLY on tag
push, never on PRs, so the `src-tauri` version bumps are otherwise completely
unexercised until the release is already public. `npm run app:build` locally
proves the installer builds and carries the right version (it names the bundle
`Darling Blades_<version>_x64-setup.exe`). Doing this for 1.6.0 caught a
different problem entirely: `src-tauri/target` still held 611 cached files
pointing at `Z:\Coding Projects\WaifuTCG`, the pre-2026-07-03 folder name, so
the local build had been broken since the rename and nobody had noticed - CI
never sees it because it checks out fresh. `rm -rf src-tauri/target` fixes it.

## Invariants that intersect git

- **Save compatibility:** the same commit that changes the save schema bumps
  `SaveData.version` with a real `migrate()` + a migration test
  ([claude-playbook.md](claude-playbook.md) §5). Never land one without the other.
- **Gates only ratchet up:** never lower a test floor in a commit to make CI pass
  — raise it with fresh measured numbers, or fix the regression.
- **Docs & memory are part of "done":** the change that alters behaviour also
  updates the affected doc's `last-verified` and the session memory
  ([claude-playbook.md](claude-playbook.md) §10). This doc's own source of truth
  is `.github/workflows/deploy.yml` — re-verify it when the CI/branch model moves.
