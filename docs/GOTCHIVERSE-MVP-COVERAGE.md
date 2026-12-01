# Gotchiverse quest MVP coverage

This audit compares the **local source snapshot** for Test Layer and GotchiGO with the player-facing activities in its separate, native 3D Gotchiverse edition. **Test** means a reproducible rule or store test. **Browser** means a named local interaction was exercised in the mounted app. A file defining a feature does not establish that it was enabled on a live server. This audit used no external services.

## What exists in each source world

| Source evidence | Test Layer | GotchiGO World | 3D counterpart |
| --- | --- | --- | --- |
| `server/quest-templates.mjs`, `questTemplateCatalog()` | Four zone types in arena/GPS; three street-cell types in GPS policy. The compact test map also has guided, seeded content. | Same registry. Legacy native v1 retains ordered trails; v2 lists all four zone types. The street-cell types declare **no native policy**. The guided-tour notes explicitly say World has no clue quests. GPS generation and activation are separate. | Seven map formats, with independent north/south records. Virtual visits use the authoritative voxel position. |
| `server/data/actors/plzen.json`, `_generic.json` | Eleven named Plzeň cast entries; test helper and seed visitors are additional aids. | Reviewed Plzeň cast definition is shared. The generic template lists seven and excludes traders, keepers, guardians and bosses. Live spawns depend on schedule, city and configuration. | Eleven authored field actors, including two moving patrols, a time-window visitor and a concealed opponent. |
| `server/data/monster-quiz.json`; `server/actors/challenges/{quiz,duel,minigames}.mjs` | Sixteen fixed general questions, fifteen fixed Plzeň questions, catalog-generated Aura questions and five challenge formats in the shared code. | Same source families. The question deck and foes seen depend on area, place and catalog, without asserting live availability. | Sixteen authored lore/gameplay questions, **fifteen different authored northern prompts**, six local collectible questions and seventeen authored/adapted southern entries per expedition. Four-choice questions select a site-matched first card, a lore card and another place or collectible card. |
| `docs/GUIDED-TOUR.md`, `docs/TEST-LAYER.md` | Guided coin/find, errand, trail, chest, equip, encounter and Wisp roll. Pip and seeded demo helpers can show the next action. | Shared mechanisms use GPS and player content. The Test Layer tour, compact seeded map, test funding and starter handout are test-world features. | Playable equivalents below. A fresh guest follows the native compass and journal from Copper’s market to South Beach. |
| `docs/TASK-MARKET.md`, market service | Ten player task types, creator routes and Secrets. Seeded examples ease discovery. | Shared task/escrow service, subject to configuration, posted offers and participants. | Ten board types with executable examples, authored routes and local Secrets. No prerequisites involving a wallet. |
| Planned items in template catalog | Physical geocache and photo-observation are **planned** zone templates. | Same source designation. | A photo **commission** can capture the 3D viewport. It is a separate task-market feature. |

## Exploring and returning

Open the field journal → Quests → All field quests. Track a destination, approach it with the normal movement controls, then record a stop in the journal. An order-sensitive route shows the next eligible stop. A category hunt lists the remaining choices.

| Source template | Northern example | Southern example | Verification |
| --- | --- | --- | --- |
| path-visit | First footsteps, pass Tide Gate. | Under the broken arch. | Family test |
| ordered-trail | Keeper → market → ferry. | Keeper → caravan → mooring. | Family test |
| return-trail | Borrowed compass, keeper → gate → dock → keeper. | Read the arch and mooring, return to the keeper. | Family test |
| cosmetic-chest | Creator board → The harbour archive grants a Cartographer Pin on inspection. Behind the ward separately requires beating Brassjaw first and yields the Harbour Halo. | Defeat the shield crawler and open the buried lockbox; temporary creator chests also work. | Family test for both chest paths |
| poi-visit | Inspect the harbour signal. | Find this seed’s pilot station, observatory, relay or spindle. | Family and native expedition tests |
| poi-category-hunt | Three different named workshops in any order. | Choose any three of five local siphons, fumaroles, wind harps or root resonators. | Family test includes southern sites beyond the first three |
| landmark-clue | Count the fins on the built pilot beacon. | The rendered signal carries two, three, four or five fins according to its biome. | Native test rejects a correct remote answer and an incorrect close answer, accepts the correct nearby answer; the first survey and signal were browser-played. |
| NPC errand | Copper’s parcel, ferry hand-over, report back. The first-passage lens is a separate, visibly carried delivery used at the harbour. | Boatman’s stores, caravan → mooring → caravan. | Family test; earlier mounted market walk; first-passage browser evidence |

