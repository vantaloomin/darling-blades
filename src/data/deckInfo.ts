export interface DeckInfo {
  colors: string;
  archetype: string;
  plays: string;
  featured: string[];
}

/**
 * Shop-facing deck identity and signature-card picks. Featured ids are kept
 * beside the authored presentation copy so the preview can remain data-driven
 * without pulling Phaser into the data layer.
 */
export const DECK_INFO: Record<string, DeckInfo> = {
  'starter-crimson': {
    colors: 'R/W',
    archetype: 'Warband aggro',
    plays:
      'Flood the board with cheap warband bodies and end the game before slower decks set up; Nike and Ares turn a wide board lethal. Light on answers: if the rush stalls, it runs out of gas.',
    featured: ['tk-other-lubu', 'gk-ares', 'gk-nike'],
  },
  'starter-wild': {
    colors: 'G/W',
    archetype: 'Beastkin tribal',
    plays:
      'Curve out with efficient Beastkin and win through big, straightforward combat, with Liu Bei rallying the warband wide. No tricks beyond the creatures themselves.',
    featured: ['gk-athena', 'bk-packmother', 'tk-shu-liubei'],
  },
  'starter-tides': {
    colors: 'U/R',
    archetype: 'Wu tempo-burn',
    plays:
      'Land early evasive threats, then protect the lead: Fire Attack clears blockers while Undertow buys the tempo back. Punishing when ahead, fragile when behind.',
    featured: ['tk-wu-sunce', 'tk-wu-sunquan', 'in-fire-attack'],
  },
  'starter-mandate': {
    colors: 'U/B',
    archetype: 'Jin control',
    plays:
      'Trade one-for-one with removal and card draw, grind value with Jin schemers, and take over the late game. The slowest starter: you exhaust the opponent rather than race them.',
    featured: ['tk-jin-simayi', 'tk-jin-zhangchunhua', 'dt-apple-of-endless-sleep'],
  },
  'starter-harvest': {
    colors: 'B/G',
    archetype: 'Underworld attrition',
    plays:
      'Trade freely (Deathblade blockers make every exchange profitable), then Summon the Dead rebuilds your board from the graveyard. Patient, grindy midrange.',
    featured: ['gk-persephone', 'gk-hades', 'so-raise-dead'],
  },
  'theme-ragnarok': {
    colors: 'B/G',
    archetype: 'Ragnarök reanimator',
    plays:
      'Mill your own creatures into the graveyard, then cheat the fattest Jotun back with Call the Einherjar. Explosive once the yard fills; awkward when the pieces arrive in the wrong order.',
    featured: ['rg-draugr-jarl', 'rg-jotun-earthshaker', 'rg-call-the-einherjar'],
  },
  'theme-celtic-fae': {
    colors: 'U/B/G',
    archetype: 'Silver Veil tempo-control',
    plays:
      'Evasive fae chip in while Foresee smooths your draws and bounce effects hold the board back. Every turn is a tempo decision; this is the highest-skill deck in the shop.',
    featured: ['cf-morrigan-black-wing', 'cf-selkie-tide-queen', 'cf-bargain-for-time'],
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
      'Build a W/U Kitsune and aerial pressure shell, then link a powerful rider to its best attacker. Legendary finishers and black Sever effects turn one stable attack into a close.',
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
      'Cheap bodies hold the ground while the divers and the mermaids seed the graveyard. The looters turn dead draws into tagged Whispers, the Whispers Charms and Rituals are the value engine, Black Water resets a board that gets ahead, and a curve of Deep Ones and Horrors closes with Tithe as the tempo lever, the Hierophants draining on arrival.',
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
};
