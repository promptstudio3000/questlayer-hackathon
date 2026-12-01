# Gotchiverse layer: Guild games

Status: local build, one player, six games, played only on safe ground. Numbers are tuning proposals until the owner confirms them.
Companion to `docs/GOTCHIVERSE-ECONOMY.md`; the owner approved the games plan on 21 Nov 2026.

## What a Guild game is

A Guild game is a small game inside the layer that a gotchi plays for Alchemica. It is played on a stage that
covers the whole view, so it reads as a game and not as part of the voxel world. The Hop and the Watch are drawn
flat in pixel art of their own, and so is Portal Run, seen from the side; the Aarena Duel is drawn in 3D with the
official gotchi model; Crystal Hunt, a quiet puzzle, has a flat look of its own (soft shapes after Licky's Escape).

Three rules hold for every game:

1. **The server decides.** `game-start` hands out a round: an id and a seed. The browser plays the round with
   the shared engine and sends back only what the player did. `game-finish` replays the round on the server from
   the same seed and books what the replay yields. The browser never reports a score or a reward. Crystal Hunt
   hides its board, so there the seed stays on the server and the server answers every dig itself (`game-dig`).
2. **One satchel.** Every shard brought home takes one place in the day's satchel, the same allowance that
   shards found in the land use (`tally(p)`, 120 / 200 / 320 a day by tier, plus 40 per pockets level). A game is
   another way to gather, not a second allowance. There is no energy and no ticket.
3. **Alchemica only, and only won.** A game takes nothing from the wallet and never touches QGOLD. `w.treasury`
   and every balance stay as they were. Where a game has things to buy (the towers of Portal Watch), they are
   paid from a chest that belongs to the round.

One shard brought home is worth the same in every game: FUD 2, FOMO 2, ALPHA 1, KEK 1 (`SHARD_AMOUNT`).

What a game brings home lands in the pouch, like every other gain, and is safe only once banked at the Great
Portal (`docs/GOTCHIVERSE-POUCH.md`). A game begins only on safe ground: on Tier 2 or Tier 3 land where
Lickquidators hunt the player, `game-start` is refused with `UNSAFE` and the sheet disables Play and says why
(`games.safe`). A Crystal Hunt already open in the quarry can still be taken up.

Actions: `game-start {game}`, `game-finish {round, moves}` and, for Crystal Hunt, `game-dig {round, act}` through `POST /layer/gotchiverse/action`
(prefix `game-`, module `server/layer/gotchiverse-games.mjs`). The state gains `games`:
`{list, round, last, satchel, freed, safe}`; each entry of `list` carries `best`, `far` (rows of the Hop, waves held of
the Watch, the highest rank beaten in the Aarena, most crystals of one hunt, paces of the rift road, waves held at the
practice gate of Gate Siege) and `plays`;
`freed` lists the gotchis set free from the Warden's cage. A player keeps
`p.games = {serial, round, last, hop: {best, rows, plays}, watch: {best, waves, plays}, duel: {best, rank, plays}, hunt: {best, crystals, plays}, run: {best, paces, plays}, siege: {best, waves, plays}}`
and `p.freed = [{name, day, round}]` (the latest 12).
One round is open at a time: a new start replaces it (a hunt with digs in it is climbed out of first, so nothing
it dug is lost).

Every game is played on the same stage (`src/layer/games/GameStage.tsx`): a modal dialog over the whole view,
marked `data-covers-world`, so the world rests behind it. Escape pauses; the keys belong to the board.

## Alchemica Hop

Engine: `server/layer/hop-game.mjs` (pure; the same file runs in the browser and on the server).
Screen: `src/layer/games/` (`GamesPanel`, `HopStage`, `hop-art`).

A gotchi hops up a haunted field seven columns wide. A round lasts until dawn (90 seconds) unless it ends sooner.

| Rule | Value |
|---|---|
| Step of the simulation | 50 ms; a hop at most every 3 steps (150 ms) |
| Moves | forward, left, right; never back |
| Hearts | 3; thorns and Lickquidators cost one; 1.2 s without harm after a hit |
| Rows | calm, thorn (still), prowl (one Lickquidator pacing wall to wall, a second one deeper in) |
| Difficulty | grows with the row until row 120: more prowl rows, denser thorns, faster Lickquidators |
| Portal gate | every 20th row; passing it makes the carried shards safe; the row behind it is a breather |
| The tide | starts 5 rows behind, 0.4 rows a second, 1.0 rows a second at dawn; it ends the round when it reaches the gotchi |
| Shards on the field | FUD 55 %, FOMO 27 %, ALPHA 14 %, KEK 4 % |
| Score | 1 a row; FUD 1, FOMO 2, ALPHA 4, KEK 10 a shard |

How a round ends:

- **Dawn** (90 s survived): every shard is kept.
- **The tide** or **no hearts left**: shards behind a gate are kept; of the shards still carried, the
  Lickquidators take half (rounded in the player's favour).
- **Leaving** the stage: the round is dropped and books nothing.

Every row is a pure function of the seed and its number. A hidden lane wanders at most one column a row and is
free of thorns, so no field is impassable; Lickquidators have to be waited out. A patient test player reaches
dawn on every seed tried (`tests/gotchiverse-games.test.mjs`).

### What a shard is worth

| | FUD | FOMO | ALPHA | KEK |
|---|---|---|---|---|
| Alchemica for one shard brought home | 2 | 2 | 1 | 1 |
| A Tier 1 shard found in the land, for comparison | 3 to 8 | 2 to 5 | 1 to 3 | 1 to 2 |

A shard from the game is worth a little under half of a shard from the land, measured in offering weight
(about 3.1 against 7.1), and it takes the same place in the satchel. Walking the land stays the richer way to
fill a satchel; the game is the quick one. When the satchel has little room, the most precious shards are booked
first and the rest are reported as left behind. A full satchel still lets the player hop for the score.

A patient, flawless round brings home about 60 shards; a first-time player far fewer.

### What the server checks

- The round is the player's open round, not older than 15 minutes, and is settled once (a retry with the same
  request id returns the same answer).
- The moves are well formed, in order, never sooner than the pause between hops, never into a wall and never
  after the end of the round.
- The round did not end sooner than its simulated time allows (1.5 s of slack).

What this does **not** prove: that a person played. The seed is known to the browser, so a script can work out
good moves. It cannot do so faster than real time, it cannot exceed the day's satchel, and it earns less per
shard than a walk does. Before real rewards hang on a game, the plan is to keep game rewards below the GPS game
and to watch for flawless rounds in a row.

## Portal Watch

Engine: `server/layer/watch-game.mjs` (pure; the same file runs in the browser and on the server).
Screen: `src/layer/games/` (`WatchStage`, `watch-art`).

The practice defence of the Great Portal, for one gotchi. A lane winds from a rift in the top row to the Portal
in the last row of a board seven cells wide and ten deep (on a wide, short screen the board lies on its side).
Ten waves of Lickquidators walk the lane. The gotchi raises towers on the ground beside it, pays for them from
the watch chest and hurls spirit bolts by hand. The Portal has ten hearts.

| Rule | Value |
|---|---|
| Step of the simulation | 50 ms; the player may run the night at double pace |
| The lane | from the seed: four runs from side to side, 23 to 32 cells long; every other cell can carry a tower |
| Waves | 10; the first comes after 40 s unless called, the next 10 s after the last was held unless called |
| Tougher by the wave | every wave adds 19 % of the listed health (wave 10: 271 %) |
| The watch chest | starts with 24 FUD, 14 FOMO, 4 ALPHA; a banished Lickquidator drops more; a held wave adds 6 FUD, 4 FOMO, 2 ALPHA and, from wave 3, 1 KEK |
| Spirit bolt | a tap on the lane; harms (8, plus 1 for every wave held) and slows to half pace for 1.8 s everything within 0.9 cells; recharges in 2.5 s |
| Dismissing a tower | gives back half of what it cost |

The chest is lent by the Guild and stays at the Portal: it is never the player's wallet, and what is left in it
at dawn only adds to the score. This is the practice form. In the owner's plan the towers of the Great Battle
are paid with Alchemica from the bank, which comes with a later step of the roadmap.

| Tower | Level 1 | Level 2 | Level 3 |
|---|---|---|---|
| **FUD Thrower**: one target, quick | 12 FUD: harm 5 every 0.6 s, reach 2.2 | +16 FUD, 4 ALPHA: harm 9 every 0.55 s, reach 2.5 | +24 FUD, 8 ALPHA, 2 KEK: harm 16 every 0.5 s, reach 2.8 |
| **FOMO Burner**: everything near its target, slow | 14 FOMO: harm 7 every 1.4 s, reach 1.8, blast 1.1 | +16 FOMO, 5 ALPHA: harm 12 every 1.3 s, reach 2.0, blast 1.2 | +24 FOMO, 8 ALPHA, 3 KEK: harm 20 every 1.2 s, reach 2.2, blast 1.35 |

FUD builds throwers, FOMO builds burners, ALPHA upgrades either and KEK crowns it: the four kinds keep the roles
the plan gives them for the Great Battle. A tower aims at the Lickquidator nearest the Portal that it can reach.

| Lickquidator | Health | Pace (cells a second) | Armour | Bite | Drops |
|---|---|---|---|---|---|
| Lickling | 10 | 1.04 | 0 | 1 | 1 FUD or FOMO, every other one |
| Lickquidator | 32 | 0.8 | 0 | 1 | 1 FUD or FOMO; ALPHA one time in five |
| Longtongue | 22 | 1.44 | 0 | 1 | 1 FUD or FOMO; ALPHA three times in ten |
| Ironhide | 120 | 0.54 | 4 off every hit | 2 | 2 FUD, 2 FOMO, 1 ALPHA; KEK four times in ten |
| Lickquidator King (wave 10) | 800 | 0.4 | 2 off every hit | 10 | nothing: the night ends with him |

What a held wave pays, in shards to take home: 2 FUD each; from wave 3 also 1 FOMO, from wave 6 2 FOMO; 1 ALPHA
in waves 5, 7 and 8, 2 ALPHA in waves 9 and 10; 1 KEK in wave 10. All ten waves pay 41 shards.

How a round ends:

- **Dawn** (the tenth wave held): the whole pay is kept, with 1 KEK shard on top for a Portal with six hearts or
  more and 2 for a Portal never touched.
- **The Portal falls**: the Lickquidators take half of the night's pay (rounded in the player's favour).
- **Leaving** the stage: the round is dropped and books nothing.

