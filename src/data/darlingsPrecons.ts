import { FEATURES } from '../config/features';
import type { Color } from '../engine/types';

/** A ready-to-play singleton Darlings product: 79 spells, a command-zone legend, and a Warchest. */
export interface DarlingsPrecon {
  id: string;
  name: string;
  darlingId: string;
  colors: readonly Color[];
  cards: string[];
  landReserve: string[];
  /** Short owner-gated copy used on the Shop's deck plate. */
  blurb: string;
}

export const FREE_DARLINGS_PRECON_ID = 'darlings-zhou-yu';

function precon(deck: DarlingsPrecon): DarlingsPrecon {
  return { ...deck, cards: [...deck.cards], landReserve: [...deck.landReserve] };
}

/**
 * Every Darlings precon, including one whose set isn't out yet. These are
 * explicit, reviewed singleton lists rather than a curve-first catalog
 * derivation: the Darling is guaranteed in the command zone, so each list is
 * built around her table role.
 *
 * Each expansion has one deck. It may use only cards from its Darling's set and
 * the sets released before it (owner, 2026-12-29). The first five decks are
 * older than the rule and stay as they are, by the owner's choice.
 */
export const ALL_DARLINGS_PRECONS: readonly DarlingsPrecon[] = [
  precon({
    id: 'darlings-zhou-yu',
    name: 'Red Cliffs Refrain',
    darlingId: 'tk-wu-zhouyu',
    colors: ['U', 'R'],
    blurb: 'Cheap fire and clever tempo turns every early opening into reach.',
    cards: [
      // Wu pressure and payoffs
      'tk-wu-sunquan', 'tk-wu-sunjian', 'tk-wu-sunce', 'tk-wu-ganning', 'tk-wu-taishici',
      'tk-wu-luxun', 'tk-wu-lumeng', 'tk-wu-lianshi', 'tk-wu-huanggai', 'tk-wu-lingtong',
      'tk-wu-xusheng', 'tk-wu-sunshangxiang', 'tk-wu-daqiao', 'tk-wu-xiaoqiao', 'tk-wu-lusu',
      'tk-wu-chengpu', 'tk-wu-handang', 'tk-wu-zhuran', 'tk-wu-quancong', 'tk-wu-zhugeke',
      // Secondary bodies that keep the spell-heavy list from folding to pressure
      'gk-hermes', 'rg-mist-wraith', 'rg-charon-ferryman', 'rg-fate-reader', 'gm-lab-sparkmage',
      'yn-signal-kitsune', 'dt-lantern-tower-witch', 'dt-midnight-glass-runner', 'gm-victorine-lightning-heir',
      // One- and two-mana spells establish the burn and tempo floor
      'cf-bargain-for-time', 'cf-fae-spark', 'cf-fogbell-chime', 'cf-glimmerdust-trick', 'in-comet-blast',
      'in-fire-attack', 'in-undertow', 'rg-berserkers-fury', 'so-ember-squall', 'so-warcry',
      'cf-bargain-unwound', 'cf-clouded-memory', 'cf-ember-of-brigid', 'cf-silver-apple-shot', 'dt-dream-prick',
      'dt-lullaby-refrain', 'dt-page-torn-free', 'dt-sea-glass-knife', 'gm-red-curtain-cut', 'gm-thunderclap',
      'in-char', 'in-empty-fort-stratagem', 'in-tidal-slip', 'so-flame-lash', 'yn-backdoor-recall',
      'yn-hotwire-retort', 'yn-street-rush',
      // Reach, cards, and clean answers at the top of the curve
      'ac-queen-regents-command', 'ac-secret-of-avalon', 'cf-glamour-of-the-hill', 'dt-briar-rose-lullaby',
      'dt-clock-strikes-twelve', 'dt-lagoon-current', 'dt-mirror-hall-illusion', 'dt-palace-market-chase',
      'in-read-the-ruse', 'rg-read-the-runes', 'so-divination', 'yn-burn-the-billboard', 'yn-null-route',
      'yn-signal-bridge', 'dt-lost-in-library', 'dt-tower-braid-escape', 'dt-undersea-bargain',
      'in-dream-fracture', 'in-sudden-insight', 'so-strategic-planning', 'so-lava-axe',
      // dt-glass-slipper-at-midnight left 2026-08-29: it went {U}{B} legendary
      // (owner colour ruling) and black is off-colour for this U/R list.
      // sd-warcry-at-noon is the in-colour functional twin (team +1/+0 with a
      // keyword grant at the same mana value).
      'sd-warcry-at-noon', 'yn-foresee-the-fall',
    ],
    landReserve: [
      'ld-red-cliffs-anchorage', 'dt-ash-ballroom',
      'land-island', 'land-island', 'land-island', 'land-island',
      'land-mountain', 'land-mountain', 'land-mountain', 'land-mountain',
    ],
  }),
  precon({
    id: 'darlings-hel',
    name: 'Queen Below',
    darlingId: 'rg-hel',
    colors: ['U', 'B'],
    blurb: 'Grind the graveyard, raise the biggest threat, and make every loss useful.',
    cards: [
      // Mill engines, Draugr bodies, and real reanimation targets
      'rg-corpse-taker', 'rg-draugr-raider', 'rg-charon-ferryman', 'rg-fate-reader', 'rg-mist-wraith',
      'rg-hungry-shade', 'rg-memory-thief', 'rg-mist-seer', 'rg-norn-seeress', 'rg-runecarver',
      'rg-barrow-wight', 'rg-bog-lurker', 'rg-deaths-herald', 'rg-hels-handmaiden', 'rg-plaguebearer-draugr',
      'rg-tidecaller-vanir', 'rg-well-keeper', 'rg-norns', 'rg-thanatos', 'gk-hades',
      'gk-thanatos', 'dt-abyssal-songstress', 'dt-poison-mirror-regent', 'dt-seven-shadow-miners', 'dt-foam-silk-siren',
      'dt-frog-prince-bargain', 'dt-ice-palace-architect', 'dt-tower-window-seer', 'gm-batcloak-cutthroat', 'gm-black-veil-matron',
      'gm-blood-opera-soloist', 'gm-porcelain-governess', 'gm-ravenloft-heiress', 'gm-stitched-hound', 'gm-widow-of-the-west-wing',
      'yn-ghost-net-archon', 'yn-oni-underboss-of-rain', 'yn-oni-of-the-last-exit',
      // Cheap stocking, recursion, and interaction
      'cf-barrow-whisper', 'cf-bargain-for-time', 'cf-fogbell-chime', 'in-grave-chill',
      'in-undertow', 'rg-rune-of-hunger', 'so-raise-dead', 'yn-circuit-foretelling', 'ac-bitter-court-rumor',
      'cf-bargain-unwound', 'cf-clouded-memory', 'dt-dream-prick', 'dt-lullaby-refrain', 'dt-page-torn-free',
      'dt-sea-glass-knife', 'gm-blood-candle', 'gm-fogged-window', 'in-empty-fort-stratagem', 'in-tidal-slip',
      'rg-read-the-runes', 'so-creeping-malaise', 'so-dirge-of-loss', 'so-night-extortion', 'yn-dead-channel-ransom',
      'yn-backdoor-recall', 'yn-parasite-mask',
      // The midgame makes the graveyard a second hand
      'ac-courtly-betrayal', 'cf-gold-ring-bargain', 'cf-glamour-of-the-hill', 'dt-briar-rose-lullaby',
      'dt-ink-black-carriage', 'dt-lagoon-current', 'dt-mirror-apple-curse', 'dt-mirror-hall-illusion',
      'dt-singing-shell', 'gm-candlelit-seance', 'gm-midnight-autopsy', 'in-doom-bolt',
      'in-read-the-ruse', 'in-reapers-due', 'yn-alleyway-sever',
    ],
    landReserve: [
      'ld-moonlit-marsh', 'cf-moonlit-barrow', 'gm-stormtower-roof', 'dt-tide-cavern', 'yn-midnight-data-market',
      'land-island', 'land-island', 'land-island', 'land-swamp', 'land-swamp',
    ],
  }),
  precon({
    id: 'darlings-aine',
    name: 'Sunwell Ledger',
    darlingId: 'cf-aine-sunlit-bargain',
    colors: ['G', 'W'],
    blurb: 'Small favors become a full board, a deep life total, and patient value.',
    cards: [
      // Lifegain creatures and board-building value
      'cf-thorn-sprite', 'cf-blackthorn-duelist', 'cf-cold-moon-archer', 'cf-hazelwand-mystic', 'cf-heatherblade-scout',
      'cf-moorland-guide', 'cf-mushroom-ring-guard', 'cf-sidhe-page', 'cf-torclight-envoy', 'cf-veil-touched-hart',
      'cf-fae-court-tokenmaker', 'cf-hounds-of-annwn', 'cf-sidhe-silver-lancer', 'cf-thornmaze-patrol', 'cf-willow-wisp-guide',
      'cf-green-knoll-champion', 'cf-moundlight-midwife', 'ac-novice-squire', 'ac-ashwood-ranger', 'ac-borderland-huntress',
      'ac-camelot-banneret', 'ac-chapel-mender', 'ac-chapel-questant', 'ac-court-archer', 'ac-keep-watchwoman',
      'ac-pennant-carrier', 'ac-white-horse', 'ac-galahad-silver-oath', 'ac-grail-hermit', 'ac-questing-beast-maiden',
      'ac-root-chapel-warden', 'dt-briar-sentinel', 'ac-percival-clear-heart', 'dt-forest-grandmother', 'dt-princess-of-thorns',
      'dt-rose-petal-knight', 'dt-thorn-castle-warden', 'dt-wind-painted-scout', 'dt-forest-colors-diplomat', 'dt-bayou-star-proprietor',
      'dt-beast-manor-belle',
      // Cheap protection and steady life/value engines
      'cf-apple-of-emain', 'cf-dawn-torc', 'cf-ash-and-mistletoe', 'cf-cauldron-of-dagda', 'cf-fade-beyond-veil',
      'cf-hill-feast', 'cf-silver-thread', 'cf-thorn-crown-geas', 'ac-squire-to-champion', 'ac-steel-prayer',
      'dt-once-more-with-magic', 'dt-plaid-arrow', 'dt-ragged-ballgown', 'dt-rose-petal-shield',
      // Answers and durable payoffs round out a non-greedy curve
      'ac-candlelit-vigil', 'ac-knights-breakfast', 'ac-quest-for-the-grail', 'ac-round-table-vow', 'ac-shieldwall-call',
      'cf-briar-veil-banishing', 'cf-ogham-fate-stones', 'dt-apple-basket', 'dt-bayou-lantern', 'dt-candle-in-window',
      // 2.2: flyers, lifegain and finishers, in for fourteen tricks, trinkets and small bodies. All are Celtic Fae or
      // earlier. Win rate over the 32 Gauntlet rivals, Medium / Hard / Master: 13 / 31 / 38 to 23 / 50 / 57
      'rg-valkyrie-scout', 'gk-nike', 'rg-dawn-valkyrie', 'gk-eos', 'bk-foxfire-priestess',
      'rg-valkyrie-vanguard', 'rg-idun', 'gk-artemis', 'rg-jotun-earthshaker', 'rg-great-stag',
      'ar-siege-juggernaut', 'en-wings-of-dawn', 'so-stampede-season', 'gk-hestia',
    ],
    landReserve: [
      'ld-peach-garden-orchard', 'cf-sunwell-grove', 'ac-holy-well', 'dt-dreaming-castle', 'yn-rooftop-shrine-garden',
      'land-forest', 'land-forest', 'land-forest', 'land-plains', 'land-plains',
    ],
  }),
  precon({
    id: 'darlings-elizabeth',
    name: 'Mirror-Blood Rush',
    darlingId: 'gm-elizabeth-blood-mirror',
    colors: ['B', 'R'],
    blurb: 'Dreaded attackers demand bad blocks while blood magic keeps the pressure moving.',
    cards: [
      // Gothic Monsters supply the Dreaded core and the supporting blood economy
      'gm-bat-swarm', 'gm-black-cat-familiar', 'gm-blood-drop-initiate', 'gm-crow-on-gate', 'gm-haunted-doll',
      'gm-manor-thrall', 'gm-wolfbitten-hunter', 'gm-batcloak-cutthroat', 'gm-catacomb-ratcatcher', 'gm-madame-macabre',
      'gm-ravenloft-heiress', 'gm-stitched-hound', 'gm-black-veil-matron', 'gm-blood-opera-soloist', 'gm-moonlit-werewolf',
      'gm-stormglass-golem', 'gm-widow-of-the-west-wing', 'gm-carmilla-crimson-host', 'yn-tunnel-fire-dancer', 'dt-wolf-at-the-door',
      'yn-oni-bounty-agent', 'yn-oni-underboss-of-rain', 'yn-oni-of-the-last-exit', 'rg-berserker-initiate', 'rg-ember-valkyrie',
      'rg-raiding-shieldmaiden', 'rg-warband-leader', 'rg-berserker-chieftain', 'rg-berserker-duelist', 'rg-flame-jotun',
      'rg-flamecaller-jotun', 'dt-ash-maiden', 'dt-red-cloak-runner', 'dt-dragon-gem-guardian', 'dt-sandstorm-carpet-rider',
      'yn-redline-kitsune', 'yn-street-oni-scrapper', 'yn-neon-oni-brawler', 'yn-redline-oni-queen', 'yn-redline-queenpin',
      // Removal, burn, and the few pieces of reach that let Dreaded close
      'gm-blood-candle', 'gm-cellar-door', 'gm-kicked-door', 'gm-red-curtain-cut', 'gm-silvered-rapier',
      'gm-tattered-invitation', 'gm-thunderclap', 'gm-candelabra-of-souls', 'gm-candlelit-seance', 'gm-funeral-bell',
      'gm-howling-gallery', 'gm-midnight-bite', 'gm-red-moon-rampage', 'gm-black-lace-pact', 'gm-cathedral-of-bats',
      'gm-dracula-ball-invite', 'gm-midnight-autopsy', 'gm-velvet-coffin', 'gm-graveyard-waltz', 'gm-nocturne-manor',
      'gm-stormtower-resurrection', 'in-comet-blast', 'in-fire-attack', 'in-char', 'in-ram-the-gates',
      'in-doom-bolt', 'in-reapers-due', 'so-ember-squall', 'so-flame-lash', 'so-warcry',
      'so-lava-axe', 'cf-fae-spark', 'cf-ember-of-brigid', 'dt-ash-sweep', 'dt-clock-strikes-twelve',
      'dt-palace-market-chase', 'yn-hotwire-retort', 'yn-street-rush', 'yn-burn-the-billboard',
    ],
    landReserve: [
      'ld-burning-luoyang', 'yn-burning-toll-bridge',
      'land-swamp', 'land-swamp', 'land-swamp', 'land-swamp',
      'land-mountain', 'land-mountain', 'land-mountain', 'land-mountain',
    ],
  }),
  precon({
    id: 'darlings-warrior-ballad',
    name: 'Sable Warballad',
    darlingId: 'dt-warrior-ballad-captain',
    colors: ['R', 'W'],
    blurb: "Warriors curve into their lords' anthems and attack as one warband.",
    cards: [
      // The broad Warrior roster gives the Captain a real tribal deck to lead
      'tk-other-huaxiong', 'tk-other-lulingqi', 'tk-other-warband-captain', 'tk-other-lubu', 'tk-other-zhurong',
      'tk-shu-guansuo', 'tk-shu-guanping', 'tk-shu-wangping', 'tk-shu-xingcai', 'tk-shu-machao',
      'tk-shu-zhaoyun', 'tk-shu-guanyu', 'tk-wei-yuejin', 'tk-wei-xiahoudun', 'tk-wei-xiahouyuan',
      'tk-wei-xuhuang', 'tk-wei-caoren', 'tk-wei-xuchu', 'tk-wei-pangde', 'tk-wu-handang',
      'tk-wu-lingtong', 'tk-wu-chengpu', 'tk-wu-ganning', 'tk-wu-huanggai', 'tk-wu-sunjian',
      'tk-wu-sunshangxiang', 'tk-wu-taishici', 'tk-wu-zhuran', 'tk-jin-guanqiujian', 'tk-jin-wenyang',
      'ac-novice-squire', 'ac-camelot-banneret', 'ac-errant-duelist', 'ac-pennant-carrier', 'ac-torchbearer-knight',
      'ac-tournament-favorite', 'ac-galahad-silver-oath', 'ac-gawain-noonblade', 'ac-lancelot-moonlit-shame', 'gk-hoplite',
      'rg-einherjar-shieldbearer', 'rg-einherjar-champion', 'rg-honored-footman', 'rg-shu-deathless-guard', 'rg-shieldwall-maiden',
      'rg-valkyrie-scout', 'rg-dawn-valkyrie', 'rg-ember-valkyrie', 'rg-raiding-shieldmaiden', 'rg-berserker-initiate',
      'rg-berserker-chieftain', 'rg-berserker-duelist', 'rg-warband-leader', 'rg-brunhild', 'rg-zhaoyun',
      // Tribal combat tricks and on-identity answers, not a pile of cheapest bodies
      'ac-steel-prayer',
      'ac-tilting-lance', 'dt-once-more-with-magic', 'dt-rose-petal-shield', 'gm-hunters-writ', 'gm-kicked-door',
      // yn-paper-ward-signal replaced in-ram-the-gates 2026-08-28: destroy
      // target ARTIFACT over zero own artifacts was dead in the precon mirror;
      // the Signal keeps the artifact answer and stays live off our enchantments.
      'gm-red-curtain-cut', 'gm-thunderclap', 'in-char', 'in-cleanse-the-shrine', 'yn-paper-ward-signal',
      'in-stand-as-one', 'so-flame-lash', 'so-muster-militia', 'ac-lion-standard', 'ac-quest-for-the-grail',
      'ac-rallying-horn', 'ac-round-table-vow', 'ac-shieldwall-call', 'ac-training-yard', 'cf-briar-veil-banishing',
      'dt-ash-sweep', 'dt-training-yard-dawn', 'gk-ares',
    ],
    landReserve: [
      'ld-beacon-ridge', 'dt-reflection-pond',
      'land-plains', 'land-plains', 'land-plains', 'land-plains',
      'land-mountain', 'land-mountain', 'land-mountain', 'land-mountain',
    ],
  }),
  precon({
    id: 'darlings-gawain',
    name: 'Knights at Noon',
    darlingId: 'ac-gawain-noonblade',
    colors: ['W', 'R'],
    blurb: 'First Blade fighters and burn. While a Quest is active, each Gawain attack deals 2 extra damage.',
    cards: [
      // Creatures, cheapest first
      'bk-bunny-vanguard', 'tk-wu-handang', 'ac-keep-watchwoman', 'ac-novice-squire', 'ar-terracotta-soldier',
      'bk-harpy-skirmisher', 'cf-laughing-pooka', 'cf-redcap-skirmisher', 'cf-torclight-envoy', 'gk-hoplite',
      'gk-nike', 'rg-valkyrie-scout', 'tk-jin-guanqiujian', 'tk-other-huaxiong', 'tk-other-lulingqi',
      'tk-shu-guansuo', 'tk-wei-yuejin', 'tk-wu-lingtong', 'tk-wu-sunce', 'ac-chapel-mender',
      'ac-chapel-questant', 'ac-errant-duelist', 'ac-pennant-carrier', 'ac-riverford-guard', 'ac-torchbearer-knight',
      'ac-tournament-favorite', 'ac-white-horse', 'bk-boarkin-rioter', 'cf-sidhe-silver-lancer', 'gk-eos',
      'rg-dawn-valkyrie', 'rg-flame-jotun', 'tk-shu-guanyu', 'tk-wei-xiahoudun', 'tk-wei-xiahouyuan',
      'tk-wei-xuhuang', 'tk-wu-chengpu', 'ac-camelot-banneret', 'ac-galahad-silver-oath', 'ac-paired-blade-errant',
      'bk-dragonmaid', 'cf-fomorian-raider', 'gk-zeus', 'rg-berserker-duelist', 'rg-brunhild',
      'rg-flamecaller-jotun', 'rg-valkyrie-vanguard', 'tk-other-zhurong', 'tk-wei-xuchu', 'tk-wu-zhuran',
      'ac-lancelot-moonlit-shame', 'rg-berserker-chieftain', 'rg-chooser-of-the-slain', 'rg-xuchu', 'tk-other-yuanshao',
      'tk-wei-pangde', 'ar-bronze-colossus',
      // Spells, artifacts and enchantments
      'ac-lance-of-dawn', 'ac-rallying-horn', 'ac-steel-prayer', 'ac-tilting-lance', 'in-comet-blast',
      'in-fire-attack', 'rg-berserkers-fury', 'so-ember-squall', 'ac-lion-standard', 'ac-moonlit-joust',
      'ac-shieldwall-call', 'cf-silver-apple-shot', 'in-char', 'ac-campfire-tale', 'ac-excalibur-from-lake',
      'ac-grail-procession', 'ac-quest-for-the-grail', 'ac-questing-map', 'ac-round-table-vow', 'ac-second-muster',
      'cf-briar-veil-banishing', 'rg-ragnarok',
    ],
    landReserve: [
      'ld-beacon-ridge',
      'land-plains', 'land-plains', 'land-plains', 'land-plains', 'land-plains',
      'land-mountain', 'land-mountain', 'land-mountain', 'land-mountain',
    ],
  }),
  precon({
    id: 'darlings-queenpin',
    name: 'The Redline Crew',
    darlingId: 'yn-redline-queenpin',
    colors: ['R'],
    blurb: 'Fast attackers and burn spells win early. Redline Queenpin deals the last 4 damage.',
    cards: [
      // Creatures, cheapest first
      'tk-wu-handang', 'bk-harpy-skirmisher', 'bk-wolfkin-raider', 'dt-pumpkin-attendant', 'dt-red-cloak-runner',
      'gm-wolfbitten-hunter', 'rg-muspel-emberkin', 'tk-other-huaxiong', 'tk-other-lulingqi', 'tk-wei-yuejin',
      'tk-wu-sunce', 'yn-redline-kitsune', 'yn-street-oni-scrapper', 'ac-errant-duelist', 'ac-torchbearer-knight',
      'ac-tournament-favorite', 'bk-boarkin-rioter', 'dt-ash-maiden', 'dt-wolf-at-the-door', 'dt-woodcutters-daughter',
      'rg-berserker-initiate', 'rg-ember-valkyrie', 'rg-flame-jotun', 'rg-raiding-shieldmaiden', 'tk-wei-xiahoudun',
      'tk-wei-xiahouyuan', 'tk-wu-chengpu', 'tk-wu-ganning', 'tk-wu-huanggai', 'tk-wu-sunjian',
      'yn-magenta-kitsune-runner', 'yn-neon-oni-brawler', 'yn-rain-soaked-ronin', 'yn-tunnel-fire-dancer', 'bk-dragonmaid',
      'cf-redcap-blood-host', 'dt-balcony-leap-runner', 'dt-dragon-gem-guardian', 'dt-sandstorm-carpet-rider', 'rg-warband-leader',
      'tk-other-lubu', 'tk-wu-zhuran', 'yn-chrome-tailed-raider', 'yn-motorbike-ronin', 'yn-oni-neon-marshal',
      'yn-rainflash-duelist', 'yn-signal-smuggler', 'rg-berserker-chieftain', 'yn-kitsune-neon-tyrant', 'yn-redline-oni-queen',
      'ar-bronze-colossus', 'yn-glitchhorn-enforcer',
      // Spells, artifacts and enchantments
      'ac-tilting-lance', 'dt-ragged-ballgown', 'gm-red-curtain-cut', 'in-comet-blast', 'in-fire-attack',
      'rg-berserkers-fury', 'so-ember-squall', 'yn-ember-mask', 'yn-riot-lantern', 'cf-silver-apple-shot',
      'dt-ash-sweep', 'dt-carpet-escape', 'dt-palace-market-chase', 'gm-kicked-door', 'gm-thunderclap',
      'in-char', 'so-flame-lash', 'yn-burning-mask-of-the-void', 'yn-hotwire-retort', 'yn-sirens-and-sparks',
      'yn-street-rush', 'dt-lamp-lit-balcony', 'yn-burn-the-billboard', 'yn-ember-link-chain', 'rg-ragnarok',
      'so-lava-axe', 'dt-storybook-of-ashes',
    ],
    landReserve: [
      'land-mountain', 'land-mountain', 'land-mountain', 'land-mountain', 'land-mountain',
      'land-mountain', 'land-mountain', 'land-mountain', 'land-mountain', 'land-mountain',
    ],
  }),
  precon({
    id: 'darlings-osiris',
    name: 'The Tomb of Osiris',
    darlingId: 'sd-osiris-green-after-burial',
    colors: ['B', 'G'],
    blurb: 'Nine Lives and Preserve bring your creatures back from the graveyard, Osiris included.',
    cards: [
      // Creatures, cheapest first
      'bk-nekomata-scout', 'cf-thorn-sprite', 'tk-other-dongbai', 'ac-court-archer', 'ar-terracotta-soldier',
      'bk-batkin-duskwing', 'bk-boarkin-rootbreaker', 'cf-heatherblade-scout', 'gm-grave-gardener', 'gm-manor-thrall',
      'rg-dire-pup', 'sd-debt-beetle-swarm', 'sd-paw-toll-taker', 'sd-priestess-of-the-emptied-jar', 'sd-tomb-toll-taker',
      'sd-twice-buried-lancer', 'tk-wei-wangyi', 'yn-mosswire-kitsune', 'ac-ashwood-ranger', 'cf-blackthorn-duelist',
      'cf-bog-banshee', 'dt-glass-coffin-sleeper', 'dt-paper-ballerina', 'rg-bog-lurker', 'rg-wolf-pack-runner',
      'sd-claw-handed-embalmer', 'sd-granary-sentinel', 'sd-harvest-cobra', 'sd-heart-jar-sentinel', 'sd-hollow-jar-attendant',
      'sd-lion-flood-surveyor', 'sd-resin-handed-embalmer', 'sd-silt-crown-guardian', 'sd-the-copy-kept-in-linen', 'sd-tomb-toll-veteran',
      'sd-whisker-field-reaper', 'tk-wei-dianwei', 'cf-green-knoll-champion', 'dt-sugar-cottage-witch', 'gk-persephone',
      'gm-black-veil-matron', 'rg-deaths-herald', 'sd-canopic-grave-warden', 'sd-flood-line-survivor', 'sd-floodgate-warden',
      'sd-heart-jar-attendant', 'sd-keeper-of-the-long-debt', 'sd-keeper-of-the-sealed-jar', 'sd-pride-root-warden', 'dt-seven-shadow-miners',
      'dt-thorn-fairy-uninvited', 'rg-dianwei', 'sd-gatekeeper-judge', 'sd-khenut-who-pays-before-the-asking', 'sd-silt-field-champion',
      'sd-the-heavier-offering', 'gk-hades', 'rg-draugr-jarl', 'sd-flood-fed-colossus', 'sd-renenutet-who-measures-the-flood',
      'yn-rain-circuit-sovereign', 'yn-underpass-reclaimer', 'rg-thanatos',
      // Spells, artifacts and enchantments
      'dt-apple-basket', 'sd-second-wrapping', 'sd-wrapped-against-the-season', 'so-raise-dead', 'ac-fallen-banner',
      'cf-hill-feast', 'dt-apple-half-exchange', 'gm-midnight-bite', 'gm-retold-by-candlelight', 'sd-cut-the-wrappings',
      'sd-silence-after-the-verdict', 'dt-poisoned-comb', 'in-doom-bolt', 'sd-one-clean-cut', 'in-reapers-due',
      'sd-verdict-under-resin',
    ],
    landReserve: [
      'sd-land-silt-tomb-terrace', 'ld-asphodel-meadow',
      'land-swamp', 'land-swamp', 'land-swamp', 'land-swamp',
      'land-forest', 'land-forest', 'land-forest', 'land-forest',
    ],
  }),
  precon({
    id: 'darlings-voidflare',
    name: "The Empress's Fleet",
    darlingId: 'sb-voidflare-empress',
    colors: ['B', 'R'],
    blurb: 'Mark your creatures to make them bigger. With the Empress, each Mark costs your opponent 1 life.',
    cards: [
      // Creatures, cheapest first
      'tk-other-dongbai', 'tk-wu-handang', 'bk-batkin-duskwing', 'cf-redcap-skirmisher', 'gm-manor-thrall',
      'gm-wolfbitten-hunter', 'sb-flarewing-raider', 'sb-stargrave-leech', 'sd-paw-toll-taker', 'sd-twice-buried-lancer',
      'tk-other-lulingqi', 'tk-wu-sunce', 'dt-gingerbread-crumb-girl', 'dt-glass-coffin-sleeper', 'dt-paper-ballerina',
      'dt-woodcutters-daughter', 'sb-burning-hull-runner', 'sb-chrome-meteorist', 'sb-eclipse-broodhunter', 'sb-ion-storm-brawler',
      'sb-lance-of-two-suns', 'sb-night-orbit-duelist', 'sb-redshift-corsair', 'sb-severance-priestess', 'sb-starfire-lancer',
      'sb-void-blood-scavenger', 'sd-djetra-who-counts-the-ninth-step', 'sd-prideclaw-skirmisher', 'sd-sand-pawed-skirmisher', 'sd-tomb-toll-veteran',
      'sb-chrome-sunbreaker', 'sb-comet-kick-marauder', 'sb-eclipse-blood-artist', 'sb-eclipse-garden-devourer', 'sb-flare-orbit-captain',
      'sb-hellion-of-the-redshift', 'sb-solar-riot-engineer', 'sb-violet-thrust-engineer', 'sb-violet-thruster-ace', 'sb-void-choir-reclaimer',
      'sd-heart-jar-attendant', 'sd-lion-sand-vanguard', 'sd-nebet-nine-times-risen', 'sb-appetite-of-the-void', 'sb-cinder-nebula-raider',
      'sb-gullet-of-the-hive', 'sb-orbit-breaker', 'sb-solar-thruster-herald', 'sb-violet-eclipse-weaver', 'sb-violet-maw',
      'sb-eclipse-red-queen',
      // Spells, artifacts and enchantments
      'dt-silver-fishbone', 'rg-berserkers-fury', 'sb-blue-echo-array', 'sb-ember-lane', 'sb-null-orbit-array',
      'sb-redline-salvage', 'sb-sky-map', 'sd-the-debt-is-called', 'gm-midnight-bite', 'sb-corpse-lantern',
      'sb-darkside-landing', 'sb-echo-burst', 'sb-flareburst', 'sb-marrow-eviction', 'sb-overcharge-the-hull',
      'sb-red-solar-lash', 'sb-solar-arc', 'sb-starfall-barrage', 'sb-void-lament', 'sb-warhead-glint',
      'sb-black-starving-orbit', 'sb-night-market-bargain', 'sb-propagation-engine', 'sb-redline-supernova', 'sb-interstellar-crossing',
      'sb-halo-motherboard', 'sb-starborne-relay', 'sb-violet-wake-beacon',
    ],
    landReserve: [
      'sb-ember-void-rail', 'ld-burning-luoyang',
      'land-swamp', 'land-swamp', 'land-swamp', 'land-swamp',
      'land-mountain', 'land-mountain', 'land-mountain', 'land-mountain',
    ],
  }),
  precon({
    id: 'darlings-mother-hydra',
    name: 'Beneath Dunmarrow',
    darlingId: 'dd-mother-hydra',
    colors: ['B'],
    blurb: 'Sacrifice creatures to play Horrors early. Mother Hydra and another Horror take 2 life a turn.',
    cards: [
      // Creatures, cheapest first
      'dd-wharf-rat', 'tk-other-dongbai', 'dd-deep-one-acolyte', 'dd-deep-one-cultist', 'dd-drowned-child',
      'dd-horror-in-the-crib', 'dd-low-street-mourner', 'dd-low-street-witch', 'dt-eel-twin-of-the-sea-witch', 'gm-black-cat-familiar',
      'gm-manor-thrall', 'sb-stargrave-leech', 'sd-debt-beetle-swarm', 'sd-paw-toll-taker', 'sd-twice-buried-lancer',
      'tk-wei-wangyi', 'cf-bog-banshee', 'cf-raven-torc-envoy', 'dd-cellar-witch', 'dd-drowned-fisherman',
      'dd-drowned-nurse', 'dd-drowned-sailor', 'dt-ink-contract-clerk', 'gm-batcloak-cutthroat', 'gm-madame-macabre',
      'gm-ravenloft-heiress', 'sb-night-orbit-duelist', 'sd-tomb-toll-veteran', 'dd-agathe-vane', 'dd-deep-one-bride',
      'dd-deep-one-warrior', 'dd-deep-spawn-tender', 'dd-drowned-sexton-lesser', 'dd-horror-in-the-well', 'dd-jar-witch',
      'dd-marsh-widow', 'dd-salt-marsh-ghoul', 'gm-black-veil-matron', 'gm-widow-of-the-west-wing', 'rg-deaths-herald',
      'sb-eclipse-garden-devourer', 'dd-deep-one-hierophant', 'dd-drowned-bride', 'dd-drowned-horror', 'dd-tithe-collector',
      'dd-wharf-rat-queen', 'dt-thorn-fairy-uninvited', 'sb-gullet-of-the-hive', 'dd-deep-one-midwife', 'dd-horror-lord',
      'dd-what-the-nets-remember', 'dd-the-brood-below',
      // Spells, artifacts and enchantments
      'cf-dawn-torc', 'cf-raven-stone', 'dd-cellar-jar', 'dd-salt-in-the-eyes', 'dd-tithe-of-the-wharf',
      'dt-silver-fishbone', 'sd-pay-before-the-asking', 'sd-the-debt-is-called', 'dd-black-tide-rising', 'dd-low-tide-grave',
      'dd-salt-in-the-wound', 'dd-what-was-promised', 'dt-apple-half-exchange', 'gm-midnight-bite', 'sb-corpse-lantern',
      'so-night-extortion', 'dd-cold-bargain', 'dd-jar-of-eyes', 'dd-reckoning-below', 'dd-salt-marsh-bargain',
      'dd-the-deep-collects', 'dd-the-price', 'dd-tithe-to-the-deep', 'dd-what-the-jars-hold', 'dd-what-the-sea-wants',
      'gm-moor-path', 'dd-black-water',
    ],
    landReserve: [
      'land-swamp', 'land-swamp', 'land-swamp', 'land-swamp', 'land-swamp',
      'land-swamp', 'land-swamp', 'land-swamp', 'land-swamp', 'land-swamp',
    ],
  }),
  precon({
    id: 'darlings-oru',
    name: "The Tyrant's Herd",
    darlingId: 'fd-oru-tyrant-queen',
    colors: ['R', 'G'],
    blurb: 'Dinokin that grow or hit back when damaged. Oru gives your other Dinokin +1/+1.',
    cards: [
      // Creatures, cheapest first
      'bk-nekomata-scout', 'cf-thorn-sprite', 'tk-wu-handang', 'bk-boarkin-rootbreaker', 'cf-redcap-skirmisher',
      'dt-bayou-lamplighter', 'dt-red-cloak-runner', 'fd-cinder-crest', 'fd-fern-crest-raptor', 'fd-fire-brand-initiate',
      'fd-great-horn-herder', 'fd-kindler', 'fd-wild-raptors', 'fdc-fire-runner-fb', 'rg-verdant-seidr',
      'tk-wu-sunce', 'yn-mosswire-kitsune', 'fd-coal-thrower', 'fd-drum-beater', 'fd-fern-and-fire',
      'fd-fern-back-grazer', 'fd-fern-nest-raider', 'fd-herd-caller-hornback', 'fd-horn-bearer', 'fd-kesh-raptor-rider',
      'fd-nest-warden', 'fd-pack-caller', 'fd-pack-runner', 'fd-rage-horn', 'fd-ridge-raptor',
      'fd-scorch-tail', 'fd-tall-grass-tracker', 'fd-thorn-hide-armourback', 'fdc-twin-claw-raptor', 'fd-ashka-fire-walker',
      'fd-blood-horn-brute', 'fd-fern-shadow-stalker', 'fd-grazing-hornback', 'fd-hot-blooded', 'fd-magma-back',
      'fd-moss-hide-hornback', 'fd-old-bull', 'fd-plated-grazer', 'fd-rage-kin-brawler', 'fd-raptor-pack',
      'fd-tracker-long-grass', 'fd-war-painted', 'fdc-spear-sister-fb', 'fd-ember-crest-tyrant', 'fd-horn-crest-charger',
      'fd-horned-herd', 'fd-spear-thrower', 'fd-stubborn-armourback', 'fd-tusk-rage', 'fd-vessa-great-horn',
      'fd-fern-crown-tyrant', 'fd-long-tail-grazer', 'fd-tusk-and-claw', 'fd-walking-mountain',
      // Spells, artifacts and enchantments
      'fd-ember-flick', 'fd-ember-pot', 'fd-ember-tongue', 'fdc-thick-hide-source', 'gm-red-curtain-cut',
      'in-fire-attack', 'rg-berserkers-fury', 'fd-blaze-horn-charge', 'fd-challenge-the-beast', 'fd-egg-of-first-dawn',
      'fd-fire-pit', 'fd-ring-of-embers', 'fd-spear-and-fang', 'fdc-carved-tusk-hauntlink', 'fdc-trial-of-first-scars',
      'fd-duel-on-the-ridge', 'fd-egg-clutch', 'fd-grip-of-the-old-beast', 'fd-hurled-firebrand', 'fd-obsidian-knife',
    ],
    landReserve: [
      'ld-wolfpack-highlands', 'gm-moonmoor-estate',
      'land-forest', 'land-forest', 'land-forest', 'land-forest',
      'land-mountain', 'land-mountain', 'land-mountain', 'land-mountain',
    ],
  }),
  precon({
    id: 'darlings-lady-bian',
    name: 'Mourners of Wei',
    darlingId: 'cs2-lady-bian',
    colors: ['W', 'B'],
    blurb: 'Each time one of your other creatures dies, Lady Bian takes 1 life from your opponent.',
    cards: [
      // Creatures, cheapest first
      'cs2-antiope', 'cs2-athena-temple-guard', 'cs2-jin-assassin-initiate', 'cs2-mortar-keeper', 'cs2-night-market-cat',
      'cs2-shade-of-lethe', 'cs2-styx-shade', 'cs2-temple-acolyte', 'dd-deep-one-cultist', 'sd-give-it-the-better-one',
      'sd-ninth-step-duelist', 'sd-priestess-of-the-emptied-jar', 'sd-sand-pawed-guard', 'sd-tomb-toll-taker', 'cs2-bakeneko-lantern',
      'cs2-black-cat-raider', 'cs2-clay-soldier', 'cs2-hare-guard', 'cs2-hua-tuo', 'cs2-luoyang-grave-robber',
      'cs2-ma-yunlu', 'cs2-maogui', 'cs2-moon-rabbit-courier', 'cs2-shade-of-asphodel', 'cs2-taoist-curse-weaver',
      'cs2-themis', 'cs2-usurpers-agent', 'cs2-wei-court-herald', 'cs2-wei-gatewarden', 'cs2-wei-inquisitor',
      'cs2-wei-muster-captain', 'fd-bone-picker', 'sd-linen-processioner', 'sd-natron-kit-caller', 'sd-resin-wrapped-beetle',
      'sd-salt-room-attendant', 'cs2-herald-of-heaven', 'cs2-holstaur-herdswoman', 'cs2-nemesis', 'dd-deep-one-bride',
      'dd-marsh-widow', 'fdc-elder-of-embers-bo', 'gm-choir-of-the-dead', 'rg-deaths-herald', 'sd-fourth-weighing',
      'sd-natron-claw-keeper', 'sd-rite-fed-jackal', 'dd-shore-mother', 'fd-bone-heap', 'fd-nest-guard',
      'rg-chooser-of-the-slain', 'rg-dianwei', 'sd-toll-of-the-heavier-jar', 'sd-twice-wrapped-champion',
      // Spells, artifacts and enchantments
      'cs2-bronze-brazier', 'cs2-bronze-lantern', 'cs2-funeral-mask', 'cs2-hall-of-tribute', 'cs2-poisoned-blade',
      'cs2-rabbits-leap', 'cs2-signal-drum', 'cs2-sworn-defiance', 'cs2-veterans-mark', 'sd-the-debt-is-called',
      'cs2-black-ram-rite', 'cs2-cats-theft', 'cs2-girdle-of-hippolyta', 'cs2-jin-poison-cup', 'cs2-oath-on-the-styx',
      'cs2-sworn-renewal', 'cs2-toll-of-the-styx', 'sd-altar-of-the-fourth-hall', 'cs2-jin-court-edict', 'cs2-judgment-of-hades',
      'cs2-last-rites', 'cs2-usurp-the-seal', 'cs2-banished-frontier', 'cs2-pillars-fall', 'sd-the-gate-is-closed',
    ],
    landReserve: [
      'ld-shadowed-court', 'sd-land-the-weighing-hall',
      'land-plains', 'land-plains', 'land-plains', 'land-plains',
      'land-swamp', 'land-swamp', 'land-swamp', 'land-swamp',
    ],
  }),
  precon({
    id: 'darlings-sinbad',
    name: 'The Eighth Voyage',
    darlingId: 'pp-sinbad-of-the-seven-voyages',
    colors: ['U', 'G'],
    blurb: 'Collect Pearls and attack from the air. Sinbad draws a card with every attack.',
    cards: [
      // Creatures, cheapest first
      'bk-nekomata-scout', 'cf-thorn-sprite', 'cs2-jin-court-clerk', 'cs2-moon-palace-kitten', 'dd-current-reader',
      'pp-shrimp-court-page', 'tk-wu-xiaoqiao', 'cf-mistwing-pixie', 'cs2-otter-thief', 'dd-drowned-gardener',
      'dd-mermaid-of-the-shallows', 'dd-tide-clerk', 'dt-bayou-lamplighter', 'gk-hermes', 'pp-ball-balancing-seal',
      'pp-coconut-grove-castaway', 'pp-fruit-throwing-monkey', 'pp-mangrove-witch', 'pp-otter-rope-thief', 'pp-sea-grape-tender',
      'tk-wei-zhanghe', 'tk-wu-daqiao', 'dd-drowned-druid', 'dd-harbour-mermaid', 'dd-reef-warden-lesser',
      'dd-shallows-hunter', 'dd-shore-heron', 'pp-artemisia-of-halicarnassus', 'pp-bowsprit-gull', 'pp-gate-crab-of-the-coral-wall',
      'pp-hermit-of-the-sea-cave', 'pp-island-gardener', 'pp-pearl-tray-attendant', 'pp-storm-glass-navigator', 'pp-turtle-envoy-of-the-eastern-sea',
      'pp-vine-swinging-castaway', 'dd-deep-envoy-lesser', 'dd-drowned-bell-choir', 'dd-marsh-road-warden', 'dd-tide-priestess',
      'dt-empress-of-the-mirror-shards', 'pp-chief-of-the-castaways', 'pp-coral-gallery-dragon', 'pp-dragon-daughter-of-dongting', 'pp-fog-bell-navigator',
      'pp-keeper-of-the-pearl-ledger', 'pp-raft-racing-islander', 'pp-xu-fu', 'sd-bend-of-the-river-seer', 'dd-drowned-lighthouse-keeper',
      'pp-dragon-of-the-lantern-reef', 'pp-festival-dragon', 'pp-rain-general-of-the-southern-palace', 'pp-turtle-with-a-garden-on-her-back', 'sd-waterclock-pilot',
      'tk-wu-zhugeke', 'pp-roc-of-the-high-nest', 'pp-whale-with-a-beach-on-her-back', 'pp-kraken',
      // Spells, artifacts and enchantments
      'pp-catch-of-the-day', 'pp-message-in-a-bottle', 'pp-whistle-up-a-wind', 'dd-old-growth', 'pp-carried-out-with-the-tide',
      'pp-conch-trumpet', 'pp-fruit-for-the-whole-crew', 'pp-glass-fishing-float', 'pp-pearl-on-a-bamboo-pole', 'pp-sea-chest',
      'pp-dead-calm', 'pp-down-into-the-diamond-valley', 'pp-dragon-court-convenes', 'pp-feast-on-the-whales-back', 'pp-island-that-moves-at-night',
      'pp-land-on-the-horizon', 'pp-refused-at-the-palace-gate', 'pp-trouble-at-the-watering-hole', 'pp-flagship-of-eight-hundred-sails', 'pp-dragon-palace',
    ],
    landReserve: [
      'ld-foxglade-springs', 'dt-oceanic-islet',
      'land-island', 'land-island', 'land-island', 'land-island',
      'land-forest', 'land-forest', 'land-forest', 'land-forest',
    ],
  }),
  precon({
    id: 'darlings-brass-queen',
    name: 'The Winning Exhibit',
    darlingId: 'bc-brass-queen',
    colors: ['W', 'R'],
    blurb: 'Control three artifacts, and the Brass Queen gives your other creatures +1/+1.',
    cards: [
      // Creatures, cheapest first
      'bc-clockwork-terrier', 'bc-main-gate-ticket-taker', 'bc-pocket-watch-beetle', 'cs2-shu-village-guard', 'dd-lamp-bearer',
      'ar-terracotta-soldier', 'bc-clockwork-tea-server', 'bc-coin-operated-newsstand', 'bc-entrance-turnstile', 'bc-footman-automaton',
      'bc-foundry-stoker', 'bc-glass-harmonica-player', 'bc-parade-drummer', 'bc-penny-farthing-racer', 'bc-powered-stilts',
      'bc-whistling-imp', 'fd-calf-guard', 'gk-hoplite', 'bc-brass-doorkeeper', 'bc-court-locksmith',
      'bc-dueling-clockmaker', 'bc-furnace-golem', 'bc-jack-in-the-box-bomber', 'bc-jean-passepartout', 'bc-piston-boxer',
      'bc-queens-own-halberdier', 'bc-rocket-backpack', 'bc-sky-pirate-boarder', 'bc-spring-boots', 'bc-street-barrel-organ',
      'bc-suit-of-armor', 'bc-universal-repair-unit', 'bc-walking-scaffold', 'bc-wind-up-lancer', 'bc-winged-harness',
      'bc-brass-palace-guard', 'bc-clock-tower-gargoyle', 'bc-coppelia', 'bc-foundry-kennel-keeper', 'bc-grandmother-clock',
      'bc-haunted-piano', 'bc-knife-throwing-automaton', 'bc-knight-in-borrowed-armor', 'bc-loading-dock-lifter', 'bc-runaway-traction-engine',
      'bc-wind-up-line-foreman', 'sd-fourth-weighing', 'bc-clockwork-pegasus', 'bc-coal-cart-bull', 'bc-giant-mechanical-hand',
      'bc-steam-drill', 'dd-shore-mother', 'fd-spear-thrower', 'ar-siege-juggernaut', 'fd-blaze-crest',
      'yn-glitchhorn-enforcer', 'bc-first-engine',
      // Spells, artifacts and enchantments
      'bc-commemorative-plate', 'bc-loose-rivet', 'bc-more-coal', 'bc-queens-umbrella', 'sd-light-the-wake',
      'bc-brace-for-the-charge', 'bc-condemned-machinery', 'bc-every-machine-at-its-post', 'bc-grinder-sparks', 'bc-loading-bay-brawl',
      'bc-prize-giving', 'bc-second-place-ribbon', 'bc-shift-whistle', 'bc-tighten-every-bolt', 'bc-automatic-orchestra',
      'bc-crowd-control-barriers', 'bc-disqualified', 'bc-opening-day-of-the-exposition', 'bc-perpetual-motion-machine', 'bc-sent-home-by-the-judges',
      'bc-toymakers-window', 'bc-wind-up-factory',
    ],
    landReserve: [
      'ld-beacon-ridge', 'sd-land-noon-barge-landing',
      'land-plains', 'land-plains', 'land-plains', 'land-plains',
      'land-mountain', 'land-mountain', 'land-mountain', 'land-mountain',
    ],
  }),
  precon({
    id: 'darlings-sun-wukong',
    name: 'Havoc in Heaven',
    darlingId: 'bs-sun-wukong',
    colors: ['R'],
    blurb: "Sun Wukong deals her combat damage twice, and your opponent can't target her. Raise her Attack, and use burn spells on creatures that could block her.",
    cards: [
      // Creatures, cheapest first
      'bs-conscript-spearwoman', 'cs2-wolf-pup-raider', 'tk-wu-handang', 'bk-harpy-skirmisher', 'bk-wolfkin-raider',
      'bs-apprentice-thunder-drummer', 'bs-horse-thief-of-the-north', 'bs-hot-headed-lieutenant', 'cf-redcap-skirmisher', 'cs2-canglang',
      'cs2-tiger-cub', 'pp-boarding-rope-swinger', 'pp-first-over-the-rail', 'pp-scarlet-macaw-lookout', 'pp-smoke-pot-thrower',
      'tk-wu-sunce', 'ac-tournament-favorite', 'bc-spring-boots', 'bk-boarkin-rioter', 'bs-fire-cart-driver',
      'bs-fledgling-sun-crow', 'bs-princess-at-the-head-of-the-column', 'bs-rooftop-archer', 'cs2-guan-xing', 'cs2-hero-of-the-shore',
      'cs2-huodou', 'cs2-liang-raider', 'cs2-southern-fire-hound', 'dd-wrecker', 'tk-wei-xiahoudun',
      'tk-wei-xiahouyuan', 'bk-dragonmaid', 'bs-cavalry-captain', 'bs-rebel-cavalry', 'bs-siege-engineer-of-ye',
      'bs-three-legged-sun-crow', 'cs2-dailai-dongzhu', 'cs2-red-wolf-pack-leader', 'cs2-tiger-stripe-reaver', 'dd-wrecker-captain-lesser',
      'rg-berserker-duelist', 'sd-blade-dancer', 'sd-twinblade-at-the-prow', 'tk-other-lubu', 'bs-chief-thunder-drummer',
      'bs-mutinous-halberdier', 'pp-twin-cutlass-captain', 'rg-berserker-chieftain', 'rg-xuchu', 'sd-ashwake-twinblade',
      'sd-zahira-who-lights-the-prow', 'bs-xihe', 'pp-dragon-of-the-breaking-storm', 'pp-thunderhead-dragon',
      // Spells, artifacts and enchantments
      'bs-officials-tablet', 'cs2-duelists-edge', 'cs2-ember-of-red-cliffs', 'en-battle-fervor', 'gm-red-curtain-cut',
      'in-fire-attack', 'pp-saint-elmos-fire', 'bs-cavalry-charge', 'bs-elixir-furnace', 'bs-ladder-to-the-clouds',
      'bs-thunder-from-a-clear-sky', 'cf-brigid-ember-blessing', 'cs2-foxfire-flash', 'in-char', 'pp-all-hands',
      'so-flame-lash', 'bs-border-beacon', 'bs-burn-the-supply-carts', 'bs-heirloom-seal-of-the-realm', 'bs-loom-of-the-milky-way',
      'bs-scorched-fields', 'bs-storm-the-capital', 'pp-chain-shot', 'bs-a-star-falls-on-the-camp', 'bs-war-of-the-eight-princes',
    ],
    landReserve: [
      'land-mountain', 'land-mountain', 'land-mountain', 'land-mountain', 'land-mountain',
      'land-mountain', 'land-mountain', 'land-mountain', 'land-mountain', 'land-mountain',
    ],
  }),
] as const;

/** The Darlings decks the shop sells. A set's deck joins them when the set goes live. */
export const DARLINGS_PRECONS: readonly DarlingsPrecon[] = ALL_DARLINGS_PRECONS.filter((deck) => {
  if (deck.id === 'darlings-brass-queen') return FEATURES.brassCourtLive;
  if (deck.id === 'darlings-sun-wukong') return FEATURES.brokenSkyLive;
  return true;
});

/**
 * The first five decks, which the Darlings balance gates and usage audits play
 * against. Kept to those five so a new deck in the shop can't move a floor.
 */
export const DARLINGS_PRECON_MATRIX_FLEET = ALL_DARLINGS_PRECONS.slice(0, 5);
