/**
 * Story Mode events and scenes (the act scripts, src/data/story/script*.ts):
 * which event an event node plays, what each choice needs from the player,
 * and resolving a choice into the run. Same contract as StoryProgress: a
 * resolve checks everything first and mutates after, so a refused call changes
 * nothing. Pure and headless: no Phaser, no clock, no `Math.random`; every
 * random pick derives from the run or node seed.
 *
 * Rules decided here:
 * - An event node's event: the act's events shuffled by the run seed, then the
 *   first one that fits the node's floor (`floors`) and that no earlier event
 *   node of the act took, so no event repeats within an act (every stretch of
 *   an act has at least as many events as event floors).
 * - "Add a card of your choice from three" needs a pick: declining is not a
 *   choice the script offers.
 * - "Remove a card of your choice" removes exactly one (the player paid for
 *   it); "remove up to two cards" allows none, one or two. The data says which
 *   (`atLeast`).
 * - A choice is unavailable when the run gold cannot pay its cost, when its
 *   removals would take the deck below the act's minimum, or when no card fits
 *   its filter.
 * - A 'catalog' filter draws only cards a player could own right now (the
 *   collectible pool, which follows the live-set flags) that a story deck may
 *   hold. A colour filter matches any card of that colour, multicolour too.
 */

import { createRngState, rngInt, rngShuffle } from '../../engine/rng';
import type { CardDb } from '../../engine/types';
import { storyCharacterById } from '../../data/story/characters';
import { STORY_EVENTS, STORY_SCENES, STORY_SPEAKERS } from '../../data/story/script';
import { ACT2_EVENTS, ACT2_SCENES, ACT2_SPEAKERS } from '../../data/story/script-act2';
import type {
  StoryAct,
  StoryCardFilter,
  StoryCharacter,
  StoryEvent,
  StoryEventChoice,
  StoryScene,
  StorySceneKind,
  StorySpeaker,
} from '../../data/story/types';
import { collectiblePool } from '../collectionFilter';
import { clampSeed, rungSeed } from '../gauntletSeed';
import { isStoryDeckCard, storyNodeById, type StoryNode } from './storyMap';
import type { StoryResult } from './StoryProgress';
import { runMap, storyActByNumber, storyRewardPool, type StoryRun, type StoryState } from './storyState';

const EVENT_ORDER_SALT = 0x5900;
const PICK_SALT = 0x5a00;
const ADD_SALT = 0x5b00;
const REMOVE_SALT = 0x5c00;
const TRANSFORM_SALT = 0x5d00;

// ------------------------------------------------------------- scene lookups

/** Every scene and speaker of every act. */
export const ALL_STORY_SCENES: readonly StoryScene[] = [...STORY_SCENES, ...ACT2_SCENES];
export const ALL_STORY_SPEAKERS: readonly StorySpeaker[] = [...STORY_SPEAKERS, ...ACT2_SPEAKERS];

export function storySceneById(id: string): StoryScene | undefined {
  return ALL_STORY_SCENES.find((scene) => scene.id === id);
}

export function storySpeakerById(id: string): StorySpeaker | undefined {
  return ALL_STORY_SPEAKERS.find((speaker) => speaker.id === id);
}

function heroineScene(kind: StorySceneKind, characterId: string, act: number): StoryScene | undefined {
  return ALL_STORY_SCENES.find((scene) => scene.kind === kind && scene.characterId === characterId && (scene.act ?? 1) === act);
}

/** The heroine's opening for an act (Act 1's plays after the opening boon). */
export function openingSceneFor(characterId: string, act = 1): StoryScene | undefined {
  return heroineScene('opening', characterId, act);
}

export function bossIntroSceneFor(characterId: string, act = 1): StoryScene | undefined {
  return heroineScene('boss-intro', characterId, act);
}

export function bossDefeatSceneFor(characterId: string, act = 1): StoryScene | undefined {
  return heroineScene('boss-defeat', characterId, act);
}

export function endingSceneFor(characterId: string, act = 1): StoryScene | undefined {
  return heroineScene('ending', characterId, act);
}