Score: the points of every banished Lickquidator, 50 a held wave and, at dawn, 20 a heart left and a little for
what the chest still holds.

Measured with test players on 100 lanes (they are scripts, not people): a Portal left alone falls in wave 2;
bolts alone hold 5 or 6 waves; three towers and bolts hold 6 or 7; sixteen towers never upgraded fall to the
King; a careless builder who also throws bolts wins 40 times in 100; a careful builder who throws bolts wins
every time with the Portal untouched, and without the bolt 99 times in 100 with 8 hearts left on average. So
upgrades and the bolt both matter, and a first night is likely to end near the King.

### What the server checks

- The same as for the Hop: the open round, settled once, not older than 40 minutes.
- Every order is replayed in its tick: a tower only on free ground, only when the chest holds its cost, at most
  two upgrades, a bolt only when recharged, a call only between waves, nothing after the end.
- The round did not end sooner than half its simulated time (double pace is allowed; 1.5 s of slack).

As with the Hop, this does not prove that a person played: a script that knows the seed can play well. It
cannot earn more than 43 shards a night, it cannot exceed the day's satchel, and a night takes about two
minutes at the least.

## Aarena Duel

Engine: `server/layer/duel-game.mjs` (pure; the same file runs in the browser and on the server).
Screen: `src/layer/games/` (`DuelStage`, `duel-scene`, `duel-banner`).

