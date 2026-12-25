<!-- source-of-truth: src/data/cards/pearls-and-plunder.ts, src/data/cards/pearls.ts, src/engine/pearls.ts, docs/rules.md, docs/plan-road-to-2.0.md · last-verified: 2026-12-25 · set identity brief, approved by the owner on 2026-12-24 and kept as the record of what was approved; the game files are the source for every card and number -->

# Pearls and Plunder: set brief

The small set for 2.1: 150 cards about pirate crews, drifting islands and a dragon court, played as a fun fantasy adventure. Plunder and Hoard are the two mechanics. It comes out before Story Act 2, which uses the same cast. The card list is in [pearls-and-plunder-cards.md](pearls-and-plunder-cards.md).

## What the owner ruled

**2026-12-24:**

- **The act.** Act 2 (in 2.2) is a sea voyage: a harbor, the drifting islands, then the Dragon Court, with Ao Guang the Dragon Queen as the boss. The Jin court moves to Act 3.
- **The order.** The set launches before the act, on purpose.
- **The tone.** "Daylight is key. We're aiming for 'Fun Fantasy Adventure' in this set, not steeped horror."
- **The cast** is mixed: "we should mix any sea-faring lore in."
- **The name** is Pearls and Plunder.
- **No worshipped goddesses.** Mazu and others people still pray to stay out.
- **The release** has boosters, one black and red theme deck, and gauntlet rungs 29 (Zheng Yi Sao) and 30 (Ao Guang).
- **Pearls** come in five kinds, have a limit of their own, and are unique: one of each kind. The Mist Pearl taps a creature. A spare is sold for 1 life.
- **The Festival Dragon**, an artifact dragon that gets a different buff from each kind of Pearl, was the owner's idea.
- **The 150 cards** were locked from about 190 candidates, with the best cards that were cut kept in reserve.

**2026-12-25:**

- **Eight balance changes** after the balance lab (below).
- **Pearls on the board** are a five-color circle in the corner that glows and opens a window, not a tray of sockets.
- **The set icon** is crossed cutlasses and a pearl.
- **Six achievements** for the set, listed in `src/meta/Achievements.ts`.

## The world

Every sea in every sailor's story meets in one place, so a Greek witch, a Chinese pirate admiral and an Irish sea queen can chase the same treasure. That treasure is pearls, and all of them belong to the Dragon Queen.

Think treasure maps, boarding ropes, storms that pass, and islands with something odd on them. Ghosts and monsters are allowed when they are a surprise or a joke. Nothing is drowned, rotting or hopeless, because Drowned Deep already covers that.

| Group | Creatures | Who they are |
| --- | --- | --- |
| The crews | 40 | Captains, boarders, gunners, smugglers, navigators, harbor guards, ship's cats |
| The islands | 28 | Castaways, witches, turtles, otters, seals, gulls, giant birds |
| The Dragon Court | 26 | Dragon ladies, storm bringers, pearl keepers, crab generals and shrimp soldiers |

Crab generals and shrimp soldiers are the Dragon King's army in Chinese stories. They are Beastkin, so Yutu can use them. The counts are the plan the cards were written to.

## The cast

Everyone is an adult woman, as always, so Sinbad, Xu Fu, Ao Guang and Ao Bing change. None of the 17 had a card before.

