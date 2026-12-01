# Gotchiverse layer: Alchemica and QGOLD

Status: local build, simulated reward source. Numbers are tuning proposals until the owner confirms them.

## Two currencies, two jobs

| | Alchemica (FUD, FOMO, ALPHA, KEK) | QGOLD |
|---|---|---|
| What it is | the layer's own virtual currency, off chain | the platform currency, backed by yield |
| Where it comes from | shards found in the world; quests and games may pay it | only the day's budget of the reward source |
| What it buys | the field kit, altar offerings, later: parcel installations and game tokens | quest postings, fees, everything outside the layer |
| Withdrawal | never | as everywhere else in QuestLayer |
| Exchange rate | none in either direction | |

Alchemica is never charged, grown or converted. It is found and won. Rarity follows the canon supply: FUD 1, FOMO 2, ALPHA 4, KEK 10.

## Where QGOLD enters the layer

All QGOLD passes through one interface, `RewardSource` (`server/layer/reward-source.mjs`):
`dailyBudget(day)`, `tierOf(player)`, `credit(player, amount, receipt)`.
The layer has its own share of the treasury's QGOLD yield: **10 %** (owner's decision, 21 Nov 2026;
`LAYER_SHARE` in `reward-source.mjs`). `dailyBudget` returns that share and nothing more. The GPS game keeps
its own share, so the layer holds nothing back for it. Who steers the layer's share (a DAO, later) is not built.

The local build uses `simulatedRewardSource`: a pretend treasury yield of 800 a day (`GOTCHI_SIM_YIELD`), so
the layer has 80; the tier is chosen by the tester. At merge the live adapter wraps the map-rewards ledger and
the staker gates and returns the same share of the real yield; nothing else in the layer changes. No module
may add to a balance on its own.

The day's budget is split once (`pool()` in `gotchiverse.mjs`):

1. A tenth goes to the **fund of the Great Battle** before anything else (`BATTLE.fundShare`, 10 %, rounded down;
   `docs/GOTCHIVERSE-BATTLE.md`).
2. Quest slots (5 coins of 2, 3 treasures of 12) take what fits.
3. Of the rest, 40 % becomes the **offering pot**, 60 % becomes **QGOLD rain**.

- **QGOLD rain**: single coins of 1 QGOLD at deterministic places for the day, first come first served. A retry
  by the same explorer is answered quietly and pays nothing twice.
- **Offering pot**: explorers burn Alchemica at an altar (Shard Foundry, Great Altar). Devotion is the weighted
  sum of what was burned. When the day turns, the pot is shared in proportion to the square root of each
  explorer's devotion, rounded down; the remainder stays in the treasury. This is the only path from Alchemica
  to QGOLD, it is capped by the pot, and it has no rate a bot could farm against.
- **Fees**: higher field-kit levels cost 1 to 2 QGOLD. A fee is never destroyed; it is added to `w.treasury`.

## Shards

- One list for browser and server: `findsInCell(seed, tide, cx, cz)` in `gotchiverse-finds.mjs`. A cell is
  48 blocks; a tide lasts four hours; an old tide can be collected one tide longer.
- 2 to 4 shards a cell, one more per tier of the land. Amount is multiplied by the tier.
- Every fifth shard is ring-lit: larger, and four times as likely to be KEK.
- The server checks: same expedition, fresh presence, within reach, not yet taken, tier, daily satchel.
- Daily satchel: 120 / 200 / 320 shards for Tier 1 / 2 / 3, plus 40 per level of Deep pockets.

## Tiers

Tier 1 land is open to all. Tier 2 (10 NEAR stake) and Tier 3 (50 NEAR stake) land shows its shards sealed to
lower tiers. A tier never changes odds; it opens land and enlarges the satchel. Colours: green, yellow, red.
The south is Tier 2 for its first 512 blocks and Tier 3 beyond.

## Night and Day

The north is permanent Night under the Ring, the south permanent Day (`sky-clock.mjs`). No rule in the economy
depends on a time of day.

## Before this goes live

- Replace `simulatedRewardSource` with the ledger adapter. The layer's share is decided (10 %, `LAYER_SHARE`);
  the adapter must compute it from the real yield of the day.
- Virtual walking can be scripted. Keep the layer's share and per-explorer caps below the GPS game.
- Add the wiki chapter (`src/wiki/chapters.ts`) and run `npm run wiki:stamp`.
- Tests: `tests/gotchiverse-finds.test.mjs`.

