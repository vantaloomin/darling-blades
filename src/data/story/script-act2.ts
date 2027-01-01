import { GUAN_YU_ID, PERSEPHONE_ID, YUTU_ID } from './characters';
import type { StoryEvent, StoryLine, StoryScene, StorySpeaker } from './types';

/**
 * The Act 2 script as data (owner-approved 2026-12-26, draft 3:
 * plans/2.2/story-act-2/01-act-2-script.md). Every line is shipped text,
 * transcribed verbatim: a change to any line goes back to the owner first.
 * Background and portrait ids follow docs/art-bible/story-act-2.md.
 *
 * Scene and event ids are save keys (`seenSceneIds`) once shipped. No run
 * reaches Act 2 yet, so nothing plays these.
 */

/** The three stretches of the Act 2 map, first and last floor. The boss is floor 9, in the palace. */
const HARBOR = [1, 3] as const;
const ISLANDS = [4, 7] as const;
const PALACE = [8, 8] as const;

/** The twelve speakers new in Act 2, default expression first. The three heroines are in script.ts. */
export const ACT2_SPEAKERS: readonly StorySpeaker[] = [
  { id: 'aoguang', name: 'Ao Guang', expressions: ['regal', 'stormy'] },
  { id: 'zhengyisao', name: 'Zheng Yi Sao', expressions: ['level', 'amused'] },
  { id: 'teuta', name: 'Teuta', expressions: ['proud', 'ready'] },
  { id: 'circe', name: 'Circe', expressions: ['hostess', 'annoyed'] },
  { id: 'ganning', name: 'Gan Ning', expressions: ['easy', 'serious'] },
  { id: 'otter', name: 'Otter', expressions: ['cheerful', 'surprised'] },
  { id: 'bosun', name: 'Bosun', expressions: ['stern', 'mellow'] },
  { id: 'mapseller', name: 'Map Seller', expressions: ['cross', 'pleased'] },
  { id: 'xufu', name: 'Xu Fu', expressions: ['settled', 'glad'] },
  { id: 'ghostsailor', name: 'Ghost Sailor', expressions: ['friendly', 'grateful'] },
  { id: 'crabgeneral', name: 'Crab General', expressions: ['official', 'saluting'] },
  { id: 'otohime', name: 'Otohime', expressions: ['gentle', 'delighted'] },
];

function say(speakerId: string, expression: string, text: string): StoryLine {
  return { speakerId, expression, text };
}

function narrate(text: string): StoryLine {
  return { speakerId: null, text };
}