One gotchi against one rival in the Aarena, a round floor under the night sky. Every move is the player's own:
nothing plays by itself. The rival is a bot of the Guild whose choices come from the same seed, so the server
can replay the whole duel. The fighting is in the spirit of Gotchi Battler (classes, a spell, a great spell once
a round), played by hand as the owner asked.

### The fight

The two face each other; walking is always reckoned from the rival (in, away, to either side), and on the screen
a push walks the way it points. Five actions:

| Action | Key | What it does |
|---|---|---|
| **Strike** | J (tap) | drawn back for 0.3 s, then lands 1.75 paces ahead: 9 harm for a Ninja, 7 for a Mage |
| **Lunge** | J (hold) | ripe after 0.7 s; let go and the gotchi leaps 5 paces and hits for 20 / 16, throws the rival back and breaks a guard. Let go too early and it is only a feint |
| **Guard** | K (hold) | stops a strike and gives back spirit. A guard raised just before the blow lands (within 0.15 s, after a short rest) is a **counter**: the striker is stunned for 0.9 s |
| **Dodge** | L or Space | a dash of 0.3 s, untouchable while it lasts. Costs 150 spirit and rests 1 s (1.3 s for a Mage) |
| **Spell** | I | the class's spell, paid with spirit; a strike that lands while it is woven cuts it short |
| **Great spell** | O | once a round, after 8 s; armoured while it is woven |