The northern atlas retains shared regional geography. A new solo voyage receives its own scope and seed. Joining with a crew code joins the **current leg**. All members share its terrain but retain their personal field tasks. Sailing farther requires the entire crew at camp. One member can sail home independently. Generation issues no reward. Confirmed contributors can share one existing local award. Scouts can bring the plan and seal home and mount the plan on their own plot.

**Native store checks.** Two authenticated explorers walked the actual server-validated route from spawn to the ferry and across the expedition, raced for one coin, shared one treasure and returned. A separate file-backed fixture tested solo continuation, a full four-person crew, rejection of a fifth, restart with the same seed, independent clue progress and a noncontributor sailing home without the survey trophy. The latter test supplies positions for setup. Software tests also cover abandoned leg cleanup. The solo discovery, guardian and homecoming have a separate [browser playthrough](../evidence/southern-expedition/PLAYTEST.md). A simultaneous four-person human browser expedition has not been tested.

## Encounters and follow-through

| Plzeň reference | Equivalent field encounter / next use | Evidence |
| --- | --- | --- |
| Běla, storyteller | Sable at Lantern Court, local invasion context. | All eleven speak actions tested |
| Vojtěch, trader | Copper exchanges two shards for a signal lens. The original Intents marketplace is a separate integration. | Family test |
| Gate Keeper | Orra points to field notes and daily goals. | Speak/daily tests; wallet staking is outside the local economy |
| Ráda, errand giver | Skiff introduces the delivery at the ferry, with a return to the giver represented by the market errand. | Family and native first-passage tests |
| Wisp, rare wanderer | Prism appears during a rotating signal window. Meeting Prism grants the wearable Prism Wake. | Availability, speak and Aura state tested |
| Lickquidator and Dire Tire | Tread near the gate, Dire Tire near the western survey stop. Server evidence and moving 3D models use the same patrol coordinates; fights stay anchored where they started. | Family tests and patrol definitions |
| Brute Lickquidator and Laser Beamer | Brassjaw wards the lockbox, Beam Eye guards a survey stop. Only Brassjaw opens that lockbox. | Family test; Brassjaw quiz and duel in browser |
| Pocket Wisp | Approach the hidden glint, inspect it, challenge the revealed foe, spend the ticket in Kit and equip the resulting Aura. | Family test; concealed before discovery |
| Lickquidator Boss | Keelbreaker has three shared plates per week. Contributing players receive the crest; a new week restores the encounter. | Multi-player rule test, including rotation and duplicate claim limits |

**Five challenges.** The quiz is three shuffled questions with two correct required and a 65-second ceiling. The first question is tied to the encounter’s site, such as the lockbox protected by Brassjaw. The separate map clue requires observation at the beacon. Rhythm scores six hits over eight beats. Trace supports a continuous sampled path and accessible step buttons. Memory hides its six-symbol sequence before accepting the repeat. Duel uses the original source’s stance tendencies, commitment/reveal, HP and timed damage routines with local level-one power. The player locks a stance and taps the closing pulse. Armor, Auras and money do not change this field duel. Every format has a successful rule test. An automated playthrough in visible, installed Chrome with its default renderer won **all five** through the mounted field journal. The quiz passed with two correct answers out of three and released the chest ward. The player repeated the six displayed memory symbols after they disappeared, dragged a pointer through five visible rune nodes, and tapped six beats in the first rhythm attempt. Reading Brassjaw’s Guard tendency and choosing Trick won a three-round duel on the second attempt. Subsequent victories reported practice completion and did not grant the same daily prize again. The separate rule test verifies the revealed picks against the pre-round hash. [Five winning UI sequences](../evidence/quest-variants/challenge-qa.json) · [Final result](../evidence/quest-variants/challenge-result.png)

**Finds and inventory.** The field signal cache has one confirmed daily finder per funded slot. A separate camp search yields sea glass. The daily board requires talk, explore and win. The chest unlock → Harbour Halo → equip → altar with two shards → Beacon Crown, and Wisp encounter → ticket → use → Aura are exercised in the family suite. The rare visit, newcomer delivery, shared boss and expedition trophy are independently sourced outcomes.

## Community work

Board → Post a commission creates an offer; named, group, public, link and private invitations control its audience. Link/private recipients paste the invitation in Board → Invited commissions; opening the full local URL pre-fills the invitation field. Standard, reviewer-approved and best-entry selection use the existing local settlement rules. Text/art references and local native screenshots can be submitted to review.