/** Every Act 2 scene, in script order. The elites are met on the surface, before the dive to floor 8. */
export const ACT2_SCENES: readonly StoryScene[] = [
  {
    id: 'open2-guanyu',
    act: 2,
    kind: 'opening',
    title: "A Crew That Sails for Pay",
    backgroundId: 'bg-eastern-harbor',
    characterId: GUAN_YU_ID,
    avatarId: null,
    lines: [
      narrate("The Mandate crossed the coast three days ahead of Guan Yu and sank in the Eastern Sea. Everyone in the harbor saw it go down."),
      say("guanyu", "steady", "The Mandate is at the bottom of that sea, and I swore to Sister Liu I'd bring it home. I need a ship and a crew."),
      say("ganning", "easy", "General Guan. The last time we met, I stopped you crossing a river."),
      say("guanyu", "steady", "I remember."),
      say("ganning", "easy", "I'll take you across this time. My crew sails for pay, so tell them what you're paying before we leave."),
      say("guanyu", "steady", "They have my word that they'll be paid."),
      say("ganning", "serious", "They'll want to see silver."),
      narrate("Guan Yu pays them in silver and leads Red Hare aboard."),
    ],
  },
  {
    id: 'open2-persephone',
    act: 2,
    kind: 'opening',
    title: "The Sailors Who Didn't Arrive",
    backgroundId: 'bg-ferry-dock',
    characterId: PERSEPHONE_ID,
    avatarId: null,
    lines: [
      narrate("Sailors drown in every season, and sooner or later they all come to Persephone's gate. Since the Mandate fell into the sea, none of them have."),
      say("persephone", "cold", "The road down must be broken. There'll be a crack in the sea floor."),
      narrate("She goes to the coast and finds a harbor dock, where a woman is selling passage to the islands for thirty coins."),
      say("persephone", "wry", "The ferry at home costs one."),
      narrate("She pays and goes aboard."),
    ],
  },
  {
    id: 'open2-yutu',
    act: 2,
    kind: 'opening',
    title: "The Tide Is Late",
    backgroundId: 'bg-low-tide',
    characterId: YUTU_ID,
    avatarId: null,
    lines: [
      narrate("The tide should have come in days ago. All the small boats in the harbor are still sitting in the mud."),
      say("yutu", "pout", "That's our tide! The moon tells it when to come in, and it comes in. It's never been late before."),
      say("yutu", "pout", "It stopped when the Mandate fell in the sea. First the Mandate runs away from me, and now it's got our tide."),
      narrate("An otter in a straw hat looks over the side of the nearest boat."),
      say("otter", "cheerful", "You're from the moon court! Do you need a boat? We have a boat. It's stuck."),
      say("yutu", "grin", "I'll take it! I'll get the tide back, and then it won't be stuck."),
      narrate("Yutu and nine otters push the boat down the mud to the water."),
    ],
  },
  {
    id: 'dive2',
    act: 2,
    kind: 'interlude',
    title: "Down to the Dragon Court",
    backgroundId: 'bg-open-sea',
    characterId: null,
    avatarId: null,
    lines: [
      narrate("A turtle comes up beside the ship. She says the Dragon Court is on the sea floor, and that guests can breathe there."),
      narrate("You climb onto her back and she swims down."),
    ],
  },
  {
    id: 'boss-intro-aoguang-guanyu',
    act: 2,
    kind: 'boss-intro',
    title: null,
    backgroundId: 'bg-dragon-throne',
    characterId: GUAN_YU_ID,
    avatarId: null,
    lines: [
      narrate("Every lantern in the palace is lit. In the floor of the throne room there is a round hole as wide as a house, and the Mandate is standing in it."),
      say("aoguang", "regal", "A pillar stood there once, and it kept the sea calm. A monkey came to visit and left with it."),
      say("aoguang", "regal", "I had storms for years after that. Since the Mandate came down I haven't had one."),
      say("guanyu", "steady", "It belongs to the house of Han, Your Majesty. I swore to bring it home."),
      say("aoguang", "stormy", "And I have to look after this sea. It stays where it is."),
    ],
  },
  {
    id: 'boss-intro-aoguang-persephone',
    act: 2,
    kind: 'boss-intro',
    title: null,
    backgroundId: 'bg-dragon-throne',
    characterId: PERSEPHONE_ID,
    avatarId: null,
    lines: [
      say("aoguang", "regal", "Queen Persephone. If you've come for your sailors, they're outside my walls. There are more of them every day."),
      say("persephone", "cold", "They can't reach my gate. The road down is broken, right under your floor, and I need the Mandate to mend it."),
      say("aoguang", "regal", "The Mandate is standing where my pillar stood. A monkey stole the pillar, and I had storms until this fell into its place."),
      say("aoguang", "stormy", "If you take it, the storms come back."),
      say("persephone", "cold", "Until I do, everyone who drowns here stays outside your walls."),
    ],
  },
  {
    id: 'boss-intro-aoguang-yutu',
    act: 2,
    kind: 'boss-intro',
    title: null,
    backgroundId: 'bg-dragon-throne',
    characterId: YUTU_ID,
    avatarId: null,
    lines: [
      say("yutu", "grin", "There it is! Hello, Your Majesty! That's ours. So is the tide."),
      say("aoguang", "regal", "The moon has pulled my sea up and down twice a day for as long as I've ruled it. She has never asked me."),
      say("yutu", "pout", "You never said you minded!"),
      say("aoguang", "regal", "I had a pillar to keep the sea calm. A monkey stole it, and I had storms for years."),
      say("aoguang", "regal", "The Mandate holds the sea so well that there are no storms and no tide. It stays here."),
      say("yutu", "grin", "A monkey with a big stick? I fought her once!"),
      say("aoguang", "stormy", "That stick is my pillar."),
    ],
  },
  {
    id: 'boss-defeat-aoguang-guanyu',
    act: 2,
    kind: 'boss-defeat',
    title: null,
    backgroundId: 'bg-dragon-throne',
    characterId: GUAN_YU_ID,
    avatarId: null,
    lines: [
      say("aoguang", "stormy", "Then the storms come back. You'll see them from your own coast."),
      say("guanyu", "steady", "I'm sorry for that, Your Majesty. I still have to take it."),
    ],
  },
  {
    id: 'boss-defeat-aoguang-persephone',
    act: 2,
    kind: 'boss-defeat',
    title: null,
    backgroundId: 'bg-dragon-throne',
    characterId: PERSEPHONE_ID,
    avatarId: null,
    lines: [
      say("aoguang", "stormy", "The storms will start again tonight. More sailors will drown."),
      say("persephone", "cold", "Then they'll come to my gate, and it will be open."),
    ],
  },
  {
    id: 'boss-defeat-aoguang-yutu',
    act: 2,
    kind: 'boss-defeat',
    title: null,
    backgroundId: 'bg-dragon-throne',
    characterId: YUTU_ID,
    avatarId: null,
    lines: [
      say("aoguang", "stormy", "Your tide will be back tonight. So will the storms."),
      say("aoguang", "regal", "Tell the moon to ask me next time."),
      say("yutu", "grin", "I'll tell her! She won't do it, but I'll tell her."),
    ],
  },
  {
    id: 'elite-intro-zheng-yi-sao',
    act: 2,
    kind: 'elite-intro',
    title: "Zheng Yi Sao, Commander of the Red Flag Fleet",
    backgroundId: 'bg-red-flag-horizon',
    characterId: null,
    avatarId: 'zheng-yi-sao',
    lines: [
      narrate("There are red flags all along the horizon. A small boat rows over from the largest ship, with Zheng Yi Sao sitting in the middle of it."),
      say("zhengyisao", "level", "I have eight hundred ships here. Anyone who sails through them pays me a share."),
      say("zhengyisao", "amused", "I can see you're not going to pay. Fight me for the passage, then."),
    ],
  },
  {
    id: 'elite-intro-teuta',
    act: 2,
    kind: 'elite-intro',
    title: "Teuta, Queen of Illyria",
    backgroundId: 'bg-galley-alongside',
    characterId: null,
    avatarId: 'teuta',
    lines: [
      narrate("A long galley rows up alongside your ship and stays there."),
      say("teuta", "proud", "Rome sent me two envoys to complain about my raiders. I told them that in my country raiding is legal."),
      say("teuta", "ready", "The Mandate went down in this sea. My ships are going to find it first."),
    ],
  },
  {
    id: 'elite-intro-circe',
    act: 2,
    kind: 'elite-intro',
    title: "Circe, Witch of Aeaea",
    backgroundId: 'bg-circes-beach',
    characterId: null,
    avatarId: 'circe',
    lines: [
      narrate("A table is laid on the beach with bread, cheese and honey. Several pigs are asleep in the shade underneath it."),
      say("circe", "hostess", "Sit down and eat. There's plenty."),
      narrate("Nobody sits down."),
      say("circe", "annoyed", "Sit down."),
    ],
  },
  {
    id: 'ev2-low-tide-market',
    act: 2,
    kind: 'event',
    title: "The Market on the Mud",
    backgroundId: 'bg-low-tide',
    characterId: null,
    avatarId: null,
    lines: [
      narrate("The tide hasn't come in for days, so the fishing boats have opened as shops where they sit. People walk between them on planks."),
    ],
  },
  {
    id: 'ev2-no-bananas',
    act: 2,
    kind: 'event',
    title: "No Bananas Aboard",
    backgroundId: 'bg-eastern-harbor',
    characterId: null,
    avatarId: null,
    lines: [
      narrate("An old bosun stops you on the dock. She says there is bad luck in your pack and she won't let it out of the harbor."),
      say("bosun", "stern", "I've sailed for forty years, and I've only been shipwrecked twice. Open it."),
    ],
  },
  {
    id: 'ev2-half-a-map',
    act: 2,
    kind: 'event',
    title: "The Map with a Missing Piece",
    backgroundId: 'bg-map-stall',
    characterId: null,
    avatarId: null,
    lines: [
      narrate("A woman at a stall is selling half a map. The torn edge runs straight through an island."),
      say("mapseller", "cross", "It's a good map. My sister has the other half, and we aren't speaking."),
    ],
  },
  {
    id: 'ev2-island-moved',
    act: 2,
    kind: 'event',
    title: "The Island That Moved",
    backgroundId: 'bg-turtle-island',
    characterId: null,
    avatarId: null,
    lines: [
      narrate("You make camp on a beach. In the morning the ship is a long way off, and the island is moving. A turtle's head the size of a temple lifts out of the water and looks back at you."),
    ],
  },
  {
    id: 'ev2-crew-of-xu-fu',
    act: 2,
    kind: 'event',
    title: "The Crew of Xu Fu",
    backgroundId: 'bg-castaway-village',
    characterId: null,
    avatarId: null,
    lines: [
      narrate("There is a village above the beach, built out of old ship timber. Washing hangs between the houses."),
      say("xufu", "settled", "The First Emperor sent us to find the island where nobody dies. We were meant to go back and report."),
      say("xufu", "settled", "Some of your people look tired. They can stay here if they want to."),
    ],
  },
  {
    id: 'ev2-roc-egg',
    act: 2,
    kind: 'event',
    title: "The Roc's Egg",
    backgroundId: 'bg-roc-hill',
    characterId: null,
    avatarId: null,
    lines: [
      narrate("On top of the hill there is a white egg taller than you are. It is warm when you put your hand on it."),
    ],
  },
  {
    id: 'ev2-sailors-on-the-reef',
    act: 2,
    kind: 'event',
    title: "Sailors on the Reef",
    backgroundId: 'bg-moonlit-reef',
    characterId: null,
    avatarId: null,
    lines: [
      narrate("The moon is up, and drowned sailors are sitting along the reef mending a net. You can see the water through them. They wave."),
      say("ghostsailor", "friendly", "Evening. We were on our way down, but the road's shut. We thought we'd get the net done."),
    ],
  },
  {
    id: 'ev2-crab-general',
    act: 2,
    kind: 'event',
    title: "The Gate of the Coral Palace",
    backgroundId: 'bg-coral-gate',
    characterId: null,
    avatarId: null,
    lines: [
      narrate("A crab general is standing at the palace gate with a very long list."),
      say("crabgeneral", "official", "Name, rank and number of legs."),
    ],
  },
  {
    id: 'ev2-box-stay-shut',
    act: 2,
    kind: 'event',
    title: "The Box That Must Stay Shut",
    backgroundId: 'bg-otohime-room',
    characterId: null,
    avatarId: null,
    lines: [
      narrate("Princess Otohime has a present for every guest. Yours is a small black box tied with a cord."),
      say("otohime", "gentle", "It's for you to take home. Please don't open it."),
    ],
  },
  {
    id: 'end2-guanyu',
    act: 2,
    kind: 'ending',
    title: null,
    backgroundId: 'bg-sky-crack-sea',
    characterId: GUAN_YU_ID,
    avatarId: null,
    lines: [
      narrate("Guan Yu pulls the Mandate out of the floor, and the sea starts to move again."),
      narrate("It goes up through the water with her holding on to it. At the surface it pulls free and keeps going."),
      narrate("Gan Ning's crew haul her out of the waves. Far above the mast, the Mandate has stopped. It is caught in a crack in the sky, and it does not come down."),
      say("ganning", "serious", "I can't sail there, General."),
      say("guanyu", "steady", "No. Take me back to the harbor. I'll find a way up."),
    ],
  },
  {
    id: 'end2-persephone',
    act: 2,
    kind: 'ending',
    title: null,
    backgroundId: 'bg-sea-road',
    characterId: PERSEPHONE_ID,
    avatarId: null,
    lines: [
      narrate("Persephone carries the Mandate down to the broken road under the palace. The gold light runs along the stones and they close up."),
      narrate("The drowned sailors start down it. There are so many that it takes all night."),
      say("persephone", "wry", "Mind the step. Yes, all of you. No, you can't bring the anchor."),
      narrate("By then the Mandate has left her hand. It has gone up out of the sea and into the sky, and it is stuck there in a crack much longer than the one she mended."),
    ],
  },
  {
    id: 'end2-yutu',
    act: 2,
    kind: 'ending',
    title: null,
    backgroundId: 'bg-clouds-crack',
    characterId: YUTU_ID,
    avatarId: null,
    lines: [
      narrate("The tide comes back in. Yutu comes in on top of it, holding the Mandate over her head with both hands."),
      say("yutu", "grin", "I got the tide back!"),
      narrate("The Mandate goes up, and Yutu goes up with it. At the clouds it sticks fast in a crack in the sky, and she falls off."),
      say("yutu", "pout", "It's stuck. It's stuck in the sky!"),
      say("yutu", "grin", "That's right next to my house!"),
    ],
  },
];