The triangle: **a strike cuts a spell, a guard stops a strike, a spell or a lunge beats a guard**, and a dodge
slips anything. Spirit (0 to 1000, the thin blue bar) returns by itself; a held guard fills it faster.

| Class | Gift | Spells | Great spell |
|---|---|---|---|
| **Ninja** | walks 18 % faster, dodges again sooner, strikes harder | Shuriken: a fast star, 7 harm and a bleeding cut (1 harm every 0.6 s for 3 s). Smoke Bomb: falls where the rival stood, 10 harm and slows it for 3 s | Shadow Dance: a whirling chase of 0.8 s that cuts whatever it reaches |
| **Mage** | spirit returns 40 % faster, spells bite 10 % harder, blows are lighter | Spirit Bolt: a straight bolt, 14 harm. Hex Orb: a slow orb that turns after the rival, 7 harm, saps its blows (30 % less) for 3 s | Portal Nova: a ring of force that rolls across the whole floor, 26 harm and a throw |

A round lasts 60 seconds. From the fifth second the safe ring closes from 6.8 to 2.2 paces; outside it the rift
burns 1 health every 0.2 s. A round is won by bringing the rival to nothing, or at the bell by the larger share
of health left. Two rounds win the duel (at most three rounds).

Between rounds each gotchi takes one of three boons drawn from the seed (the rival takes its own at once):
Keen Spell, Quick Cast, Deep Well, Thick Hide, Light Feet, Heavy Hand, Second Wind, Stout Ward. They last for the
rest of the duel.

### The rivals

| Rank | Rival | Fights as | Character |
|---|---|---|---|
| 1 | Bramble, the Novice | Ninja, Shuriken | slow to guard, easy to read, never calls a great spell |
| 2 | Wick, the Adept | Mage, Spirit Bolt | guards, punishes a careless blow, cuts spells, knows its great spell |
| 3 | Ser Kekalot, the Champion | either class, drawn from the seed, with that class's second spell | reads repeated blows, counters, feints and lunges |

A rival answers only once the one before it is beaten: the server refuses a duel against a higher rank. Every
rival learns: a gotchi that strikes again and again finds it guarded more often.

What a duel pays, in shards to take home:

| Rival beaten | FUD | FOMO | ALPHA | KEK |
|---|---|---|---|---|
| Bramble | 5 | 3 | 1 | 0 |
| Wick | 7 | 5 | 3 | 1 |
| Ser Kekalot | 9 | 7 | 5 | 2 |

A duel lost pays 2 FUD and 1 FOMO shards for every round the player took. Leaving the stage books nothing.
Score: the harm dealt, 150 a round won and, for a duel won, 250 for every rank of the rival and 2 for every point
of health left.

Measured with test players, 100 duels each (they are scripts, not people): standing still or only guarding never
wins; a player who only walks in and strikes beats Bramble 81 times in 100 as a Ninja and 29 as a Mage, Wick 12
and 3 times, Ser Kekalot 3 and 4 times; one who only keeps away and casts beats Bramble with Spirit Bolt 66 times
and Wick 5 times. A player that fights like Wick beats Bramble 98 to 100 times, Wick 38 to 56 and Ser Kekalot
24 to 31; one that fights like Ser Kekalot beats Wick 72 to 85 times and his equal 35 to 58 (the Mage with
Spirit Bolt is the strongest kit). So Bramble falls to a plain fighter, Wick wants the triangle, and the Champion
wants all of it.

### On the screen

