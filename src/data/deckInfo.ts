export interface DeckInfo {
  colors: string;
  archetype: string;
  plays: string;
  featured: string[];
}

/**
 * The free starter the Shop marks "Good first deck". Every card in it is a
 * creature, and it has the best record of the five in the avatar table at 25
 * life (docs/plan-2.0-floor-reset.md, Medium pilot, 200 games a cell): 77% on
 * rungs 1 to 6 and 36% on 7 to 28. Wild Communion is as simple and a little
 * safer on the first three (95% against 91%), but wins 11% from rung 7 on, and
 * only one starter is free.
 */
export const GOOD_FIRST_DECK = 'starter-crimson';

/**
 * Shop-facing deck identity and signature-card picks. Featured ids are kept
 * beside the authored presentation copy so the preview can remain data-driven
 * without pulling Phaser into the data layer.
 */
export const DECK_INFO: Record<string, DeckInfo> = {
  'starter-crimson': {
    colors: 'R/W',
    archetype: 'Many small attackers',
    plays:
      'Play many cheap creatures and attack early. Nike and Ares help a full board finish the game. Weaker in long games.',
    featured: ['tk-other-lubu', 'gk-ares', 'gk-nike'],
  },
  'starter-wild': {
    colors: 'G/W',
    archetype: 'Big creatures',
    plays:
      'Play a bigger creature each turn and win by attacking. There are few tricks to learn.',
    featured: ['gk-athena', 'bk-packmother', 'tk-shu-liubei'],
  },
  'starter-tides': {
    colors: 'U/R',
    archetype: 'Early attacks and fire',
    plays:
      'Attack early with creatures that are hard to block. Use Fire Attack to clear the way. Strong when ahead, weak when behind.',
    featured: ['tk-wu-sunce', 'tk-wu-sunquan', 'in-fire-attack'],
  },
  'starter-mandate': {
    colors: 'U/B',
    archetype: 'Removal and card draw',
    plays:
      'Destroy creatures one at a time, draw extra cards and win late. The slowest of the five.',
    featured: ['tk-jin-simayi', 'tk-jin-zhangchunhua', 'dt-apple-of-endless-sleep'],
  },
  'starter-harvest': {
    colors: 'B/G',
    archetype: 'Creatures that return',
    plays:
      'Deathblade creatures destroy what they fight. Summon the Dead brings your own creatures back from the graveyard.',
    featured: ['gk-persephone', 'gk-hades', 'so-raise-dead'],
  },
  'theme-ragnarok': {
    colors: 'B/G',
    archetype: 'Ragnarök reanimator',
    plays:
      'Mill your own creatures into the graveyard, then cheat the fattest Jotun back with Call the Einherjar. Doom Bolt and Reaper’s Due destroy what you cannot fight. Explosive once the yard fills; awkward when the pieces arrive in the wrong order.',
    featured: ['rg-draugr-jarl', 'rg-jotun-earthshaker', 'rg-call-the-einherjar'],
  },
  'theme-celtic-fae': {
    colors: 'U/B/G',
    archetype: 'Silver Veil tempo-control',
    plays:
      'Evasive fae chip in while Foresee smooths your draws. Apple of Endless Sleep and Clouded Memory clear away blockers. Every turn is a tempo decision; this is the highest-skill deck in the shop.',
    featured: ['cf-morrigan-black-wing', 'cf-selkie-tide-queen', 'dt-thorn-fairy-uninvited'],
  },
  'theme-arthurian-court': {
    colors: 'W/U',
    archetype: 'Heroic Quest midrange',
    plays:
      'Build a court of Knights, keep a Quest active, and let chapter payoffs turn a disciplined board into awakened champions. Undertow and Shieldwall protect the tempo so the court attacks with a plan.',
    featured: ['ac-artoria-once-future', 'ac-quest-for-the-grail', 'ac-galahad-silver-oath'],
  },
  'theme-gothic-monsters': {
    colors: 'B/R',
    archetype: 'Vampire pressure',
    plays:
      'Start with Dreaded attackers and evasive vampires, then make every exchange hurt. Damage spells clear the path while Empower turns the late game into a velvet drain. Carmilla, Crimson Host closes the curtain when the night runs long.',
    featured: ['gm-carmilla-crimson-host', 'gm-black-veil-matron', 'gm-tattered-invitation'],
  },
  'theme-dark-tales': {
    colors: 'U/B/W',
    archetype: 'Retell value-control',
    plays:
      'Skim early to smooth awkward hands and stock the graveyard, then Retell efficient Rituals and Charms while lifegain and Foresee keep the board stable. The deck wins by making every small answer matter twice.',
    featured: ['dt-poison-mirror-regent', 'dt-sugar-cottage-witch', 'dt-page-torn-free'],
  },
  'theme-yokai-nights': {
    colors: 'W/U/B',
    archetype: 'Hauntlink pressure',
    // No balance markers in this string: `plays` renders in the Shop's deck
    // detail, and the previous text leaked "TO MEASURE after the set landing"
    // to players from the day the set shipped. Internal status lives on the
    // deck list's comment in starterDecks.ts.
    plays:
      'Build a W/U Kitsune and aerial pressure shell, then link a powerful rider to its best attacker. Legend finishers and black Sever effects turn one stable attack into a close.',
    featured: ['yn-queen-of-the-lanterned-roof', 'yn-oni-underboss-of-rain', 'yn-unanswered-signal'],
  },
  // 2026-08-21: live Duat shop SKU pin.
  'theme-sands-of-the-duat': {
    colors: 'W/R',
    archetype: 'Fast attackers with Twin Blades',
    plays:
      'Lead with Bastet runners and paired blades, then turn every opening into a fast attack. Rite and Nine Lives keep the pressure coming while Preserve makes the best fallen threat matter again.',
    featured: ['sd-bastet-mistress-of-the-ninth-return', 'sd-war-priestess', 'sd-standard-bearer'],
  },
  'theme-starborne': {
    colors: 'G/U/R',
    archetype: 'Starborne midrange swarm',
    plays:
      'Efficient bodies establish one or two Marked creatures; Propagate and Broodlings turn a modest board wide. Blue filters with Foresee and answers with recall and cancel, while red finishes with damage and Overrun.',
    featured: ['sb-rootlight-broodmother', 'sb-the-long-crossing', 'sb-mycelial-star-gardener'],
  },
  'theme-drowned-deep': {
    colors: 'U/B',
    archetype: 'Drowned Deep tide-and-whisper control',
    plays:
      'Cheap bodies hold the ground while the divers and the mermaids seed the graveyard. The Low Street Witches turn dead draws into tagged Whispers, the Whispers Charms and Rituals are the value engine, Black Water resets a board that gets ahead, and a curve of Deep Ones and Horrors closes with Tithe as the tempo lever, the Hierophants draining on arrival.',
    featured: ['dd-mother-hydra', 'dd-the-price', 'dd-black-water'],
  },
  'theme-first-dawn': {
    colors: 'R/G',
    archetype: 'First Dawn Dinokin stampede',
    plays:
      'Dinokin on a steady curve, every one an honest body. Cheap Provoked creatures and Ember-Flick wake each other up, Hunt and burn clear the blockers, and the Herd-Caller gives the whole pack Overrun. The tyrants close it out, led by Oru, the Tyrant Queen.',
    featured: ['fd-oru-tyrant-queen', 'fd-herd-caller-hornback', 'fd-ember-crest-tyrant'],
  },
  'theme-core-set-2-tk': {
    colors: 'W/B',
    archetype: 'Core Set II Mandate court',
    plays:
      'Wei and Jin officials claim the Mandate as they arrive, and removal stops anyone from hitting you to take it back. While you hold it, Dragon Banner of the Mandate and the Edict of Rightful Rule make your creatures bigger, and Lady Bian drains your opponent whenever one of your creatures dies.',
    featured: ['cs2-lady-bian', 'cs2-dragon-banner', 'cs2-edict-of-rightful-rule'],
  },
  'theme-core-set-2-beastkin': {
    colors: 'U/G',
    archetype: 'Core Set II Beastkin tempo',
    plays:
      'Otters and seals draw cards and send blockers back to hand while the pack gets through. Pestle of the Moon Palace keeps your Beastkin Untouchable, Hunt is the green removal, and Jiuwei and Mulu make every Beastkin bigger.',
    featured: ['cs2-jiuwei', 'cs2-otter-ferry-runner', 'cs2-moon-pestle'],
  },
  'theme-core-set-2-gods': {
    colors: 'R/W',
    archetype: 'Core Set II Sworn aggro',
    plays:
      'Cheap Amazons that get better once a legend is on the battlefield, and six legends to turn Sworn on, from Antiope at two mana to Hephaestus at five. Hippolyta gives your other creatures +1/+0.',
    featured: ['cs2-hippolyta', 'cs2-hebe', 'cs2-girdle-of-hippolyta'],
  },
  'theme-pearls-and-plunder': {
    colors: 'B/R',
    archetype: 'Pearls and Plunder pirate raid',
    plays:
      'Cheap pirates attack from the second turn, and the ones that Plunder make a Pearl when they get through. Spend a Pearl to hit a creature or drain 3 life, or hold one to turn on Hoard. Red burn and Walk the Plank keep the way clear, and Zheng Yi Sao makes the whole crew bigger.',
    featured: ['pp-zheng-yi-sao', 'pp-anne-bonny', 'pp-first-over-the-rail'],
  },
  'theme-brass-court-queen': {
    colors: 'W/R',
    archetype: 'Brass Court Full Steam machines',
    plays:
      'Cheap machines and Wind-Ups get you to three artifacts by the middle of the duel. Then Full Steam makes many of your creatures bigger, Coppélia gains Twin Blades, and the Automatic Orchestra gives all your creatures +1/+1. Red spells deal damage to blockers.',
    featured: ['bc-brass-queen', 'bc-coppelia', 'bc-automatic-orchestra'],
  },
  'theme-brass-court-garden': {
    colors: 'B/G',
    archetype: 'Brass Court Salvage machines',
    plays:
      'Many of your machines arrive with Marks. When one dies, its Marks move to another machine you control, so you can afford to trade creatures. During your Dawn, Verdigris adds a Mark to each of your Marked creatures. Black spells destroy blockers.',
    featured: ['bc-verdigris', 'bc-yan-shi', 'bc-scrapyard-hydra'],
  },
  'theme-brass-court-flying': {
    colors: 'W/U/R',
    archetype: 'Brass Court flyers',
    plays:
      'Your Skyborne creatures attack over your opponent\'s ground creatures. Red Charms deal damage to creatures that could block them, and Disqualified destroys a creature with 4 or more attack. Late in the duel, Robur the Conqueror gives your other creatures +1/+0.',
    featured: ['bc-phileas-fogg', 'bc-robur-the-conqueror', 'bc-nellie-bly'],
  },
  'theme-broken-sky': {
    colors: 'W/B',
    archetype: 'Broken Sky Downfall and Promote',
    plays:
      'Creatures with Downfall are big for their cost, but you lose life when they die. Promote plays a new creature on top of a Human you control, and you never pay the Downfall of the one underneath. When Yang Xianrong dies, she returns to your hand.',
    featured: ['bs-yang-xianrong', 'bs-sima-lun', 'bs-newly-crowned-empress'],
  },
};
