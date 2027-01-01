<!-- source-of-truth: docs/expansion-checklist.md, docs/plan-road-to-2.0.md · last-verified: 2026-12-31 · set identity brief; the owner answered its four questions and took the card list and picked the art looks on 2026-12-31. The set icon and the shop line are still proposals -->

# Dust and Silver: set brief

2.9 is a small set of 150 cards about sheriffs, outlaws, cowhands and tall-tale beasts at the end of the railroad. Its new mechanic is Call Out, and Snare returns from 2.8. The owner answered the brief’s questions and took the card list on 2026-12-31. This file is the record: “you” is the owner and “I” is Claude. The cards are in [dust-and-silver-cards.md](dust-and-silver-cards.md). The [working copy](https://claude.ai/artifact/MPd9vL58oydwnyHRVzxLpJ) opens for the owner only.

## What you decided

- **W1 B.** The set is called Dust and Silver. It was planned as the wild frontier. It plays in an invented desert territory, with real people of the old West as guests.
- **W2 A.** The set is Small, 150 cards, with Snare as its second mechanic.
- **W3 A.** Eight real men are drawn as women, as with the game’s Hades and Liu Bei: Bass Reeves, Doc Holliday, Wild Bill Hickok, Butch Cassidy, Nat Love, Joaquín Murrieta, Black Bart and Johnny Appleseed.
- **W4 A.** The set ships with one theme deck, a Darlings deck, two rivals, six achievements, a card back and a playmat.
- **The cards.** You took my 150 suggestions as they stood.
- **Earlier:** Call Out is the set’s mechanic (2026-12-28).

## The world

The railroad has just reached a desert territory with silver mines, cattle country and very little law. Four groups want different things from it.

| Group | Colors | Cards | What it is about |
| --- | --- | --- | --- |
| The law | White and blue | 34 | Sheriffs, judges, detectives and telegraph clerks. They make Deputies and call out trouble |
| The outlaws | Black, red and blue | 43 | Robbers, card cheats and gunfighters. They attack fast and set Snares |
| The open range | Red, green and white | 43 | Cowhands, rodeo riders, miners and herds. They make Mustangs |
| The tall tales | Green, with others | 21 | Paul Bunyan, Pecos Bill and the beasts lumberjacks told stories about. Large creatures |

The other nine cards are neutral gear and places.

The set has no Native characters, nations or sacred stories. The old West can’t be told well without them, and a few cards in a set about duels would not do them justice. It also has no gears and goggles, because that was The Brass Court.

## Mechanics

### Call Out

> When this attacks, you may choose target creature your opponent controls. It blocks this creature this turn if able.

- It is on 23 cards, mostly white, red and green. 18 of them have it printed as a keyword, and the rest grant it or refer to it.
- It lets a strong attacker pick her fight, or pulls the opponent’s only blocker away from everyone else.
- It targets, so creatures with Untouchable can’t be called out.
- It is a named mechanic of this set, not a fourteenth keyword that every later set has to carry.

In quick test games (Medium AI, 800 games a row, give or take 3.5 points) Call Out added nothing to the win rate when it was used only on attacks the AI already makes. When the AI attacked more often to use it, it won 44.5%. For comparison, +1/+0 on the same creatures won 58%. So the AI has to learn when to call, and the price is a first estimate until it does.

### Snare returns

11 cards are Snares. The rules and the wording belong to 2.8, The Midnight Circus. If 2.8 changes them, these cards change too.

### Older mechanics, tribes and tokens

- Skim is on 5 cards, Provoked on 6 and Duty on 11. All 13 keywords appear at least once.
- Outlaw (17 creatures) and Lawkeeper (14) are new types that card text names, so both go into `src/data/axes.ts`.
- Two tokens: the Deputy, a white 1/1 Human Lawkeeper, and the Mustang, a 2/2 Horse. Each has cards that make it.

## The cast

The set has 26 legends, and every pair of colors has at least one. Dates of death without a link are from general reading and still have to be checked.

### Real women

| Legend | Color | Rarity | Who she is |
| --- | --- | --- | --- |
| Calamity Jane | Red | UR | Rider, scout and storyteller |
| [Annie Oakley](https://en.wikipedia.org/wiki/Annie_Oakley) | White, red | UR | Exhibition shooter. Died November 3, 1926, so she only just passes the 100-year rule |
| Belle Starr | Black, red | UR | Horse thief |
| Esther Morris | White | SSR | The first woman to be a justice of the peace in America |
| Mary Ellen Pleasant | Blue | SSR | San Francisco investor and abolitionist |
| Kate Warne | White, blue | SSR | The first woman detective in America |
| Stagecoach Mary | Green, white | SSR | Mary Fields, the first Black woman on a star mail route |
| Phoebe Couzins | White | SR | A lawyer, and the first woman to be a U.S. marshal |
| Eleanor Dumont | Blue | SR | Ran card tables in the mining camps |
| Kitty LeRoy | Blue, red | SR | Dancer, card player and saloon owner |
| Nellie Cashman | Green, white | SR | Fed and rescued miners |

### Real men, drawn as women

| Legend | Color | Rarity | Who she is here |
| --- | --- | --- | --- |
| Bass Reeves | White | UR | Deputy marshal, born enslaved, credited with over 3,000 arrests |
| Doc Holliday | Blue, black | UR | The dentist who gambled |
| Black Bart | Black | SSR | The stagecoach robber who left poems |
| Joaquín Murrieta | Red | SSR | The outlaw of the Gold Rush, grown into legend |
| Wild Bill Hickok | White, black | SSR | Lawman and gambler |
| Johnny Appleseed | Green | SR | Planter of orchards |
| Nat Love | Red, green | SR | Cowhand and rodeo champion, born enslaved |
| [Butch Cassidy](https://www.history.com/articles/the-mysterious-deaths-of-butch-cassidy-and-the-sundance-kid) | Black, red | SR | Outlaw. Usually said to have died in Bolivia in 1908, but some of the family claimed 1937 |

### Tall tales

Paul Bunyan (green, UR), Pecos Bill (red and green, UR), Babe, the Blue Ox (green, SSR), Sally Ann Thunder Ann Whirlwind (green, SSR), Slue-Foot Sue (green and blue, SSR), The Hodag (green, SR) and The Hidebehind (black and green, SR).

## The cards

| Color | Cards | What it does in this set |
| --- | --- | --- |
| White | 26 | Deputies, Call Out, holding creatures down |
| Blue | 24 | Drawing cards, looking ahead, Snares |
| Black | 23 | Removal, draining life, Outlaws |
| Red | 24 | Fast attackers, Call Out, damage |
| Green | 26 | Large creatures, Mustangs, extra lands |
| Two colors | 17 | At least one legend for every pair |
| Colorless | 10 | Railroad, saloon and trail gear |

- **Rarity:** 7 UR, 10 SSR, 14 SR, 45 R and 74 C.
- **Types:** 97 creatures, 14 rituals, 11 charms, 11 Snares, 9 artifacts that are not creatures and 8 other enchantments.
- **Checks done:** the game’s own rules check accepts all 181 cards. None is identical to a card in the game or in the lists for 2.4 to 2.8 and 3.0. No name is taken by the game, by those lists or by Magic, checked on December 31 against the full list from your PC.

## What ships with the set

You approved the items with W4. The names, the shop texts, the achievement goals and both deck lists are in [dust-and-silver-decks.md](dust-and-silver-decks.md). The shop line is still a proposal.

| Item | Plan |
| --- | --- |
| Booster | Yes, with a painted pack front and a set icon |
| Theme deck, 500 gold | Three Thousand Arrests, white and red: Bass Reeves, Deputies and fast riders who call out blockers |
| Darlings deck | The Most Reckless Rider, red, led by Calamity Jane |
| Rivals | Belle Starr (black and red) and Pecos Bill (red and green), on rungs 45 and 46 if every set before this one adds two |
| Achievements | Own 25%, 50% and all of the set, own every UR, every Call Out card and every Snare |
| Card back and playmat | One of each |
| Story Mode | No tie to a planned act |
| Land style, sweep persona | No |

**Shop line:** Sheriffs, outlaws, and the beasts of the tall tales.

## The art

There are 175 prompts, for every card, both tokens, two pack fronts, four set icons, two card backs and a playmat. The pictures are drawn on your PC with your GPT plan, one set at a time.

**The looks.** The seven unique rares were drawn in three looks first, and you picked a mix: “Outlaws in A, Most in B, select UR and special cards in C?” The cards in each look are my split:

- **Look A, lamplight (55 cards):** close, dark and rich, like the Three Kingdoms cards. Belle Starr, Doc Holliday, and all the other outlaws, gamblers, ghosts and night scenes.
- **Look B, big country (85 cards):** a story scene with a lot of sky and land, like Core Set II. Paul Bunyan, Pecos Bill and everyone else.
- **Look C, high noon (10 cards):** clear, bright daylight, like Pearls and Plunder. Bass Reeves, Calamity Jane, Annie Oakley, Wild Bill Hickok, Cleared Main Street, Called into the Street, Sheriff of the Mining Town, Fast-Riding Deputy, Silver Spurs and The Golden Spike.

Each card gets its own sky and place. The first pictures repeated the same sun, mesa and bridge, because the same description of the territory was in every prompt.

**Every picture follows these rules:**

- Everyone is an adult woman, also the people who were men in history or in the story. No design copies a portrait of the real person.
- Bass Reeves, Mary Fields, Mary Ellen Pleasant and Nat Love were Black and are drawn so. Joaquín Murrieta is Mexican.
- No gun points at the viewer, and there is no blood.
- Signs, posters and papers are blank.

## Risks and what the build costs

- **The AI and Call Out.** Teaching it when to call is the largest piece of work in this set. Until then the price of 23 cards is an estimate.
- **Snare belongs to 2.8.** Eleven cards wait for it.
- **Prices of team effects.** The scorer rates them too low, so Gold Fever, Town Charter, Spring Roundup and Telegraph Line across the Territory look weaker than they are. The balance lab decides.
- **Butch Cassidy’s date of death** is disputed. If that bothers you later, the card can take another outlaw’s name.

## Expansion checklist

Every line of the repo’s [expansion checklist](../../expansion-checklist.md), marked in, out or later. In means it is part of this set’s work. Lines that wait for you say so.

### 1. Decide in the brief

- **In:** size and rarity counts, 150 cards (W2, answered)
- **In:** the name, world and tone (W1, answered). **Waits for you:** the shop line
- **In, settled:** the new mechanic, Call Out
- **In, done:** all 13 keywords, with Snare, Skim, Provoked and Duty returning
- **In, done:** color pie, tribes, legends and tokens
- **In:** one theme deck and Calamity Jane’s Darlings deck (W4, answered), both drafted
- **In:** two Gauntlet rungs (W4, answered)
- **In:** six achievements (W4, answered), with names and goals
- **Out:** cards for the Story heroines
- **In:** card back and playmat (W4, answered). **Out:** a land style and a sweep persona
- **In, done:** the card list, 150 cards and 31 in reserve
- **In, done:** the brief and the list saved in the repo

### 2. Rules and AI

- **In:** engine rules and tests for Call Out. Older shop decks must play move for move as before
- **In:** decide on the replay version once the target choice on attack is built
- **In:** the AI uses Call Out on Easy, Medium and Hard. Measure how often
- **In:** the power scorer, the Draft bots and the usage audit know it
- **In:** glossary entry, icon and generated card text
- **In:** the Duel shows who was called out, on desktop and phone, at the largest text size and in high contrast
- **In:** the Forge can build it
- **In:** rules, keyword, card-building and AI docs

### 3. Cards and the set itself

- **In:** an off switch before anything else
- **In:** the set’s id, title and shop line
- **In:** the card file, with ids that start with ds-, and the two tokens
- **In:** a test that holds the card and rarity counts, and that the switch hides everything
- **In:** Outlaw and Lawkeeper as tribes that card text names
- **In:** attack effects for every creature
- **In:** the duplicate check again, once the lists for 2.4 to 2.8 are final

### 4. Art

- **In, done:** the look, a mix you picked from the seven unique rares
- **In, done:** prompts for every card, creatures or not
- **Later:** art bible entries for every creature and token
- **In:** a picture for every card and token, each checked at full size before you see it
- **In:** a look at every full-art face
- **In, waits for you:** your review of the pictures, the set icon and the pack front

### 5. The shop

- **In:** the booster, its price and its New chip
- **In:** the pack front in the shop and in the pack opening
- **In:** the theme deck at 500 gold, with some SR or better cards, its shop text and featured cards
- **In:** a pack test: only this set’s cards, all of them reachable, at the shown rates

### 6. Things to win and play against

- **In:** the achievements
- **In:** two rivals, each with a Warchest deck, a Darlings deck, a portrait, a personality and a title
- **In:** the set’s Darlings deck, measured against the others
- **In:** gold for the two new rungs, and the highest rung in the play-stats Worker
- **Later:** whether the rivals join Story’s endless run
- **Out:** changes to the heroines’ starter decks and rewards
- **In:** the card back and the playmat, hidden until the set is live

### 7. Balance

- **In:** a balance lab with the set mixed into the live pool. You approve card changes
- **In:** the theme deck against the older shop decks, and each rival at 200 seeds
- **In:** the quick sweep, two passes. You approve card changes
- **In:** the collection pace with the larger pool

### 8. Release day

- **Later:** redeploy the play-stats Worker, turn the switch on, update the tests that name the newest set, run the doc check, open the game on desktop and phone, and write the release notes and status lines
- **Later, waits for you:** a trailer, screenshots and store listings