- The gotchis are the official rigged model (`starter.glb`, through `officialModel()`): no animation clips come
  with it, so every move is a pose set in code (lean, hop, squash, the upper arms). The rival is tinted lilac.
  The blade and the staff, the guard's dome, the slash, the spells and the floor are drawn in code.
- Both faces turn toward the view. The view stands beside the two and follows them; when they slip past each
  other they change sides on the screen and the yard does not swing round. A pillar between the view and the
  fight sinks into the rift. The view is lifted so the gotchis stand clear of the controls.
- Phone: a stick on the left (eight ways), Strike, Guard, Dodge and Spell on the right, the great spell above
  them. Every target is at least 48 px; a tap shorter than one step of the simulation still counts.
  Mouse and keyboard: W, A, S, D or the arrows walk, the keys above act, Escape pauses.
- Harm rises from the gotchi that took it; Blocked, Counter, Dodged and Spell cut are said over the gotchi;
  bleeding, slowed and hexed show beside the health bars.

### What the server checks

- The same as for the other games: the open round, settled once, not older than 20 minutes.
- The record (`h<class><spell><rival>` and then every change of the keys and every boon, by tick) is read
  strictly and replayed from the seed: keys out of range, entries out of order, a boon taken anywhere but at the
  end of a round, keys after the end and an unfinished duel are refused.
- The rival must be one the player may challenge, and the duel must not have ended sooner than its simulated
  time (1.5 s of slack).

A script that knows the seed can still fight well. It cannot earn more than 23 shards a duel or exceed the
day's satchel, and every duel takes as long on the server's clock as it takes to fight.

## Crystal Hunt

Engine: `server/layer/hunt-game.mjs` (pure; the server plays it, the browser only uses its numbers and draws the
whole quarry once the hunt is over). Screen: `src/layer/games/` (`HuntStage`, `hunt-art`). Step 4 of the
roadmap (the plan: a 6 × 6 grid and a limited number of moves; explore, scan and dig out hidden crystals).

A quiet game for a thinking head: nothing chases the digger and nothing dug is ever lost.

- **The quarry.** Six rows of six cells. Four boulders lie open from the start and cannot be dug. Five veins of
  crystal sleep under the rest: FUD 3, FOMO 3, ALPHA 2, FUD 2 and a lone KEK crystal, 11 cells in all. A vein runs
  straight (across or down) and never touches another vein along a side; corners may touch. One cell of plain
  earth hides a lost thing (a Portal key, a spirit locket, a lucky ghost bell…).
- **The lantern.** It holds 10 digs. A dig spends one. Dug earth glows with the number of crystal cells in the
  eight cells around it, and shows a glint when the lost thing lies in one of them.
- **Chimes.** Two a hunt, free of oil. A chime over a cell tells which of the nine cells around it (itself
  included) hold crystal, but not of which kind.
- **Veins.** Every crystal dug pays a shard of its kind. A vein dug whole pours one dig back into the lantern;
  a vein of two or three also pays one shard more.
- **The end.** The hunt ends when the lantern runs dry, when the last crystal is out, or when the digger climbs
  out (any time, from the pause card). Whatever was dug comes home. A quarry dug clean adds a KEK shard; the lost
  thing adds an ALPHA shard.

| Most a hunt can bring home | FUD | FOMO | ALPHA | KEK | Shards |
|---|---|---|---|---|---|
| Crystals | 5 | 3 | 2 | 1 | 11 |
| Veins of two or three dug whole | 2 | 1 | 1 | | 4 |
| The lost thing, a clean quarry | | | 1 | 1 | 2 |
| **Together** | **7** | **4** | **4** | **2** | **17** |

Score: FUD 10, FOMO 15, ALPHA 25, KEK 60 a crystal, 30 a whole vein, 50 for the lost thing, and for a clean
quarry 100 more and 10 for every dig still in the lantern. "How far" is the most crystals of one hunt.

Measured over 3,000 seeded hunts with scripted diggers (`thinker` reads only what the screen shows):
digging at random brings home 4.2 shards (3.6 crystals); a careful digger without chimes 8.4 (6.1 crystals);
a careful digger who rings both chimes 14.2 (10.1 crystals, 38 % of quarries dug clean, KEK 1.2 a hunt). Every
seed has a quarry (checked for 200,000 seeds).

### The hidden board