/** The nine Act 2 events. `floors` keeps each on its own stretch of the map. */
export const ACT2_EVENTS: readonly StoryEvent[] = [
  {
    id: 'ev2-low-tide-market',
    floors: HARBOR,
    reactingSpeakerId: null,
    reactsToChoice: null,
    choices: [
      {
        label: "Buy a sealed crate: lose 25 gold, and add a random rare card from your pool.",
        effects: [{ kind: 'gold', amount: -25 }, { kind: 'add-random', filter: { source: 'pool', rarity: 'r' } }],
      },
      {
        label: "Help drag a boat down to the water: its owner pays you. Gain 20 gold.",
        effects: [{ kind: 'gold', amount: 20 }],
      },
    ],
  },
  {
    id: 'ev2-no-bananas',
    floors: HARBOR,
    reactingSpeakerId: 'bosun',
    reactsToChoice: 1,
    choices: [
      {
        label: "Let her choose: she throws one thing over the side. Remove a random card.",
        effects: [{ kind: 'remove-random' }],
      },
      {
        label: "Buy her a drink and talk it over: lose 20 gold, and remove a card of your choice.",
        effects: [{ kind: 'gold', amount: -20 }, { kind: 'remove-choice', upTo: 1, atLeast: 1 }],
      },
    ],
  },
  {
    id: 'ev2-half-a-map',
    floors: HARBOR,
    reactingSpeakerId: 'mapseller',
    reactsToChoice: 1,
    choices: [
      {
        label: "Buy her half: lose 20 gold. It's enough to find the island. Add a card of your choice from three.",
        effects: [{ kind: 'gold', amount: -20 }, { kind: 'add-choice', options: 3, filter: { source: 'pool' } }],
      },
      {
        label: "Take a message to her sister: they make up, and pay you for your trouble. Gain 20 gold.",
        effects: [{ kind: 'gold', amount: 20 }],
      },
    ],
  },
  {
    id: 'ev2-island-moved',
    floors: ISLANDS,
    reactingSpeakerId: null,
    reactsToChoice: null,
    choices: [
      {
        label: "Stay on until she stops: there's time to sort through your pack. Remove a card of your choice.",
        effects: [{ kind: 'remove-choice', upTo: 1, atLeast: 1 }],
      },
      {
        label: "Swim back to the ship: you pick a pearl oyster off her shell first. Gain 20 gold.",
        effects: [{ kind: 'gold', amount: 20 }],
      },
    ],
  },
  {
    id: 'ev2-crew-of-xu-fu',
    floors: ISLANDS,
    reactingSpeakerId: 'xufu',
    reactsToChoice: 0,
    choices: [
      {
        label: "Let some of them stay: lose 30 gold for their keep, and remove up to two cards of your choice.",
        effects: [{ kind: 'gold', amount: -30 }, { kind: 'remove-choice', upTo: 2, atLeast: 0 }],
      },
      {
        label: "Ask if any of hers want to leave: add a common card of your choice from three.",
        effects: [{ kind: 'add-choice', options: 3, filter: { source: 'pool', rarity: 'c' } }],
      },
    ],
  },
  {
    id: 'ev2-roc-egg',
    floors: ISLANDS,
    reactingSpeakerId: null,
    reactsToChoice: null,
    choices: [
      {
        label: "Keep it warm until the mother comes back: she leaves you a diamond. Gain 30 gold.",
        effects: [{ kind: 'gold', amount: 30 }],
      },
      {
        label: "Take one of her feathers and go: add a random card from your pool.",
        effects: [{ kind: 'add-random', filter: { source: 'pool' } }],
      },
    ],
  },
  {
    id: 'ev2-sailors-on-the-reef',
    floors: ISLANDS,
    reactingSpeakerId: 'ghostsailor',
    reactsToChoice: 0,
    choices: [
      {
        label: "Offer to carry their letters home: they give you what's in their pockets. Gain 20 gold.",
        effects: [{ kind: 'gold', amount: 20 }],
      },
      {
        label: "Tell them there's room on the ship: one of them comes with you. Add a random black Spirit card.",
        effects: [{ kind: 'add-random', filter: { source: 'catalog', color: 'B', subtype: 'Spirit' } }],
      },
    ],
  },
  {
    id: 'ev2-crab-general',
    floors: PALACE,
    reactingSpeakerId: 'crabgeneral',
    reactsToChoice: 1,
    choices: [
      {
        label: "Say two: she feels sorry for you and waves you in. Nothing changes.",
        effects: [],
      },
      {
        label: "Say eight: she salutes and sends a guard with you. Add a random blue Beastkin card.",
        effects: [{ kind: 'add-random', filter: { source: 'catalog', color: 'U', subtype: 'Beastkin' } }],
      },
    ],
  },
  {
    id: 'ev2-box-stay-shut',
    floors: PALACE,
    reactingSpeakerId: 'otohime',
    reactsToChoice: 1,
    choices: [
      {
        label: "Open it: white smoke comes out, and now you have one grey hair. Change a random card into another card of the same rarity.",
        effects: [{ kind: 'transform-random' }],
      },
      {
        label: "Leave it tied: she is so pleased that she gives you coins as well. Gain 25 gold.",
        effects: [{ kind: 'gold', amount: 25 }],
      },
    ],
  },
];