/**
 * The endless intro (P9), while it is still unseen: it plays once ever, the
 * first time any run goes on into endless or starts there.
 */
export function endlessIntroSceneDue(story: Pick<StoryState, 'seenSceneIds'>): StoryScene | undefined {
  const scene = ALL_STORY_SCENES.find((s) => s.kind === 'endless-intro');
  return scene && !story.seenSceneIds.includes(scene.id) ? scene : undefined;
}

/** The elite intro for an elite node's avatar; undefined when that avatar has none. */
export function eliteIntroSceneFor(avatarId: string): StoryScene | undefined {
  return ALL_STORY_SCENES.find((scene) => scene.kind === 'elite-intro' && scene.avatarId === avatarId);
}

// ------------------------------------------------------------ which event

/** The events an act draws from. Endless keeps Act 1's (its runs carry act 1). */
export function storyEventsOfAct(act: number): readonly StoryEvent[] {
  return act === 2 ? ACT2_EVENTS : STORY_EVENTS;
}

/**
 * The event an event node plays: the first in the run's seeded order that fits
 * the node's floor and that no event node entered before it took. Throws for a
 * node that is not an event.
 */
export function storyEventFor(run: StoryRun, node: StoryNode): StoryEvent {
  if (node.kind !== 'event') throw new Error(`Node ${node.id} is a ${node.kind}, not an event`);
  const map = runMap(run);
  const at = run.visitedNodeIds.indexOf(node.id);
  const before = at >= 0 ? run.visitedNodeIds.slice(0, at) : run.visitedNodeIds;
  const order = rngShuffle(createRngState(clampSeed(rungSeed(run.seed, EVENT_ORDER_SALT + run.act))), [...storyEventsOfAct(run.act)]);
  const taken = new Set<string>();
  const take = (floor: number): StoryEvent => {
    const fits = order.filter((event) => !event.floors || (floor >= event.floors[0] && floor <= event.floors[1]));
    const event = fits.find((candidate) => !taken.has(candidate.id)) ?? fits[0];
    if (!event) throw new Error(`Act ${run.act} has no event for floor ${floor}`);
    taken.add(event.id);
    return event;
  };
  for (const id of before) {
    const earlier = storyNodeById(map, id);
    if (earlier?.kind === 'event') take(earlier.floor);
  }
  return take(node.floor);
}

// ------------------------------------------------------------ card filters

function actOf(run: StoryRun): StoryAct {
  const act = storyActByNumber(run.act);
  if (!act) throw new Error(`No story act ${run.act}`);
  return act;
}

function characterOf(run: StoryRun): StoryCharacter {
  const character = storyCharacterById(run.characterId);
  if (!character) throw new Error(`Unknown story character ${run.characterId}`);
  return character;
}

/**
 * Card ids an event filter allows for a heroine with this reward pool, in a
 * stable order (the pool's own order, or by id for the catalog). The content
 * check (storyContent.ts) uses it too, so it checks the rule events apply.
 */
export function storyFilterCards(filter: StoryCardFilter, rewardPool: readonly string[], db: CardDb): string[] {
  const source = filter.source === 'pool'
    ? [...new Set(rewardPool)]
    : collectiblePool(Object.values(db)).map((card) => card.id).sort();
  return source.filter((id) => {
    if (!isStoryDeckCard(db, id)) return false;
    const card = db[id];
    if (filter.rarity !== undefined && card.rarity !== filter.rarity) return false;
    if (filter.color !== undefined && !card.colors.includes(filter.color)) return false;
    if (filter.subtype !== undefined && !card.subtypes.includes(filter.subtype)) return false;
    return true;
  });
}

function filterCards(run: StoryRun, filter: StoryCardFilter, db: CardDb): string[] {
  return storyFilterCards(filter, storyRewardPool(run), db);
}

/** Pool cards a deck card could change into: same rarity, a different id. */
function transformTargets(run: StoryRun, cardId: string, db: CardDb): string[] {
  const rarity = db[cardId]?.rarity;
  return filterCards(run, { source: 'pool', rarity }, db).filter((id) => id !== cardId);
}

