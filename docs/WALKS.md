# Themed walks

A themed walk is a quest that takes the player on a short walking route of real places on one
theme (the old town, heights, the river, palaces, stone, art, nature) and ends at a strong finale:
a castle, a lookout tower, a chateau, a memorial tree, a viewpoint. On the way every stop asks one
small question and then tells something true about the place. It replaces "walk to a pin, read a
fact" with a route that is played (owner decision, 11 Dec 2026: quests are "themed walking routes,
interesting, playful, educational"; no spirit avatars, no physical caches).

## Data

- Pack: `server/walks/walks.json` (schema `questlayer.walks/1`), built by
  `node scripts/quests/build-walk-pack.mjs --pilot <pilot.json> --texts <dir>`. The pilot release has
  68 walks (Praha 40, Madrid 23, Plzeň 5), 290 stops, 3-6 stops each, about 1-4.5 km.
- Places come from the local stories (docs/LOCAL-STORIES.md), OpenStreetMap (ODbL) and Wikidata
  (CC0). How the routes were found: `scripts/quests/walks/README.md`. Inputs are kept in the project
  files (`quests-wave108/walks/`).
- A stop's **fact** is the source's own sentence, unchanged, with the source link, plus an English
  translation written for the walk; the player reads the English text and opens the original with
  one tap. A place without a story shows its Wikidata description instead (English from Wikidata or
  translated). A sentence repeated on several stops of one walk is shown once.
- **Stop games** come from rules in the builder, never from a model: a year that the source sentence
  holds (exactly one) or the Wikidata inception, a height (tower, tree), an elevation (peak,
  viewpoint), otherwise the compass (which way lies the finale, from 150 m away). Wrong options are
  derived from the right value. The **finale** asks the walk's own question about an earlier stop,
  answered by the notebook; the builder stops when the question's evidence words are not in that
  stop's source sentence. Editorial story places add their on-site clue ("Look around").
- `WALKS=off` disables the pack (the test suites run with it off); `WALKS_FILE` points elsewhere.

## Plzeň region batch (12 Dec 2026)

Owner ask (11 Dec 2026): many more quests in Plzeň and within 50 km, half written by NEAR AI and half by
Claude so the quality can be compared. 133 walks with 534 stops (155 of them in Plzeň itself), in two request batches:

- **Research, the same for both authors:** places from Wikidata within 50 km of Plzeň that have a Czech
  Wikipedia article, minus places already in the game (local stories, earlier walks); the article text
  is the stop's dossier. Photos from Wikimedia Commons (the item's image), with author and licence, carried
  in the pack (`stop.photo`) and served through `GET /api/story-photo`.
- **Routes:** nearby places grouped into walks of 2-5 stops (within about 1.3 km of each other in the city,
  2.6 km outside), finale = the strongest place (castle, chateau, lookout, church), at most about 6.5 km.
- **Writing:** one shared brief, `scripts/quests/walks500/AUTHORING.md`. Walks alternate between authors
  along the list (by distance from the centre), so both get similar places. Claude walks were written by
  Claude agents; NEAR AI walks by `server/ai/walk-authoring.mjs` on the game server (the NEAR AI key lives
  only there): it sends each walk of a shipped request file (`server/walks/authoring/*.json`) once and
  serves the replies at `GET /api/walk-authoring?batch=<id>`.
- **Validation (both authors alike):** the fact must be one sentence copied verbatim from the dossier, the
  quiz answer must be one of three options and stated in the fact (digits for numbers), the finale must
  ask about an earlier stop's fact. A stop whose fact fails is dropped, a failed quiz becomes no quiz, a walk
  with fewer than 2 stops is dropped. Each walk carries `author` (`claude` or `near-ai`), shown in the walk
  as "Walk written by ..." for the comparison.
- Stop questions here are written quizzes (`type` quiz) instead of the builder's rule games; the finale is
  the same notebook question.

## Castles and chateaux across Czechia (from 12 Dec 2026)