The quarry is hidden information, so unlike the other games the browser is never told the seed while the hunt
goes on: the round in the state carries `seed: 0` and a `face` (boulders, dug cells with what they held, cells a
chime heard, the lantern, the chimes, the veins dug whole and what is carried so far). Each `game-dig` with
`act` = `d<cell>` (dig), `c<cell>` (chime) or `x` (climb out) is checked, written onto the round (`round.moves`,
the same text a replay reads) and answered in the quarry's words. When the hunt ends the server replays it,
books it like any other round and puts the seed into the result, so the stage can show where everything slept.

A hunt waits for its digger for a day. If the page is closed mid-hunt the sheet offers "Back to the quarry".
Starting any other round climbs out of an open hunt first and books what it dug.

### On the screen

- A tap takes a cell in hand (the ghost with the lantern floats to it); a second tap, the Dig button, Enter or
  D digs it; the Chime button or C rings a chime over it; the arrows move the cell in hand; X or Escape pauses,
  and the pause card offers Keep digging or Climb out. Every target is at least 48 px.
- The lantern (digs left, red when two or fewer), the chimes, the crystals found and the shards carried are in
  the HUD; the five veins are listed under the quarry and struck through once dug whole. A line under the quarry
  says what the last dig turned up; a screen reader hears the same and the cell under the cursor.
- The result stands under the quarry (beside it on a short wide screen), so the whole quarry stays in sight with
  every crystal that was not dug drawn faintly.

### A dweller's errand