function effectSeed(node: StoryNode, salt: number, choiceIndex: number, effectIndex: number): number {
  return clampSeed(rungSeed(node.seed, salt + choiceIndex * 16 + effectIndex));
}

// ------------------------------------------------------------ choice needs

export interface EventChoiceInput {
  /** The card taken from an "of your choice" offer (one of `pickOptions`). */
  pickId?: string | null;
  /** The cards removed by a "remove ... of your choice" effect. */
  removeIds?: readonly string[];
}

export type EventChoiceNeeds =
  | {
      available: true;
      /** The offered cards when the choice adds one of the player's choice; else null. */
      pickOptions: string[] | null;
      /** The most cards the player may remove (0 when the choice removes none by choice). */
      removeUpTo: number;
      /** The fewest cards the player must remove. */
      removeAtLeast: number;
    }
  | { available: false; reason: string };

function choiceAt(event: StoryEvent, choiceIndex: number): StoryEventChoice | undefined {
  return Number.isInteger(choiceIndex) ? event.choices[choiceIndex] : undefined;
}

/**
 * What a choice needs from the player, or why it cannot be taken. Walks the
 * effects in order against the run's gold and deck size, so a cost is checked
 * against the gold the choice will actually have when it is paid.
 */
export function eventChoiceNeeds(
  run: StoryRun,
  node: StoryNode,
  event: StoryEvent,
  choiceIndex: number,
  db: CardDb,
): EventChoiceNeeds {
  const choice = choiceAt(event, choiceIndex);
  if (!choice) return { available: false, reason: 'That choice does not exist.' };
  const minDeck = actOf(run).economy.minDeckSize;
  const tooSmall = `Your deck can't go below ${minDeck} cards.`;
  let gold = run.gold;
  let deckSize = run.deck.length;
  let pickOptions: string[] | null = null;
  let removeUpTo = 0;
  let removeAtLeast = 0;
  for (const [effectIndex, effect] of choice.effects.entries()) {
    switch (effect.kind) {
      case 'gold':
        if (gold + effect.amount < 0) return { available: false, reason: `You need ${-effect.amount} gold.` };
        gold += effect.amount;
        break;
      case 'add-random':
        if (filterCards(run, effect.filter, db).length === 0) return { available: false, reason: 'There is no card to add.' };
        deckSize++;
        break;
      case 'add-choice': {
        const cards = filterCards(run, effect.filter, db);
        if (cards.length === 0) return { available: false, reason: 'There is no card to add.' };
        pickOptions = rngShuffle(createRngState(effectSeed(node, PICK_SALT, choiceIndex, effectIndex)), cards)
          .slice(0, effect.options);
        deckSize++;
        break;
      }
      case 'remove-random':
        if (deckSize - 1 < minDeck) return { available: false, reason: tooSmall };
        deckSize--;
        break;
      case 'remove-choice': {
        const room = Math.min(effect.upTo, deckSize - minDeck);
        if (room < effect.atLeast) return { available: false, reason: tooSmall };
        removeUpTo = room;
        removeAtLeast = effect.atLeast;
        deckSize -= effect.atLeast;
        break;
      }
      case 'transform-random':
        if (!run.deck.some((id) => transformTargets(run, id, db).length > 0)) {
          return { available: false, reason: 'There is no card to change.' };
        }
        break;
    }
  }
  return { available: true, pickOptions, removeUpTo, removeAtLeast };
}

// ------------------------------------------------------------ resolving

export interface EventOutcome {
  /** Net run gold change. */
  gold: number;
  added: string[];
  removed: string[];
  changed: { from: string; to: string }[];
}

function refuse(reason: string): { ok: false; reason: string } {
  return { ok: false, reason };
}

/** The run's current node when it is an event not yet resolved. */
function openEventNode(run: StoryRun | null): StoryNode | null {
  if (!run || run.nodeResolved || !run.nodeId) return null;
  const node = storyNodeById(runMap(run), run.nodeId);
  return node && node.kind === 'event' ? node : null;
}

/**
 * Leave an event whose every choice is unavailable (no gold to pay, and a deck
 * already at its minimum), so a run is never stuck there. Refused while any
 * choice can still be taken. Nothing changes but the node being resolved.
 */