| Legend | Colors | Rarity | Her story |
| --- | --- | --- | --- |
| Zheng Yi Sao | B/R | UR | Ran a fleet reported at over 800 ships. Act 2 elite. |
| Teuta of Illyria | W/R | SSR | The queen whose raiders brought Rome to war. Act 2 elite. |
| Grace O'Malley | G/W | SSR | Commanded about 20 ships off the west of Ireland. |
| Sayyida al-Hurra | W/B | SSR | Governor of Tétouan and ally of the corsair Barbarossa. |
| Jeanne de Clisson | B | SSR | Went to sea to avenge her husband, in black ships with red sails, or so the story goes. |
| Artemisia of Halicarnassus | U | SSR | Admiral at Salamis who sank a ship on her own side to escape. |
| Anne Bonny | R | SR | Caribbean pirate. She and Mary Read work best together. |
| Mary Read | W | SR | Sailed and was captured with Anne Bonny. |
| Sinbad of the Seven Voyages | U/G | UR | Landed on an island that turned out to be a whale. |
| Calypso of Ogygia | B/G | UR | Kept a sailor on her island for seven years. |
| The turtle who carries Penglai | W/U | UR | A giant turtle with an island on her back. Beastkin. |
| Xu Fu | U | SR | Sent to find the elixir of life. Never went home. |
| Ao Guang | U/R | UR | Dragon Queen of the Eastern Sea. Act 2 boss. |
| Otohime | W | SSR | The dragon princess who gives a guest a box she must not open. |
| The Dragon Daughter of Dongting | G | SR | Sent a letter home and was rescued by her family. |
| Ao Bing | R | SR | Ao Guang's third child, and the hothead of the court. |
| The Festival Dragon | Colorless | UR | A dance dragon that came to life and chases every Pearl. |

Circe is an Act 2 elite too. She and Gan Ning already have cards and are not reprinted.

**Lore for spells, artifacts and other creatures:**

- **Sinbad's voyages:** the whale island, the roc and its egg, the Valley of Diamonds, the Old Man of the Sea.
- **The Dragon Palace:** coral walls, a garden for each season, the two jewels that raise and lower the tide, the box that must stay shut.
- **Sailors' beliefs:** the lucky black ship's cat, the albatross, St. Elmo's fire, whistling up a wind, no bananas aboard, and the ship sprite who helps the crew.
- **Pirate standards:** the map with a missing piece, the ghost ship, the parrot, the kraken, the sea serpent. The kraken should be big and grumpy, not a horror.

## Mechanics

**Plunder:** whenever this deals combat damage to a player, create the Pearl named on the card.

**Pearls:** artifact tokens. Each one costs {2} and a tap to use, has one effect, and is then severed.

| Pearl | Color that makes it | Effect |
| --- | --- | --- |
| Tide | Blue | Draw a card |
| Ember | Red | Deal 2 damage to target creature |
| Jade | Green | Mark target creature you control twice |
| Mist | White | Tap target creature an opponent controls |
| Night | Black | Your opponent loses 3 life |

**Hoard:** you get the bonus while you control a Pearl of any kind.

**Rules the cards were written against:**

- A hit makes one Pearl, however much damage it does.
- One Pearl is enough for Hoard. Nothing counts how many you have, because Brass Court will count artifacts. Only the Festival Dragon cares which kinds they are.
- Every common and rare Hoard card is worth playing with the bonus off.
- No common has both Plunder and Skyborne. It would connect nearly every turn.
- No card has both Plunder and Twin Blades, which would hit twice.
- Each color makes a second kind of Pearl on a few cards, so a one-color deck is not stuck with one.
- **Left out:** stealing an opponent's Pearls, and Pearls that make mana. Both would be engine features, and small sets do not carry one.

Marks, Foresee, Empower and Duty return in small numbers. All 13 keywords appear at least once.

**Why {2}.** With Medium AI, 100 games at each price, a deck with 8 Plunder creatures, 5 creatures that make a Pearl on arrival and 4 Hoard dragons won 51% either way. At {1}, 65% of Pearls were used and the dragons' bonus was on for 30% of turns. At {2} it was 47% and 53%.

**Why one of each is safe.** In 70 Medium games a row, a deck that made one kind of Pearl wasted 54% of them as duplicates. Two kinds wasted 39%, three 25% and five 16%.

## The cards

150 cards: 74 commons, 45 rares, 14 SR, 10 SSR and 7 UR. By type: 94 creatures, 17 rituals, 17 charms, 14 artifacts and 8 enchantments.

