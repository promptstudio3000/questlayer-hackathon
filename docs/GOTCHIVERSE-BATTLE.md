# Gotchiverse layer: the Great Battle and Gate Siege

Status: local build, one player, step 6 of the games roadmap. Numbers are tuning proposals until the owner confirms
them; the owner approved the plan of the Great Battle on 21 Nov 2026 (a weekly raid at a fixed hour, the fund a
tenth of the layer's share of the yield, half paid when the Portal falls, the square root of what each defender
gave, nobody left with nothing, wild beacons dark for a day after a fall, towers paid from the bank).
Companions: `docs/GOTCHIVERSE-GAMES.md` (Gate Siege is also a practice game of the Guild), `docs/GOTCHIVERSE-POUCH.md`
(the bank and the war chest) and `docs/GOTCHIVERSE-ECONOMY.md` (the daily budget the fund is taken from).

## The week

| When (Europe/Prague) | What happens |
| --- | --- |
| Every day | The day's budget of the layer is laid out. A tenth of it (`BATTLE.fundShare`, 10 %) goes to the fund of the defence before coins, treasures, the offering pot and rain. |
| Every deposit | The Portal keeps a tenth of every deposit in its war chest (step 5). Explorers may give more from their bank in the hall. |
| Saturday 20:00 | The warning: the countdown chip appears on the world and the games sheet asks explorers to bank their Alchemica. |
| Sunday 20:00 to 20:30 | The raid. Every explorer in the hall of the Great Portal may defend one gate in Gate Siege. A gate begun in the window may be finished up to 20 minutes after it closes. |
| Sunday 20:50 | The gates are counted and the fund is paid (the first request after the grace settles the raid). A fallen Portal leaves the wild beacons dark for 24 hours. |

The clock is the zone's own (`Intl`, so the summer hour moves the raid with it); the screens show the time on the
explorer's clock. A raid that closed before the Great Battle came to a world is never counted (`b.since`).

A local world (a simulated reward source) may **summon the raid now** from the games sheet. The coming week's raid
is then brought forward to the moment, and it is counted as soon as its gate is finished, so the whole week can be
tried in one sitting. A live source refuses the summons.

## One gate: Gate Siege

Engine: `server/layer/siege-game.mjs` (pure, deterministic, integer; shared by browser and server). Screen:
`src/layer/games/SiegeStage.tsx` and `siege-art.ts`. The field is 9 columns by 13 rows: the rift at the top,
the gate of the Portal at the bottom.

