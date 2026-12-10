# Local stories

Local stories are reviewed place quests from an external quest database (the "wave108" pipeline the
owner ran with ChatGPT/Codex in December 2026). Each story belongs to one public place: a title, a clue
the player can check on the spot, and one sentence taken word for word from a local source (municipal
web, information board, heritage register) with a link to it.

## Data

- Packs: `server/local-stories/<country>.json` (schema `questlayer.local-stories/1`), today `cz.json`
  (720 stories, Czech and English text) and `es.json` (125 stories, English text, Spanish or Catalan
  source sentence). Rows the import rejected sit in `<country>-review.json`.
- Import: `node scripts/quests/import-local-stories.mjs <pilot.sqlite> --country CZ|ES`. Only rows in
  stage `shortlisted` are taken. The reveal is always the source sentence (`fact`), never the model's
  rewrite: in a sample, about one model reveal in four or five added facts the source does not state.
  A title or clue with a number missing from the source evidence sends the row to the review list.
- A new delivery of the database = run the import again, review the diff, commit.

## In the game

- POI quests (`server/poi-quests.mjs`) add the story places of a cell to the cell's POI rows
  (`withLocalStories`), also places the POI file lacks. Among fresh places, story places are picked
  first. A story is always a single visit (template `local-story`, activity `poi-visit`): never a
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