export function moveOnFromStoryEvent(story: StoryState, db: CardDb): StoryResult {
  const run = story.activeRun;
  const node = openEventNode(run);
  if (!run || !node) return refuse('The run is not at an event.');
  const event = storyEventFor(run, node);
  if (event.choices.some((_, i) => eventChoiceNeeds(run, node, event, i, db).available)) {
    return refuse('A choice is still open.');
  }
  run.nodeResolved = true;
  return { ok: true };
}

/**
 * Resolve the current event node with one of its two choices, once. Random
 * adds, removals and changes are seeded from the node. Refused, changing
 * nothing, when the run is not at an unresolved event, the choice does not
 * exist or is unavailable, a required pick is missing or not offered, or the
 * removal list is the wrong size or names cards the deck does not hold.
 */
export function resolveStoryEvent(
  story: StoryState,
  db: CardDb,
  choiceIndex: number,
  input: EventChoiceInput,
): StoryResult<{ outcome: EventOutcome }> {
  const run = story.activeRun;
  const node = openEventNode(run);
  if (!run || !node) return refuse('The run is not at an event.');
  const event = storyEventFor(run, node);
  const choice = choiceAt(event, choiceIndex);
  if (!choice) return refuse('That choice does not exist.');
  const needs = eventChoiceNeeds(run, node, event, choiceIndex, db);
  if (!needs.available) return refuse(needs.reason);

  const pickId = input.pickId ?? null;
  const removeIds = input.removeIds ?? [];
  if (needs.pickOptions === null) {
    if (pickId !== null) return refuse('This choice offers no card to pick.');
  } else {
    if (pickId === null) return refuse('Choose one of the offered cards.');
    if (!needs.pickOptions.includes(pickId)) return refuse('That card is not offered.');
  }
  const removesByChoice = choice.effects.some((effect) => effect.kind === 'remove-choice');
  if (!removesByChoice && removeIds.length > 0) return refuse('This choice removes no card of your choice.');
  if (removesByChoice) {
    if (removeIds.length < needs.removeAtLeast) {
      return refuse(needs.removeAtLeast === 1 ? 'Choose a card to remove.' : `Choose ${needs.removeAtLeast} cards to remove.`);
    }
    if (removeIds.length > needs.removeUpTo) {
      return refuse(needs.removeUpTo === 1 ? 'Remove only one card.' : `Remove at most ${needs.removeUpTo} cards.`);
    }
  }

  // Apply to copies; commit only when every effect went through.
  let gold = run.gold;
  const deck = [...run.deck];
  const outcome: EventOutcome = { gold: 0, added: [], removed: [], changed: [] };
  for (const [effectIndex, effect] of choice.effects.entries()) {
    switch (effect.kind) {
      case 'gold':
        gold += effect.amount;
        outcome.gold += effect.amount;
        break;
      case 'add-random': {
        const cards = filterCards(run, effect.filter, db);
        const id = cards[rngInt(createRngState(effectSeed(node, ADD_SALT, choiceIndex, effectIndex)), cards.length)];
        deck.push(id);
        outcome.added.push(id);
        break;
      }
      case 'add-choice':
        deck.push(pickId!);
        outcome.added.push(pickId!);
        break;
      case 'remove-random': {
        const at = rngInt(createRngState(effectSeed(node, REMOVE_SALT, choiceIndex, effectIndex)), deck.length);
        outcome.removed.push(...deck.splice(at, 1));
        break;
      }
      case 'remove-choice':
        for (const id of removeIds) {
          const at = deck.indexOf(id);
          if (at < 0) return refuse('That card is not in the deck.');
          deck.splice(at, 1);
          outcome.removed.push(id);
        }
        break;
      case 'transform-random': {
        const rng = createRngState(effectSeed(node, TRANSFORM_SALT, choiceIndex, effectIndex));
        const eligible = deck.map((_, i) => i).filter((i) => transformTargets(run, deck[i], db).length > 0);
        const at = eligible[rngInt(rng, eligible.length)];
        const targets = transformTargets(run, deck[at], db);
        const to = targets[rngInt(rng, targets.length)];
        outcome.changed.push({ from: deck[at], to });
        deck[at] = to;
        break;
      }
    }
  }
  if (gold < 0) return refuse(`You need ${-outcome.gold} gold.`);
  if (deck.length < actOf(run).economy.minDeckSize && deck.length < run.deck.length) {
    return refuse(`Your deck can't go below ${actOf(run).economy.minDeckSize} cards.`);
  }

  run.gold = gold;
  run.deck = deck;
  run.nodeResolved = true;
  return { ok: true, outcome };
}

