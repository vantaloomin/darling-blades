<!-- source-of-truth: package.json, src/config/rules.ts, src/data/cards/*.ts, src/data/starterDecks.ts, src/data/opponents.ts, src/scenes/, docs/rules.md, docs/ai.md, docs/roadmap.md, docs/release-notes/ · last-verified: 2026-12-30
     If you change those files, update this doc or re-verify the date.
     Writing rules for this file: no em-dashes or en-dashes (use period/comma/colon/semicolon/parentheses; plain hyphens in numeric ranges), no emojis, and avoid formulaic AI prose patterns (no "X is here" openers, no anthropomorphized marketing lines, no rhetorical triads or dramatic reveal colons). Section order: What is Darling Blades, Features, the latest release, then everything else. This file is the front door, not the manual: card lists, boss rosters, exact odds and mechanic definitions belong in docs/ and docs/release-notes/, and this file links to them. -->

# Darling Blades

*A trading card game where the officers of the Three Kingdoms, the gods of Olympus, and a forest full of Beastkin all end up in the same deck.*

<p align="center">
  <img src="public/assets/art/cards/tk-shu-zhugeliang.webp" width="160" alt="Zhuge Liang">
  <img src="public/assets/art/cards/gk-zeus.webp" width="160" alt="Zeus">
  <img src="public/assets/art/cards/bk-kitsune-matriarch.webp" width="160" alt="Kitsune Matriarch">
</p>

<p align="center">
  <a href="https://bladedarlings.com/"><b>Play Darling Blades in your browser</b></a>
  <br>
  <a href="https://discord.gg/aeRnFyvbtQ">Join the community on Discord: Dreamers AI Hub, Darling Blades</a>
</p>

**Desktop:** every GitHub Release includes a Windows installer.

## What is Darling Blades?

Darling Blades is a single-player trading card game in the style of Magic: the Gathering, specifically the 8th/9th/10th-edition era: five colors of mana, creatures and combat, instants and sorceries resolving off a stack, and the familiar rhythm of curving out and then racing or grinding to a win. If you played that era of Magic, you already know most of the rules.

The cast is what's different. The **2,312 collectible cards across fourteen sets** draw on the officers of the Three Kingdoms, the Greek pantheon, tribal Beastkin, Norse Ragnarök, the Celtic Fae courts, Arthurian knights, Gothic Monsters, storybook Dark Tales, cyberpunk Yokai, the Egyptian Duat, living starships, a drowned fishing town, the five clans of a valley where the sun rose for the first time this morning, a return to the Three Kingdoms, Olympus and the Beastkin in the race for the fallen Mandate of Heaven, the pirates, islands and dragon court of an eastern sea, and the inventors and machines of a steampunk exposition. Every card carries finished cel-shaded gacha-anime art; nothing in the shipped game is programmer-art or a placeholder.

You play or skip a short tutorial, claim a free starter deck, crack booster packs, and build a 40-spell deck with its ten-land Warchest. Then you duel: a **Story Mode** run with one of three heroines, Practice matches against any tower boss, the 32-rung **Avatar Gauntlet** of named bosses reshuffled daily, or a seat at the **Draft** table against seven AI rivals.

## Features

- **A 2,312-card pool across fourteen sets**, each with its own booster and its own mechanics. The newest, The Brass Court, adds 264 cards built around Full Steam, Salvage and rigs.
- **Five two-color starter decks**, one per archetype, and every color in exactly two of them.
- **MTG-style deckbuilding with one departure:** your lands live in a ten-land **Warchest** beside a 40-spell deck, and an auto-tap mana solver pays your costs.
- **Two formats.** **Warchest** is the standard constructed game. **Darlings** is the EDH-style one, where your Darling waits in her own zone over a 79-card singleton deck.
- **Gacha-style boosters.** Every slot rolls a rarity, a frame, a holo finish, and a slim chance at Full Art; every pack tile shows its exact odds.
- **Story Mode**, a run of duels across a map with a story told between them: two acts of *The Fallen Mandate* for three heroines, and an endless run with a daily seed.
- **The Avatar Gauntlet**, a 32-rung ladder of named bosses, each with her own deck and personality. The roster reshuffles daily, and the floor you reach sets the AI's strength.
- **Draft mode**, an eight-seat persona draft: 45 picks over three passed packs, then three matches. A free tier pays gold on your record; Premium keeps every pick.
- **Daily quests, achievements, and a win streak** with claimable gold, all rolled from a date seed so every player sees the same day.
- **Suggest a deck** builds a playable deck from the cards you own, by color, theme or creature type.
- **Duels you can leave.** The game saves after every action, so you can close it and resume later.
- **Deck share codes and save codes.** Paste a deck straight into another player's builder, or carry your whole profile to another machine.
- **Deterministic replays.** Your last ten duels replay as byte-exact re-simulations with play, pause, step, and speed controls.
- **AI that never cheats.** Every difficulty plays through the same redacted view you do, and the gap between difficulties is measured in seeded AI-vs-AI games, not assumed.
- **Fully illustrated, nothing placeholder,** with painted backdrops for every scene and a procedural soundtrack synthesized live over WebAudio, with no audio files at all.
- **Card backs and playmats** to pick for each deck, some of them earned, and finishes for any card back.
- **Accessibility settings** for text size, high contrast, audio, animation level, render size, and phase auto-skip, cues that never rely on colour alone, **keyboard play** on every screen, and a **phone layout** for every screen, in landscape, in the browser.

## What's new in 2.2

- **The Brass Court**, a 264-card steampunk set. **Full Steam** abilities work while you control three or more artifacts, **Salvage** creatures pass their Marks on when they die, and **rigs** are machines that another creature can wear.
- **Story Mode Act 2**, a voyage across the Eastern Sea for all three heroines.
- **Two new Gauntlet rivals**, Captain Nemo and the Brass Queen, on a ladder that now has 32 rungs, and three new theme decks.
- **A Darlings deck for every expansion**, nine of them new.
- **74 new achievements**, with card backs and playmats to earn, and card backs on show in the Duel.
- **Keyboard play** on every screen.

The full release notes, with the cards, are in [docs/release-notes/v2.2.0.md](docs/release-notes/v2.2.0.md). Earlier releases: [2.1.0](docs/release-notes/v2.1.0.md), [2.0.0](docs/release-notes/v2.0.0.md), [1.9.0](docs/release-notes/v1.9.0.md), and [all the others](docs/release-notes/).

## How to play

The main menu routes to:

| Mode | What it does |
| --- | --- |
| **Play → Story** | Pick a heroine and play a run of duels across the Act 1 map, then go on into Act 2 or endless. |
| **Play → Avatar Gauntlet** | Climb the 32-rung ladder of named bosses, with per-rung gold and a completion bonus. |
| **Play → Draft** | Draft against seven named AI drafters, build a deck, and play three matches. |
| **Play → Practice** | A one-off duel against any tower boss at Easy, Medium, Hard, Expert or Master. |
| **Play → Duel any Deck** | Paste a deck code or pick one of your decks, and the AI pilots it against you at Hard, Expert or Master. |
| **Shop** | Buy any set's booster, or whole decks from the Decks tab, each with a full preview. |
| **Collection** | A binder of every card you own, filterable, with a Craft action on anything you're missing. |
| **Decks** | Pick your active deck, and build or edit your decks and Warchests. |
| **Achievements** | Claim gold for collection, variant, themed, mastery, and economy milestones. |
| **Card Showcase** | Every frame style and holo finish available on a given card. |

The main menu also hosts the daily quest panel, a **Profile** page with your lifetime stats and the replay reel, and Settings.

## Getting started

Node 24 LTS is the supported toolchain (`.nvmrc` carries the pin).

```bash
npm ci
npm run verify:quick  # generate the art manifest, typecheck and run focused tests
npm run dev           # Vite dev server at :5173
npm test              # full suite, including AI win-rate gates
npm run build         # typecheck and build the game and Forge
```

After the build, check startup, save recovery and the first-run controls
in Chromium. The mouse check also claims a starter and keeps a hand in
Practice. The touch check uses a 780x256 viewport. Both run with temporary
saves, external requests blocked and Canvas rendering for headless CI.

CI uses Python 3.12. If Chromium is already installed, set `CHROME` to its
executable path and skip the browser installation.

```bash
python -m pip install playwright==1.62.0
python -m playwright install --only-shell chromium
npm run test:web
```

For all local release checks, also install `python -m pip install pillow==12.3.0`
and run `npm run verify:release`. This generates the mobile art, checks both
art tiers, runs the full suite and lint, builds the game, exercises it in
Chromium and checks the docs. It does not publish anything.

On Windows you can also double-click **`run-dev.bat`** or **`run-production.bat`**; both install dependencies if missing.

## Under the hood

Darling Blades is TypeScript on Vite, rendered with Phaser 3 (pinned; never v4), tested with Vitest, and linted with ESLint. There is no UI framework underneath the game view.

The codebase is split into two halves. `src/engine/` is a pure, Phaser-free, deterministic rules engine: given decklists, a seed, and a sequence of actions, it produces the same game state and event stream on every machine, every time. The Phaser scenes only consume that event stream to animate, and hold no rules logic of their own. The AI plays through the same engine via the identical redacted view a human sees, which is what makes "the AI never reads hidden information" structural rather than a promise in a comment.

The headless tests cover engine rules, save migrations and AI win rates. The win-rate checks take most of the time, so use `npm run verify:quick` for a shorter feedback loop while editing.

For deeper dives: [docs/architecture.md](docs/architecture.md) (layers, the event model, determinism), [docs/rules.md](docs/rules.md) (the full ruleset as implemented), [docs/adding-cards.md](docs/adding-cards.md) (the card schema), [docs/ai.md](docs/ai.md) (how each difficulty thinks and how the bosses are measured), [docs/design-system.md](docs/design-system.md) (the visual language), [docs/art-pipeline.md](docs/art-pipeline.md) (the art pipeline), and [docs/roadmap.md](docs/roadmap.md) (current status in detail).

## Project status

**[2.2.0](docs/release-notes/v2.2.0.md) is the current release.** It adds The Brass Court set and Story Mode's Act 2.

**Coming next:** 2.3, with a small set about the broken sky and the Jin court, and replay coaching. Multiplayer is not planned; the game is single-player by design.

## About this project

This is a personal, single-player project built and tuned by one developer; there is no multiplayer server, by design, and no public contribution pipeline at the moment. It does hold itself to a few unusual disciplines for a solo project: the rules engine is fully headless and seeded-deterministic, every AI difficulty is held to a measured win-rate floor, and the documentation in `docs/` carries anti-rot tooling (`npm run check-docs`) that flags a doc as stale the moment the code it describes changes without it.

## Privacy

Your game lives on your device. The game sets no cookies, loads no third-party scripts, runs no ads, and never receives your save.

Starting with 1.8, the game can send anonymous play stats: short summaries, rounded into broad ranges, with no name, account, identifier, deck name, or exact collection. It is on by default; every player is told once, in the game, before anything is sent, and the switch and a full list of what is sent are in Settings. The full policy is at [privacy.html](https://bladedarlings.com/privacy.html), generated from [docs/legal/privacy-policy.md](docs/legal/privacy-policy.md) at every build so the two never differ.

## License

The source code in this repository is released under the [MIT License](LICENSE).

The illustrated card and scene art (everything under `public/assets/art/`) and the desktop app icons (`src-tauri/icons/`) are **not** covered by that license; all rights to those images are reserved.

Three pages ship with every build and are linked from the Legal button in Settings: the [privacy policy](https://bladedarlings.com/privacy.html), the [terms of service](https://bladedarlings.com/terms.html), and the [notices](https://bladedarlings.com/notices.html), which cover trademark non-affiliation, art rights, and the third-party licenses the game redistributes.

Darling Blades is made for players aged 16 and over.