Owner ask (12 Dec 2026): keep going outward from Plzeň over the whole country, first every castle,
chateau and castle ruin, then one quest per municipality. Castle walks (ids `walk-cz-*`) start in the
village or town centre (its Wikipedia article is the first stop), pass one or two nearby places and end at
the castle; they are built in batches ordered by distance from Plzeň (`cz-castles-<n>` NEAR AI requests),
with the same brief, validation and author split as the Plzeň batch.

State 12 Dec 2026 ~03:00 UTC: all 1,707 castle walks are planned in 11 batches (`cz-castles-1..11`). The
Claude half (854 walks) is in the pack; with Plzeň that is 1,129 new walks / 4,354 stops (3,863 with a
photo). The NEAR AI half (853 walks) is written on the server after deploy and merged in a later release.

## Municipality walks (from 13 Dec 2026)

One walk per Czech municipality that has at least two other notable places within 2 km
(`scripts/quests/walks500/obcewalks.py`): the first stop is the municipality itself (its Wikipedia article),
then 2-3 nearby places; the walk is written to help the player get to know the place. 2,372 walks planned in
15 batches (`KIND=obec mkbatch.py`, NEAR AI requests `cz-obce-1..15`); the Claude half (1,159) is in the pack.
About 2,850 municipalities have fewer than two nearby places and get no walk yet. Pack state 13 Dec: 2,288 new
walks / 8,574 stops (7,528 with a photo). Live on both layers 13 Dec (World 32043126).

NEAR AI half merged 14 Dec: NEAR AI wrote 1,976 of its 2,006 requested castle and municipality walks on World;
after the same checks as the Claude half, the pack holds 4,189 new walks / 15,490 stops (13,525 with a photo):
Claude 2,153 walks, NEAR AI 2,036. NEAR AI replies drop more often: 257 non-verbatim facts and 623 finale
fallbacks against Claude's 9 and 16. Replies for walks that sit in two requests, or that Claude already wrote, are ignored.

## In the game

- `server/walks.mjs` `materializeWalks`: when a player loads a cell (street world: its own cell; city
  world: the cell they load from), at most **3 walks** that start in the cell become today's quests,
  rotating by day when more start there. Same play window as POI quests (08:00-20:00 local, all day
  on the Test Layer), Tier 1, GotchiGO and the Test Layer alike.
- A walk is an ordered route quest (`kind` route, template `themed-walk`). Its zone (source `walk`)
  marks only the start; each stop is confirmed within 25 m of it with a fresh, accurate GPS fix, like
  any route stop. The map draws only the **next stop**; the rest of the route stays hidden.
- Each stop takes one answer with its confirmation (`POST /api/quests/checkpoint` `answer`). A wrong
  or missing answer still lets the walk go on; the reply says whether it was right. Places on a walk
  are no longer offered as single story visits.
- The quest detail shows the length, the number of stops, the finale, the stop ahead with its photo
  (local story photo), the on-site clue and the question once the player is there, and a
  **notebook** of the stops reached: the English text, the original on tap, the source, and how
  each answer went. The reward dialog shows the notebook and "N of M answers right".
- Look (12 Dec 2026, `src/WalkBrief.tsx`, `src/walk.css`): a trail of dots for the route, the stop ahead as a
  photo card (name and "Stop N of M" over the photo, credit in a pill on it), a "Look for" callout, A/B/C answer
  tiles, the notebook as a timeline with each stop's photo and credit, and the walk's photos as postcards in the
  reward moment. `walkView` sends each notebook stop's photo; `/api/story-photo` asks Commons for the 500 px
  thumbnail first and falls back to the stored 330 px one.

## Rewards

Personal XP only, paid once after the finale: **30 XP a stop** and **20 XP for each right answer**
(a 4-stop walk: 120-200 XP). No QGOLD or NEAR prize. These are tuning proposals.

## Not yet

Wikipedia lead sentences for more finale facts (fetched from the server, the cloud is blocked),
the other 600+ generated walks, educational trails (naučné stezky) as walks, "on your left" notes
for places passed between stops, a blind leg, community-made walks.
