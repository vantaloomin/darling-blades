<!-- source-of-truth: src-tauri/tauri.conf.json, src-tauri/Cargo.toml, src-tauri/src/lib.rs, src-tauri/capabilities/default.json, src/platform/desktopWindow.ts, src/ui/openExternalPage.ts, src/version.ts, scripts/cspForTarget.ts, scripts/pack-art.ts, src/art/artSource.ts, package.json, vite.config.ts, .github/workflows/release.yml · last-verified: 2026-09-28 · re-verify when the Tauri config or build scripts change -->

# Desktop build (Tauri)

Darling Blades ships as a standalone desktop app via **[Tauri 2](https://tauri.app)**.
Tauri wraps the existing Vite/Phaser build in a native window backed by the OS
webview (WebView2 on Windows), so the installer is a few MB of native code plus
the game's own assets — no bundled Chromium the way Electron does it.

**The web frontend is almost entirely Tauri-agnostic.** The desktop app loads the
same `dist/` that `npm run build` produces and that `npm run play:lan`
serves to phones, minus one folder: the web-only Forge (`dist/forge/`, see
[forge.md](forge.md)), which `scripts/build-forge.ts` skips when Tauri runs the
build with `TAURI_ENV_PLATFORM` set. The only code that talks to Tauri is
`src/platform/desktopWindow.ts`: when the render-resolution setting changes, it
resizes the OS window to match — the chosen resolution lives in the webview's
`localStorage`, so only the frontend can drive the resize. It is a guarded no-op
in a plain browser (which can't resize its own window) and pulls the Tauri window
API in via a **dynamic import**, so a browser build lazy-chunks it and never loads
it. Its `isTauri()` is also what the few desktop-aware decisions read: the play
stats `platform` field (`src/net/signals.ts`), the update check
(`src/version.ts`, see below), and whether a page opened from the game carries
the web-only "opened by the game" marker (`src/ui/openExternalPage.ts`). The only
other game-visible difference is that the app has its own `localStorage`, so a
save made in a browser does **not** carry into the desktop app (and vice-versa) —
each is a separate storage origin.

**The game's own pages open in a window of their own.** The privacy policy, the
terms and the notices (Settings → Legal, and "Read the privacy policy" in the
play-stats panel) are bundled pages the game opens with `window.open`. WebView2
cancels every popup that the host does not handle, so `src-tauri/src/lib.rs`
builds the main window itself (`"create": false` in `tauri.conf.json`) to attach
an `on_new_window` handler: a same-origin request opens in one reusable `page`
window, offline, titled from the page; anything else stays refused. That window
closes itself when its "Back to the game" link is followed (an `on_navigation`
check for the app's root), instead of loading a second copy of the game, and the
app exits when the game window closes, so the page window never outlives it. No
capability names the `page` window, so the pages there have no IPC access.

**Making a webview can break requests already in flight.** Measured 2026-09-23 on
a release build: while a second webview (the `page` window) is being created,
some requests the game already has in flight to its own address fail with
`ERR_CONNECTION_REFUSED`, up to all 32 in flight at once. Load alone never does
it (0 failures in 20,000 fetches at 8, 32 and 64 at a time, and 0 in 10 plain
launches), so the parallel-download limit is not the cause. During the real boot
art stream a page opened mid-stream broke requests in 1 of 29 window creations.
Building the window from a thread after the new-window handler returns was
tried and NOT kept: it helped under a synthetic 32-at-a-time fetch loop (broken
creations 24 of 56 down to 0 of 30) but not on the real boot stream (3 of 29),
and sharing the game's WebView2 environment with the page window did not help
either. The cause sits inside WebView2 or wry. None of it reached a player in
any run: Phaser's loader re-sends a request that fails this way twice at once,
and the art loader asks once more for any file still missing when its batch
ends (`src/art/artRetry.ts`), so a gated scene never builds over a transient
failure. If it ever needs removing at the source, the lever is fewer webview
creations: keep the page window alive (hidden) after its first use.

**Render size drives the window.** The Settings "Render size" chips
(720p/1080p/1440p) set both the render backing store (`1280·k × 720·k`) **and**
the desktop window's logical size, clamped to the screen work area and re-centered
(`desktopWindowSize` in `src/platform/renderScale.ts`). Picking a resolution the
display can't hold shrinks-to-fit and the surplus becomes supersampling. The
default window (`tauri.conf.json`) is 1920×1080 to match the default 1080p setting
so a fresh launch doesn't visibly resize.

## Prerequisites

- **Rust toolchain** (`rustup`, `cargo`) with the `x86_64-pc-windows-msvc` target.
- **MSVC C++ build tools** (Visual Studio Build Tools 2022, "Desktop development
  with C++"). Cargo auto-detects them via `vswhere`; they need not be on `PATH`.
- **WebView2 runtime** — preinstalled on Windows 11. The installer also carries a
  download-bootstrapper that fetches it on older machines that lack it.

The Tauri CLI is a dev dependency (`@tauri-apps/cli`) and the JS window API is a
runtime dependency (`@tauri-apps/api`, used only by `desktopWindow.ts`), so
`npm install` provides both — no global install needed.
The JS toolchain runs on **Node 24 LTS** (`.nvmrc`); `release.yml` builds the
installer under the same pin.

## Commands

| Command | What it does |
| --- | --- |
| `npm run app:dev` | `tauri dev` — runs `npm run dev` (Vite on :5173) and opens the app in a live-reloading native window pointed at the dev server. |
| `npm run app:build` | `tauri build` — runs `npm run build` (typecheck + `vite build` → `dist/`), compiles the Rust shell in release, and bundles an **NSIS installer**. |
| `npm run tauri -- <args>` | raw passthrough to the Tauri CLI (e.g. `npm run tauri -- icon <png>`). |

Output of `app:build`:

- Installer: `src-tauri/target/release/bundle/nsis/Darling Blades_<version>_x64-setup.exe`
- Raw executable: `src-tauri/target/release/app.exe` — the Cargo binary (the crate
  is named `app`); it is a self-contained, portable exe (the `dist/` frontend is
  embedded at compile time) and runs directly if WebView2 is present. The friendly
  "Darling Blades.exe" name only applies to the copy the NSIS installer lays down
  in Program Files; rename `app.exe` yourself if you want a branded portable build.

> The **first** `app:build` compiles ~400 Rust crates and downloads the NSIS
> tooling — expect 10–20 minutes and a multi-GB `src-tauri/target/`. Subsequent
> builds are incremental (seconds to a couple of minutes). `src-tauri/target/` is
> build cache — safe to delete, never edit.

## Tagged releases

From 1.5.5 onward, pushing a `v*` tag runs
`.github/workflows/release.yml`, which builds the Windows NSIS installer and
attaches `src-tauri/target/release/bundle/nsis/*.exe` to the matching GitHub
Release. `npm run app:build` remains the manual local build path.

A tag with a hyphen, such as `v2.1.0-rc.1`, is a release candidate: `release.yml` marks its GitHub Release as a prerelease, so the in-game update check (which reads `releases/latest`) never offers it to players. The package version has to match the tag, as for any release.

`update.bat` at the repo root installs the newest build on a Windows PC: it asks the GitHub API for the newest published release that carries a `*_x64-setup.exe` (prerelease or not; `/stable` skips prereleases), stops if that version is already installed (`/force` reinstalls), downloads it with `curl.exe`, checks its size and the SHA-256 digest GitHub lists for it, closes the game if it is running, runs the installer in passive mode (`/P`, a progress bar and no questions; `/interactive` shows the wizard), confirms the new version in the Windows uninstall list, and starts the game (`/nolaunch` skips that). It needs only Windows PowerShell 5.1 and `curl.exe`. The file is one script for both shells: cmd runs the launcher lines at the top, which hand the whole file to PowerShell, where those lines sit inside a `<# ... #>` comment.

## Configuration (`src-tauri/`)

- **`tauri.conf.json`** — the app manifest. `productName` "Darling Blades",
  `identifier` `com.loominvanta.darlingblades`, a **1920×1080** centered,
  resizable, dark-titlebar window (min 960×540 — the game FITs any 16:9-ish size;
  the default matches the default 1080p render setting and `desktopWindow.ts`
  resizes it live to whatever resolution is picked), and
  `bundle.targets: ["nsis"]`. The window is labelled `main` and has
  `"create": false`: `lib.rs` builds it from this config so it can attach the
  new-window handler (see "The game's own pages" above). `build.frontendDist` is
  `../dist`; `beforeBuildCommand` is `npm run build`. `security.csp` is `null` on
  purpose: the page's own meta policy (index.html) already names the two hosts
  the game contacts, and a desktop build adds Tauri's two IPC sources to it at
  build time (`scripts/cspForTarget.ts`, which records why a Tauri-injected
  policy could not do this). The game plays fully offline; the network is used
  only for the anonymous play stats (when on, see
  [legal/privacy-policy.md](legal/privacy-policy.md)) and the Settings update
  check, which on the desktop asks GitHub for the latest published release and
  tells the player to download it (a reload changes nothing here).
- **`Cargo.toml` / `src/{main,lib}.rs`** — a small Tauri 2 shell. `lib.rs` wires
  `tauri-plugin-log` in debug builds only, builds the main window with the
  new-window handler that opens the game's own pages in the `page` window, and
  exits the app when the game window closes. The game needs no custom Rust
  commands.
- **`capabilities/default.json`** — `core:default` plus
  `core:window:allow-set-size` and `core:window:allow-center` (the only Tauri JS
  APIs the game calls, from `desktopWindow.ts`, to resize the window to the render
  resolution).
- **`icons/`** — generated by `tauri icon` from the card-back emblem
  (`public/assets/art/scenes/card-back.webp`, center-cropped square). Regenerate
  with `npm run tauri -- icon <1024²-png>` if the brand art changes.
- **`about.toml` / `about.hbs`** — `cargo about` config for the crate license
  texts the installer owes (`docs/legal/rust-crate-licenses.txt`). Rerun the
  command at the top of `about.toml` after any `Cargo.lock` change; the
  notices build fails until you do.

## The asset weight

The card art is 1,537 full-resolution files (216 MiB) and, where
`cards-half/` has been built, 1,537 half-resolution ones (51 MiB), plus scene
backdrops and the hero portraits, all copied into `dist/` and bundled into the
installer, so the setup `.exe` is correspondingly large (hundreds of MB). That
is expected for a fully-offline art-complete game; if a lean installer is ever
wanted, the lever is shipping only the half-res set (the `lite` tier art)
rather than trimming code.

### Loose card files, not packs

The web build also packs the card art into one `.webp` pack per set per tier
(`scripts/pack-art.ts`, 22 files, 267 MiB) and reads each card out of its pack
by an HTTP range request ([plan-art-streaming.md](plan-art-streaming.md)
section 5). **The desktop build does not.** Tauri 2.11's asset protocol ignores
`Range` and returns the whole asset (`tauri-2.11.5/src/protocol/tauri.rs`), and
with the default `compression` feature it brotli-decompresses the asset on
every request, so a range read of a 35 MiB pack would decompress and send the
whole pack once per card. So when `TAURI_ENV_PLATFORM` is set (the signal
`scripts/cspForTarget.ts` and `scripts/build-forge.ts` already read), the
`art-packs` vite plugin copies no packs into `dist/` and the `__ART_SOURCE__`
define stays `'loose'`: the app reads the loose `.webp` files through the same
`fetch` path (`src/art/artSource.ts`), with #432's retry, and has no file cap to
worry about. `npm run build` still stages the packs in `.art-packs/` (a few
seconds, gitignored); they just never reach the installer.

## Mobile (deferred)

`tauri icon` also emitted iOS/Android icon sets, but no mobile Tauri target is
configured. Phone play today is the LAN path (`npm run play:lan`, see
[mobile-lan-plan.md](mobile-lan-plan.md)); a real Tauri mobile target is a future
option, not a shipped one.