- **The way.** Ground Lickquidators walk the shortest way left open (breadth-first over the cells). A stone costs
  1 FUD and gives nothing back when it is taken away. A stone that would close the way is refused ("It would close
  the way"), and so is a stone laid where a Lickquidator walks. A maze of stones makes the walk long: the straight
  way is 12 steps, the average defender's two walls make it 29, an expert's full maze 43 to 52.
- **Four towers.** A tower stands on a stone (on bare ground its stone is paid with it). Three levels each.

  | Tower | Level 1 | Level 2 | Level 3 | Does |
  | --- | --- | --- | --- | --- |
  | Thrower (FUD) | 10 FUD | 14 FUD, 3 ALPHA | 22 FUD, 6 ALPHA, 1 KEK | Hits ground and air: 6 / 11 / 19 every 12 / 11 / 10 ticks |
  | Burner (FOMO) | 12 FOMO | 14 FOMO, 4 ALPHA | 22 FOMO, 6 ALPHA, 2 KEK | Fire on the ground only, with a blast: 8 / 14 / 24 every 28 / 26 / 24 ticks |
  | Prism (ALPHA) | 6 ALPHA | 8 ALPHA, 4 FOMO | 12 ALPHA, 6 FOMO, 1 KEK | A quick beam that slows, and unveils the hidden within its sight |
  | Chime (KEK) | 2 KEK | 3 KEK, 3 ALPHA | 5 KEK, 5 ALPHA | Quickens its neighbours by 20 / 35 / 50 % (at most 100 % on one tower) |

  A dismissed tower gives back half of what it cost; its stone stays.
- **Twenty waves.** The first comes after 30 s, then one every 30 s whatever the field holds, so waves overlap; a
  wave whose last foe has come may be called early. Lickling, Lick and Longtongue (quick) come first; Ironhide
  (armour 4, two bites), Gulpwing (flies straight over the maze), Murklick (hidden: only a Prism's sight shows it),
  Slobbermend (mends its neighbours) and Splitmaw (falls apart into two Licklings) join from waves 4 to 9. The
  twentieth wave brings the Lickquidator King (900 hp, armour 3, ten bites). Foes are tougher with every wave: 8 % more health than in the first, wave after wave.
- **The gotchi's spirit bolt.** A tap on a Lickquidator hurls a bolt: 10 harm (2 more for every wave held) and a
  short slow, once every 2.5 s.
- **The Portal.** Twenty hearts. Every foe that reaches the gate bites. When the hearts are gone the gate is
  broken; when the twentieth wave is cleared the gate holds.
- **The purse.** A gate begins with 20 FUD and 10 FOMO of the Guild. Every banished foe drops a little (the King
  10 FUD, 10 FOMO, 5 ALPHA, 2 KEK) and every wave held adds 3 FUD, 2 FOMO, ALPHA on even waves and KEK on every
  fifth. The purse is the Portal's: it never goes home.
- **The bank.** In the Great Battle a tower the purse cannot pay is paid from the defender's bank, a kind at a
  time (`fromBank`). A practice gate has no bank.

Score: the points of the banished foes, and 20 for every heart left at dawn.

### On the screen

- The field is drawn in the pixel art of Portal Watch (`createSiegeArt` extends it): stones, the four towers in
  their colours, footprints along the way, the Portal with a ring for the shield. On a wide screen the field lies
  on its side. The HUD shows the hearts and the shield, the purse, the bank (or "Practice"), the wave and the
  length of the way.
- A tap on the ground takes a cell in hand; the bar under the field then offers a stone (or Take away), the four
  towers with their prices (a price the funds cannot meet is marked), upgrade and dismiss for a tower, and X. When
  a stone is refused the button says why. A tap near a Lickquidator hurls the bolt.
- Keys: arrows move the cell, Enter acts, B lays a stone, 1 to 4 raise a tower, U upgrades, S dismisses, Space
  hurls the bolt, N calls the next wave. Escape pauses. Double pace is a toggle in the bar.
- With reduced motion the screen does not shake.

### What the server checks

- The record is orders only (`<ticks since the last><k|t|b|p|c|u|s|z><cell>` or `<ticks>n`), parsed strictly
  (at most 60,000 characters). Every order must be valid at its tick and the record must end the run; otherwise
  the whole record is refused.
- A gate cannot end sooner than its ticks take (50 ms each) at double pace, less 1.5 s of slack.
- Practice (`game-start {game: "siege"}`) pays nothing: it records the best score and the most waves held.

## The works of the war chest

The war chest (`w.defence`) raises three works for every defender of a raid. Their levels are fixed when the first
gate of the raid is taken, and the chest pays for them once the raid has been counted.

| Work | One level costs | Gives every defender | Highest |
| --- | --- | --- | --- |
| The Wall | 25 FUD | 1 more heart | 10 |
| The Watchtowers | 20 FOMO and 5 ALPHA | 6 FUD, 4 FOMO and 1 ALPHA more in the purse | 5 |
| The Shield | 10 KEK | 1 bite the Portal does not feel | 5 |

Explorers give to the chest from their bank in the hall (`battle-give`, ten at a time on the screen). A gift counts
towards the giver's share of the fund.

## The fund and its payout

- **The gates.** The Portal holds when at least half of the gates defended in the raid held. A raid nobody defended
  falls (`BATTLE.undefendedFalls`, a proposal still open with the owner).
- **The pot.** The whole fund when the Portal holds, half of it when it falls. Nothing is burned: what is not paid
  waits in the fund for the next raid.
- **Points.** 10 for every wave weathered, 50 for a gate held, and the Alchemica the towers took from the bank and
  every gift of that week by weight (FUD 1, FOMO 2, ALPHA 4, KEK 10, `ALCHEMICA_WEIGHT`).
- **Shares.** Every defender who finished a gate gets 1 QGOLD first while the pot lasts; the rest goes by the
  square root of points (rounded down, the remainder stays in the fund). QGOLD moves only through `source.credit`,
  with a receipt `battle:<raid>:<player>` for each payout.
- **The dark.** A fallen Portal leaves the wild beacons dark for a day: their ways close, only the way to the Court
  still answers (`DARK_NOTE`).

## Measured

`scripts/simulate-gotchiverse-siege.mjs` plays 24 seeded defences of four kinds of defender with the real engine:
open (no maze, towers beside the way, no bank), average (two walls with towers on them, a day of banking in the
bank), expert (a full winding maze, no bank) and thrifty (the average layout, but it never touches its bank). The
week's works are estimated as 2 hearts, a shield of 3 and 18 FUD, 12 FOMO, 3 ALPHA in the purse; a day of banking
as 100 FUD, 100 FOMO, 50 ALPHA, 50 KEK.

| Defender | With a week's works | Without works |
| --- | --- | --- |
| Open | 3 of 24 held, 17.4 waves | 0 of 24, 10.7 waves |
| Average | 24 of 24 held, 21.6 hearts left, bank paid 203 | 24 of 24, 10.0 hearts, bank paid 221 |
| Expert | 16 of 24 held, 10.6 hearts, 11.6 minutes | 10 of 24, 15.2 waves |
| Thrifty | 0 of 24 held, 14.3 waves | 0 of 24, 9.8 waves |

So a gate without a maze falls, a maze alone is not quite enough, and a maze with a day's bank behind it holds:
the bank is the drain the plan asked for. A held gate takes about 11.5 minutes at normal pace.

## State and actions

- `w.battle = {fund, defences{raid: {player: {at, finished, waves, held, hearts, fromBank, score}}}, gifts, works, done, order, early, closedUntil, dark, since}`; the last 8 results are kept.
- `p.siege` is the gate an explorer has begun (seed, setup, end of its window); `p.lastGate` the last one finished.
- Actions through `POST /layer/gotchiverse/action` (prefix `battle-`): `battle-summon` (local worlds only),
  `battle-start` (the window is open, in the hall, once a raid), `battle-finish {round, orders}`,
  `battle-give {kind, amount}` (in the hall, from the bank) and `battle-seen {key}`.
- The state gains `battle` (`BattleView` in `server/layer/gotchiverse-battle.d.mts`): phase and times, the fund,
  the chest and its works, the explorer's part, an open gate, the last result and how long the beacons stay dark.
- Screens: the chip and the card on the world (`src/layer/BattleHud.tsx`), the block of the Great Battle on the
  Siege tab of the games sheet (`src/layer/games/Battle.tsx`) and the war chest in the Bank tab
  (`src/layer/Bank.tsx`).

## Not built yet

The hero with Aarena moves on the field, playing as a Lickquidator, a squad bonus, networked defences of the same
raid (step 7), sound. A gate left in the middle may be begun again from its first wave until the window and the
grace end; the record of the gate is checked only when it is finished.