| Color | Cards | Its job in this set |
| --- | --- | --- |
| Red | 30 | Boarders and gunners, plus storm dragons |
| Blue | 26 | The Dragon Court: card draw, tides, taps |
| White | 24 | Harbor guards, sworn crews, crab and shrimp soldiers |
| Black | 24 | Smugglers, cutthroats, friendly ghosts |
| Green | 24 | Islands: castaways, turtles, big sea beasts |
| Two colors | 14 | Eight of the legends, six others |
| Colorless | 8 | Maps, ships, treasure |

**The balance lab's eight changes**, approved by the owner on 2026-12-25: Lady of Seven Daggers is 3/1. Judged by the Harbor Court gains 1 life. Zheng Yi Sao is 4/5. The Festival Dragon is 4/4. Message in a Bottle costs {U}. Storm-Glass Navigator is 2/3. Fog-Bell Navigator is 3/4. The Dragon Court Convenes costs {2}{U}.

## What Act 2 needs

The set comes out first, so the cut protected the cards Act 2 will rely on. Each heroine should find at least 15 cards for her deck.

| Heroine | Colors | What they are |
| --- | --- | --- |
| Guan Yu | W/R | Human boarders and guards with Plunder |
| Persephone | B/G | Island plants, ghosts, creatures that make a Pearl when they arrive |
| Yutu | W/U | Beastkin: crabs, shrimp, otters, seals, gulls, turtles |

Zheng Yi Sao, Teuta and Ao Guang each need enough strong cards in their colors to fill a Story deck.

## Art direction

- **Daylight first.** Most cards are in full sun, golden evening or bright moonlight. Storms have a break in the clouds.
- **One palette for each group.** Crews get sun-bleached canvas, brass and red. Islands get turquoise water, white sand and deep green. The Dragon Court gets coral, pearl white and jade.
- **The palace is lit.** It has coral walls, lanterns and fish swimming past the windows. If a picture could pass for Drowned Deep, it gets redone.
- **Pearls glow warm.** Each kind has its own color and a mark inside it, so they can be told apart at token size without relying on color.
- **Few ships up close.** Decks, ropes and railings frame the characters, and whole ships stay in the distance. Only two or three cards are about a ship.
- **Every captain dresses for her own time and place.** Teuta, Sayyida al-Hurra and Zheng Yi Sao should not share a costume or a tricorn hat.

## Risks to watch

- **Plunder helps whoever is ahead.** The lab found a mild effect: the side that connected first won about 3.6 points more often.
- **More Beastkin make older Beastkin lords better.** The dragons are typed Draconic and not Beastkin, so the lords don't boost them.
- **Real women from many cultures.** Each legend is drawn in charge of her own story, with the costume checked against her period.

## Sources

- **Pirates:** [Seven notorious women pirates](https://www.worldhistory.org/article/1884/seven-notorious-women-pirates/), [Sayyida al-Hurra](https://www.wikiwand.com/en/articles/Sayyida_al_Hurra), [Jeanne de Clisson](https://en.wikipedia.org/wiki/Jeanne_de_Clisson), [Artemisia](https://en.wikipedia.org/wiki/Artemisia_I_of_Caria)
- **Islands:** [Sinbad](https://encyclopedia.com/humanities/news-wires-white-papers-and-books/sinbad-sailor), [Calypso](https://en.wikipedia.org/wiki/Calypso_(mythology)), [the turtle mountains](https://en.wikipedia.org/wiki/Fanghu), [Xu Fu](https://en.wikipedia.org/wiki/Xu_Fu)
- **Dragon Court:** [Ao Guang](https://en.wikipedia.org/wiki/Ao_Guang), [the Dragon Palace](https://en.wikipedia.org/wiki/Dragon_Palace), [the tide jewels](https://en.wikipedia.org/wiki/Tide_jewels), [the Dongting tale](https://en.wikipedia.org/wiki/Tale_of_the_Transcendent_Marriage_of_Dongting_Lake), [shrimp soldiers and crab generals](https://hbreader.org/words/162059.html), [the dragon dance](https://www.nationsonline.org/oneworld/Chinese_Customs/dragon_dance.htm)
- **Sailors' beliefs:** [Sailors' superstitions](https://en.wikipedia.org/wiki/Sailors%27_superstitions)
