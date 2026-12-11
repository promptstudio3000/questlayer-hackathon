# Themed walk generator (research scripts)

How the walks in `server/walks/walks.json` were found (docs/WALKS.md). These are the
December 2026 research scripts, kept for provenance: they use fixed working folders
(`/tmp/osm`, `/mnt/project-files/quests-wave108/...`) and are not part of the build.

1. `fetch_tiles.py`: OpenStreetMap places and educational trails per 0.5° tile from the
   Overpass mirror `overpass.openstreetmap.fr` (the main Overpass host is not reachable
   from the cloud containers).
2. `wikidata.py`: labels, descriptions, inception, height and elevation for the places
   with a `wikidata` tag (Wikidata SPARQL, one request a minute).
3. `walks2.py`: walks of 3-6 stops, 1-4.5 km, at least two story places, a strong finale
   (castle, lookout, chateau, great tree, ruins, peak), no place on two walks.
4. `select.py`: the pilot (Praha, Plzeň, Madrid): stops in walking order, no leg over
   1.3 km, source sentences cut to whole sentences.

Then texts are written by hand per walk (title, theme, teaser, the finale question with
its evidence words, English translations) and `scripts/quests/build-walk-pack.mjs`
builds the pack, checking every question against its source sentence.
