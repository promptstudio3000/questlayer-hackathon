# Local stories

Local stories are reviewed place quests from an external quest database (the "wave108" pipeline the
owner ran with ChatGPT/Codex in December 2026). Each story belongs to one public place: a title, a clue
the player can check on the spot, and one sentence taken word for word from a local source (municipal
web, information board, heritage register) with a link to it.

## Data

- Packs: `server/local-stories/<country>.json` (schema `questlayer.local-stories/1`), today `cz.json`
  (3,476 stories, Czech and English text) and `es.json` (831 stories, English text, Spanish or Catalan
  source sentence). Rows the import rejected sit in `<country>-review.json`.
- Two kinds: `editorial` (720 CZ + 125 ES, a reviewed draft with its own title and on-site clue) and
  `fact` (2,756 CZ + 706 ES, the place name, with the municipality when the name is generic such as
  "Boží muka · Kralovice", a plain visit clue and one source sentence; no model text). A fact sentence
  is whole sentences only, at least seven words, never opening hours or English pipeline notes.
- `tale` (null or `{ en, cs? }`): a short legend written later per place by a separate story pass, no
  new facts. The import keeps existing tales and merges new ones with `--tales <file>` (a map
  `sourceId -> { en, cs }`). The game shows it as "Legend" above the source sentence.
- Import: `node scripts/quests/import-local-stories.mjs <pilot.sqlite> --country CZ|ES --roster
  <coverage roster json>` (the roster gives municipality names). The reveal is always the source sentence (`fact`), never the model's
  rewrite: in a sample, about one model reveal in four or five added facts the source does not state.
  A title or clue with a number missing from the source evidence sends the row to the review list.
- A new delivery of the database = run the import again, review the diff, commit.

## In the game

- POI quests (`server/poi-quests.mjs`) add the story places of a cell to the cell's POI rows
  (`withLocalStories`), also places the POI file lacks. Among fresh places, story places are picked
  first, editorial ones before fact ones, at most three stories per cell a day so other places keep
  room. A story is always a single visit (template `local-story`, activity `poi-visit`): never a
  category hunt stop, the chest, a landmark clue or the Tier 3 place.
- This works wherever POI quests appear: GotchiGO street cells and cities, and the Test Layer demo
  (Plzeň, and other cities through `/?praha` and the like), because both use the same cell quests.
- The quest shows the story title and clue in the player's language (Czech or English; English is the
  fallback). After a confirmed visit the quest detail shows the source sentence with its source link;
  when the sentence is in another language than the player's, it says so.
- Rewards are those of a POI visit: XP only, no QGOLD or NEAR.
- Where a prepared global activity day covers a spot (`GLOBAL_ACTIVITY_DAYS_DIR`), that day's
  catalog is served instead of street worlds, so stories appear only where street-world POI quests do.
- The globe counts each story as a quest in its clusters (`server/globe-content.mjs`).
- `LOCAL_STORIES=off` turns them off (the test suite runs with it off; tests set packs explicitly).

## Photos and emblems (11 Dec 2026)

Generated quest pins used to look all alike (only the player-made community quests had photos). Now:

- A story place can have a Wikimedia Commons photo: `scripts/quests/commons-photos.mjs <packs> --out <file>`
  asks Commons for files geotagged within 80 m whose title names the place (every distinctive word of a
  short name, two of a longer one; a landmark category may take the nearest file within 15 m), then their
  thumbnail, author and licence. One request at a time, resumable (Commons rate-limits shared hosts).
  The result, reduced to `{ id: { thumb, page, author, license, licenseUrl } }`, is
  `server/local-stories/photos.json` (`scripts/quests/build-photos.mjs <raw> ` writes it, turning reuse requests
  in the Commons author field into "Wikimedia Commons contributor"; the linked file page keeps the full credit).
- Most photos come from Wikidata instead (`scripts/quests/wikidata-photos.mjs <packs> --csv <export> --out <file>`):
  items with an image (P18) within 150 m whose label names the place, from a query service CSV export of all
  Czech items with an image and of the Spanish areas with stories (two queries, no per-place requests), then
  one Commons request per 50 files for thumbnail, author and licence. 11 Dec 2026: 2,610 of 4,307 places.
- Only `upload.wikimedia.org` / `thumb.wikimedia.org` thumbnails are used, and only through our server:
  `GET /api/story-photo?id=` fetches once and keeps the last 400 in memory, so the player's device never
  talks to Wikimedia. The quest's `story.photo` carries the credit, shown under the photo in the quest
  detail (before the visit) and in the story after it: "Photo: author · licence, Wikimedia Commons".
- The map pin shows the photo; every POI pin (story or not) also gets an emblem of the place's kind
  (`src/place-emblem.ts`: castle 🏰, fountain ⛲, memorial 🕯️, ...).
