<!-- source-of-truth: docs/plan-road-to-2.0.md, docs/plan-multiplayer.md, docs/plan-player-replays.md, docs/plan-save-cards.md, src/meta/DeckCode.ts, src/meta/Replay.ts, src/meta/SaveImage.ts, src/meta/DeckStorage.ts, src/ai/tiers.ts, src/ai/personality.ts, src/engine/view.ts, src/scenes/DuelScene.ts, src/scenes/PracticePickerScene.ts, src/meta/Economy.ts, src/meta/deckCodeDuel.ts, src/scenes/DeckCodeScene.ts, src/ui/deckCodeCompact.ts, src/ai/ladder.ts, scripts/brain-ladder.ts · last-verified: 2026-10-16 · moved into 2.0 as Duel Deck Codes (2026-10-16); first slice built -->

# Async PvP: challenge codes piloted by the Hard AI

**Status: moved into 2.0 as "Duel Deck Codes" (owner, 2026-10-16); first slice built.** The owner's 2026-10-16 request: "So people can share their decks, and then you can duel their deck code (or your own!) when it's controlled by AI. I want 3 difficulty settings: Hard AI is the 'Base', and then 2 harder levels."

**Owner rulings (2026-10-16):** the levels are Hard, Expert and Master; Expert and Master are new brains built for this mode only (own-deck knowledge, a deck-plan personality, self-play-tuned weights, and for Master a capped two-turn lookahead), never cheating; code duels pay no gold ("just for funsies"); the tile and screen are named "Duel any Deck".

**Built (2026-10-16):** a Duel any Deck tile on the Play screen opens the Duel any Deck screen (`src/scenes/DeckCodeScene.ts`, one composition for phone and desktop, `src/ui/deckCodeCompact.ts`). It takes a plain `DBD3-` deck code (no new prefix), or one of the player's own Standard or Darlings decks picked under My decks (`savedDeckDuelCode` turns it into a code, owner request 2026-10-16), checks it as it is typed or pasted against its format's deck rules without ownership (`src/meta/deckCodeDuel.ts`), refuses unreleased cards and retired Constructed lists, plays a pre-1.9 40-spell list as Standard with a Warchest built from its colors, previews the deck (its Darling or face card, colors, costliest cards), and starts the duel with the AI piloting the code's deck against the player's active deck, which must be of the code's format. The duel runs at the level picked on the screen (Hard, Expert or Master) with the neutral personality, records its replay, pays no gold and sends no play-stats digest. Expert and Master are built (`src/ai/ladder.ts`): the Hard brain on the same redacted view with a wider main-phase search, each line played out to the end of its turn (Expert) or through the opponent's turn (Master, which also searches which land to play and uses retuned evaluation weights). `scripts/brain-ladder.ts` measures them head to head on the starter Standard decks at 25 life: Expert 58.6% vs Hard and Master 58.3% vs Expert (2026-10-16, fresh-seed confirmations of 1,200 games each), so both steps clear the 55% margin set before measuring; the ship numbers are re-read after the P8 floor reset. Both think in single-digit milliseconds on average. The options weighed are in the project's `plans/duel-deck-codes/ai-options.md`. Not built: a display name in the code, a result line, a recent-codes list.

The proposal below is the 2026-09-29 design record.

**Original status: Proposal, 2026-09-29; post-2.0; nothing built.** Added to the
roadmap at the owner's request; placement 2.1 or later, not scheduled.

## Goal

The owner's words (2026-09-29): "Async PvP - share deck-codes and a Hard AI
will pilot the deck for you to versus, that way people can still have a
semblance of PvP without making any P2P connections."

A player builds a deck and shares it as a code. Another player pastes the
code and plays against that deck, with the Hard AI at the wheel. It is the
feel of playing a friend's deck, without a second human online.

## How it fits the standing rulings

- **Multiplayer is cancelled, and the game is single-player by design**
  (owner, 2026-08-24; [plan-road-to-2.0.md](plan-road-to-2.0.md), "Multiplayer
  is cancelled"; [plan-multiplayer.md](plan-multiplayer.md) is kept only as a
  design record). This proposal does not reopen that ruling: the opponent is
  a local AI playing a shared list, so every game is still one player
  against the computer.
- **No network, no server, no accounts, no P2P.** A code is a string the
  players move themselves (chat, forum, a PNG). Nothing is uploaded, and
  nothing waits on the other player. Cloud accounts are not a prerequisite
  (they were dropped on 2026-12-24).
- **The AI still reads only `PlayerView`** (`src/engine/view.ts`). The
  shared deck is the AI's own deck, so knowing its list is ordinary; the
  AI never sees the importer's hand or library.

## What already exists (checked in the code, 2026-09-29)

- **Deck codes.** `src/meta/DeckCode.ts` writes `DBD3-` codes since 1.9
  (lane I, I3): a header naming the format (none, Standard `warchest`,
  or `darlings`), the Darling, the Warchest reserve, then the card list as
  24-bit card hashes. It still reads `DBD2-` and `DBD1-`. A card this build
  does not know fails the decode with `unknown-card`. The Deck Builder
  imports codes today.
- **The Hard AI.** `src/ai/tiers.ts` maps the Tower's top two tiers to the
  Hard brain (tier 6: Hard with no noise). Practice already offers a plain
  training duel at a chosen difficulty (`src/scenes/PracticePickerScene.ts`),
  and the balance harness plays Hard on arbitrary decks.