function cardName(db: CardDb, id: string): string {
  return db[id]?.name ?? id;
}

/** Plain player lines for what a resolved choice did. */
export function eventOutcomeLines(outcome: EventOutcome, db: CardDb): string[] {
  const lines: string[] = [];
  if (outcome.gold > 0) lines.push(`Gained ${outcome.gold} gold.`);
  if (outcome.gold < 0) lines.push(`Lost ${-outcome.gold} gold.`);
  for (const id of outcome.added) lines.push(`Added ${cardName(db, id)}.`);
  for (const id of outcome.removed) lines.push(`Removed ${cardName(db, id)}.`);
  for (const { from, to } of outcome.changed) lines.push(`Changed ${cardName(db, from)} into ${cardName(db, to)}.`);
  if (lines.length === 0) lines.push('Nothing changed.');
  return lines;
}

/** Whether a card can sit in this heroine's deck by colour: every colour it has is hers (colourless fits). */
function fitsHeroineColors(character: StoryCharacter, db: CardDb, id: string): boolean {
  return (db[id]?.colors ?? []).every((color) => character.colors.includes(color));
}

/**
 * Whether a choice's card reward can be in the heroine's colours: false when
 * some add effect has no in-colour card to give (a random black Beastkin for a
 * white-red heroine), true for a choice that adds no card.
 */
function rewardFitsHeroine(run: StoryRun, event: StoryEvent, choiceIndex: number, db: CardDb): boolean {
  const character = characterOf(run);
  return event.choices[choiceIndex].effects.every((effect) =>
    (effect.kind !== 'add-random' && effect.kind !== 'add-choice')
    || filterCards(run, effect.filter, db).some((id) => fitsHeroineColors(character, db, id)));
}

/**
 * The fixed choice rule headless runs and test walks use: the first available
 * choice whose card reward can be in the heroine's colours (when every
 * available choice's reward is off-colour, the first available choice), the
 * first offered card in her colours (else the first offered), and the fewest
 * removals the choice allows (taken from the front of the deck).
 * Deterministic for a given run.
 */
export function resolveStoryEventByRule(
  story: StoryState,
  db: CardDb,
): StoryResult<{ outcome: EventOutcome; choiceIndex: number }> {
  const run = story.activeRun;
  const node = openEventNode(run);
  if (!run || !node) return refuse('The run is not at an event.');
  const event = storyEventFor(run, node);
  const available = event.choices.map((_, i) => i).filter((i) => eventChoiceNeeds(run, node, event, i, db).available);
  const choiceIndex = available.find((i) => rewardFitsHeroine(run, event, i, db)) ?? available[0];
  if (choiceIndex !== undefined) {
    const needs = eventChoiceNeeds(run, node, event, choiceIndex, db);
    if (!needs.available) return refuse(needs.reason);
    const character = characterOf(run);
    const options = needs.pickOptions;
    const resolved = resolveStoryEvent(story, db, choiceIndex, {
      pickId: options ? (options.find((id) => fitsHeroineColors(character, db, id)) ?? options[0]) : null,
      removeIds: run.deck.slice(0, needs.removeAtLeast),
    });
    return resolved.ok ? { ok: true, outcome: resolved.outcome, choiceIndex } : resolved;
  }
  // Neither choice can be taken: move on, as the game's event screen offers (choiceIndex -1).
  const moved = moveOnFromStoryEvent(story, db);
  return moved.ok ? { ok: true, outcome: { gold: 0, added: [], removed: [], changed: [] }, choiceIndex: -1 } : moved;
}