## Portals and the land register (21 Nov 2026)

Rules live in `server/layer/realm-estate.mjs`, `realm-portals.mjs`, `gotchiverse-estate.mjs` and
`gotchiverse-portals.mjs`; the world draws them in `src/layer/realm-layer.ts`.

- The register holds 420,069 parcels, half on the Night and half on the Day. Two in five are Humble,
  two are Reasonable and one is Spacious, as the original REALM chart gives.
- The Citaadel is the land inside the walls of the painted city. The district map of the original
  Gotchiverse (nine by six districts numbered 1 to 49, District 1 in six parts) lies over those
  walls folded along the Ring: its upper three rows on the Night half, its lower three on the Day
  half. An explorer always starts in District 1 (the owner's rule): the Night court stands in 1b,
  the Day court in 1e. The Citaadel is the land on sale; the Grid (all land outside the walls) and
  the Beyond open in later waves.
- A deed costs Alchemica plus a small QGOLD fee that returns to the treasury. One explorer keeps at
  most four parcels. A keeper builds on the parcel and hangs one link on it; the link always opens
  after one clear question, in a new tab.
- Seven Guild game houses at the spawn link to the games the Aavegotchi community plays today.
- A portal is a lift that always works and costs nothing: every beacon site carries a small one, the
  court has one, and each kept parcel gains a home portal.
- The way to the Ring town is still closed. The way to the Day half (`twin`) is open: see "The Day
  half" below. The southern voyages stay the uncharted frontier.

Merge checklist additions: a wiki chapter for portals and land; deed prices and the limit of four
are tuning proposals awaiting the owner's review; links on parcels need moderation before any
public release.

## The living land: dwellers, Lickquidators, errands (21 Nov 2026)

Rules live in `server/layer/gotchiverse-wild.mjs`; the world draws them in `src/layer/wild-layer.ts`
and the panels are in `src/layer/Dwellers.tsx`. Everything is derived from the world seed, the day
and the tide, so nothing is stored but what an explorer has done.

- Dwellers are gotchis with a role by region (forager, prospector, fisher, stargazer, courier,
  shepherd; one in seven is a cartographer). A first greeting each day carries a small gift of the
  Alchemica that role deals in, up to six gifts a day.
- An errand is one small task from one dweller: carry a letter to a neighbour, gather a handful of
  shards, or drive off Lickquidators. An explorer holds one errand at a time and finishes at most
  three a day. Errands pay Alchemica only.
- Lickquidators roam outside the wards of the court and the Great Portal, a new band each tide.
  Touching one counts as a bonk; it leaps away round its beat and takes as many bonks as the tier
  of its region. Its spoils are Alchemica and count against the daily satchel, like shards.
- The Long Survey is the epic task. A cartographer sells it for 3 QGOLD, once a day; the fee goes to
  the treasury. The explorer walks to three cairns and is paid in all four kinds of Alchemica.
  This is the second place QGOLD is spent in the layer, beside the deed fee and the altar.
- No rule here mints QGOLD. Alchemica is still only found, gifted or won.

Merge checklist additions: the numbers above (gifts, errands a day, spoils, the survey fee and its
reward) are tuning proposals; a dweller whose home lands inside placed architecture is hidden by the
client, so a letter to it cannot be delivered and the errand has to be set down; add the wiki
chapter with the others. Tests: `tests/gotchiverse-wild.test.mjs`.

## The Day half (21 Nov 2026)

The charted world has two halves in one layer. The Night half lies north of the equator; the Day
half is its mirror south of it (`column()` and `forEachFeature()` in `world.mjs` read a Day column
from its Night twin). Each half has one sky and never the other.

- Only the lift crosses the equator: the Court Portal and every small portal offer "Sink into the
  Day" and "Rise into the Night", free of charge. A step across the equator on foot is set back by
  the server (`expedition.mjs`).
- The Day half holds its own half of the land register (deeds, home portals, Guild Row with seven
  game houses), its own shards each tide, and its own dwellers and Lickquidators. Regions, tiers and
  wards mirror the Night half. A letter or a survey cairn never lies on the other half.
- The story of the Night half (market, altar, ferry, trials), its placed models and QGOLD rain stay
  on the Night half for now. Voyages still sail from the Night dock into the uncharted south.
- `DAY_OPEN` in `gotchiverse.mjs` closes the way through the Ring again with one constant.
- `status` carries `day: true` while an explorer stands on the Day half; the browser opens the same
  layer again under the day sky.

Merge checklist additions: the owner confirmed on 21 Nov 2026 that the Day half is a lasting shared
world with its parcels, and that voyages stay the uncharted frontier beyond it; landmark models and
a story of its own for the Day half are not built. Tests: `tests/gotchiverse-realm.test.mjs`.

## Guild games (21 Nov 2026)

The first Guild game, Alchemica Hop, is in the build; rules and numbers live in
`docs/GOTCHIVERSE-GAMES.md`. For this ledger only three facts matter:

- A shard won in a game takes one place in the same daily satchel as a shard found in the land. A
  game is another way to gather, not a second allowance.
- A game pays Alchemica only. Nothing is charged, no QGOLD moves and the treasury is untouched.
- The server hands out the seed of a round and replays the player's hops before it books anything.

The games open from Actions, "Guild games" (key G), until they have a house of their own on Guild
Row. While a game stage covers the whole view the world behind it rests (`COVERING_STAGE` in
`src/layer/engine.ts`); presence keeps its own timer, so a round is still booked.

## The evening build (21 Nov 2026)

Nothing in this increment changes a price, a reward or a cap.

- **The layer's share.** The owner's 10 % is now a constant (`LAYER_SHARE`), and the old reserve of 40 for the
  GPS game is gone from `pool()`. The simulated yield was set so that the layer still has 80 a day: the quest
  slots, the offering pot (13) and the rain (21 coins) are exactly what they were.
- **Portal Watch**, the second Guild game, pays Alchemica into the same daily satchel as Alchemica Hop
  (`docs/GOTCHIVERSE-GAMES.md`).
- **Official decor** (`src/layer/realm-decor.ts`): palms, columns, statues, pottery and ROFL statues from the
  Aavegotchi Unity SDK stand at the Day court and along Guild Row on both halves; the Day's Guild Row is a
  street of palms. A statue, column, palm trunk or large pot stands in the way of a step (browser only, a
  step away is always free); bushes and small pots are stepped through. A piece that stands between the
  camera and the explorer is not drawn for that moment. No reward and no rule reads them. Sources and digests are in
  `public/art/gotchiverse-local/sources.json`; `dev/gotchiverse-local/convert-official-fbx.mjs` converts more.
  Nothing from Rektless is used.
- **The Aaltar** stands in the middle of every kept parcel that is not a Guild lot (`realm-layer.ts`). It is
  drawn only. Channeling, levels and cooldowns of the old Gotchiverse are not built and would be an economy
  decision for the owner.
- **Finding the way.** The place chip names the district ("The Citaadel · District 1b") wherever the chart
  says Citaadel; the Field journal
  links to Guild games, Errands and the Land register; a newcomer at Lantern Court always looks south down the road to Tide Gate.

## Aarena Duel, Crystal Hunt and the keepsake errand (22 Nov 2026)

Two more Guild games from the games thread are in the build: Aarena Duel (one gotchi against a bot rival,
played by hand) and Crystal Hunt (a 6 × 6 quarry dug with a lantern of 10 digs). Rules and numbers live in
`docs/GOTCHIVERSE-GAMES.md`. For this ledger:

- Both pay Alchemica only, into the same daily satchel as every other shard. Nothing is charged, no QGOLD moves,
  the treasury is untouched. All their numbers are tuning proposals the owner has not seen.
- Crystal Hunt hides its board, so the server keeps the seed and answers every dig (`game-dig`). The seed of a
  hidden board takes a random part and the round id no longer carries it, so the browser cannot work the quarry
  out from what it is shown (`tests/gotchiverse-hunt-secret.test.mjs`).
- A new errand, the **keepsake**: one dweller in three who would ask for shards has lost a keepsake in the Guild
  quarry instead. Any lost thing dug up in a Crystal Hunt finishes it. It pays `pay(kind, 48 × tier)`, a little
  more than gathering six shards (`36 × tier`), because it takes a whole hunt; a proposal like every other number.
  The errand in hand has a shovel button that opens the Guild games on the Hunt tab.

## Cacti and desert flowers (22 Nov 2026)

Decor only, no rule or reward reads it. The Aarena cacti and desert flowers of the old Gotchiverse are painted
from a colour atlas (`Props_atlas.png` in the Unity SDK), which the converter could not carry before. It now
takes `--atlas=<png>` and bakes the atlas colour under every corner into the model (times the upstream material
grey), so the GLB still carries no texture. The Day court has two tall cacti, two barrel cacti and four tufts of
flowers between its palms; the Day's Guild Row has cacti and flowers between its palms and ROFLs. A tall cactus
stands in the way at its trunk; barrel cacti and flowers are stepped through.
`tests/gotchiverse-official-art.test.mjs` checks that every model the layer can raise ships, and that every GLB
is listed in `sources.json` with its bytes and digest.

## Portal Run and the Guild yard (22 Nov 2026)

The fifth Guild game from the games thread: a side-on run down the rift road through three portal gates, with
a wave of Lickquidators behind, and the Lickquidator Warden at the end guarding a caged gotchi. Rules and numbers
live in `docs/GOTCHIVERSE-GAMES.md`. For this ledger:

- It pays Alchemica only: the shards gathered on the road, plus `WARDEN_PAY` (2 ALPHA, 1 KEK) when the Warden
  falls, all into the same daily satchel. No QGOLD moves, the treasury is untouched; the numbers are proposals.
- A gotchi set free stays with its rescuer (`p.freed`, the last 12). The world shows the newest 8, each once, as
  the starter model with a mint name tag floating beside the Court Portal at Lantern Court, the Night spawn. They
  are drawn only; nothing pays or charges for them, and the Day half does not show them yet.

## The pouch, the Portal Bank and the hunt (22 Nov 2026)

Step 5 of the games roadmap. Rules and numbers live in `docs/GOTCHIVERSE-POUCH.md`. For this ledger:

- Everything gained rides in the pouch (`p.alchemica` less `p.banked`); only what is banked in the hall of the
  Great Portal is safe. Prices are paid from the pouch first, then the bank, so nothing costs more than before.
  Holdings from before the pouch count as banked.
- Two new ways Alchemica leaves an explorer, both foreseen by the approved plan: the Portal's tenth of every deposit
  (rounded down per kind) goes to the shared war chest `w.defence`, which nobody draws from until the Great Battle
  pays its towers; and a fall to a hunting Lickquidator in Tier 2 or Tier 3 land of the Night half swallows half the
  pouch, won back whole if that Lickquidator is banished before the tide turns.
- Nothing here mints, moves or charges QGOLD. `w.treasury` and the altar's offering pot are untouched; Alchemica is
  still only gathered, gifted or won. The numbers (tithe, hearts, the hunt) are tuning proposals.

Merge checklist additions: on hunting ground the presence check reads and saves the local world with every sample
(one write each 0.7 s, because the hunt keeps the last sample), which is fine for one player and wants its own
store before many; the Day half has no bank yet. Tests: `tests/gotchiverse-pouch.test.mjs`.

## The Great Battle (22 Nov 2026)

Step 6 of the games roadmap, as the owner approved it on 21 Nov 2026. Rules and numbers live in
`docs/GOTCHIVERSE-BATTLE.md`. For this ledger:

- **A new outflow of the layer's share, set aside first.** A tenth of every day's budget goes to the fund of the
  defence (`w.battle.fund`) before the quest slots, the offering pot and the rain. With the simulated 80 a day that
  is 8: the offering pot falls from 13 to 10 and the rain from 21 coins to 16. The day record keeps `defence`.
- **The fund is paid once a week**, when the raid of Sunday 20:00 (Europe/Prague) has been counted: all of it if at
  least half of the gates held, half of it if the Portal fell. Every defender who finished a gate gets 1 QGOLD first,
  the rest goes by the square root of points (waves weathered, a held gate, Alchemica the towers took from the bank
  and gifts to the war chest, by weight). Rounding remainders and the unpaid half stay in the fund; nothing is
  burned. Payouts go through `source.credit` with receipts `battle:<raid>:<player>`.
- **Alchemica drains**: towers of a gate that the purse cannot pay are taken from the defender's bank when the gate
  is finished; gifts to the war chest leave the bank at once; the war chest pays the works it raised for a raid once
  that raid is counted. A practice gate pays and costs nothing.
- **The dark.** A fallen Portal closes the wild beacons for 24 hours (the way to the Court stays open).
- A local world may summon the raid at once; a live source refuses it.

Open with the owner: whether a raid nobody defended falls (built: it falls; the pot is then empty and the fund rolls
over) and the hour of the raid. Merge checklist additions: the live adapter's `credit` must accept the receipt
source `battle`; settling runs on the first request after the window and its grace, so a quiet world settles late
but never twice. Tests: `tests/gotchiverse-battle.test.mjs`.