One dweller in three who would ask for shards has lost a keepsake in the Guild quarry instead (`relic` errand,
proposed as a change to `gotchiverse-wild.mjs`, see the drop notes). While it is in hand the hunt says whose
keepsake lies there; the first lost thing dug up in any hunt finishes the errand and pays its reward
(48 × the dweller's tier in weight, as other errands pay).

### What the server checks

- The open round is a hunt, the step is one action and it can be taken: a cell inside the quarry, no boulder, not
  dug before, oil left for a dig, a chime left for a chime, nothing after the end. A step asked again under the
  same receipt is answered once.
- The browser never learns a crystal it has not dug or heard a chime over, and never the seed before the end.

A script can still dig well: it cannot bring home more than 17 shards a hunt or exceed the day's satchel.

## Portal Run

Engine: `server/layer/run-game.mjs` (pure and deterministic, shared by browser and server). Screen:
`src/layer/games/` (`RunStage`, `run-art`). Step 4 of the roadmap (the plan: a side-on run before a wave of
Lickquidators; jump, dodge and slide; a boss and a caged gotchi at the end; the rescued gotchi appears in the
world). Played like the Hop and the Watch: the browser runs the road from the seed and records every press, the
server replays it.

- **The road.** Three stretches of 110 paces, a portal gate at the end of each, the gotchi a little faster in
  every stretch (6, 6.6 and 7.2 paces a second). Every stretch opens with a breather. On the road lie thorns
  (jump them), pits (jump them, or fall in and lose ground), tongues hanging from rift clouds (slide under them)
  and Lickquidators walking toward the gotchi.
- **Three moves.** Jump, slide and dash. A dash runs at twice the pace for a quarter of a second and banishes any
  Lickquidator it meets; then it needs a breath (1.1 s) before the next. A jump that lands on a Lickquidator
  banishes it too and bounces up again. A banished Lickquidator drops a shard two times in five.
- **The wave.** A wave of Lickquidators follows six paces behind. Every stumble (a thorn, a tongue, a
  Lickquidator) slows the gotchi for half a second and lets the wave close in; a fall into a pit costs three and a
  half paces at once. Running clean wins ground back slowly (up to eight paces), and each gate pushes the wave two
  paces back. When the wave reaches the gotchi the run is over.
- **The Warden.** The third gate seals behind the gotchi, and the Lickquidator Warden waits in its hall with a
  gotchi in a cage. It announces every blow: a sweep low along the ground or a stomp (jump), a swing at head
  height (slide), a gob of spit (slide or dash). After three blows it stands dazed for 1.4 s; a dash then is a
  strike. Three strikes beat it and the cage opens. The gotchi has three hearts in this fight, and every strike
  makes the Warden's warnings shorter (0.75 s, 0.6 s, 0.5 s).
- **What comes home.** Every shard gathered on the road comes home however the run ends: two shards lie on the
  road in each stretch (FUD, FUD, FOMO) and one ALPHA floats high over a thorn or a pit. The Warden's fall adds
  2 ALPHA and 1 KEK, and the freed gotchi (one of twelve names) is kept in `p.freed`: it goes to wait in the Guild
  yard.

Score: one a pace, FUD 5, FOMO 8, ALPHA 15, KEK 30 a shard, 10 a banished Lickquidator, 50 a strike, 300 for the
open cage and 40 for every heart left. "How far" is the most paces of one run (330 at the end of the road).

Measured over 400 seeded roads with a scripted runner that reads the road ahead
(scratch `run/sim.mjs`): a runner who never misses brings home 14.4 shards (KEK 1.0) and frees the gotchi every
time, in about 58 s; one who is up to two ticks late and misses one obstacle in sixteen 13.7 (93 % freed); one who
is three ticks late and misses one in seven 9.2 (37 % freed); a gotchi that never presses is caught after
45 paces with 0.6. The server replays every one of them to the same result.

### On the screen

- The road is drawn side-on in pixel art of its own (the gotchi, the Lickquidators and the shards are those of the
  Hop): parallax towers of the Citaadel, the rift over the road, the wave as a wall of shadows at the left edge.
  Every distance on the screen is the engine's: what looks like a hit is one.
- Controls: a pad of three buttons under the road (Slide, Dash, Jump; every one at least 48 px, Jump the widest),
  a tap anywhere on the road jumps, and keys Space, Up or W (jump), Down or S (slide), D, Right or Shift (dash).
  A press made a moment too early (up to 0.2 s, say a jump just before landing) is kept and taken as soon as it
  can be. Escape pauses.
- The HUD shows the wave's distance as a bar (red when it is close), the shards carried, the pace and the next
  gate; before the Warden, the hearts and the strikes. Over the hall a call names the answer to the coming blow
  ("Jump!", "Slide!", "Slide or dash!", "Dash in now!"), and the place the blow will land glows on the floor or at
  head height.
- With reduced motion the gotchi does not bob, the screen does not shake and nothing sways.

### What the server checks

- The record is presses only (`<ticks since the last><j|s|d>`, at most one a tick). A press that cannot have been
  made (a jump in the air, a slide in the air, a dash while resting, anything after the end) refuses the whole
  record, and so does a record that leaves the run unfinished.
- A run cannot end sooner than its ticks take (25 ms each), less 1.5 s of slack.
- A script can still run well: it cannot bring home more than the road holds (14.6 shards on average with the
  Warden's pay, 22 on the richest road of 20,000) or exceed the day's satchel.

## Gate Siege

Engine: `server/layer/siege-game.mjs`. Screen: `src/layer/games/` (`SiegeStage`, `siege-art`). Step 6 of the
roadmap. Gate Siege is the defence of one gate of the Great Portal in the Great Battle; the Siege tab of the games
sheet also offers a practice gate. A maze of stones lengthens the Lickquidators' way, four tower families
(Thrower, Burner, Prism, Chime, three levels each) stand on it, and twenty waves end with the Lickquidator King.

A practice gate has only the Guild's purse, spends nothing from the bank, takes no place in the satchel and pays
nothing; it keeps the best score and the most waves held. The rules, the numbers, the weekly raid, the war chest
and the fund are in `docs/GOTCHIVERSE-BATTLE.md`.

## Not built yet

Sound, a place for the games in the world (today the sheet opens from the Actions menu, key G, or from the
countdown chip of the Great Battle). In Portal Run: the freed gotchis standing in the Guild yard of the world (a hook
in the wild module, proposed as a diff in the drop notes), more Wardens, roads that grow with the runner. In Crystal Hunt: rarer finds than the keepsake, quarries that grow
with the digger's standing. In Portal Watch:
the gotchi as a hero on the field (Gate Siege, the Great Battle's game, already has the ALPHA and KEK tower
families, mazes, flying and hidden Lickquidators). In the Aarena: a duel against another player (step 7 of the roadmap), the official animations of
the unity SDK (only the model is in the tree), wearables and the player's own gotchi, more rivals, sound. The
order is in the owner's roadmap.
