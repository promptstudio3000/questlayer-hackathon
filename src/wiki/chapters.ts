// The QuestLayer wiki (/wiki): every mechanism that is in force, one chapter
// per system. Maintenance rules live in docs/WIKI.md. In short:
//   - each chapter reads short first: a TL;DR, up to four key numbers and one
//     picture; everything else is a detail block folded under "More details";
//   - each chapter lists the repository files it explains in `sources`;
//   - docs/wiki-stamps.json stores a hash of every source doc, and
//     tests/wiki.test.mjs fails when a doc changed but the wiki was not
//     reviewed (`npm run wiki:stamp` after updating the chapter);
//   - numbers that live in rules files (level table, staker gates, GOLD
//     prices, Aura catalog) are imported, never copied.
// Text uses **bold**, `code` and [label](/path) only. English only: this is
// a reference page outside the translated game UI.
import levelTable from "../../server/data/level-table.json" with { type: "json" };
import stakerGates from "../../server/data/staker-gates.json" with { type: "json" };
import goldSpend from "../../server/data/gold-spend.json" with { type: "json" };
import auraCatalog from "../../server/data/aura-catalog.json" with { type: "json" };
import placeBadges from "../../server/data/place-badges.json" with { type: "json" };
import cities from "../../server/data/cities.json" with { type: "json" };
import CREATOR_XP from "../../server/data/creator-xp.json" with { type: "json" };

export type VizId =
  | "architecture"
  | "money-modes"
  | "core-loop"
  | "coverage-tiers"
  | "poi-pipeline"
  | "day-clock"
  | "quest-kinds"
  | "xp-curve"
  | "level-unlocks"
  | "actor-dialog"
  | "monster-flow"
  | "wisp-roll"
  | "aura-catalog"
  | "aura-secure"
  | "money-flow"
  | "treasury-mix"
  | "yield-sim"
  | "staking-vault"
  | "qgold-sim"
  | "qgold-exit"
  | "qgold-keeper"
  | "map-formula"
  | "map-merkle"
  | "map-coins"
  | "fees"
  | "gold-prices"
  | "staker-ladder"
  | "tier-scheme"
  | "patron-rank"
  | "chain-states"
  | "chain-split"
  | "account-seq"
  | "intents-seq"
  | "ai-chain"
  | "fair-play"
  | "daily-jobs"
  | "ci-gates"
  | "wiki-loop"
  | "payout-round"
  | "wearable-rarity"
  | "inbox-seq"
  | "phone-hud"
  | "screen-map"
  | "dao-flow";

export type Block =
  | { h: string }
  | { p: string }
  | { list: string[] }
  | { table: { head: string[]; rows: string[][] } }
  | { facts: [string, string][] }
  | { viz: VizId }
  | { note: string; tone?: "info" | "warn" };

/** A key number shown as a tile: [value, what it means]. */
export type KeyFact = [value: string, label: string];

export type Status = "live" | "partial" | "off" | "planned";
export type Chapter = {
  id: string;
  group: (typeof GROUPS)[number]["id"];
  title: string;
  /** TL;DR: one or two sentences that say what the mechanism does for a player. */
  tldr: string;
  /** Up to four key numbers or facts, shown as tiles under the TL;DR. */
  keyFacts: KeyFact[];
  /** The one picture shown above the fold; more pictures can sit in the details. */
  hero?: VizId;
  status: Status;
  /** Day the chapter was last checked against the code (YYYY-MM-DD). */
  updated: string;
  /** Repository files this chapter explains. Docs listed here are stamped. */
  sources: string[];
  /** Everything else, folded under "More details". */
  blocks: Block[];
};

export const GROUPS = [
  { id: "start", title: "Start here" },
  { id: "play", title: "Play" },
  { id: "world", title: "World" },
  { id: "economy", title: "Economy" },
  { id: "chain", title: "On chain" },
  { id: "platform", title: "Platform" },
] as const;

export const STATUS_LABEL: Record<Status, string> = {
  live: "Live on testnet",
  partial: "Partly live",
  off: "Built, switched off",
  planned: "Planned",
};

// ------------------------------------------------------ derived numbers ----

export const LEVELS = levelTable.levels.map((l) => ({
  level: l.level,
  xp: l.requiredXp,
  unlock: l.unlock.title,
  item: (l as { item?: { name?: string } }).item?.name ?? null,
}));
export const MAX_LEVEL = levelTable.maxLevel;
export const STAKER_MIN_NEAR = Number(stakerGates.stakerMinNear);
export const STAKER_GATES = Object.entries(stakerGates.gates).map(([id, g]) => ({ id, ...g }));
export const PLACE_BADGES = placeBadges.badges.length;
export const LIVE_CITIES = cities.cities.filter((c) => c.status === "live").map((c) => c.id);
export const GOLD = goldSpend;

type Edition = { id: string; rarity: string; source?: string };
export const EDITIONS = (auraCatalog.editions as Edition[]).map((e) => ({ id: e.id, rarity: e.rarity, source: e.source ?? "chest" }));
/** Copies per edition the deployed collectibles contract can number on NEAR (the game itself is uncapped). */

const levelRows = LEVELS.map((l) => [`L${l.level}`, l.xp.toLocaleString("en-US"), l.unlock, l.item ?? "–"]);
const gateRows = STAKER_GATES.map((g) => [
  g.label,
  g.step === "staker" ? `Staker (≥ ${STAKER_MIN_NEAR} NEAR matured)` : g.step === "tier2" ? "Tier 2" : "Tier 3",
  `L${g.level}`,
]);
const premiumEmotes = GOLD.emotes.premium.map((e) => `${e.id} ${e.price}`).join(", ");
const topXp = LEVELS[LEVELS.length - 1]?.xp ?? 0;
const cityNames = LIVE_CITIES.map((c) => (c === "plzen" ? "Plzeň" : c)).join(", ");

/** Contracts the project deployed on testnet (the on-chain chapter's table). */
const CONTRACT_ROWS: string[][] = [
  ["Rewards", "`questlayer-rewards-20261101b.testnet`", "Treasury, city and map days, QGOLD payout rounds, claims"],
  ["QGOLD vault", "`questlayer-qgold-vault-20261104.testnet`", "Backed token, exits, insurance"],
  ["QGOLD escrow", "`questlayer-qgold-escrow-20261109.testnet`", "Player-funded tasks, Secrets and sends"],
  ["NEAR task escrow", "`questlayer-tasks-20261031.testnet`", "Sponsored NEAR tasks with reviewed completions"],
  ["Staking vault factory", "`questlayer-vaults-20261101b.testnet`", "Personal keyless staking vaults"],
  ["Yield vault", "`questlayer-yield-20261102.testnet`", "LST / stablecoin deposits"],
  ["Collectibles", "`nfts.questlayer-dev-20261101.testnet`", "Aura NFTs (NEP-171/199), wardrobe"],
  ["Badges", "`questlayer-badges-20261102.testnet`", "Soulbound place and player badges"],
  ["NPC games", "`questlayer-npc-games-20261101.testnet`", "Commit-reveal wisp rolls"],
  ["Intents verifier", "`intents.questlayer-dev-20261101.testnet`", "Self-deployed NEAR Intents (experimental)"],
  ["Market v2", "`questlayer-market-20261101b.testnet`", "Signed Aura orders (fallback market)"],
  ["Ledger (QXP)", "`questlayer-ledger-20261104.testnet`", "Soulbound XP mirror, record batches, day roots"],
  ["Creators", "`questlayer-creators-20261101b.testnet`", "Creator money rounds"],
];

// -------------------------------------------------------------- chapters ----