| Type | Example and accepted evidence |
| --- | --- |
| go | Inspect the tide gate. Must stand at the target. |
| photo | Document the keeper’s crest. Submit a viewport JPEG or a reference at the site; reviewer sees the saved proof. |
| deliver | Take a parcel from its pickup to its destination; wrong-order delivery fails. |
| meet | Two separate local characters check in near each other at camp within a minute. A claimed client-side peer ID is insufficient. |
| collect | Bring an existing element shard to the foundry; hand-in consumes the shard. |
| event | Report after contributing to the weekly sentinel watch. |
| answer | Supply the correct hashed answer while at the specified target. |
| create | Submit a work or reference at the target; another participant reviews it. The native Workshop independently supports creating and placing a 3D relic. |
| recurring | The seeded signal watch needs two visits. Authors can require 2–12 rounds, with at least 30 seconds between local rounds. |
| chain | The seeded shipping order begins at the market. Authors can define up to 12 ordered stops including their destination; the visible navigation target advances after confirmation. |

**Coverage.** All ten types were completed in rule tests. Additional tests cover review and rejection, independent appeal, best submission, private audience denial, link admission, named and group access, and a four-stop authored chain. The native browser authored a private three-stop chain. The [photo playthrough](../evidence/field-photo/playthrough.json) walked a guest to Keeper’s Steps, submitted an actual nonblack native scene JPEG and reopened it after reload.

**Creator routes and Secrets.** Permanent northern visits, trails and cosmetic chests await independent local curator publication. Temporary southern creator routes stay inside their leg. Ordinary, routed, privately invited, sponsored and paid Secrets have distinct actions; temporary geography cannot host permanently funded charts. Routes can contain 2–30 ordered points; the next stop appears after inspection. Private, paid and sponsored access, refunds and repeated settlement were exercised in the family suite. The four-stop Secret and wrong-order rejection have a focused rule test.

## Evidence and limits

| Reproduce in this local copy | Scope |
| --- | --- |
| `node --test tests/gotchiverse-quest-families.test.mjs tests/gotchiverse-mvp-coverage.test.mjs` | Quest families, both question decks, 11 actors, five formats, ten commissions, visibility, creator publication, Secrets, durable crew scopes. Uses fixtures and controlled clocks. |
| `node --test tests/gotchiverse-local-voxel.test.mjs tests/gotchiverse-first-passage.test.mjs tests/gotchiverse-sounding-skiff.test.mjs` | Native movement, ferry, duplicate pickup, persistence, southern player progression, plan mounting, isolation. |
| [Quest browser observations](../evidence/quest-variants/qa.json), [390px duel](../evidence/quest-variants/duel-phone390.png), [private chain](../evidence/quest-variants/private-chain.png) | Mounted English local browser. Position supplied near the guardian, all quest actions through normal controls. Desktop, 360px, 390px and short landscape captures. Invitation token masked in the published local screenshot. |

| Before | After | Player-facing reason |
| --- | --- | --- |
| Local quiz reworded every landmark with a single observation template. | Place-specific authored decks plus collectible questions in `server/layer/gotchiverse-quiz.mjs`. | Learning how a place works now answers some questions; the lamp remains a physical count. |
| Duel exposed only three stance buttons. | Tendency, committed moves, timed pulse and health in `GotchiverseField.tsx` and `gotchiverse-quests.mjs`. | Players can read a tendency, choose a counter and time a hit. |
| Workers were always pointed at the final commission destination. | Next stop and progress shown on authored routes; the same journal exposes invite access. | Workers can find the correct pickup without knowing the author’s route. |

**Remaining distinctions.** All five field challenges can be practiced at a foe. Test Layer rotates its offered mini-game and uses different strict timing, cooldown, level and anti-mashing rules. Task settlement is simulated locally; the original market’s multi-winner/slot escrow, fee schedule, counteroffers, reviews that time out, ratings, transfer conditions, staking and NEAR Intents trading are not verified local financial equivalents. The GotchiGO treasury reservation is a local simulation, not a cross-game live balance. The original GPS and street fact providers, Test Layer’s 21-step Pip tour and its synthetic population are distinct from this local setting. Tests sample generated seeds and do not establish balance across an unbounded frontier. Several field prompts and optional creator labels still fall back to English for non-Czech translations. These checks do not establish physical phone usability or independent human enjoyment for every family.