- **An opponent deck from outside the avatar roster.** `DuelSceneData` has
  `oppDeckOverride` and `landReserveOverride`; the tutorial and Limited use
  the deck override today. The reserve override is read on the tutorial's
  and Limited's paths only (`DuelScene.ts`, the `landReserves` build), never
  for a plain Standard duel, so a challenge needs its own branch in duel
  setup, not a new engine feature.
- **Ownership is not checked on an opponent's deck.** `validateDeck`
  (`src/meta/DeckStorage.ts`) checks owned counts for the player's own
  decks; the override path skips it, as Limited's opponents already do.
- **Replays.** `src/meta/Replay.ts` keeps the last ten games
  (`REPLAY_CAP = 10`; the tutorial is not recorded) as local,
  deterministic logs (decks, seed, actions). A shareable replay code
  (`DBR1`, [plan-player-replays.md](plan-player-replays.md)) is specified
  but **not built** (the road-to-2.0 table: "Spec'd, no code").
- **Save cards.** `src/meta/SaveImage.ts` carries a save code in a PNG
  `tEXt` chunk under the keyword `darlingblades-save`. The same carrier,
  under its own keyword, could hold a challenge code as a "challenge card"
  image; the save decoder itself would not read it.
- **The Tower's framing.** The gauntlet presents each opponent as a named
  portrait with a deck and a temperament (`src/ai/personality.ts`). A
  challenge can borrow that presentation: the Darling's portrait, the
  challenger's chosen name, the deck's colours.

## Design sketch

1. **Export.** In the Deck Builder, "Share as challenge" on a legal
   Standard or Darlings deck produces a challenge code: the deck's `DBD3-`
   payload plus a short header (a display name the player picks, a
   game-version stamp). A new prefix keeps it apart from plain deck codes,
   so pasting one into the other screen fails with a clear message.
   Optionally, the same code rides a PNG challenge card.
2. **Import.** A "Challenges" screen (Play menu, beside Practice) takes a
   pasted code or a PNG, previews the name, format, Darling and colours
   (not the full list, unless the player asks), and keeps a short local
   list of recent challenges.
3. **Play.** The duel runs with the challenge deck and its Warchest or
   Darling on the AI's side, the Hard brain at tier 6, and the importer's
   own chosen deck in the same format.
4. **Report back.** After the game the player can copy a result line to
   send to the challenger. With `DBR1` built, that can be the full replay
   code instead.

The feature is a code wrapper, one screen, a duel-setup branch and a few
strings. The engine and the AI are unchanged.

## Open questions (recommendation first)

1. **Format legality.** Recommended: Standard (Warchest) and Darlings
   only, checked on import against that format's rules (deck size, copies,
   reserve, Darling), and a code with no format (a plain list) refused.
   Limited decks stay out: their pool has no meaning to another player.
2. **Does the importer need to own the cards?** Recommended: no. It is the
   opponent's deck; Limited's opponents already skip ownership. Importing
   the list into the importer's own collection still goes through the Deck
   Builder's normal ownership check.
3. **Rewards and anti-farming.** Recommended: pay what Practice pays
   against a Hard opponent (`applyMatchResult` in `src/meta/Economy.ts`,
   with its rule that a loss before the minimum turn count pays nothing),
   and nothing more (no packs, no achievement that counts wins). A player
   can mint a weak code to farm, so a challenge must never out-earn
   Practice, which already lets anyone pick an opponent.
4. **AI difficulty.** Recommended: Hard, fixed, as the owner said (tier 6,
   no noise), so a challenge means the same thing to everyone who plays it.
   A selectable level can follow if players ask.
5. **A display name in the code.** Recommended: optional, free text,
   at most 24 characters, letters, digits, spaces and basic punctuation
   only, run through a small blocklist, shown with a "player-made" label.
   The export screen says not to put a real name or contact in it. The game
   has no text filter today, so the blocklist is new work.
6. **Version skew.** Recommended: refuse a code naming a card the
   importer's build lacks (the decode already fails with `unknown-card`),
   with a "needs a newer version of the game" message; when the stamps
   differ but every card resolves, play it with a notice that card rules
   may have changed since the code was made.
7. **A result or "beat my deck" code.** Recommended: a plain result line
   first (challenge name, win or loss, turns), marked as unverified: with
   no server, any result can be faked. The full replay rides `DBR1` once
   that is built.
8. **Where it lives in the UI.** Recommended: a Challenges entry in the
   Play menu beside Practice, and the export button in the Deck Builder.
   Not in the Tower: the Tower's rungs are tuned and gated, and a shared
   deck is neither.
9. **Does the AI need a persona?** Recommended: not at first. The Hard
   brain plays with the default knobs; a persona picked from the deck's
   shape (aggressive for a low curve) is a later, measured addition, since
   every knob changes win rates.

## Placement

Post-2.0, not scheduled: the 2.1+ row in
[plan-road-to-2.0.md](plan-road-to-2.0.md)'s feature placement, and a
Planned entry in [roadmap.md](roadmap.md). A recent-challenges list kept in
the save would need a save version bump; the first cut can keep it in
memory to avoid one. Nothing is built until the owner schedules it.