export const CHAPTERS: Chapter[] = [
  {
    id: "overview",
    group: "start",
    title: "What QuestLayer is",
    tldr: "Pokémon GO, Geocaching and PoolTogether in one: a **stake-to-play game platform**. Your principal stays yours, a share of its yield goes to one global treasury, and every day that yield becomes rewards on real streets, paid as **QGOLD**, fully backed by NEAR.",
    keyFacts: [
      ["100 %", "of your stake's principal stays yours"],
      ["1 coin", "QGOLD in every layer, whatever a layer names it"],
      ["5 min", "between QGOLD payout rounds"],
      ["100 %", "of QGOLD backed by NEAR"],
    ],
    hero: "phone-hud",
    status: "live",
    updated: "2026-12-18",
    sources: ["src/map-lab/MapStyle.tsx", "src/map-lab/control.ts", "docs/ARCHITECTURE.md", "docs/GAME-RULES.md", "docs/SOURCES-AND-INTEGRATIONS.md", "README.md", "server/index.mjs", "src/main.tsx", "src/App.tsx", "src/DemoControls.tsx", "src/useDemoWalk.ts", "src/MapSurface.tsx", "src/nearby-action.ts", "src/Dialog.tsx", "src/QuestBrief.tsx", "src/activity-view.ts", "src/GameIntro.tsx", "src/learning-store.ts", "src/activity-help.ts", "src/FirstSession.tsx", "src/AdventureResults.tsx", "src/WearableMoment.tsx", "src/zone-presence.ts", "src/ZonePresence.tsx", "src/MapSettings.tsx", "src/SettingsScreen.tsx", "src/MapActions.tsx", "src/InfoTip.tsx", "src/PotRow.tsx", "src/useHudCard.ts", "src/screens.tsx", "src/nearby-list.ts"],
    blocks: [
      { h: "Where everything lives" },
      { viz: "screen-map" },
      { p: "**Czechia in 3D.** Open Settings → Map to choose Original, City or QuestLayer. Zoom to street level to explore mapped buildings across Czechia. Within the Plzeň municipal 3D survey you see local roof geometry. Beyond it, mapped OpenStreetMap outlines use modelled roofs and estimated heights when details are missing. Choose City view or Low angle to see landmarks from above or across the hills. Labels show a few local names and trail signs. Terrain adds a shaded height surface using locally served data. At a distance the detailed buildings give way to the basemap. Your choice stays on this device. Changing the style leaves location, quests and rewards alone." },
      {
        list: [
          "**Explore** opens the Nearby list: a row with today's unclaimed coins (within 10 km or everywhere; later waves not counted) and what is left in today's pot, then one list of everything around you. Chips filter All, Zones, Quests, NPCs and Community, each with its count. Sort by Nearest (default), Most XP or Top reward; the choice is remembered on the device.",
          "Locked rows (higher tier, not open yet, resting monsters) always sit below open ones. Hidden lurkers stay out of the list until you are within their reveal range. A row opens exactly what its map pin opens.",
          "Community rows cover player tasks and community tasks within 5 km, Secrets, place topics and shouts within 3 km, map notes and community places.",
          "Lists use compact two-line rows. Explanations sit behind small i buttons; required disclosures (unverified maps, requirements) stay visible.",
        ],
      },
      { h: "One next action at a time" },
      {
        list: [
          "One dismissible objective holds the next action. Confirmed results, recovery notices and the first equipment step come before nearby suggestions.",
          "A quest row in Nearby opens that quest right away, on top, with its **Go** button; a player task or Secret in Nearby opens its dialog over the list at once, and its X returns to the list. One tap on **Go** (or on a quest in a zone, from an NPC or from Today's board) goes straight to the map: the target is marked, a direction line points to it, other map content dims, and the X on the target chip clears it. The line shows only for a quest or place you started yourself: the chip under the header reads **Guiding you to** with its name, and its X ends the guidance. The nearest-discovery card at the bottom is only a suggestion and draws no line. No reward is reserved or claimed by choosing. At the place the same tap opens one confirm button. A plain map point can be the target too: a tour stop, a player task, a Secret (its fog circle, or the exact place once revealed), a place an NPC knows, or the next step of a task an NPC gave you. Every one of them gets the same direction line, the **Guiding you to** chip and a pulsing ring, the map frames you and the target together, and it clears itself within 15 m. Whenever **Guiding you to** shows, the line is drawn. **Show me the way** in a Secret or task starts this in the app; the OpenStreetMap link stays as a second option.",
          "Walking into a zone greets you for a few seconds: **Welcome to** with the zone's name and how many quests wait there, once per visit; a tap opens the zone dialog. It never starts a quest by itself. On a desktop the name then stays as plain words over the map. On a phone (19 Dec) the greeting is a notice that drops in from the top over the header and slides away again, and it comes back for a few seconds only when the zone opens, closes or is completed. Short messages drop in from the top the same way, so nothing on the map is pushed around while you walk.",
          "On a phone the chips under the header keep their places: day/night and the staking tier in the first row, **Guiding you to** in the row below. The round button with two arrows on the right of that row turns on **Explore mode**: only the map and the bottom menu stay (the demo pad too, in the demo), and one button at the top right brings the header, chips and map buttons back. It stays on until you turn it off, and is also in Settings → Map.",
          "Zone areas are not drawn on the map since 19 Dec: no coloured fill, edge or aura curtains that cover the 3D town. A zone keeps its pin and totem, the notice when you walk in, and its quests load around you as you walk. The 3D buildings of the Czech map (City or QuestLayer style) load about 600 m around the middle of the map instead of a few blocks.",
          "While you walk, the camera that follows you moves closer behind you and steps back a few seconds after you stop. Your own zoom is the level it returns to; with reduced motion on it does not move. Zooming the map far out no longer ends in a flat strip of tiles: at country scale it turns into the 3D globe, and My location brings you back to the street.",
          "**Actions** sits in the bottom right corner on every map (Test Layer, GotchiGO and MetaLayer): a round purple button with a white rim and the word ACTIONS under its icon, bigger on desktop. One tap fans out notes, mood, tasks, Secrets and **Create a quest**, shown from the first screen whenever creator quests are on.",
          "When a quest, find or character is in reach, the **Open …** button at the bottom gets a gold rim that gently pulses; with reduced motion on, the rim stays and the pulse is off.",
          "A zone dialog is the title, one row of icon facts (tier, open window, done today, XP, QGOLD and Auras left) and a list of one-tap quests. The tier fact reads **Free** for a tier 1 zone, **Open to you** for a higher tier the explorer may already enter, and **Tier 2** or **Tier 3** only when it is still locked; the QGOLD left is written with its unit.",
          "Notes, shouts and topics sit on the map as closed icons; a tap opens the text, a second tap opens the thread and the X folds it again.",
          "Quests made by players stand out on the map: a bigger round pin with a pink rim, the creator's photo (or the quest art) and the title under it; a tap opens just that quest in a dialog over the map (photo, Go, rating and discussion), and the X closes it. The Community screen with its tabs opens only from its own button; the creator's name in the dialog leads there. Quests that start on the same spot fan out side by side. Player tasks and Secrets have no map markers; they are reached from Community and Nearby.",
          "Each step shows its requirement (location, footprint, question) before confirmation. A minimum distance between stops is never described as a walking route; an unknown duration stays unknown.",
          "The confirmed result replaces the quest overlay; it is never stacked or repeated. Receipts, proofs and optional share actions sit under Learn more.",
          "Browsing Explore never replaces the active adventure; closing the list restores it and its server checkpoint.",
          "The zone you stand in gets a stronger outline and a short activity cue. It is a hint only: it never proves presence or grants a reward.",
        ],
      },
      { h: "First play and teaching" },
      {
        list: [
          "A new explorer without a deep link sees one skippable, illustrated guide before the map. Restored sessions and deep links never open it.",
          "First-time tips teach one action each, independent of any AI reply. They belong to this browser and player and never mark progress or grant rewards.",
          "Settings (the gear in the top right corner) has one helper switch: **Pip, your guide** where the tour runs, **First-time tips** elsewhere. Off hides the helper and the tips; on brings them back, also after the first-steps card was closed. Settings → Help reopens How to play and answers questions; the links to How it works, Wiki, Economy and Treasury sit at the bottom of Settings.",
          "The avatar button at the top right shows your level ring, a purple star with your total XP (shortened to 1.2k or 12k so it fits on a phone) and your QGOLD. A picked-up coin flies to the QGOLD counter; any XP you earn (coins, quests, tasks, challenges) flies as a +XP chip to the star, which then bumps (a fade under reduced motion). The same on the Test Layer and GotchiGO. A new wearable opens a short, closable item moment once.",
          "On desktop, Inventory, Community and Profile open as a centred card over the dimmed map; on phones they are full screen.",
          "The logo button at the top left opens the world menu: a dropdown under the button on desktop, a bottom sheet on phones. Its first row links to **How it works**, **Wiki** and **Treasury**; below are the worlds to switch between. Right under it sits the **staking tier chip** (Free, Staker, Tier 2 or Tier 3, in the map's tier colours); a tap opens Profile → Stake. On a phone, while a **Guiding you to** chip shows, it comes first under the header and the tier chip and the zone label move down under it; Pip waits right under the header on the right. It is there on the Test Layer, GotchiGO and MetaLayer alike.",
        ],
      },
      { h: "Three kinds of value" },
      { viz: "money-modes" },
      {
        table: {
          head: ["Unit", "What it is", "Where it lives", "Transferable"],
          rows: [
            ["XP / QXP", "Experience from play. Drives levels and gates.", "Game DB; QXP mirror contract on NEAR", "Never (soulbound)"],
            ["QGOLD", "Token fully backed by NEAR, 6 decimals. The game counts it in its smallest unit, so every amount on screen is a whole number: 1,000,000 QGOLD in the game is 1 QGOLD token in a NEAR wallet, and 1 NEAR reads as 1B QGOLD (stake, prices and rewards all use this one scale). Coins and zone prizes earn it, payout rounds mint it, every purchase burns it. Its rate R only rises.", "`questlayer-qgold-vault-20261104.testnet`; unpaid amounts wait in the game DB", "Yes (NEP-141)"],
            ["NEAR / test NEAR", "Prize pool money, stake, fees, Aura prices.", "Rewards, vault, market and Intents contracts", "Yes"],
          ],
        },
      },
      { h: "How the parts connect" },
      { viz: "architecture" },
      { h: "Where to look next" },
      {
        list: [
          "[How it works](/how-it-works): the short animated player intro.",
          "[Economy](/economy): the public ledger with transaction links.",
          "[Treasury](/treasury): the treasury dashboard and its model.",
        ],
      },
    ],
  },
  // ------------------------------------------------------------------ play
  {
    id: "walk-and-collect",
    group: "play",
    title: "Walking, coins and finds",
    tldr: "Real play moves **only with your phone's GPS**; the Test Layer's city demo walks with a joystick. Coins lie on public paths, appear in six daily waves and collect themselves as you pass. The server confirms each one exactly once.",
    keyFacts: [
      ["95–120 m", "between coins on a path (60 m near a zone)"],
      ["6 waves", "of coins between 07:00 and 22:00 local"],
      ["15 km/h", "GPS travel cap (the demo is exempt)"],
      ["35–60 m", "GPS coin reach, wider when the fix is poor"],
    ],
    hero: "core-loop",
    status: "live",
    updated: "2026-12-11",
    sources: ["docs/MAP-REWARDS.md", "docs/NATIVE-AUTO-COLLECT.md", "docs/NATIVE-GAME-MAP.md", "docs/PEER-APPEARANCES.md", "docs/FIRST-SESSION.md", "src/useDemoWalk.ts", "src/play-here.ts", "server/poi/live-source.mjs", "src/map-motion.ts", "src/gps-facing.ts", "src/quest-route.ts", "src/QuestBrief.tsx", "src/GameMap.tsx", "src/RewardBursts.tsx", "src/coin-pickup.ts"],
    blocks: [
      { h: "Movement" },
      {
        list: [
          "**GPS play:** no tap-to-walk anywhere. The character and the follow camera use your moving course; stationary jitter, stale or inaccurate fixes and big jumps never invent a turn. Manual panning pauses follow; My location or walking on restores it.",
          "**City demo:** a collapsible joystick (drag the knob: up walks the way you face, sideways turns, down steps back at 0.6× speed); arrows and WASD work too. A Run toggle, on by default, moves at 14 m/s; walking is 5 m/s. On the Test Layer both are five times faster (70 and 25 m/s) so a tester can cross the city, and coins nearby are checked every 0.2 s instead of 0.6 s. The demo is exempt from the GPS travel cap (about 15 km/h).",
          "**Start where you are:** after sign-in the game asks for location and opens the world around you: POI quests and backed coins of your street cell anywhere on Earth (funded cell zones in Czechia). The Plzeň city demo is the fallback when location is refused or unavailable, or when you pick Demo in Settings → Map; that choice is remembered until you pick Use GPS again. A refused start-up request keeps the demo without a warning.",
          "Opening a dialog releases held movement; closing it never resumes an old key press.",
          "Quest buttons only turn the explorer toward the target; within 3 m the demo snaps onto it so thin path zones count.",
          "Multi-stop walks keep their stop numbers. Ordered walks accept only the server's next stop; any-order hunts say **Any order** and use the nearest remaining stop. Confirmation needs the 25 m range, the zone footprint and fresh GPS; the server alone advances progress.",
          "Reduced motion moves the camera without animated travel.",
        ],
      },
      { h: "Coins" },
      { viz: "map-coins" },
      {
        list: [
          "Coins sit on mapped public paths, 95–120 m apart (60 m within 300 m of a zone). Every coin of a day is backed QGOLD of the same value; a pioneer coin counts twice.",
          "Six waves between 07:00 and 22:00 local time, each start shifted by up to ±30 min from the day seed. A later wave's coins stay hidden and cannot be claimed early.",
          "The city demo has no waves, so visitors in any time zone can play; its coins carry the same backed value.",
          "**One coin, one pick-up.** A coin can show in more than one world at the same spot (the GPS city map and the city demo share their street cells). Whoever picks it up first, in any world, takes it: every other explorer gets \"Another explorer got this coin first\", and the coin leaves their map at once.",
          "**Forgiving GPS pick-up.** A phone between houses often reports ±30–50 m, so a coin on the edge of the pavement could stay out of reach. With GPS the reach is 25 m plus the reported accuracy: at least 35 m, at most 60 m. Fixes up to ±65 m and up to 30 s old count. The app and the server use the same rule, and the travel guard and XP caps still apply. The city demo keeps its 18 m reach.",
          "Every claim is confirmed by the server before the floating reward chip appears. Retrying a request returns the original receipt.",
        ],
      },
      { h: "Street finds and the first session" },
      {
        list: [
          "Street finds are bonus objects next to paths. Lurker monsters hide next to them (60 m reveal).",
          "A newcomer anywhere in Czechia gets a coach: nearest find, first coin, first chest, an Aura to try on, then the nearest quest with a pin and a numbered route.",
          "**Quests load as the map moves:** when a pan or zoom settles at zoom 12.5 or closer, the map searches what it shows by itself, the spot in the middle first and then up to three more about 1.2 km apart (within 2.6 km of the middle), one every 2.5 s, quietly with a small \"Looking for quests here…\" note; a newer view cancels the rest. Further out, tapping an area's coin label (for example 10 coins · 5,000 G) flies there and loads its quests. Search this area stays as the fallback when a search failed, and walking 650 m from searched spots searches automatically (every 6 s at most on the Test Layer, 20 s elsewhere).",
          "**Map filter:** the round filter button above Actions shows or hides four kinds of quest places with their counts: Walks, Stories (places with a local story), Places (other quest places) and Zones (the big city zones). The choice is kept on the device; hidden places still count, and the place that is open, guided to or recommended always stays on the map.",
        ],
      },
      { h: "Reward ledgers and other explorers" },
      {
        list: [
          "**Map coins (default):** every coin and zone prize is backed QGOLD. It shows as on its way in Profile → Stake → Earnings and the next payout round mints it to your NEAR account, created automatically. This stays the ledger after any wallet sign-in.",
          "**Test network ledger:** projects the funded Plzeň NEAR day onto the map and collects with fresh GPS, one request at a time. It runs only when you pick it in Settings → Advanced → Developer or open Expeditions.",
          "Other explorers within about 1.5 km appear live on the map (name, look, position) while their game is open on screen; Settings → Show me to nearby explorers turns it off. GPS and demo players see only their own kind. Profiles never show a position; wallets, balances and inventory are never shown.",
        ],
      },
    ],
  },
  {
    id: "zones-and-quests",
    group: "play",
    title: "Zones, quests and the daily board",
    tldr: "Every day Plzeň gets **six quest zones**, and every street cell can hold up to six POI quests, two landmark clues and NPC errands. Three small daily goals pay **+50 XP**; there are no streaks and no penalty for skipping a day.",
    keyFacts: [
      ["6", "city zones a day"],
      ["≈ 400 m", "demo zones from náměstí Republiky"],
      ["≤ 6", "POI quests per street cell a day"],
      ["+50 XP", "for today's three goals"],
    ],
    hero: "day-clock",
    status: "live",
    updated: "2026-12-11",
    sources: ["docs/WORLD-GENERATION.md", "docs/DEMO-ZONES.md", "server/demo-zones.mjs", "docs/LANDMARK-ERRANDS.md", "docs/DAILY-BOARD.md", "docs/QUEST-TEMPLATES.md", "server/world-planner.mjs", "server/poi-quests.mjs", "docs/LOCAL-STORIES.md", "server/local-stories.mjs", "docs/WALKS.md", "server/walks.mjs", "server/ai/walk-authoring.mjs", "scripts/quests/import-local-stories.mjs", "server/landmark-clue.mjs", "server/npc/routes.mjs", "src/DailyBoard.tsx", "src/actors-layer.ts", "src/ZoneActivities.tsx", "src/zone-landmarks.ts", "server/spatial/organic-shape.mjs", "src/LockedZone.tsx"],
    blocks: [
      { h: "City zones" },
      {
        p: "A reviewed city gets six citywide zone slots a day: varied, non-overlapping polygons that need real walking between them. A zone shows a tall 3D totem of its type, a translucent wall, an aura on the ground and the loot it holds. The colour names the tier: **Tier 1 green, Tier 2 yellow, Tier 3 red**. Tier 2 and Tier 3 zones keep their full wall and colour all day, also before and after their short open window, with the countdown on the chip; only a zone you cleared steps back. Rarer zones open for a shorter window, with a countdown everyone sees.",
      },
      {
        table: {
          head: ["Zone tier", "Open window", "Typical reward"],
          rows: [
            ["Tier 1", "All day", "XP, chest Aura while stock lasts, prize share"],
            ["Tier 2 (one timed slot)", "3 h from 12:00", "Bigger prize, rare chest"],
            ["Tier 3", "1 h from 18:00", "Largest prize, epic/legendary chest"],
          ],
        },
      },
      {
        list: [
          "**Tap the altar** in the middle of a zone (or its pin) to open the zone detail: whether it is open now or when it opens, how many of today's activities you have done, the XP, QGOLD and chest Auras still to win, and when the zone gets new activities and rewards (the next local midnight, when the daily world swaps).",
          "**The round icons floating inside a zone** are the chest Auras its chest can hold today (ring colour = rarity) and a gold coin when an activity there pays QGOLD. Tap one to see what it is and jump to the zone's activities. They disappear once the zone is closed or cleared; the zone itself stays on the map all day with the chip “Closed · new zones tomorrow”: a Tier 1 or cleared zone with a low, dimmed wall, a Tier 2 or Tier 3 zone still in full colour.",
        ],
      },
      {
        note: "Demo layout on testnet now (`DEMO_ZONES`): the six Plzeň zones follow their OpenStreetMap park or square outlines (an irregular blob where OpenStreetMap has no usable area), about 55–85 m across, at least 80 m apart, on the park ring around náměstí Republiky (náměstí Republiky, sady Pětatřicátníků North and West, Smetanovy sady, Šafaříkovy sady, sady 5. května), each within about 400 m of the start on a loop of about 2 km. All of them are open the whole day with no countdown, and chests, guardians, NPCs and monsters stay near the centre. Each compact day is its own world, mainnet refuses the switch, and the table above returns when it is off.",
      },
      {
        p: "Tier 3 zones are always on the map but locked until the explorer reaches Tier 3 in the vault (50 NEAR of matured weighted stake): a dashed edge, a lock on the pin and a \"🔒 Tier 3\" plate. Walking into one opens a dialog that says which tier it needs and how much to stake, with a Stake button and a How it works link. Tier 2 places stay open to everyone. Outside reviewed cities, one plain visit per street cell is such a Tier 3 place (70 m, double visit XP, never a funded cell zone). Zones outside reviewed cities are irregular blobs, not circles.",
      },
      { h: "Quest kinds" },
      { viz: "quest-kinds" },
      {
        list: [
          "**POI quests:** every H3 res-7 cell (about 5 km²) holds up to 6 a day, at least 250 m apart, from checked public places; at most 2 are category hunts (visit any 3 cafés). Open 08:00–20:00 local (all day on the Test Layer), rotating every 72 h. After closing time a player who did none of them reads that quests here are closed for today. XP only: 40 visit, 90 hunt, 60 chest (one chest per cell and day). An empty cell says Nothing here yet.",
          "**Local stories:** 3,476 Czech and 831 Spanish places carry a story from a local source (heritage registers, municipal and nature-conservation sites). In their cell they are picked first, at most three a day, as single visits; 845 of them have their own title and a clue to check on the spot. After the visit the quest shows the source sentence word for word, with a link to the source, and a short legend once one is written for the place. Visit XP only. They appear in GotchiGO and on the Test Layer alike, and count as quests on the globe. About 2,600 story places show a photo of the place from Wikimedia Commons on the map pin and in the quest, credited to its author and licence; every mapped place's pin also carries a small emblem of its kind (castle, fountain, memorial and so on).",
          "**Themed walks:** a route of 3-6 real places on one theme that ends at a finale such as a castle, a lookout or a great tree (68 walks in Praha, Plzeň and Madrid, plus about 4,190 walks with about 15,490 stops in Plzeň, within 50 km of it, to about 1,700 castles, chateaux and ruins and through about 2,370 villages and towns across Czechia, most with a Commons photo; these are written half by Claude and half by NEAR AI, which wrote its half on the server, and each walk says which). At most 3 start in a cell a day. The map shows only the next stop; each stop gives a small look-around task and asks one small question (a year, a height, the compass, or a quiz) and then tells a true fact from its source, in English with the original on tap, into a notebook; the finale asks a question the notebook answers. 30 XP a stop plus 20 XP per right answer, paid after the finale; a wrong answer never stops the walk. Places on a walk are not offered again as single story visits.",
          "**How a walk looks:** the quest detail reads like a walking guide: a trail of dots (stops done, the one ahead, the finale flag), the stop ahead as a photo card with its name and \"Stop N of M\", a \"Look for\" task, the question as big A/B/C answer tiles right above the one confirm button, and the notebook as a timeline with each stop's photo, how the answer went and its fact. Every photo keeps its author and licence. The reward moment shows the walk's last photos as postcards above the notebook. Place photos are served at 500 px where Commons has that size.",
          "**Landmark clues:** up to 2 per cell and day; the answer is a Wikidata fact. One answer per player: 70 XP right, 20 XP wrong.",
          "**Errands:** each quest giver hands out one a day: visit a place, come back for a fresh encounter. 40 XP, +10 for a right clue. When every step is done, the NPC carries a gold **Report back** sign until the turn-in.",
          "**Guardians:** a zone guardian stands on its zone's chest. The chest answers `423 GUARDED` until you win; the win drops the chest right there and **Open the chest** points the map at it.",
          "Nightly AI flavour gives each quest a short line; short action-led template text is the fallback.",
        ],
      },
      { h: "Today's board" },
      {
        p: "Three small goals a world day, picked from today's world (default: 10 coins, 1 monster, 1 NPC; fallback finds, a quest, 20 coins). All three pay **+50 XP once**. Each unfinished goal has **Show me**, which points the map at the nearest monster, NPC, boss, open quest, find or coin; hidden lurkers are never revealed.",
      },
    ],
  },
  {
    id: "progression",
    group: "play",
    title: "XP, levels and badges",
    tldr: `${MAX_LEVEL} levels on a \`100 × (level − 1)²\` curve. Every level unlocks something to do or wear, **never better odds or bigger payouts**. Badges are cosmetic.`,
    keyFacts: [
      [String(MAX_LEVEL), "levels"],
      [topXp.toLocaleString("en-US"), "XP for the top level"],
      [String(PLACE_BADGES), "place badges, soulbound NFTs"],
    ],
    hero: "xp-curve",
    status: "live",
    updated: "2026-11-11",
    sources: ["docs/LEVELS.md", "docs/GAME-LOOPS.md", "docs/NATIVE-PROGRESSION.md", "docs/BADGES.md", "server/data/level-table.json", "server/data/place-badges.json", "src/levels.ts"],
    blocks: [
      { h: "Levels" },
      { p: "Levels add to monster duel power alongside skill. Equipment stays cosmetic. The table comes straight from `server/data/level-table.json`, the file the server uses." },
      { table: { head: ["Level", "XP needed", "Unlock", "Level Aura"], rows: levelRows } },
      { p: "A linked NEAR account shows its own confirmed XP, read from the rewards contract." },
      { h: "Badges" },
      {
        list: [
          `**Place badges:** ${PLACE_BADGES} curated notable places (peaks, viewpoints, landmarks, bigger cities). GPS only, never in the demo. Minted as soulbound NFTs on \`questlayer-badges-20261102.testnet\`.`,
          "**Player badges:** POAP-like soulbound badges players design for places or finished quests, claimed with a server-signed claim.",
          "Badges are decorations: not sellable and never part of the inventory economy.",
        ],
      },
    ],
  },
  {
    id: "npcs-and-monsters",
    group: "play",
    title: "NPCs, monsters and mini-games",
    tldr: "NPCs walk real paths **around the clock** and offer quests, errands, trades and stories. **The server decides every offer; the AI only phrases it.** Monsters are beaten by skill, never by paying or wagering.",
    keyFacts: [
      ["24/7", "NPCs and monsters on the map, day and night"],
      ["1 h", "cooldown after a lost duel"],
      ["1,200 HP", "weekly shared boss"],
      ["12", "element shards a day at most"],
    ],
    hero: "actor-dialog",
    status: "live",
    updated: "2026-11-28",
    sources: ["src/MonsterChallenge.tsx", "src/BossFight.tsx", "src/ChallengeExample.tsx", "docs/NPC-PLAN.md", "src/NpcSheet.tsx", "src/come-back.ts", "src/ActorPortrait.tsx", "src/nearby-action.ts", "src/useFormDraft.ts", "docs/ACTORS-API.md", "docs/MONSTER-CHALLENGES.md", "docs/MONSTER-HUNT.md", "docs/NPC-GAMES.md", "docs/NPC-TRADERS.md", "docs/KEEPER-VAULT.md", "server/actors/service.mjs", "server/actors/poi-file-source.mjs", "server/npc/service.mjs", "server/npc/lore.mjs", "server/npc/agents.mjs", "src/NpcChat.tsx", "docs/NPC-MEMORY.md", "server/data/npc-lines.json"],
    blocks: [
      { h: "Who walks the map" },
      {
        table: {
          head: ["Archetype", "What it does"],
          rows: [
            ["Quest giver", "Quest lines and one errand a day; patron lines for stakers. Out day and night, around the clock"],
            ["Storyteller", "Story chapters; a patron chapter for stakers"],
            ["Trader", "Buys and sells Auras on NEAR Intents with a purse that must grow"],
            ["Keeper", "The Gate Keeper's Vault tab is the **Game economy** dialog: four small pictures of the loop (walk, collect, stake, unlock) and the same stake form as Profile → Stake; once you have staked it also shows your stake, ceremonies and the inner vault"],
            ["Wandering rare", "Rare encounter with a patron option at Tier 3"],
            ["Roamer / guardian / lurker / boss", "Monsters: roam, guard a zone chest, hide by finds, weekly shared boss"],
          ],
        },
      },
      { p: "Reviewed cities have a hand-cast list; every other city and cell gets a generic cast (quest giver, storyteller, wandering rare, one roamer, two lurkers). Its NPCs stand at real named places from the checked place database (a park, a castle, a viewpoint on a public path), or at a path junction where a cell has none. Day and night casts switch with the real sun." },
      { h: "Encounters" },
      {
        list: [
          "An encounter is a portrait and three tabs, one job each. **Talk** is the conversation: the greeting and the NPC's own question arrive as chat messages, **Answer** under the question turns your next message into the answer, anything else is ordinary chat.",
          "**Tasks** holds everything the NPC offers (quests, errands, trades, rolls), rewards ready to collect and the tasks you are doing for it. Tapping an offer calls the real accept endpoint and, once confirmed, returns to the map guided to the first stop. An available offer, an active task or a reward ready to collect opens Tasks. With no tasks, the keeper opens Vault when available and other NPCs open Talk. If you pick a tab while the greeting loads, it stays selected.",
          "**Profile** tells who the character is (its story and what it likes) and lists up to 12 **places it knows** from the shared memory of the place, nearest first, with the distance from the NPC.",
          "Unsent NPC messages are kept as local drafts per explorer, world and actor; they never store tokens or prove anything.",
          "Nearby Open cues only open the encounter; the server still checks location, timing and availability.",
        ],
      },
      { h: "NPC missions and shared memory" },
      {
        list: [
          "Every NPC has its own mission card and asks one question about the place in the Talk tab: the best pub, where to eat, what is worth seeing, a hidden corner or the best view.",
          "NEAR AI turns a useful answer into a short neutral tip for that city (or map cell in the World). Other explorers who ask the NPCs get the best tips back: \"explorers tell me…\". Nobody sees who said what.",
          "A new tip pays **30 XP**, confirming a known tip **10 XP**. At most **3 rewarded answers a day**, one per NPC, and the XP counts toward the daily location XP limit.",
          "Answers with links, contacts, personal details, insults or attempts to change the NPC's rules are refused before any AI sees them, and the tip is checked again afterwards. Without AI an answer waits unseen and pays nothing.",
          "Every NPC has its own voice: a personality card and its own lines for greetings, small talk, jokes and \"I don't know\". NPCs always answer in rich, vivid English, even when you write to them in another language. When the AI is off or busy the NPC still answers in character and points to explorers' tips when asked about places.",
          "Plzeň starts with a hand-checked set of tips with map positions. An optional Wikipedia lookup (off unless the host turns it on) adds sights near an NPC with their positions; it sends only map coordinates, never what a player wrote.",
          "A tip that names a place with a known position shows its distance in the NPC's Profile; a place without one is listed without a distance.",
        ],
      },
      { h: "Monsters" },
      { viz: "monster-flow" },
      {
        list: [
          "Formats: quiz, rhythm, rune path, memory and stance duel. An encounter shows today's formats as icon buttons with a short name (Riddles, Rhythm, Rune path, Rune song, Duel); picking one starts it. Traders and keepers open their counter right away, with no Continue step. Power = level (capped at 20) + skill; Auras never change odds.",
          "A new format can show a short example first (local, no request, no reward). Timed challenges never open help automatically. Touch and keyboard both work.",
          "A loss means a 1 h cooldown; one defeat per monster per day. No wagering of any kind.",
          "A monster or NPC with nothing for you says so and when to come back: after a lost try, the cooldown end; after a win, its first active minute tomorrow (same hours and day/night phase); a beaten weekly boss, next Monday. The server sends the time (`comeBack` on the encounter); the NPC chat stays open.",
          "Rewards: XP, element shards (max 12 a day) and roll tickets from lurkers.",
          "The weekly boss has 1,200 shared HP; each player lands one hit every 10 minutes. Three or more hits on a defeated boss earn the Bossbane Aura once.",
        ],
      },
      { h: "Golden Altar" },
      { p: "The Golden Altar is a crafting spot. An **offering** is what you lay on it: shards plus common Auras, which the altar consumes and turns into one rarer existing edition. Recipes: Wardbreaker (10 shards + 1 common + a guardian win), Polar (6 frost + 1 common), Comet, Storm and Moon (8 element shards + 2 commons + a guardian win). You can make a few offerings a day; the limit rises at L6." },
      { h: "Wisp rolls" },
      { viz: "wisp-roll" },
      { p: "A lurker quiz win earns a roll ticket. The roll runs on chain with commit-reveal and NEAR block randomness, so neither the server nor the player can bias it. Tickets are earned only; nothing can be bought or wagered." },
      { h: "Traders" },
      {
        list: [
          "Sell price ≥ cost × 1.10. Premium buys only with ≥ 10 % resale margin; the premium budget is 50 % of the 7-day profit.",
          "Patron rates (Staker + L4): sales at max(market × 0.85, cost × 1.10), buys at min(market × 1.20, resale / 1.10), 3 rares → 1 epic trade-up.",
          "3 trades per player, trader and day. 10 trades with one trader earn the Merchant's Ledger Aura.",
          "One tap settles a trader deal, with no wallet window: the secure account signs the Aura hand-over of a trade-up and the exact buy or sale on NEAR Intents by itself, because it asks the game server (`/api/npc/trades/signing`) which deals you accepted. Anything that does not match an accepted deal still asks Yes / No.",
          "A keeper worker (every 10 min) restocks up to 3 rare/epic Auras, sweeps profit above the float into the prize pool and refills the float.",
        ],
      },
    ],
  },
  {
    id: "collectibles",
    group: "play",
    title: "Auras and collectibles",
    tldr: `Auras are wearable effects in two slots, ${EDITIONS.length} designs minted as NFTs on NEAR. They **come as rewards**: for quests, from zone chests and monsters, and waiting on the map, more of them in harder places. Chest, level and roll Auras are **secured to your account automatically**, with no wallet pop-up.`,
    keyFacts: [
      [String(EDITIONS.length), "Aura editions"],
      ["Rewards", "the only way Auras enter the game"],
      ["2", "slots: above and below the character"],
      ["2 %", "royalty to the treasury on resales"],
    ],
    hero: "aura-catalog",
    status: "live",
    updated: "2026-11-14",
    sources: ["docs/NATIVE-AURA-CLAIMS.md", "docs/COLLECTIBLES-REVIEW.md", "docs/ASSET-CATALOG.md", "server/data/aura-catalog.json", "server/earned-editions.mjs", "src/Inventory.tsx", "src/MarketBoard.tsx", "src/GoldShop.tsx", "src/AdventureResults.tsx", "src/WearableMoment.tsx"],
    blocks: [
      { h: "Inventory: Wardrobe and Shop" },
      {
        list: [
          "**Wardrobe** shows the character with its two Aura slots, then one grid of everything owned: game Auras, Auras secured on NEAR (wallet badge) and Aavegotchi wearables (Clone tag or gold check). Worn items first; filters All, Auras, Wearables, Worn.",
          "Tap an item for Try it on / Take it off and Sell. Sell asks for a price in QGOLD (1M to 1,000B, the same QGOLD as rewards; 1 NEAR reads as 1B QGOLD and the trade settles in NEAR) and lists the Aura in Shop → Market (a game Aura is secured first). A worn secured Aura must be taken off first.",
          "Unowned editions sit in a separate catalog; catalog art never implies ownership or current availability.",
          "**Shop → Items:** everything QGOLD buys as illustrated cards, priced in QGOLD (emotes, marker frames, lures, trader gear); every purchase burns QGOLD.",
          "**Shop → Market:** every Aura for sale as a card, from the NEAR Intents book (NPC traders included) and the market contract. Filters All, Above, Below, Mine; sort by newest, name, rarity or price. Buying signs with the explorer account; card prices are rounded up to 4 decimals. Before a buy the game checks the paying account: with no explorer account yet or too little NEAR (price plus a little gas; wNEAR already in Intents counts), **Buy** opens a **Why you can't buy this yet** dialog instead of an error. It is one line (what the payment needs and what you have, in QGOLD, paid in NEAR) and one main button: **Use my QGOLD** when your QGOLD covers it, otherwise **Get test NEAR** or **Connect a NEAR wallet**; Copy address and Check again sit below, and **More ways** folds the wallets to install (Meteor, HOT, MyNearWallet) and NEAR Intents (opens at mainnet). Market prices read in QGOLD too. The same dialog backs the Intents **Buy** under More trading tools and the Stake page.",
        ],
      },
      { h: "Where Auras come from" },
      {
        table: {
          head: ["Source", "How you get it", "Claim prefix"],
          rows: [
            ["chest", "Zone chests, gated by zone tier and level", "server award"],
            ["level", "Reaching L5–L10, once", "`earned:level:`"],
            ["npc", "NPC lines, chapters, trades, wisp rolls, patron path", "`earned:npc:`"],
            ["monster", "First guardian win, boss hits", "`earned:monster:`"],
          ],
        },
      },
      {
        list: [
          "Claim-only editions mint only for their claim prefix; chests never drop them.",
          `Auras have no capped supply: they keep appearing as quest and map rewards. The collectibles contract numbers serials without a limit too (upgraded on testnet 12 Nov 2026).`,
          "Earned editions are awarded **once per player ever** (`earned_editions` ledger). Set bonuses are cosmetic.",
          "Confirmed results show the set, serial and edition limit; that limit is never labelled as remaining stock.",
        ],
      },
      { h: "Securing and trading" },
      { viz: "aura-secure" },
      {
        list: [
          "Chest, roll and level Auras are secured automatically: the device key signs `redeem_aura` and the relayer pays gas. A worn Aura is secured too and put straight back on (`equip_aura`), and the explorer record it needs (`mint_avatar`) is created silently as soon as the explorer owns an Aura, so nothing has to be tapped.",
          "An Aura secured by hand (Wardrobe → Advanced → Secure this Aura) checks its claim by itself: opening the card again asks NEAR whether it minted and shows it as secured, and Finish securing on a claim NEAR already used confirms it instead of failing. Settings → On chain hides a failed attempt once the same Aura claim or explorer mint succeeded.",
          "Selling lists the Aura on NEAR Intents (see the Intents chapter). The secure account window asks to approve the sale first, right after the Sell tap; only then does the Aura move to the verifier, so a declined sale leaves it in the collection. A 2 % NEP-199 royalty goes to the treasury on outside marketplaces such as Mintbase.",
          "Planned: trading real Aavegotchi wearables through the Aavegotchi marketplace and its engine. Today wearables on the map are free clones and originals stay in the wallet.",
        ],
      },
    ],
  },
  {
    id: "wearables-and-explorers",
    group: "play",
    title: "Wearables, explorer cards and your profile",
    tldr: "About **one street find in three** is a free clone of an official Aavegotchi wearable; a linked Base wallet adds a gold check to originals you own. Tap any explorer for a public profile; your own Profile holds your story, your stake and settings.",
    keyFacts: [
      ["≈ 1 in 3", "street finds is a wearable"],
      ["12", "wearable finds per world at most"],
      ["6", "ready wave phrases, no free text"],
      ["512 px", "texture limit so every gotchi fits a phone in 3D"],
    ],
    hero: "wearable-rarity",
    status: "live",
    updated: "2026-11-14",
    sources: ["docs/PLAYER-CARDS.md", "server/gotchi-wearables.mjs", "server/gotchi-outfit.mjs", "src/Character.tsx", "server/player-waves.mjs", "server/demo-bot-chat.mjs", "src/PlayerCard.tsx", "server/origin-sync.mjs", "server/aavegotchi.mjs", "src/WearableMoment.tsx", "src/Inventory.tsx", "src/OwnedGotchis.tsx", "server/player-journey.mjs", "src/CharacterJourney.tsx", "src/StakeEarn.tsx", "src/FuelTheCity.tsx", "server/gotchi-models.mjs"],
    blocks: [
      { h: "Wearable finds" },
      {
        list: [
          "The catalogue is read from the Aavegotchi contract on Base and the artwork is served from the contract, never copied. A find shows that pixel art inside the rarity ring of its map marker; unreadable art falls back to a sparkle.",
          "Picking one up is a normal street claim (GPS check, travel guard, XP caps). The clone is a database row, never an NFT: not tradable, no QGOLD value. It lands in Inventory → Wardrobe.",
          "One item per slot (head, face, eyes, body, hand, pet), drawn at its official canvas place. **Try it on** shows it at once on the map character, the profile button, the Wardrobe and the profile; in 3D the official Aavegotchi renderer draws the whole dressed ghost as one model (slots 0-6 in its name), asked for the first time a look is worn; until it exists the map shows the dressed 2D ghost.",
          "Wearing one of your own Aavegotchis, Try it on puts the item into that gotchi's in-game outfit (a hand item takes a free hand); Take it off gives the slot back to the gotchi's real gear.",
          "**Verified originals:** link a Base wallet with a signed message and every clone whose original is in that wallet gets a gold check for 24 hours after the last read. Others see only verified, never the address.",
        ],
      },
      { h: "Why Aavegotchi" },
      {
        list: [
          "**Open dataset.** Every wearable, its slot, rarity and pixel art lives openly in the Aavegotchi contract on Base, so the game reads it live instead of drawing or licensing its own catalogue.",
          "**A community that makes games.** Aavegotchi players already build and play games together (the Gotchiverse and many community titles), so QuestLayer joins an ecosystem instead of starting one. The team behind QuestLayer is part of that community.",
          "**It looks good.** The pixel ghosts and wearables read well on a small phone map and match the game's style.",
          "**Room to grow.** Real ownership (originals verified in a wallet), a working renderer for restyled looks, and a marketplace that later lets real wearables move between games. The same ghosts can walk the map, a voxel layer and other community games.",
        ],
      },
      { h: "Your own Aavegotchis" },
      {
        list: [
          "Signing in with an ETH wallet (or linking one) reads its Aavegotchis on Base. You are dressed in the one with the highest rarity score (BRS) unless you chose the starter ghost; Inventory → Wardrobe lists them, best first, to switch in one tap.",
          "The wallet is re-read every few minutes while you play; a gotchi that left the wallet is taken off.",
          "Restyle your gotchi with anything you own (map clones and wallet originals). The outfit is a look in the game only and changes nothing on Base.",
          "**3D:** a Settings switch turns 3D characters on. The official Aavegotchi renderer draws a restyled look (at most once per 15 minutes per look, 40 looks an hour); a new combination shows in 2D until it is ready. Once your 3D character is on the map it stays 3D while a find, an NPC or a zone sheet is open; if the phone drops the 3D view it tries again on its own. Textures are shrunk to 512 px so every owned gotchi fits a phone.",
        ],
      },
      { h: "Explorer cards and waves" },
      {
        list: [
          "Tap any explorer for their profile: name, level, the original Aavegotchi they wear with its BRS, play stats and equipment slots. A gold seal marks an original their wallet holds. A profile never shows a position, a wallet or the rest of a collection.",
          "Waves are six ready phrases. Limits: one per pair per minute, 20 sent and 30 received per hour; deleted after an hour.",
          "**Message** opens the encrypted inbox. Block hides presence, notes, waves, messages and the card both ways.",
          "Demo bots in the test world carry a **demo-bot** tag on their card and a small **bot** tag next to their name on the map; they take no waves and cannot be blocked. **Message** on a demo bot opens a short demo chat: the bot answers with ready in-character lines, nothing is stored and nothing goes on chain (bots have no inbox key). At most 12 lines a minute.",
          "Without a usable explorer account on this device **Message** stays off and the card says why: still being set up, earned with the first find, or the device is not linked yet (then **Link this device** opens Account and devices for the recovery passkey or, on testnet, a new account).",
        ],
      },
      { h: "Your Profile" },
      {
        table: {
          head: ["Tab", "What it holds"],
          rows: [
            ["Character", "Avatar, level and XP, your totals (finds, quests, tasks, monsters, wearables, badges, QGOLD on your account), Badges, a Messages tile for the inbox, and **Your story**: what happened, newest first (`GET /api/me/journey`). On a wide screen the avatar fills the left column with level and totals beside it; phones keep one column"],
            ["Stake", "One screen (Earnings was merged in on 12 Nov). The **tier chip** under the world switcher on the map opens it straight away. First a one-line **Why stake?** banner that links to [Why stake, and how it works](/wiki#why-stake). Below it, three small numbers: **your QGOLD** (with what the next payout adds), **QGOLD on the map today** and, once you have staked, **from your stake** (the yield kept for you). The page shows at once and fills its numbers as the chain answers: the tier ladder with the **yield share to the prize pool** (25 / 50 / 100 %) right under it, then a **tier choice** whose buttons show the current price in brackets (Staker (2B QGOLD), Tier 2 (10B QGOLD), Tier 3 (50B QGOLD); picking Tier 2 or 3 sets the yield share to 100 %, and a smaller share raises the amount, because tiers count stake × share) and one **Stake** button for the chosen amount. The first tap sets up your personal vault (a one-time setup fee that is not returned), the next tap stakes; each money step asks for one Yes in a small QuestLayer confirmation window; when staking is not possible yet (no explorer account, too little test NEAR), the button opens a **Why you can't stake yet** dialog instead of an error: the same one-line dialog as in the Market, with one main button (use your QGOLD, get test NEAR or connect a NEAR wallet, which then pays the stake). There is **one stake per explorer**: afterwards the only action is **Withdraw** (about 1–7 days, 4 epochs; the game moves the unlocked NEAR back and you withdraw it to your balance). Once you have staked, a collapsed **Your vault** shows the vault address, owner, validator, staked NEAR and your yield share. Payment receipts live in **Settings → Receipts**. Stake amounts, tier requirements and locked-zone prices read in the same QGOLD as rewards (2 NEAR shows as 2B QGOLD); the payment itself still leaves in NEAR and the signing window shows that."],
            ["Settings", "A drawer that slides in from the right behind the **gear** in the top right corner, not a Profile tab (13 Nov); a strip of the map stays visible beside it and a tap there closes it. Four short parts: **Map** (city demo or GPS, My location, Explore mode, City overview, Globe, Turn the map with me, 3D character), **Game** (the helper switch for Pip or first-time tips, Show me to nearby explorers, language, sound, vibration, reduce motion), **Help** (How to play, Ask a question, **Game economy**, which explains the game in four illustrated steps (walk, collect, stake, unlock) and carries the same stake form as the Stake tab, with no chain details: those are on [Treasury](/treasury) and [Economy](/economy)) and **Account** (save the explorer with a passkey, the NEAR wallet with its 12 words, Sign out, which asks once because an explorer without a passkey or words cannot come back). Everything technical waits under one folded **Advanced**: linked NEAR and Ethereum wallets, devices, the on-chain feed, receipts and the developer reward-ledger switch. Reference links close the sheet"],
          ],
        },
      },
    ],
  },
  {
    id: "community-local",
    group: "play",
    title: "Community: local chat and places",
    tldr: "Local chat is **the chat of the place you are in**: a distance filter (1–100 km), the most active shouts and topics on top, free messages below. Everything is created from **small dialogs over the map**. Messages and places are free; shouts and topics are paid. Reports and blocks work both ways.",
    keyFacts: [
      ["1–100 km", "how far Local chat reaches"],
      ["1 day · 1 week", "how long a chat message stays"],
      ["7 days", "longest shout"],
      ["6 authors", "make a topic free for good"],
    ],
    status: "live",
    updated: "2026-11-14",
    sources: ["docs/MAP-NOTES-UI.md", "server/social-content.mjs", "server/social-note-expiry.mjs", "server/community-places.mjs", "server/gold-spend/places.mjs", "src/LocalChat.tsx", "src/MapNotes.tsx", "src/gold-map-layer.ts", "src/PlaceMessages.tsx", "src/CommunityPlaces.tsx", "src/MapPeek.tsx", "src/PinLine.tsx"],
    blocks: [
      { h: "Create from the map" },
      {
        p: "Three of the seven items in the map's Actions menu, **Leave a note**, **Open a topic** and **Add a place**, open small dialogs: a pin in the ground, a text field, one switch and one button. The map stays where it was. Community holds the lists: Quests, Tasks, **Local chat**, **Places** and Creators.",
      },
      { h: "Local chat" },
      {
        p: "Local chat reads like the chat of the place you stand in. On top, one **distance filter** (1, 3, 10 (default), 25, 50 or 100 km; the choice is remembered on the device) decides how far away posts may be for everything below it. Then **Active around you**: the most active shouts and topics in that distance as swipeable cards (posts, author, distance), with Shout and Topic buttons and **See all** for every sort (latest, following, popular, recommended). Below it the **Chat**: free messages, oldest at the top and newest at the bottom like a chat, each with the author's avatar, how long ago, and the GPS line. **Write a message** at the bottom opens the small dialog; the message stays pinned where it was written.",
      },
      {
        list: [
          "**Chat messages** (map notes) are free. The author picks 1 day or 1 week (default); no message stays for good, and expired messages leave every list. Authors can edit their own text; pin, photo and time stay.",
          "Every message near you (about 3 km) also stands **on the map** as a small paper pin with its text (your own with a coloured edge), refreshed every 30 seconds and right after you leave, edit or remove one. Tapping a pin opens Local chat with that message highlighted.",
          "Every message shows author, how long ago, time left, the text and a **GPS line** with the pin and its distance. Tapping it shows the spot on a plain map with only the pin and your position.",
          "**Shouts** are short paid bubbles for up to 7 days; a **topic** becomes free for good once 6 different players wrote in it (see Fees and spending). The game checks your QGOLD before anything is paid: if it does not cover the price, you see **Not enough QGOLD in your account** and nothing is taken.",
          "**Keep on NEAR Social** saves a message as your own public record in one tap; the game covers the small storage cost the first time.",
          "**Community places** are free recommendations: nearest first within 10 km, each as a card with a large coloured picture of its kind (view, nature, history, art, food & drink, hidden gem, walk & play) and its distance, kind chips to filter and sorting. Three reports from different players hide a place until a moderator looks. No links, contacts or private addresses; no QGOLD or XP moves.",
          "Demo maps and the real GPS map keep separate messages and places. The test world seeds chat messages around náměstí Republiky and in towns 15–85 km away (Rokycany, Klatovy, Domažlice, Prague), so the distance filter has something to show. Seeded messages fade like a player's: \"right now\" chatter after 1 day, tips after 1 week, and seeded shouts after their 7 days; the seed never brings them back.",
        ],
      },
      { h: "Quests, tasks and creators" },
      {
        list: [
          "**Quests** is one compact list with filter chips: All, Near me (5 km), Following and Started. Each row shows the quest's pixel icon (visit, trail, chest or story), the creator's own avatar and name, the distance and type on one line, and the price or Free. A paid unlock, gifts and a creator's earnings all read in QGOLD (a price is typed as 10M to 10B QGOLD, gifts 10M to 100B); the payment itself still settles in NEAR at 1 NEAR = 1B QGOLD and the confirmation window shows that.",
          "**Tasks** lists the QGOLD tasks explorers post for each other in the same rows, with a type badge, who posted it, the reward and places left. **Post a task** takes three short steps; the reward is at least 100 QGOLD per completion and the form says so if it is lower.",
          "**Creators** shows each creator's avatar (their map character), short bio, quests and followers, and a Follow button. Tapping a creator opens their profile as a dialog: level, quests, followers, finished runs and creator XP, a large Follow button, an (i) button with the safety notes and Block, and their quests in the same rows as the Quests list.",
          "**Create a quest** is in the map's Actions menu from the first screen on the Test Layer and on GotchiGO, for every signed-in explorer, and as **New quest** on the Creators tab and under My quests in Community. A new quest opens as a four-step guide: **Kind** (tap a picture tile: visit, trail or chest, or let the AI suggest a draft for a public place), **Place** (pin where you stand; a trail needs 2 to 6 stops), **Words** (title, what to do, optional private observation) and **Check** (a live card of how explorers will see it, free or paid, and the creator XP it earns once approved). On a wide screen the live card stays on the right through every step. While you walk between trail stops the draft is kept: close Community and a Quest draft chip on the map brings you back to the same step. Saved quests reopen in the one-page editor. Publishing holds back creator XP while the quest is live (200 XP on the Test Layer) and a moderator approves it before other explorers see it.",
          "The test world adds demo-bot creators, quests and example tasks labelled demo-bot; example tasks hold no QGOLD and cannot be taken. Each demo-bot quest carries a credited photo of its real place (Wikimedia Commons, CC BY-SA).",
        ],
      },
    ],
  },
  {
    id: "player-inbox",
    group: "play",
    title: "Encrypted player inbox",
    tldr: "Private messages between explorers, **end-to-end encrypted on the device** and stored on NEAR Social as ciphertext. Only the two explorers can read them: not other players, not the network, not the game server.",
    keyFacts: [
      ["1–500", "characters per message"],
      ["1 km", "apart: write at once, no request"],
      ["128 B", "padding steps hide the length"],
      ["< 0.01 NEAR", "storage, sponsored by the relayer"],
    ],
    hero: "inbox-seq",
    status: "live",
    updated: "2026-11-11",
    sources: ["docs/PLAYER-INBOX.md", "server/inbox/crypto.mjs", "src/signing-vault/inbox.ts", "server/inbox/service.mjs", "server/inbox/routes.mjs", "src/inbox/Inbox.tsx", "server/relayer/accounts.mjs", "src/DeviceKeys.tsx"],
    blocks: [
      { h: "Where to find it" },
      { p: "The inbox opens from the map's inbox pill, from the Messages tile in Profile → Character and from **Message** on an explorer's profile." },
      { h: "Who may write" },
      {
        list: [
          "Explorers **within 1 km** of each other (both sharing a position in the same realm) can write right away, and that conversation stays open afterwards. Farther away, a conversation opens after both **waved at each other** within the last hour, or after one tapped **Ask to message** and the other accepted. A declined request stays declined.",
          "Messages need the explorer account on this device. **Test network:** an account whose keys are on no device you still have, with no recovery passkey (accounts from before the secure signing window, 8 Nov), can **Start with a new account** under Settings → Account, once a day. Explorer, XP, finds and items stay; tokens on the old NEAR account stay there and the game stops using it.",
          "**Block** stops requests, messages and delivery both ways. Demo explorers cannot write or receive.",
          "Limits: 10 new requests a day (20 unanswered at most), 30 messages an hour and 150 a day per sender, 120 received an hour, one message every 2 seconds per pair.",
          "**Report** discloses the key of that one message only; three different reporters within 7 days pause the sender until a moderator decides.",
        ],
      },
      { h: "How the encryption works" },
      {
        list: [
          "Every explorer has an X25519 inbox key made in the separate secure signing origin; the secret never leaves it. The public key is published at `<account>/questlayer/inbox_key`.",
          "A message is sealed with X25519 + HKDF-SHA256 + XChaCha20-Poly1305 with a fresh key per message and written to `<sender>/questlayer/inbox/msg_<id>`.",
          "On chain anyone sees that the sender wrote, when and roughly how long. The recipient appears only as a tag the two explorers can compute.",
          "The signing origin reads keys and records from NEAR Social itself, so the server cannot swap a key or forge a message. The server keeps only the delivery index.",
        ],
      },
      { note: "The inbox key lives in one browser. A new device can take over for new messages, but older messages stay readable only where they were received. A wallet-based key backup is proposed, not built.", tone: "warn" },
    ],
  },
  {
    id: "virtual-layer",
    group: "play",
    title: "MetaLayer",
    tldr: "Meet other Aavegotchi explorers on a shared voxel square, build together and discover Crystal Hollow. Follow Nera’s five-chapter Quiet Beacon story: extraction, signal clues, a shared build and a world finale. Resource and action receipts persist; MetaGold and chain issuance await integration.",
    keyFacts: [
      ["96 × 96", "shared central square"],
      ["5 chapters", "authored Quiet Beacon story"],
      ["15 minutes", "natural diamond renewal"],
      ["0", "MetaGold or XP issued by this preview"],
    ],
    status: "partial",
    updated: "2026-11-13",
    sources: ["docs/LAYER.md", "server/layer/world.mjs", "server/layer/store.mjs", "server/layer/routes.mjs", "server/layer/layers.mjs", "server/layer/expedition.mjs", "server/layer/expedition-world.mjs", "src/layer/Layer.tsx", "src/layer/engine.ts", "src/layer/Minimap.tsx", "src/WorldSwitcher.tsx", "server/layer/story.mjs", "server/layer/story-world.mjs", "server/layer/activity.mjs", "src/layer/StoryBoard.tsx", "src/layer/LayerActivity.tsx", "src/layer/PlacePanel.tsx", "src/layer/world-places.ts", "docs/METALAYER-INTEGRATION.md", "server/layer/gotchiverse-world.mjs", "server/layer/gotchiverse-quests.mjs", "src/layer/GotchiverseField.tsx", "src/layer/FieldMinimap.tsx", "src/layer/WorldAtlas.tsx", "src/layer/first-passage.ts", "server/layer/regional-sites.mjs", "server/layer/region-trials.mjs", "server/layer/daark-trail.mjs", "src/layer/daark-tree.ts", "server/layer/region-wearable-modifiers.json", "src/layer/RegionalTrials.tsx", "src/layer/regional-models.ts", "src/layer/RegionalChart.tsx", "src/layer/chart-projection.ts", "server/layer/citaadel-parcels.mjs", "docs/GOTCHIVERSE-CITAADEL-PARCELS.md", "src/layer/official-models.ts", "src/layer/wake-models.ts", "server/layer/field-pace.mjs", "server/layer/tideglass.mjs", "server/layer/tideglass-quest.mjs", "server/layer/parcel-frontages.mjs", "server/layer/authored-scenes.mjs", "src/layer/AuthoredScenes.tsx", "src/layer/parcel-fronts.ts", "src/layer/survey-camera.ts", "src/layer/survey-stream.ts", "src/layer/tideglass-models.ts", "server/layer/windcut-reach.mjs", "server/layer/great-altar.mjs", "src/layer/GreatAltar.tsx", "server/layer/northern-fieldwork.mjs", "server/layer/northern-actions.mjs", "server/layer/gotchiverse-quiz.mjs", "docs/GOTCHIVERSE-MVP-COVERAGE.md", "docs/GOTCHIVERSE-ECONOMY.md", "docs/GOTCHIVERSE-GAMES.md", "docs/GOTCHIVERSE-POUCH.md", "docs/GOTCHIVERSE-BATTLE.md", "server/layer/gotchiverse-finds.mjs", "server/layer/gotchiverse-economy.mjs", "server/layer/gotchiverse-pouch.mjs", "server/layer/gotchiverse-battle.mjs", "server/layer/gotchiverse-games.mjs", "server/layer/gotchiverse-wild.mjs", "server/layer/gotchiverse-estate.mjs", "server/layer/gotchiverse-portals.mjs", "server/layer/gotchiverse-journey.mjs", "src/layer/Alchemica.tsx", "src/layer/Bank.tsx", "src/layer/Hunt.tsx", "src/layer/BattleHud.tsx", "src/layer/Dwellers.tsx", "src/layer/EstatePanel.tsx", "src/layer/PortalPanel.tsx", "src/layer/games/GamesPanel.tsx"],
    blocks: [
      { h: "First expedition" },
      { list: [
        "Where it opens: the plain address starts on the map, Test Layer by default, and GotchiGO stays one pick away in the world menu. The Gotchiverse (MetaLayer) is its own row in the same menu; the address /?gotchiverse opens straight into the Citaadel and shows the Gotchiverse welcome. Switching never removes a layer: all three run side by side on the same server.",
        "Enter from the world picker when the testnet host enables MetaLayer. Start on the public square. Everyone can build on its green areas; the central altar, crossings and walking floor stay protected.",
        "Meet Keeper Nera beside the arrival path. Tap her or open the nearby action to accept the first expedition. Community also opens the board. Follow the cyan beam into Crystal Hollow and dig ten natural diamond blocks with a click or tap. The server checks mining duration, reach, exposed sight line and exclusive extraction. Decorative crystals do not count as ore.",
        "The same resource block disappears for everyone. Natural diamonds renew after fifteen minutes, while dug stone corridors stay open. The backpack shows confirmed resources. Completion is saved once and survives reconnecting.",
        "The minimap shares every explorer's discoveries. The atlas loads only the chosen window, so a distant journey never shrinks the central square. Return to the square is an explicit jump and reveals no line between the two places.",
      ] },
      { h: "Places and preview explorers" },
      { list: [
        "Physical quest boards mark Crystal Hollow, Basalt Quarry, the three signals, the trail marker and the central beacon. A nearby place replaces the compact objective with one contextual action; tap a visible guide or sign to read it. Distant and locked chapters explain the next step without claiming completion.",
        "Nera offers a short independent tour of the treasury, workshop, cave entrance and garden. Validated visits save personal field-journal discoveries once, even before accepting the expedition. The journal and expanded atlas have a directory of all ten authored places.",
        "The golden vault near the centre is an inactive treasury landmark, not collectible MetaGold. The backpack links to its status. No funded coins, spendable balance or token reward exists yet.",
        "The local preview enables three labelled demo explorers: Tavi near arrival, Luma at the workshop and Omi in the cave. They are cosmetic demonstrations, never online accounts, reward recipients or part of the real nearby-player count. Reduced motion freezes their routes. The ordinary host shows them only when LAYER_DEMO_ACTORS=1 is explicitly enabled.",
      ] },
      { h: "The Quiet Beacon" },
      { list: [
        "Keeper Nera’s story continues after the first expedition. Visit Basalt Quarry and hold six natural basalt resources, then read the Spore Garden, Tide Arch and Star Observatory inscriptions in order. Choose each sign near its actual station; incorrect answers change no progress.",
        "Build a trail marker at the outlined site: two spore stalk blocks with a lamp above. Manual building and the nearby template both work, and another explorer’s existing shared marker can satisfy the inspection. Templates never overwrite unrelated blocks or another explorer’s body.",
        "Bring the expedition diamonds to the central beacon and tune it. The first completion lights the shared beam for everyone; personal story and field-journal completion remain independent. Materials are requirements, not currency spending. The preview grants no token, XP, NFT or badge for these chapters.",
      ] },
      { h: "Same platform, another game" },
      { list: [
        "MetaLayer uses the GotchiGO screen layout: the logo world picker and daily-goal chip top left, the avatar bubble (here with diamonds instead of QGOLD) and the gear top right, the stick bottom left, Actions bottom right, one objective card and the Explore / Inventory / Community bar. Only the game canvas and its actions change.",
        "Actions sits in the bottom right corner like GotchiGO and fans out Talk, Mine, Build, Jump and Land and building. With a keyboard each has a shortcut shown beside its label: T talk, M mine, B build, Space jump, L land. Talk opens the place or person in front of the explorer, otherwise Keeper Nera.",
        "The gear opens the same Settings sheet as GotchiGO. Its first group holds world tools (my location, shared atlas, central square, land and building, minimap) instead of GPS, city overview and globe. Game, Help and Account follow; account and backup open the platform Settings. Saved actions and chain references sit under Advanced, not in Community or the backpack.",
      ] },
      { h: "Controls and proof" },
      { list: [
        "Use the same accessible stick as the city demonstration: forward, back and turns, with Run and Jump. Click or tap a mine block to dig it: the explorer turns to it and swings the pickaxe until it breaks, and walking away or dragging the view stops. Pressing and holding works too. Hard rock outside the mines says where to dig. Choose Build to place on the square. Desktop right-click places a block. Modals keep movement keys for their own controls.",
        "The first preview uses an Aavegotchi starter ghost and the equipped Aura. Full verified-original 3D outfits remain a renderer integration. Movement in MetaLayer never counts as real GPS evidence.",
        "Block edits, discoveries, extraction receipts and resource inventories are stored in the dedicated MetaLayer module. This preview issues no QuestLayer items, XP or money. The Actions and NEAR proofs panel (Settings → Advanced) separates locally saved actions from verified chain references and offers the existing platform account feed as separately labelled history.",
      ] },
      { note: "The read-only verifier requires a reviewed MetaLayer testnet contract, recorder and code hash. It checks final execution, every receipt, receipt reachability, the action’s own layer/actor/evidence event, inclusion blocks and historical/current contract code. It submits no transaction and grants no ownership or rewards. The local preview has no activated contract or genuine MetaLayer chain proof.", tone: "warn" },
      { h: "MetaGold, MetaXP, badges and land on NEAR" },
      { list: [
        "The MetaLayer contract (contracts/metalayer, testnet) holds MetaGold, this world's own NEP-141 coin, in its own treasury. The treasury grows only from funding: NEAR sent to fund, or QGOLD sent with ft_transfer_call, which converts one way (1 QGOLD unit = 1 MetaGold unit; 1 NEAR = 1,000,000,000 MetaGold). Nothing converts MetaGold back.",
        "Story steps pay from the treasury once each: Crystal Hollow 20 MetaGold, 50 MetaXP and the Crystal Hollow badge; the quarry 20 MetaXP; each signal 5 MetaGold and 15 MetaXP; the trail marker 20 MetaXP; the beacon 60 MetaGold, 100 MetaXP and the Quiet Beacon badge; each found place 5 MetaXP; Nera's square tour (treasury, workshop, Crystal Hollow, Spore Garden) 5 MetaGold and 10 MetaXP. The whole story pays 100 MetaGold, exactly one parcel. Walking, mining and building pay nothing. A daily cap (100,000 MetaGold) and the treasury balance bound every payout; a step that does not fit waits for the next day. These amounts are testnet placeholders.",
        "The game server sends steps with a recorder key that can call only award and record_batch. Each award emits the questlayer_metalayer action_recorded event with the action's hashed actor and evidence hash. MetaXP and badges are soulbound counters in the contract and never change city XP.",
        "Parcels are 16 × 16 NFTs (NEP-171) bought with MetaGold (100 on testnet), which returns to the treasury. The central square and the parcels touching it are never sold. Parcels transfer freely.",
        "Land and building in the backpack shows the parcel under the explorer: public, theirs, someone else's, or open with one Buy land button. The explorer's own account signs buy_parcel (a 0.02 NEAR storage deposit, unused part refunded). The server then reads the owner from the contract, and the owner may build anywhere on that parcel; nobody else can.",
        "A player without a secured NEAR account keeps rewards waiting; the backpack shows them as on the way. Backpack and HUD show MetaGold instead of diamonds once the contract and the server's recorder key are installed; without the key (previews, tests) the world keeps diamonds. Escape closes MetaLayer sheets and never leaves the world.",
      ] },
      { h: "Accepted contract integration" },
      { list: [
        "MetaGold is the planned MetaLayer currency with its own treasury. Project funding, local receipts and actually received attributable yield will fund terrain coins and system quests. Player tasks reserve their poster's MetaGold in escrow.",
        "QGOLD can convert into MetaGold in one direction. Private parcels will be 16 × 16 NFTs bought with MetaGold, freely transferable with their standing blocks. Their subsequent external sale permits an indirect value exit.",
        "The target records the whole durable world, inventories, MetaXP, quests, community and settlements on NEAR. Reconstructing a fresh server from chain data is the acceptance gate. Contract, treasury and signing integration remains under review.",
      ] },
    ],
  },
  // ----------------------------------------------------------------- world
  {
    id: "world-and-places",
    group: "world",
    title: "Cities, cells and places",
    tldr: `${cityNames} is the reviewed city; the reward map covers **all of Czechia** and street cells everywhere else get live OpenStreetMap quests and backed coins; prepared Atlas discoveries can open in other supplied regions with personal XP only. Every quest place sits on a public path and passes a safety filter.`,
    keyFacts: [
      [String(LIVE_CITIES.length), `reviewed live city (${cityNames})`],
      ["≈ 290,000", "places in the first Czech import"],
      ["40 m", "max snap to a public path"],
      ["27", "EU countries in the first Atlas collection"],
    ],
    hero: "coverage-tiers",
    status: "live",
    updated: "2026-11-14",
    sources: ["docs/WORLDS-PLAN.md", "docs/GLOBE-CLUSTERS.md", "server/globe-content.mjs", "src/globe-clusters-layer.ts", "docs/POI-PIPELINE.md", "scripts/poi/demo-cities.mjs", "scripts/poi/demo-capitals.json", "docs/POI-SAFETY.md", "docs/WORLD-COVERAGE.md", "docs/SECOND-CITY-PLAYBOOK.md", "docs/WORLD-WORKER.md", "docs/OPERATOR-WORLD-CONTROLS.md", "docs/GLOBAL-WORLD-PREPARATION.md", "server/world-preparation/worker.mjs", "server/world-preparation/geography.mjs", "server/world-preparation/export.mjs", "server/world-preparation/collector.mjs", "server/world-preparation/launch-scope.mjs", "server/world-preparation/source-audit.mjs", "server/global-activities.mjs", "server/data/cities.json", "server/spatial/auto-cities.mjs", "server/poi/index.mjs"],
    blocks: [
      { h: "Coverage tiers" },
      {
        table: {
          head: ["Tier", "What", "Content", "Money"],
          rows: [
            ["A · reviewed city", "Hand-checked city pack (Plzeň)", "Six city zones, cast NPCs, POI quests", "Funded NEAR days"],
            ["B · auto city", "GeoNames towns ≥ 15,000 people in Czechia, Slovakia and Austria (about 160 cities) and demo cities abroad (28 from New York to Sydney, plus the capital of every country and every US state)", "Zones with an Unverified map notice, generic cast, POI quests, street coins", "No funded NEAR days"],
            ["C · street cell", "Every H3 res-7 cell", "Up to 6 POI quests, generic cast, cell zones", "Map rewards plan"],
          ],
        },
      },
      { h: "The POI pipeline" },
      { viz: "poi-pipeline" },
      {
        list: [
          "A weekly worker builds a SQLite file from OpenStreetMap (ODbL), Overture (CDLA-P-2.0) and Wikidata (CC0). The first Czech import held about 290,000 places, 198,000 of them quest-ready. Slovakia and Austria followed on 13 Nov: about 620,000 places in the three countries, 443,000 of them quest-ready.",
          "Every place is snapped within 40 m of a public path and kept 25 m from excluded areas (schools, private grounds, dangerous sites), with stable reason codes.",
          "The game reads the file read-only; a missing file simply means no POI quests.",
          "The worker builds a country in tiles of about 28 × 18 km: each tile's places are snapped, merged and checked, written to the file, and released from memory. Memory therefore stays about the same for a small or a large country, so more countries can follow Czechia.",
          "Demo cities abroad (New York, San Francisco, London, Berlin, Zürich, Lisbon, Singapore, Kuala Lumpur, Cochabamba, Paris, Zug, Amsterdam, Toronto, Mumbai, Bengaluru, Tokyo, Seoul, Taipei, Hong Kong, Buenos Aires, Chicago, Barcelona, Warsaw, Denver, Bangkok, Ho Chi Minh City, Lagos, Sydney): the same worker cuts an 8 × 8 km OpenStreetMap clip around a central square or park and builds POI quests, offline street paths and an auto city with Tier 1–3 zones from it. Zone prizes stay 0; street coins come only from the shared daily budget.",
          "The same worker also prepares the capital of every country and of every US state (a 6 × 6 km clip each), plus the main city where a country splits its capital, such as La Paz, Abidjan or Istanbul.",
        ],
      },
      { h: "Daily preparation" },
      {
        list: [
          "A worker prepares today's and tomorrow's geography per local date under a database lease: six separated zones, targets and opening windows. Preparation creates no money; funding is a separate step.",
          "Daylight-saving days keep their real 23 or 25 hours.",
          "An operator with server access can pause a day or zone, close a place or adjust a future unpublished day. There is no web route for these changes.",
        ],
      },
      { h: "Global Atlas discoveries" },
      {
        list: [
          "With a connected geographic catalog, a background worker prepares mapped zones and Atlas quests for today and tomorrow before players load them. Only a completely imported UTC day opens; an interrupted import resumes without duplicates.",
          "Everywhere on Earth the normal street world takes over whenever no prepared day covers the spot. Outside the imported countries (Czechia, Slovakia, Austria) its places come live from OpenStreetMap: one query per cell, the same taxonomy and safety filter as the import, kept for a week. `GLOBAL_STREET_FALLBACK=czechia` limits this to Czechia, `=off` disables it.",
          "Atlas visits and three-stop hunts use the normal GPS checks and give personal XP. Without a separately confirmed financial day they promise no money or item.",
          "The launch selection covers European and US extracts with national-capital footprints elsewhere (Russia, North Korea and Iran excluded). The first active phase is EU-only: all 27 member countries. Completing it never reports a complete planet.",
          "A bulk collector continues from verified map downloads to real polygon selection and isolated checks, and reports unsafe or oversized areas instead of dropping them. This is map-derived coverage, not field verification.",
        ],
      },
      { h: "The globe" },
      {
        list: [
          "Zoom all the way out with **Globe** and bubbles show where the world can be played. A **gold** bubble counts player quests (quests other explorers made and published), because what players make matters most; a **violet** bubble counts playable cities where no player quest waits yet.",
          "Bubbles group by distance on screen: one per country or cluster of small neighbours when the whole Earth is visible, one per region (a Czech kraj, a US state) a few steps closer, one per city closer still. A tap on a bubble flies one step in.",
          "Numbers come from a public summary rounded to about 1 km, refreshed every five minutes, with no titles, names or authors.",
          "Pale patches on the base map are built-up areas from OpenStreetMap. They take the building colour of the current sky, so at night they are a soft violet rather than white.",
        ],
      },
      { h: "Theme layers, day and night" },
      {
        list: [
          "A world layer is a JSON pack (default `aavegotchi-v1`) that sets actor models, object kinds and design tokens. Layers never create money: the validator refuses any pack whose rewards are not `none`.",
          "The map follows the real sun at the city (day, dusk, dawn, night), and actors have day, night or any-time casts. A tap on the sky chip next to the avatar shows the other look (day or night) by choice, marked with a dashed ring; the next tap follows the real sun again. Only the look changes: the casts stay on the real sun.",
          "Buildings rise in 3D up to 16 m so pins stay readable over the roofs. Churches, castles and monuments keep their real height from OpenStreetMap (St. Bartholomew in Plzeň: 102 m) or are lifted to at least 22–30 m, in a warmer colour, so you can find your way by them.",
        ],
      },
    ],
  },
  {
    id: "map-rewards",
    group: "world",
    title: "Map rewards plan",
    tldr: "One plan a day for all **16,346 cells of Czechia**, built from the real budget: every coin of the day is backed and worth the same, and the plan's Merkle root is published so anyone can check a cell.",
    keyFacts: [
      ["16,346", "cells in Czechia"],
      ["400", "coin shares per cell (pioneer cell 800)"],
      ["≤ 50 %", "of zone prizes steered by votes"],
      ["1 %", "of the zone budget per cell at most"],
    ],
    hero: "map-formula",
    status: "live",
    updated: "2026-11-14",
    sources: ["docs/MAP-REWARDS.md", "docs/GLOBAL-TREASURY.md", "server/map-rewards/policy.mjs", "server/map-rewards/budget.mjs", "server/map-rewards/chain.mjs"],
    blocks: [
      { h: "How a day is planned" },
      {
        list: [
          "At the first request of a local day the server builds the plan once from the **real daily budget**: the map's share of the rewards contract's per-date cap, priced in micro-QGOLD at the vault's rate R.",
          "**Coins everywhere, each worth at least 1 QGOLD.** One coin = the day's coin budget ÷ 100,000 (`MAP_COIN_TARGET`), never less than 1 QGOLD. An opened street cell places 10 coins, the Plzeň city demo 50, and placement stops once the whole day budget is on the map, so every coin is covered. With yield-only days (`NATIVE_YIELD_BACKED_DAYS=1`) the budget is the day's drip of realized staking yield, shared with city days: a coin budget of 806,710 QGOLD gives 8-QGOLD coins for about 10,000 opened cells; a smaller budget gives 1-QGOLD coins until it is placed.",
          "Zone caps: at most 1 % of the zone budget per cell and 25 % per H3 res-5 area; what a capped cell cannot take goes to the others.",
          "**Every zone prize is paid out on chain.** Plzeň's reviewed zones share their cell's zone budget as the first-finisher prize (only the first world to open the cell that day funds it, so GPS and the demo never spend it twice); the game treasury funds no prize.",
          "**Pioneer cells** (nobody visited for 30 days) show gold fog; their first drop pays two shares per coin and adds a pioneer chest.",
          "**City demo coins stay near the start.** On the Test Layer the demo's coins fill outwards from the starting square, 60–100 m apart, instead of across the whole cell. About 25 minutes after a demo coin is picked up, a fresh one of the same value appears at the same spot while the day's coin budget has room, so every visitor finds coins close by. GPS play is unchanged.",
          "The city demo pays the same backed coins. Outside Czechia a street cell gets up to 10 coins of the same value, drawn from the same day budget until it is placed, and paid through the payout rounds (`MAP_WORLD_COINS=off` stops it). Funded cell zones and pioneer bonuses stay in Czechia.",
        ],
      },
      { viz: "map-coins" },
      { h: "Proof on chain" },
      { viz: "map-merkle" },
      {
        list: [
          "One leaf per funded cell, sorted, hashed with sha256. `GET /api/map/rewards/day` shows the root, `GET /api/map/rewards/proof?cell=` a leaf and its proof.",
          "The map-day contract supports `publish_map_day`, `claim_map` and `close_map_day`. While payout rounds run, map days record budgets without per-coin `claim_map`; see Daily QGOLD payouts.",
          "Each published day holds 256 storage slots (≈ 2.6 NEAR) until it is closed.",
        ],
      },
      { h: "Caps grow with the treasury" },
      {
        list: [
          "The rewards contract caps each date at **max(0.1 NEAR, 10 % of each bucket's funding)**.",
          "City days together take at most max(0.006 NEAR, 4 % of a bucket's funding); a map day at most half of the date cap, within what city days left.",
          "With 1,000 NEAR funded a date may commit 50 NEAR per bucket: 20 to cities, 25 to the map.",
        ],
      },
      { h: "Plzeň's native days" },
      { p: "The reviewed city also publishes native NEAR days: exactly six slots with fixed coin denominations and backed reservations, funding split 50/50 between street coins and zones. A published day is never rewritten. The daily budget is split between live cities by demand (1 + distinct claimers in the last 7 days)." },
    ],
  },
  // --------------------------------------------------------------- economy
  {
    id: "economy",
    group: "economy",
    title: "The money model",
    tldr: "Stake-to-play, PoolTogether style: stakers keep their principal, a chosen share of the yield goes to **one global treasury**, and its daily budget is collected by players as coins and prizes. Fees add to it; principal is never spent. **Nobody pays to win.**",
    keyFacts: [
      ["1", "global treasury, no city pots"],
      ["100 %", "of map coins backed by NEAR"],
      ["yield only", "is spent; principal stays"],
      ["0", "paid chance, streaks or energy"],
    ],
    hero: "money-flow",
    status: "live",
    updated: "2026-11-11",
    sources: ["docs/GLOBAL-TREASURY.md", "docs/ECONOMY-RULES.md", "docs/ECONOMY-PAGE.md", "IMPLEMENTATION-PLAN.md", "server/native/public-ledger.mjs"],
    blocks: [
      { h: "The rules" },
      {
        list: [
          "**No paid chance.** Randomness is free or earned (wisp rolls, chests), never bought or wagered.",
          "**No streaks, energy or loot purchases.** Spending only burns your own QGOLD (`ft_burn`) for cosmetics and conveniences; the backing stays in the vault, so every burn raises R for all holders.",
          "**No practice money and no welcome credit.** A new explorer starts at 0 QGOLD; every coin and zone prize is backed by the day's budget and paid as QGOLD within minutes.",
          "**Players never fund the prizes.** Stake principal stays yours; only the yield share you choose goes to the game.",
          "**City days run on yield only** (`NATIVE_YIELD_BACKED_DAYS=1`, set in the testnet unit since 13 Nov 2026, after the first realized yield reached the treasury). A day may spend one seventh (`NATIVE_YIELD_DRIP_DAYS`) of the realized staking yield that is still free: what the vaults paid into the pool, minus what open yield days hold and what closed ones actually awarded. Yield arrives in lumps every few epochs, so the drip keeps every day funded, however small the coin. A date that cannot be funded shows in `/api/health` under `unfundedDays`. Map coins take their drip from the same yield (map days count against it first).",
          "Unclaimed budget stays for later days. Money follows players, not cities.",
          "Everything is published: [Economy](/economy) lists treasury, audits and payouts with transaction links; [Treasury](/treasury) shows the dashboard.",
        ],
      },
      { note: "This page runs on NEAR testnet. Test NEAR has no monetary value; mainnet needs an explicit go from the owner plus external review of the new contracts.", tone: "warn" },
    ],
  },
  {
    id: "treasury-and-yield",
    group: "economy",
    title: "Treasury, yield and the mix",
    tldr: "Target since 11 Nov 2026: **90 % staked NEAR, 5 % USDC, 5 % USDT** (on Rhea Lend), because on testnet only validator staking earns; it applies once the DAO council adopts it. A DAO-approved daily run rebalances within hard limits; only the yield becomes the map budget.",
    keyFacts: [
      ["90 / 5 / 5", "% target: staked NEAR / USDC / USDT"],
      ["40 %", "max with any one protocol"],
      ["25 %", "of the treasury moved per run at most"],
      ["3 points", "of drift before a rebalance"],
    ],
    hero: "treasury-mix",
    status: "live",
    updated: "2026-11-11",
    sources: ["docs/STNEAR-TREASURY.md", "docs/TREASURY-MIX.md", "docs/TREASURY-PAGE.md", "docs/YIELD-VAULT.md", "docs/YIELD-VAULT-PLAN.md", "docs/NATIVE-REWARDS-AND-VAULT.md", "docs/LIQUID-STAKE.md", "server/native/treasury-mix.mjs", "scripts/faucet-to-treasury-testnet.mjs", "scripts/treasury-stake-testnet.mjs"],
    blocks: [
      { h: "Limits" },
      {
        table: {
          head: ["Limit", "Value"],
          rows: [
            ["Max per protocol", "40 % (each validator pool is its own protocol; USDC + USDT both count as Rhea Lend)"],
            ["No supply when market utilization is", "≥ 95 %"],
            ["Max moved per run", "25 % of the treasury"],
            ["Rebalance when drift exceeds", "3 percentage points"],
          ],
        },
      },
      { p: "**Staked NEAR** sits in the treasury's keyless staking vaults (validator pools, 100 % of the yield to the prize pool). The mix counts these positions, valued at staked + unstaked, but never moves them: new stake goes through the staking script, spread over several validators. The liquid rest (stablecoins, liquid staking tokens, wNEAR) is what a daily run rebalances; with most of the treasury staked, its drift is measured against the liquid part. The stablecoin share is split evenly between USDC and USDT." },
      { p: "Order of a daily run: harvest stNEAR growth above the principal, rebalance toward the target, keep the reserve. The target is the mix the treasury DAO adopted, and a rebalance runs only on a day whose run the DAO approved (see the next chapter). The live split comes from `/api/treasury/mix`." },
      { p: "**One treasury for the whole game.** The Test Layer has no treasury, DAO or staking vaults of its own. Its `/treasury` page and its `/api/treasury/mix`, `/api/treasury/history` and `/api/treasury/dao` read GotchiGO's live public views (read-only, cached a minute, marked `mirroredFrom`), and the page says so. Votes are cast on GotchiGO. The Test Layer's own prize pool and Test QGOLD stay a sponsored practice pool, so a visitor can try the whole game in one place." },
      { p: "The daily run is a timer on the game server (06:30 Prague time, plus an hourly retry of the rebalance once the DAO approved the day), not on anyone's laptop. It signs with a dedicated **treasury-ops** account that holds only the mix and its gas, and with DAO-only function-call keys for the keeper and the council; the operator key that deploys the contracts never leaves the owner's machine." },
      { h: "From yield to a daily budget" },
      { p: "Try it: the treasury size and the yield of the 90 / 5 / 5 mix decide how much the map can pay every day without touching principal. On testnet only validator staking earns (about 9.8 % a year), so the stablecoin slider starts at 0." },
      { viz: "yield-sim" },
      { h: "Three yield sources" },
      {
        list: [
          "**stNEAR treasury.** The treasury-ops account holds stNEAR (Meta Pool). Harvest sells only growth above the recorded principal and funds the rewards contract (`fund_rewards`, source sponsor).",
          "**Yield vault** `questlayer-yield-20261102.testnet`. Deposit stNEAR, LiNEAR, USDC or USDT and you are a Staker at once; withdrawal opens after 24 h. Stables keep a 20 % buffer and are lent to Rhea only below 95 % utilization and never while a Rhea withdrawal is still on its way back.",
          "**Staking vaults.** A personal keyless vault per player stakes NEAR with a validator and gives a chosen 0–100 % share of the yield to the game. Harvest → unlock (4+ epochs) → withdraw → flush to the treasury, all permissionless. A lost callback can be settled by anyone after 2 epochs (`recover_stuck`), never paying twice.",
        ],
      },
      { viz: "staking-vault" },
      { h: "Funding and proof" },
      {
        list: [
          "The first prize day paid entirely from realized staking yield was proven on testnet (day `plzen-2026-11-05-v2`, `public/native-yield-day-proof.json`).",
          "Testnet LST prices are frozen, so stNEAR growth there is zero; mainnet LSTs earn about 4 %. Testnet lending (Burrow/Rhea) pays about 0 % too.",
          "**Treasury staking vault** `stake-20261111.questlayer-dev-20261101.testnet` (setup started 11 Nov): the one testnet asset that really earns. Faucet test NEAR is staked with the Stakely validator (3 % fee, about 9.5 % APR, rewards every ~7 h epoch) through a keyless vault that gives **100 %** of its gain to the treasury. The principal is never counted as yield; only realized validator rewards reach the prize pool, each step a public transaction (`scripts/treasury-stake-testnet.mjs`, record `public/treasury-stake-testnet.json`). The pool unlocks unstaked NEAR only after 4 epochs, so further vaults staked one epoch apart take turns and bring fresh yield about every epoch; unclaimed rewards return to the treasury and are offered again in later days, never restaked.",
          "An operator script can sweep throwaway testnet faucet accounts (12 × 10 test NEAR) into the rewards contract as sponsor funding (`fund_rewards`) and then delete them.",
          "A keyless vault never changes code after creation; the yield vault gets fixes only by an in-place upgrade that must leave every position byte for byte unchanged.",
        ],
      },
      { p: "The [Treasury](/treasury) page shows all of this live. The headline adds up the three on-chain accounts that hold the game's NEAR (treasury, prize pool, QGOLD vault), each linked to the NEAR explorer, next to a QGOLD ⇄ NEAR swap card. Overview has a four-step animated loop, a one-year projection at today's yield (staked NEAR at an estimated validator rate after the pool fee, stablecoins at Rhea's live rate), the mix, the treasury history from 1 Nov 2026 (the 31 Oct pilot test is left out of all public history) and an FAQ accordion; numbers carry an info button that explains them. Further tabs: Vote, Money flow, QGOLD, Model and Safety." },
    ],
  },
  {
    id: "treasury-dao",
    group: "economy",
    title: "Who decides: the treasury DAO",
    tldr: "Explorers vote every week on how the treasury is held, each vote weighted by voting power earned by play. A **Sputnik DAO** council approves every daily run, and only after checking it against the adopted mix and the safety limits.",
    keyFacts: [
      ["2 of 3", "council approvals pass a proposal"],
      ["L3+", "and played in the last 7 days to vote"],
      ["3", "mix options each week"],
      ["1–100", "voting power earned by play, capped, never for sale"],
    ],
    hero: "dao-flow",
    status: "live",
    updated: "2026-11-14",
    sources: ["docs/TREASURY-DAO.md", "docs/TREASURY-WORKERS-VPS.md", "server/native/treasury-dao.mjs", "scripts/treasury-dao-testnet.mjs", "scripts/treasury-worker-vps.sh", "src/economy/TreasuryVoteCard.tsx"],
    blocks: [
      { p: "The treasury follows a stock **Sputnik DAO v2**, `questlayer-treasury.sputnik-v2.testnet`, with the role names Trezu uses: a keeper that only files proposals (Requestor), a council of three that approves with **2 of 3** (Admin, Approver), and **Explorers**, the players who may vote." },
      {
        table: {
          head: ["Step", "Who", "On chain"],
          rows: [
            ["Weekly mix vote opens (Monday)", "keeper", "one `Vote` proposal per option; the recommended option gets one automatic vote"],
            ["Explorers vote", "players at level 3+ who played in the last 7 days", "`act_proposal(VoteApprove)` from the explorer account, sponsored, no pop-up"],
            ["Tally (next Monday)", "keeper files the result, council approves", "an approved Adopt treasury mix proposal with the weighted counts and each voter's voting power"],
            ["Every morning", "keeper files the day's run, two council keys approve", "the run happens only once it is approved"],
          ],
        },
      },
      {
        list: [
          "**Options** (staked NEAR / stablecoins / NEAR reserve): Staking first 90 / 10 / 0 (recommended, the stables split 5 % USDC + 5 % USDT), More stables 70 / 20 / 10, Bigger reserve 60 / 20 / 20. Every option stays inside the treasury limits. Polls filed before 11 Nov 2026 (50 / 40 / 10 and friends) still tally to their own targets.",
          "**Owner decision:** `treasury-dao-testnet.mjs adopt <preset> --execute` has the council adopt a preset at once (prepared on 11 Nov 2026 for 90 / 5 / 5); it closes this week's open mix poll and re-files today's run with the new target.",
          "**Checked automatic approval:** the council keys approve a daily run only when its target is the adopted mix and it moves at most 25 % of the treasury.",
          "**Voting power**, not one explorer one vote: days with XP in the last 30 (1 each, up to 30) + 3 per level (up to 30) + 2 per follower at level 2+ (up to 20) + 1 per time another explorer took on one of your quests or tasks in the last 30 days (up to 20). At least 1, at most 100. The keeper's automatic vote counts 10. The tally adds up voting power; the result proposal carries a snapshot of every voter's power, so anyone can recount it.",
          "Extra votes of the week appear under the mix vote and are counted the same way. New voters join the DAO once a day.",
          "Custody stays with the treasury-ops account on testnet for now; the DAO decides the target and approves every run. The QGOLD vault council moves to the DAO next.",
          "**Where it runs:** the keeper and the automatic council keys run on the game server every morning, each a function-call key that can only file or vote on DAO proposals. If only council-a runs there, the second approval comes from the owner (`approve-pending` re-checks every open proposal first) and the day's rebalance waits for it.",
        ],
      },
      { p: "Vote on the [Treasury](/treasury#vote) page, tab **Vote**: each option shows its mix, votes and tags, and an explorer signed in on that device votes right there with no wallet popup. The same tab shows who decides and the decision log." },
    ],
  },
  {
    id: "qgold",
    group: "economy",
    title: "QGOLD token and vault",
    tldr: "QGOLD is the gold you earn, always fully backed by NEAR in one vault contract. **R = backing ÷ supply**: mints keep R flat, burns and fees raise it, and there is **no admin withdraw**. New QGOLD's NEAR comes from treasury yield; stablecoins steady the treasury, not the vault.",
    keyFacts: [
      ["1 NEAR", "starting backing per 1B QGOLD"],
      ["±1 %", "to buy from or sell to the vault"],
      ["5 % / 24 h", "of the backing as instant exits"],
      ["0", "access keys on the vault account"],
    ],
    hero: "qgold-sim",
    status: "live",
    updated: "2026-11-13",
    sources: ["docs/QGOLD-VAULT.md", "docs/QGOLD-MARKET.md", "contracts/qgold/src/lib.rs", "server/qgold/keeper.mjs", "server/qgold/token-page.mjs"],
    blocks: [
      { p: "**One coin per game.** GotchiGO shows one name, QGOLD, everywhere. Another game on the platform may have its own coin: MetaLayer plans MetaGold with its own treasury, which QGOLD can later convert into one way. MetaGold is not active yet, so today QGOLD is the only coin that pays." },
      { p: "**One unit on screen (13 Nov).** Every screen counts QGOLD in its smallest unit, so **1 NEAR ≈ 1B QGOLD**: Stake, the map, [Treasury](/treasury) and [Economy](/economy) all show the same numbers. The vault's rate R is per whole token (1,000,000 units), so the pages show it per 1B QGOLD (about 1.02 NEAR today); the swap card reads \"1B QGOLD = … NEAR\" and takes amounts like 967.5M. Profile → Stake → On the map today and Treasury → Today on the map → Coins are the same number (the coins placed on today's map). Display only: the token, R and the economy are unchanged." },
      { p: "**Swap card: who pays (14 Nov).** Selling signs with your game account, because the QGOLD lives there, and the NEAR comes back to that account; the vault takes at least 0.001 NEAR worth (about 1M QGOLD) per sale. Buying is paid by the game account only when it already holds the NEAR. Otherwise the button reads **Buy with your NEAR wallet**: Meteor, HOT or another NEAR wallet pays, and the vault mints the QGOLD straight into your game account (`deposit` with `receiver_id`), so the game and the Sell button see it at once." },
      { h: "Actions" },
      {
        table: {
          head: ["Action", "Who", "Price", "Fee"],
          rows: [
            ["`mint_for` (pay out a coin)", "Only the rewards contract", "exactly R", "none"],
            ["`deposit` (buy at the vault)", "Anyone", "R + 1 %", "1 %"],
            ["`redeem` (sell back)", "Holder, own balance only", "R − 1 %", "1 %"],
            ["`ft_burn` (spend in game)", "Holder", "–", "burned: R rises for everyone"],
          ],
        },
      },
      { h: "Exits and safety" },
      { viz: "qgold-exit" },
      {
        list: [
          "Instant exits: at most 5 % of the backing per 24 h (at least 1 NEAR) and 1 % per account (at least 0.2 NEAR). The rest queues for a 24–48 h safe window; `claim_exit` pays only the account that burned.",
          "After every change the contract asserts balance ≥ backing + insurance + treasury due + queued exits + storage; if anything drains NEAR, the vault freezes.",
          "10 % of fees build an insurance fund; `reconcile` books a loss against insurance first and refills R to its peak.",
          "A guardian can pause for at most 72 h, once per 7 days. Upgrades and parameter changes need the council multisig and a 48 h timelock.",
        ],
      },
      {
        note: "Pending upgrade on testnet: council proposal 4 (executable from 11 November 2026, 23:52 UTC) moves the vault to the reviewed build with a dust-supply rule (a burn leaves no supply or at least 1 QGOLD), a 0.005 NEAR storage bond on queued exits, an operating-balance refill (`fund_operating`) and a timelock the council can set (10 min–48 h on testnet, 24–48 h elsewhere). Until it is applied, the deployed build and its 48 h timelock are in force.",
      },
      { h: "Market and keeper" },
      { viz: "qgold-keeper" },
      {
        list: [
          "A Rhea (Ref) testnet pool #2895 pairs wNEAR and QGOLD near R + 1 %.",
          "A keeper acts at 12 secret times a day, committed in advance and revealed from NEAR block randomness: buy-and-burn below R, buyback-and-burn from 20 % of fees below 1.1 R, sales on a 1.1 / 1.2 / 1.3 R ladder above it. It stays idle while the pool is too small.",
          "The keeper records each step before spending, so a restart never repeats a purchase; uncertain outcomes wait for reconciliation.",
        ],
      },
      { note: "QGOLD is not an investment product. The vault is unaudited testnet code; mainnet needs an external audit and a legal opinion.", tone: "warn" },
    ],
  },
  {
    id: "fees-and-spending",
    group: "economy",
    title: "Fees, spending and the task market",
    tldr: "Every fee goes to the treasury and comes back through the daily budget. QGOLD buys cosmetics and conveniences, and **every purchase burns QGOLD on chain**. Tasks, Secrets and conditional sends settle in a QGOLD escrow.",
    keyFacts: [
      ["10 %", "on top of a paid task's reward"],
      ["2 %", "on Aura trades"],
      ["90 %", "of a Secret's reveal price to its creator"],
      ["0 %", "on sends, earning and spending"],
    ],
    hero: "fees",
    status: "partial",
    updated: "2026-11-13",
    sources: ["docs/GOLD-SPENDING.md", "docs/TASK-MARKET.md", "docs/QGOLD-ESCROW.md", "docs/CREATOR-BONUS-VOTE.md", "server/data/creator-xp.json", "server/creators/creator-xp.mjs", "docs/NATIVE-TASK-ESCROW.md", "docs/NATIVE-TASKS-UI.md", "CREATOR-ECONOMY-PLAN.md", "server/data/gold-spend.json", "src/signing-vault/policy.ts", "src/GameMap.tsx"],
    blocks: [
      { h: "What QGOLD buys (every spend is a burn)" },
      { viz: "gold-prices" },
      {
        list: [
          `Emotes: ${GOLD.emotes.free.length} free; premium ones are shown to others for ${GOLD.emotes.showSeconds} s (${premiumEmotes}).`,
          `NPC gear: one chest-edition Aura a day from a trader (rare ${GOLD.gear.price.rare.toLocaleString("en-US")}, epic ${GOLD.gear.price.epic.toLocaleString("en-US")} QGOLD).`,
          `Lures: ${GOLD.lures.minutes} minutes, GPS only, ${GOLD.lures.hours.join("–")}, at least ${GOLD.lures.spacingM} m apart, snapped to a safe place within ${GOLD.lures.poiSnapM} m. They attract actors and never change odds.`,
          "Place messages: paid shouts live up to 7 days; a topic with posts from 6 distinct authors becomes free and is archived after 90 days without activity.",
          "Every spend calls `ft_burn` from your own account (sponsored, no pop-up), the server verifies it on chain, and only then the purchase happens. One saved reference follows each purchase from quote to delivery; retries return the saved result.",
          "**One balance everywhere:** the coin pill in the top bar, the Character tab and every price check show the QGOLD on your NEAR account (`GET /api/gold/balance`). The game's internal counter also counts demo and test rewards that no money backs, so it is never shown as your balance.",
          "The shop spends QGOLD that is already on your NEAR account (\"Ready to spend\"); coins collected on the map show as \"on the way\" until the next payout. With several linked accounts the one holding the most QGOLD pays. A card you cannot buy yet says why under its price (\"Arrives soon\", \"1,500 more needed\"); if the balance cannot be read the buttons stay usable and the burn checks on chain.",
        ],
      },
      { h: "Tasks, Secrets and conditional sends" },
      {
        list: [
          "A poster pays the reward plus 10 % on top. The fee reaches the treasury only on payout; a refund returns both.",
          "**Secrets:** a creator hides a place; finders pay to reveal it and the creator gets 90 % after a GPS visit or 7 days without dispute. A sponsor can prepay finder rewards so the reveal is free.",
          "**Conditional sends:** escrow that releases on a condition, no fee.",
          "Open tasks (scroll pin) and Secrets (magnifier pin at the centre of their fog circle, never the hidden place) show on the GPS map and open in Explore · Nearby.",
          "Funds move with one sponsored `ft_transfer_call` from your account into the QGOLD escrow; with the secure account the approval window names contract, method, amount and payee. The server confirms the exact payment before opening anything.",
          "The game server is the escrow's publisher: it approves GPS-checked or reviewed completions and pushes each payout (`withdraw_for`). It can only pay the named counterparty or refund the funder; the escrow has no admin withdrawal and no access keys.",
          "One escrow task pays at most 50 completions, each account once. A proof waiting for review holds its slot, so a poster cannot cancel it away.",
          "Failed transfers keep the credit and retry after verification; only payments with an unknown outcome pause the queue.",
          "The funder holds a small NEAR storage deposit on the escrow (about 0.01 NEAR per agreement record); the relayer can top it up in 0.05 NEAR steps, at most 0.5 NEAR.",
          "**Community · Tasks** is one list of these player tasks: open nearby, the ones you are taking, the ones you posted, and a type filter. Every row shows who posted it with their avatar. The older practice-QGOLD tasks and the separate sponsored NEAR task contract are no longer in the app.",
          "**How to complete:** every task and every creator quest opens with the same short numbered steps: claim it (Take this task, or Go for a quest), walk to the pinned place with its distance and a Show me the way button, then where to finish. Place tasks (go, meet, collect, event, deliver) finish with I'm here within the pin's radius; a question task with its answer box right in the task; photo and make tasks with a short proof the poster checks; a creator quest with the answer box under its question, read by a reviewer. A quest with no place says it can be done from anywhere.",
        ],
      },
      { h: "Creators" },
      {
        list: [
          "Players publish their own quests after a moderator review. A live quest holds 200 earned XP (testnet), returned when it closes.",
          `**The game pays creators in XP, never in QGOLD:** a first publication earns ${CREATOR_XP.publish.story} XP for a story, ${CREATOR_XP.publish.visit} for a visit, ${CREATOR_XP.publish.chest} for a chest and ${CREATOR_XP.publish.trail} for a trail (+${CREATOR_XP.trailStopBonus} per stop after the second), and every completion by another explorer adds ${CREATOR_XP.completion} XP, up to ${CREATOR_XP.completionsPerDay} a day. That makes building quests the best XP source in the game.`,
          "A creator earns QGOLD only from QGOLD they put into a quest themselves (a paid task or a sponsored Secret).",
          "The daily creator-bonus vote is no longer shown in the app (11 Nov 2026). Without votes the server gates nothing, so every community quest counts the same.",
        ],
      },
    ],
  },
  {
    id: "why-stake",
    group: "economy",
    title: "Why stake, and how it works",
    tldr: "Staking is how the map gets its treasure. You lock NEAR in your own vault, **the principal stays yours** and comes back when you withdraw; a share of its yield becomes QGOLD on the streets for every explorer, and higher tiers open the yellow and red zones.",
    keyFacts: [
      ["2B QGOLD", "to become a Staker (2 NEAR)"],
      ["10B / 50B", "QGOLD for Tier 2 / Tier 3"],
      ["100 %", "of your principal stays yours"],
      ["1–7 days", "to get it back after Withdraw"],
    ],
    hero: "tier-scheme",
    status: "live",
    updated: "2026-11-14",
    sources: ["src/FuelTheCity.tsx", "src/StakeTierChip.tsx", "src/qgold-display.ts", "server/data/staker-gates.json"],
    blocks: [
      { h: "Where to stake" },
      {
        list: [
          "Open **Profile → Stake**, or tap the **tier chip** under the world switcher (top left, on every layer). The chip shows your step today: Free, Staker, Tier 2 or Tier 3.",
          "Pick a tier. Each button shows its price in brackets, for example **Staker (2B QGOLD)**; 1 NEAR reads as 1B QGOLD.",
        ],
      },
      { h: "What each tier brings" },
      {
        list: [
          "**Free:** the whole map is yours to walk. Green Tier 1 zones, coins, NPCs, quests and player quests need no stake at all.",
          "**Staker:** your vault starts putting QGOLD on the map for everyone. As your level grows, NPCs offer you extra story quests, and the Keeper NPC shows your stake and what it has earned.",
          "**Tier 2:** the yellow zones open for you. Harder quests, the boss arena and bigger zone prizes wait there.",
          "**Tier 3:** the red zones open for you. You can already see them on the map with a lock; they hold the rarest monsters and the hardest quests.",
        ],
      },
      { p: "Tiers open places and stories, never better odds or bigger payouts for the same deed. Each tier keeps everything below it." },
      { h: "Why it is worth it" },
      {
        list: [
          "**Your principal stays yours.** The stake sits in a personal vault in your name. Only the yield is shared; the principal never pays for anything. The one cost is the vault setup fee, paid once and not returned.",
          "**You fill the map.** The yield share you choose (25, 50 or 100 %) goes to the one global treasury, and every day it is laid out as coins and zone prizes for every explorer.",
          "**You keep earning.** The part of the yield you keep comes back to you as QGOLD.",
        ],
      },
      { h: "How it works" },
      {
        list: [
          "Tier 2 and Tier 3 count stake × yield share, so picking them sets the share to 100 %; a smaller share needs a bigger stake.",
          "One tap sets up your vault (a one-time setup fee), the next stakes. The stake counts after about two epochs (1–2 days).",
          "There is one stake per explorer. Afterwards the only action is **Withdraw**; the stake comes back in about 1–7 days (4 epochs).",
        ],
      },
      { note: "This runs on NEAR testnet: test NEAR has no monetary value.", tone: "info" },
    ],
  },
  {
    id: "staking-and-gates",
    group: "economy",
    title: "Staker step, tiers and patron perks",
    tldr: `Stake **${STAKER_MIN_NEAR} NEAR** (about 5 €) to become a Staker; Tier 2 and Tier 3 follow your weighted stake. Perks open by step **and** level, are things to do or wear, and never change odds or payouts. Your principal stays yours.`,
    keyFacts: [
      [`${STAKER_MIN_NEAR} NEAR`, "matured stake for the Staker step"],
      ["10 / 50 NEAR", "for Tier 2 / Tier 3"],
      ["0–100 %", "of your yield you choose to give"],
      ["60 epochs", "to the top patron rank, Hearthfire"],
    ],
    hero: "staker-ladder",
    status: "live",
    updated: "2026-11-05",
    sources: ["docs/KEEPER-VAULT.md", "docs/LIQUID-STAKE.md", "docs/NATIVE-STAKING-FOUNDATION.md", "server/data/staker-gates.json", "server/staker-gates.mjs", "server/npc/patron-rank.mjs"],
    blocks: [
      { h: "Perks by step and level" },
      { table: { head: ["Perk", "Step", "Level"], rows: gateRows } },
      { p: "A yield-vault deposit makes you a Staker at once. Content opens by step and level so beginners are never blocked. Tier 2 places on the map are open to everyone until launch; Tier 3 places stay locked until the vault shows Tier 3." },
      { h: "Patron rank" },
      { viz: "patron-rank" },
      {
        list: [
          "Rank 0 is the Staker step. One point per epoch of matured stake climbs Spark (1), Ember (4), Lantern (14), Beacon (28), Hearthfire (60). There is no decay.",
          "**Patron's Path:** three patron lines across NPCs, each revealing a story chapter; the third awards the Patron's Lantern Aura once.",
          "**Keeper:** shows stake, maturity countdown (E+2 epochs), ceremonies at Tier 2/3 and the inner vault chapters.",
          "**Liquid staking** (stNEAR/LiNEAR held 24 h) can count toward the Staker step only; that reader is built and switched off.",
          "€ labels use a cached NEAR price feed.",
        ],
      },
    ],
  },
  // ----------------------------------------------------------------- chain
  {
    id: "on-chain",
    group: "chain",
    title: "What is on chain",
    tldr: `Ownership and money settle on **NEAR testnet** across ${CONTRACT_ROWS.length} project contracts. GPS fixes never go on chain: only a ~150 m cell and a hash of the evidence. Every contract build is reproducible and its hash pinned.`,
    keyFacts: [
      [String(CONTRACT_ROWS.length), "project contracts on testnet"],
      ["≈ 150 m", "geohash cell on chain, never the GPS fix"],
      ["4", "stages of the proof icon"],
      ["0", "contracts on mainnet yet"],
    ],
    hero: "chain-states",
    status: "partial",
    updated: "2026-11-11",
    sources: ["docs/CHAIN-PROOF.md", "docs/CHAIN-LEDGER.md", "docs/NEAR-INTEGRATION-STATUS.md", "docs/MAINNET-PLAN.md", "contracts/wasm-sha256.json", "src/ChainLink.tsx", "public/native-qgold-escrow-testnet.json", "public/native-rewards-testnet.json", "public/native-tasks-testnet.json"],
    blocks: [
      { h: "What settles where" },
      { viz: "chain-split" },
      { h: "Contracts on NEAR testnet" },
      { table: { head: ["Contract", "Account", "Role"], rows: CONTRACT_ROWS } },
      { p: "Profiles, map-note records and the encrypted inbox are written to NEAR Social (`v1.social08.testnet`), a shared contract the project does not run. The player factory and the relayer are accounts, not contracts." },
      { note: "Mainnet: nothing is deployed yet. Every contract goes to mainnet only with the owner's explicit go; the one-command deploy covers collectibles, the player factory and relayer, badges, NPC games and the stNEAR treasury today. Sponsored actions are capped at 2 NEAR a day (500 operations).", tone: "warn" },
      { note: "Retired: the first-alpha game contract `game.questlayer-dev-20261101.testnet` (10 November 2026) and the first QGOLD escrow `questlayer-qgold-escrow-20261105.testnet`, which is empty. The live game never called the game contract; its source and WASM pin stay in the repository as history." },
      { h: "The proof icon and the QXP ledger" },
      {
        list: [
          "One cube icon follows every on-chain action through four stages, from signing to final.",
          "Every earning action (coin, find, quest, chest, clue, monster, boss, errand, board, roll) can be recorded with its XP, a **geohash-7 cell (about 150 m)** and the sha256 of the evidence.",
          "Daily Merkle roots let anyone verify a record against the day. Players without a NEAR account are back-filled once they register.",
        ],
      },
      { h: "Reproducible builds" },
      { p: "Every contract WASM is built in Docker (Rust 1.97.0, linux/amd64) and its sha256 is pinned in `contracts/wasm-sha256.json`. CI fails when a build or a deployed manifest does not match. Collectibles changes also need an independent re-review." },
    ],
  },
  {
    id: "daily-payouts",
    group: "chain",
    title: "QGOLD payout rounds",
    tldr: "Every 5 minutes the reward worker sums what each account earned, publishes **one Merkle root** for the round, and the rewards contract mints each account's QGOLD. Nothing is paid twice and nothing is lost.",
    keyFacts: [
      ["5 min", "between payout rounds on testnet"],
      ["8", "accounts per claim transaction"],
      ["262,144", "accounts per day at most"],
      ["3 days", "before a fully paid day can close"],
    ],
    hero: "payout-round",
    status: "live",
    updated: "2026-11-11",
    sources: ["docs/DAILY-PAYOUTS.md", "contracts/rewards/src/payouts.rs", "contracts/rewards/src/reconcile.rs", "contracts/rewards/src/world_days.rs", "contracts/qgold/src/lib.rs", "server/global-rewards.mjs", "server/global-reward-worker.mjs", "server/map-rewards/global-plan.mjs", "server/payouts/payout-tree.mjs", "server/payouts/worker.mjs"],
    blocks: [
      { h: "The contract side" },
      {
        list: [
          "`publish_payout_day` commits the root and reserves the total from the coin and zone treasury, under the same per-date cap as city and map days.",
          "`claim_payout` (anyone, 8 leaves per transaction) checks each leaf and calls the vault's `mint_for` for exactly that account and amount. A repeated leaf is skipped; a refused mint reopens the leaf.",
          "Gas comes from an actual-WASM sandbox run: 15 TGas per mint and 10 TGas per callback. A batch without enough gas for every leaf is refused before anything changes.",
          "Each mint records an attempt with a nonce, so a callback settles it at most once; a failed callback can be settled a day later from the finalized receipt.",
          "`close_payout_day` closes a day after three days only when every leaf has a finalized successful mint.",
          "Amounts below 0.00000001 NEAR carry over: the vault cannot mint less than one QGOLD unit.",
        ],
      },
      {
        facts: [
          ["Leaf", "`sha256(\"payout|<day_id>|<index>|<account>|<amount_yocto>\")`"],
          ["Tree", "Sorted-pair sha256, the same as map days and the QXP ledger"],
          ["Storage", "Root, totals and a bitmap of claimed leaves; no receipt per account"],
          ["Recovery", "Attempts older than 1 day; world receipts decide within 29 days of the claim"],
        ],
      },
      { h: "The payout worker" },
      {
        list: [
          "Every `PAYOUT_ROUND_MINUTES` (5 on testnet; 0 = once after local midnight) it collects every backed coin and cell-zone prize not paid yet and at least a minute old, prices it at the rate its day was planned with, sums it per account and publishes `payout-<date>-v<n>`. A round with nothing to pay publishes nothing.",
          "Submission is not payment: finalized per-leaf chain status confirms each receipt. Restart recovery reconciles pending leaves first; an exclusive fenced lease prevents overlapping workers.",
          "A player without a NEAR account yet keeps their coins waiting and joins the first payout after the account exists. `GET /api/qgold/pending` shows what is on its way.",
          "Nothing is too small to pay. A leaf needs at least 10 QGOLD (0.00000001 NEAR), about one four-hundredth of a GotchiGO coin today; anything below waits in `payout_carry` and joins the player's next round, it never lapses. QGOLD is a scarce in-game currency backed by real yield, not an income: the amounts are tiny at testnet scale, and they are paid all the same.",
          "Profile → Stake → Earnings shows the QGOLD balance and what the next payout brings. While payouts run, map days no longer send `claim_map`, so a coin is never paid twice.",
        ],
      },
      { note: "The prepared Atlas adapter separately reserves a UTC day before opening and needs two reviewed testnet contract upgrades, including QGOLD's governance timelock. Until confirmed activation, Atlas quests award personal XP only." },
      { p: "Funding inputs are refreshed from finalized NEAR receipts and reconciled against the treasury. [NearBlocks](https://testnet.nearblocks.io) supplies discovery hints; its indexed amounts never authorize a reward." },
    ],
  },
  {
    id: "accounts",
    group: "chain",
    title: "Accounts, wallets and the relayer",
    tldr: "The blockchain is invisible: every explorer automatically gets an **own NEAR account** whose key never leaves the device, the game pays the gas for every game action, and recovery works with a passkey or a linked wallet.",
    keyFacts: [
      ["1 ×", "small NEAR deposit, only when the account is created"],
      ["0", "gas paid by the player for game actions"],
      ["0", "player keys held by the server"],
      ["2 NEAR/day", "sponsorship cap planned for mainnet"],
    ],
    hero: "account-seq",
    status: "live",
    updated: "2026-11-11",
    sources: ["docs/RELAYER.md", "docs/IDENTITY-RECOVERY.md", "docs/NATIVE-TRANSACTION-CONFIRMATION.md", "docs/DURABLE-NATIVE-RECOVERY.md", "docs/ETH-WALLETS.md", "docs/NATIVE-PROFILES.md", "server/relayer/policy.mjs", "server/relayer/accounts.mjs", "src/FuelCard.tsx"],
    blocks: [
      { h: "Your explorer account" },
      {
        list: [
          "A new explorer gets `<name>.play-…testnet`, funded with a small NEAR deposit once, when the account is created, after they earned their first XP on the map; the first steps play solo without it. New accounts per network address are capped per day.",
          "Gas is always sponsored. The small balance only covers the account's storage and the player's own payments (Aura buys, deposits), which the relayer never sponsors. Starting NEAR comes **once**, when the account is created; there is no daily refuel (`PLAYER_REFUEL=1` turns it back on for tests). Profile → Stake → Earnings offers **Convert QGOLD to NEAR** at the vault or **Add your own NEAR** from any wallet.",
          "Every in-game action (tasks, Secrets, Aura listings and equipment, staking, level rewards, badges, profile and note records) signs with this account, without a wallet pop-up. Before it exists, **Activate my account** prepares it.",
          "The device key lives in a separate signing origin, deployed with the game. If a browser blocks its storage, no account is created, Settings → Account says so, and free play continues. Keys made before that origin are not rotated yet.",
          "Purchases, equipment, earned mini-games, getting ready to trade and deals with the game's NPC traders sign silently. Anything else that can pay someone else (a sale or purchase on the open market, a task, Secret or send, a withdrawal, an asset transfer) and account recovery ask one plain Yes / No question in a small separate window, which a compromised game page cannot answer.",
        ],
      },
      { h: "Sign-in methods" },
      {
        list: [
          "A NEAR wallet links with a NEP-413 signature; MetaMask or Rabby sign in with SIWE and can sign Intents trades (erc191).",
          "Passkeys sign in to the game identity; they are not NEAR keys. Recovery restores the explorer by signing again with the linked wallet.",
          "Adding a sign-in method to a secured explorer needs a recent sign-in with an existing one.",
          "On the test network one owner test explorer can also sign in with a name and password (salted scrypt hash); mainnet refuses that sign-in.",
        ],
      },
      { h: "The relayer" },
      {
        list: [
          "Game actions are NEP-366 meta-transactions. The relayer checks a strict policy (one action, allowed receiver + method + deposit, nonce, expiry, gas) and pays the gas.",
          "Some calls are checked against game and chain state first: NEAR Social writes only for the game's own records (≤ 4 KiB), `redeem_aura` only for a valid unredeemed voucher, cancelling a market order only for your own open order (4 a day).",
          "A service-wide daily budget covers new accounts, relays and top-ups; unknown payments keep their reservation, and a transaction is re-signed only after the network provably rejected it. Nothing is paid twice.",
          "A wallet transaction counts only after the server reads it as FINAL and it matches the terms reviewed before signing; unresolved transactions survive reloads in a local journal.",
        ],
      },
    ],
  },
  {
    id: "intents-market",
    group: "chain",
    title: "NEAR Intents market",
    tldr: "Auras trade peer to peer through a **NEAR Intents** verifier: both sides sign, one transaction settles both, and 2 % of the buyer's leg goes to the treasury. Nobody can take the Aura without paying, or the reverse.",
    keyFacts: [
      ["2 %", "fee to the treasury"],
      ["1 tx", "settles both sides"],
      ["v0.4.5", "open-source verifier, self-deployed"],
      ["3", "trades per player, trader and day with NPCs"],
    ],
    hero: "intents-seq",
    status: "live",
    updated: "2026-11-11",
    sources: ["docs/NEAR-INTENTS-MARKET.md", "docs/ONCHAIN-TRADES.md", "docs/SIGNED-AURA-ORDERS.md", "docs/NATIVE-MARKET.md", "src/intents-order.ts"],
    blocks: [
      {
        list: [
          "The verifier is the open-source NEAR Intents (defuse) contract v0.4.5, deployed by the project on testnet and labelled experimental. Both sides sign a `token_diff`; the solver (the relayer account) settles both intents in one transaction.",
          "Fee: 20,000 pips (2 %) on the buyer's wNEAR leg, collected for the treasury.",
          "NPC traders keep their stock and purse inside the verifier; a fill pairs the player's signed diff with a server-signed trader intent.",
          "The solver's gas counts against the shared daily sponsorship budget. When it is used up, fills and withdrawals wait for the next day; signed orders stay in the book.",
          "Every settled trade and withdrawal is a History row for both explorers with the settlement transaction (Settings → Advanced → On chain); Shop → Market → More trading tools lists your own trades.",
          "Aavegotchi wearables are never traded: originals stay in the wallet, map clones are not NFTs.",
          "Signed market-v2 orders (NEP-413) remain as a fallback. The old practice QGOLD market is closed (`410 MARKET_ON_CHAIN`). Mainnet `intents.near` is planned and needs the owner's go.",
        ],
      },
    ],
  },
  // -------------------------------------------------------------- platform
  {
    id: "ai",
    group: "platform",
    title: "AI in the game",
    tldr: "AI phrases NPC replies and writes nightly quest flavour, but it **only ever picks from options the server computed**. It never sets rewards, prices or links, and no model call slows play.",
    keyFacts: [
      ["2", "providers in order: NEAR AI Cloud, template"],
      ["01:00 UTC", "nightly flavour batch"],
      ["0", "model calls on the player's path for quest texts"],
      ["0", "drafts published without review"],
    ],
    hero: "ai-chain",
    status: "live",
    updated: "2026-11-05",
    sources: ["docs/NEAR-AI-CLOUD.md", "docs/QUEST-FLAVOUR.md", "docs/AI-QUEST-DRAFTS.md", "server/ai/near-ai.mjs", "server/ai/flavour.mjs"],
    blocks: [
      {
        list: [
          "**NPC talk:** NEAR AI Cloud, then a deterministic template (NEAR AI is the only model provider; Ollama was removed). Signed responses are checked against their attestation report in the background; the reply shows its verification state.",
          "**Quest flavour:** a nightly batch after 01:00 UTC writes short texts for places in active regions; play only reads the cache. Rejected texts are logged with reasons.",
          "**Creator drafts:** an editor helper suggests quest drafts; suggestions are never saved or published automatically and pass the normal review.",
          "Rule for every model: it picks from options the server computed, by index. Outputs are filtered for unsafe text and prompt leaks.",
        ],
      },
    ],
  },
  {
    id: "safety",
    group: "platform",
    title: "Fair play and safety",
    tldr: "The server is the trusted validator of GPS evidence, with a travel guard, XP caps and safety-filtered public places. The contracts bound what even a compromised server could pay.",
    keyFacts: [
      ["15 km/h", "travel guard in GPS worlds"],
      ["600 XP", "per cell a day from location play"],
      ["3,000 XP", "a day from location play"],
      ["12", "cells a day count for XP"],
    ],
    hero: "fair-play",
    status: "live",
    updated: "2026-11-13",
    sources: ["docs/FAIR-PLAY.md", "docs/POI-SAFETY.md", "docs/SOCIAL-CONTROLS.md", "docs/MAP-NOTES-UI.md", "docs/MODERATION-AND-EVIDENCE.md", "server/fair-play.mjs"],
    blocks: [
      {
        list: [
          "Faster than about 15 km/h (on foot or by bike, `FAIR_PLAY_MAX_SPEED_KMH`) returns `422 IMPLAUSIBLE_MOVE` (wait capped at 2 h).",
          "XP caps: the claim still succeeds, extra XP is trimmed and the response says so.",
          "Rate limits on sign-up and APIs; all quests sit on safety-filtered public places. Places tagged or named as staff, members or residents only (for example \"Staff only\", \"Untuk Kakitangan Sahaja\", \"関係者以外\") never become quests. A place the filter would once have sent to a human reviewer (church exterior, cemetery, memorial, skate park, unnamed place) is left out entirely too: nobody reviews places by hand.",
          "Map notes, place messages, places and creator quests have reports, blocks and moderators.",
          "Money paths use database transactions with exactly-once ids; contracts keep their own invariants independent of the server.",
          "GPS can be spoofed: the server validates physical evidence, and the contracts bound what a compromised validator could do.",
        ],
      },
    ],
  },
  {
    id: "operations",
    group: "platform",
    title: "Runtime and operations",
    tldr: "One Node 24 service with SQLite on a VPS, background workers on fixed rhythms, a daily backup, and CI gates every change must pass before it can merge.",
    keyFacts: [
      ["5 min", "payout rounds and QGOLD keeper"],
      ["10 min", "trader keeper"],
      ["03:20 UTC", "daily backup"],
      ["220 KB", "first-load JS budget (gzip)"],
    ],
    hero: "daily-jobs",
    status: "live",
    updated: "2026-12-10",
    sources: ["docs/RUNTIME-RELIABILITY.md", "docs/PERFORMANCE-BUDGET.md", "docs/STATE-RECOVERY.md", "docs/OWNER-RUNBOOK.md", "docs/TEST-SEED.md", "docs/TEST-LAYER.md", "docs/GUIDED-TOUR.md", "docs/NEAR-RPC-CACHE.md", "docs/VPS-RELEASE-RUNNER.md", "scripts/release-runner.mjs", ".github/workflows/check.yml", "scripts/check-bundle-budget.mjs", "server/cli/tester-account.mjs", "server/spatial/demo-city.mjs", "src/demo-city.ts"],
    blocks: [
      { p: "A React + MapLibre client talks to one Node 24 service (systemd, Caddy). SQLite in WAL mode is the durable store with strict schema modules. Server-sent events push coins and quests to nearby players." },
      {
        table: {
          head: ["Worker", "Rhythm"],
          rows: [
            ["Reward worker (claims, publications, map days)", "every 30 s"],
            ["QGOLD payout rounds", "every 5 min (inside the reward worker)"],
            ["QGOLD keeper", "every 5 min"],
            ["Trader keeper", "every 10 min"],
            ["Relay and market escrow", "every 15 s"],
            ["Badge mint queue", "every 15 s"],
            ["Creator money, signed-order index", "every 30 s"],
            ["Intents reconcile", "every 60 s"],
          ],
        },
      },
      {
        list: [
          "Mainnet runs as a separate service with its own database and keys, and is not started yet.",
          "Backups at 03:20 UTC, after Prague midnight publication. After a restore, days whose chain count is ahead refuse new claims (`NATIVE_RECONCILING`) until they end.",
          "Phone budget: first-load JS and CSS are capped; every big screen, this wiki included, loads lazily.",
          "English is the default language; other languages are opt-in dictionaries, checked on 390 px phones in CI.",
          "The testnet runs a removable test seed (bots, quests, community tasks, free Secrets); every seeded row has a `seed-` id. Starter kits for real explorers are off unless `TEST_SEED_KIT=1`.",
          "A guided tour (helper Pip, top-right card) walks a new explorer through every quest type, encounter, trade and community action in Plzeň; each step ticks only from the game's own records (ledger actions, sponsored transactions, burns), and the end lists every transaction by a plain name (Chest opened, Aura secured) with its time and explorer link. A run counts only what was done since it began, and every page load starts the running tour at step 1 again. There are 21 steps: securing is automatic and has no step, the quest step is a trail (World has no clue quests), and the vote step ticks by looking at the treasury vote, since voting itself opens at level 3. Show me marks characters on the map for the explorer to walk up to, never targets a coin, find, chest or stop inside a zone the explorer cannot enter yet, and opens screens such as the treasury vote right away. On a phone the card folds to a small arrow with the distance while the explorer walks; inside Inventory, Shop and other panels Pip stays as a one-line strip; a step that costs more QGOLD than the explorer has says how much is missing. **Settings → Pip, your guide** switches the helper off and back on, also before the tour began. Pip's card always has a close button: the offer starts folded so you can see your first objective. Tap Pip to open it. **Not now** or the cross folds the invitation; on a running step the cross folds it the same way, and the small cross on the folded head ends the tour. While Pip's card is open it is the one thing asking for attention: the first-steps card waits.",
          "Two worlds, one code: GotchiGO (the QuestLayer World server) is the real game, and the **Test Layer** (testnet only, its own service, database, signing vault and contract set, Test QGOLD shown with a TEST tag, 4-hour explorers) holds the bots, the seed content, the compact Plzeň zones and every feature under test. Mainnet refuses the Test Layer. Until launch the main address opens the Test Layer; its world picker switches to World for that visit only, so the next start opens the Test Layer again. The Test Layer always opens in the Plzeň demo with the pad, wherever the visitor is; it follows GPS only after they tap Use GPS there. A city name in the address (for example /?newyork or /?city=Buenos Aires; case, spaces and diacritics do not matter) opens the same demo in that city instead, from the reviewed cities and the auto cities (Czech towns, the demo cities abroad and the capitals); local names such as /?praha or /?pilsen work too, and the demo there brings the same POI quests and local stories as the real map, cell by cell as you walk; an unknown name keeps Plzeň, and GotchiGO hands such an address to the Test Layer. GotchiGO is GPS only: it has no demo pad or arrow-key walking, and its Demo switch opens the Test Layer instead of a local demo. Its map coins and finds are paid as Test QGOLD in rounds every few minutes, and an explorer's first coin also brings a one-time welcome of 300 Test QGOLD, so the tour's shop, shout, topic and task steps can be paid at any hour. Its POI quests stay open all day, and its NEAR Intents market trades the Test Layer's own Auras.",
          "A tester-account command line sets the owner test explorer's password, removes the old practice-QGOLD credit from explorers created before 10 November and retires duplicate test explorers (QGOLD 0, sessions revoked).",
          "A deploy reinstalls the separate signing-vault origin whenever its code or contract list changed.",
          "Releases and testnet operator jobs run on the VPS itself. A release runner follows the deploy branch every minute (build, tests, database backup, switch, automatic rollback) and runs queued operator jobs from an allowlist, one at a time, after a read-only plan; contract upgrades only with a WASM hash that matches the reviewed build. It refuses mainnet. Its public status is at `/api/release/status`.",
          "The reward worker signs with a function-call key that holds at most 10 NEAR of allowance for gas (testnet). Each call attaches only the gas its method needs, and unused gas comes back. The key's remaining allowance is shown in `/api/health`. When it runs low, an allowlisted operator job re-adds the same key with a fresh 8 NEAR, enough for well over a week. If the allowance runs out anyway, the worker stops sending: it pauses for 5 minutes, doubling up to an hour, and resumes at the next allowance check once the key has been refreshed. A rate-limited send pauses it for 30 s, doubling up to 10 minutes, and a transaction that fails on chain (which still spends its prepaid gas from the allowance) for 2 minutes, doubling up to 30. `/api/health` shows the pause.",
          "Chain reads go through free public NEAR RPC endpoints (three on testnet). The server merges equal reads, reuses a result for 3 s, paces reads to about 8 per second, backs off after a rate limit (1.5 s, doubling with jitter up to a minute while 429s continue) and drops cached reads whenever a transaction goes out.",
        ],
      },
      { viz: "ci-gates" },
    ],
  },
];
