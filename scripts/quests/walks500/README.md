# Plzeň region walk batch (12 Dec 2026)

How the ~500-stop batch in `server/walks/walks.json` (ids `walk-p5-*`) was made; see docs/WALKS.md.
Python 3 scripts, run in a work directory (paths inside are the original work dir, adjust them):

1. `cand.rq` — Wikidata SPARQL: items within 50 km of Plzeň with a Czech Wikipedia article (save as cand.csv).
2. `select.py` — keeps visitable place types, drops places already in the game -> cands.json.
3. `fetchwiki.py` — article text from cs.wikipedia.org/wiki/ pages (the API rate-limits cloud hosts) -> wiki/.
4. `cluster.py` — groups nearby places into walks, picks the finale, orders the stops -> walks_all.json.
5. `mkdossiers.py` — picks ~500 stops (Plzeň first), alternates authors, writes dossiers.json.
6. `photos2.py` — Commons photo per stop (item image; author and licence from the file's wikitext).
7. Authors: Claude agents (inputs in/claude-N.json, checked with `check.py`) and NEAR AI on the server
   (`server/walks/authoring/<batch>.json`, replies from `GET /api/walk-authoring?batch=<batch>`).
   Both use `AUTHORING.md`.
8. `build.py` — validates every reply against its dossier, builds the walks; `merge.py` writes the pack;
   `compare.py` prints the per-author numbers.
