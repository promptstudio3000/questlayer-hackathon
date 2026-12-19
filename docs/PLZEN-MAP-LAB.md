# QuestLayer map lab · Czechia

## Edition 08 · Landmarks, wayfinding and relief

A player looking across a valley should be able to recognise its landmarks
without losing the next playable destination. In Settings → Map or Filter
choose City or QuestLayer. The map keeps its existing centre and bearing.
Original releases the extra renderer and any terrain it owns. The map look
is saved on-device. Terrain and label preferences last for the session.

| Before | After | Why and implementation |
|---|---|---|
| A generic roof on a major landmark | 24 site-specific stylised models plus the Plzeň municipal cathedral across 13 regional seats and 12 excursions | `src/map-lab/scenery.mjs` requires an actual OSM record. An explicit list of parcel IDs controls replacement. A missing join keeps the normal building. |
| No special handling for rock formations outside cities | Mapped cliff traces, rock symbols, walls and trail signposts even in empty building cells | `src/map-lab/landmark-kit.mjs` emits simplified mesh detail. Heights without tags are estimates. Towers and roof lanterns are interpretations. |
| A player has to infer the locality | Named peaks, settlements, viewpoints, trail signs and monuments | `src/map-lab/scenery.mjs` prioritises landmarks and avoids visible marker boxes. Up to three labels below 530 CSS px and six otherwise. Hidden in motion and optional. |
| One starting pitch | City view at 44° and Low angle at 58° | `src/map-lab/MapStyle.tsx` and `views.ts` request pitch only. Reduced motion uses a jump. |
| Flat base | Optional, locally served terrain with gentle hillshade | `landmark-kit.mjs` uses 1.10 vertical exaggeration and a 40 m sampling grid. `model.ts` keeps roof ridges level and extends foundations to terrain. The flat municipal pavement skin is disabled while draping. |

Mercator only. The optional module can first mount from zoom 11 in Czechia,
names are requested from 13, building meshes and rocks from 15.8, close
details and modelled signs from 16.45. No player progression or quest data
is derived from these assets. Movement retains the current mesh until a new
cell, level of detail, phase, focus or data revision requires replacement.
The modelled sign at a trail junction is a symbol. Its arms do not give
directions. Heights and local offsets are unsuitable for navigation.

### Inventory and rebuild

- The 17 December 2026 OSM extract produces 136,783 records in 5,117
  compressed 4 km groups. These include 26,420 trail signs, 16,742 cliff
  lines, 12,576 peaks and 1,251 castle or palace records. Counted entries
  can refer to parts of a single site. The data mask allows a narrow border
  overlap. Each settled camera requests at most four nearby groups. The
  12-group cache, request cancellation and index are independent of the
  national building packets. Serve .bin files as binary without additional
  HTTP content encoding. © OpenStreetMap contributors, ODbL 1.0,
  https://www.openstreetmap.org/copyright .
- NASA SRTM3 via https://amos.fav.zcu.cz/projects/pigeon/data/srtm3-cze/
  uses a 3 arc-second grid. Resampling and filling voids do not recreate
  cliff geometry. The 28 HGT archives include a collar around Czechia.
  1,399 Terrarium PNGs at z8–11 are served from the same origin. See
  `public/ql-sites-08/terrain/manifest.json` for hashes and bounds.
- The independent Plzeň model and national building sources are documented
  below. Each site has its OSM reference, visual reference URL and
  placement in `src/map-lab/landmark-kit.mjs`. The models are authored
  geometry. No visual assets or map tiles were taken from Minimapa.

Use the same regional PBF files and slugs as the national build. For each
source run `node scripts/scenic-extract.mjs "$pbf" "$cache/$slug"`. The
packer checks the source hashes against the national index. Run the
following from the repository root with Node 24 and system unzip.

```sh
node scripts/scenic-pack.mjs "$cache"
node scripts/scenic-terrain.mjs "$hgt_directory"
node --test tests/scenery.test.mjs tests/plzen-map-lab.test.mjs tests/plzen-region.test.mjs
VITE_QL_LAYER=test npm run build
npm run budget
```

### Verification scope

Automated tests cover all site joins, the full packet and terrain hashes,
MapLibre style validation, session controls, cleanup and label placement
at 360 × 740, 390 × 844, 780 × 360 and 1440 × 920 using a map fixture.
The standalone atlas uses the real geometry and terrain samples with
simplified colours, cutaway edges and shadows. Vegetation density in mapped
woods is illustrative. Only complete buildings in each study window are
included. The atlas is a rendering study, separate from gameplay.
Live verification of WebGL terrain, timers, in-game overlays, cache behaviour
and physical Safari/iOS and Chrome/Android devices remains outstanding.

## Edition 07 · National coverage

Use Settings → Map → Czechia · 3D or the in-map filter. Choose City or
QuestLayer. Original remains the initial choice. Pan or zoom in Mercator
at zoom 15.8 or closer. The high-detail pass starts at 16.45. There is no
change to quest eligibility, destinations, player position or game rules.
An unoccupied cell, unavailable asset or unsupported projection keeps the
basemap. Revisit the map at an occupied cell to retry a failed load.

| Region | Districts incl. capital | Local units | Regional building records |
|---|---:|---:|---:|
| Jihočeský | 7 | 624 | 422,509 |
| Jihomoravský | 7 | 673 | 541,129 |
| Karlovarský | 3 | 134 | 128,106 |
| Královéhradecký | 5 | 448 | 310,309 |
| Liberecký | 4 | 215 | 208,901 |
| Moravskoslezský | 6 | 300 | 457,529 |
| Olomoucký | 5 | 402 | 292,886 |
| Pardubický | 4 | 451 | 287,906 |
| Plzeňský | 7 | 501 | 314,620 |
| Praha | 1 | 1 | 173,482 |
| Středočeský | 12 | 1,144 | 820,092 |
| Ústecký | 7 | 354 | 346,081 |
| Vysočina | 5 | 704 | 323,063 |
| Zlínský | 4 | 307 | 292,509 |

The OSM portion contains 4,919,122 mapped outlines across 170,948
occupied 400 m grid cells. The separate municipal survey accounts for
another 63,144 objects in 625 priority cells. These units are model parts
and structures of many sizes, including garages. Fields without buildings
are intentionally absent from the model layer. The source may omit newer
construction. Of the regional records, 35,795 use an OSM height
and 2,346,543 use a floor count. The other 2,536,784 use dimensional
estimates. 254,230 have a roof shape tag. The roof builder uses
a small set of simplified shapes. Window placement and other trim are
illustrative. No national terrain or surveyed national roof data is implied.

### Rendering and verification

* Only the optional map chunk imports the packed occupancy mask. One
  bit indexes each position in its bounding rectangle. The original view
  needs neither a list of regional URLs nor the national place catalogue.
* A camera requires at most sixteen cells (every 400 m cell within 600 m of
  the map centre, `TILE_REACH_M`, 19 Dec 2026; it was four within 155 m),
  under 2 MB in the densest centre of Plzeň.
  Packets normally span six by six cells. Groups over 130 kB split into
  three by three cell packets. The current revision uses 13,820 regional packets totalling
  190,825,086 bytes. Store the complete
  public/ql-cz/cba8442d8c8603d9/ directory. The hash versions the packet set.
  Serve as binary without an HTTP gzip content encoding. File bytes contain
  a gzip stream and the client decodes it once.
* Positions in regional mesh jobs are relative to the focus before float32
  conversion. Combine the local translation with the map projection using
  double precision. A bearing change alone does not retessellate the model.
  Plzeň's painted pavement stays in its original local survey plane.
* Tests verify distinct OSM IDs, all packet hashes and occupancies, local
  anchor reachability, district counts, projection, face and facade indices,
  and the transfer budget. Verify live pan, low-end phone memory and
  interaction with API-backed quests before publication.

### Recreate this snapshot

© OpenStreetMap contributors · ODbL 1.0 · https://www.openstreetmap.org/copyright
The independently derived regional database is published with this package
under ODbL 1.0. City survey provenance is documented below. Sources, dates,
digests and coverage are in src/map-lab/region/manifest.json. Local units
include four military areas. Source for expected counts by administrative
unit is the CZSO Statistical Yearbook of the Czech Republic 2026, Table 2.3.
https://csu.gov.cz/kraje-spolecne/uzemni-jednotky

Use Node 24, locked dependencies and the existing city survey. Keep
original files outside the repository. From the Geofabrik Czechia page
https://download.geofabrik.de/europe/czech-republic/ obtain one extract
for each slug in scripts/czech-districts.mjs. Central Bohemia includes
Prague. The Ústí extract depends on the Liberec extract from the same
timestamp to restore shared border ways for Děčín and Litoměřice before
assigning features to districts. Join verifies the dependency checksum.
Use a single snapshot, each file named SLUG-latest.osm.pbf or
SLUG-YYMMDD.osm.pbf. A cache is scoped to one snapshot and generator.
The optional --roads argument to stage adds line work for the local study.

    node scripts/build-czech-map.mjs stage /path/to/extracts /tmp/cz-cache
    node scripts/build-czech-map.mjs join /tmp/cz-cache /tmp/cz-candidate

Stage is resumable. It checks hashes for completed extracts, then starts
one process per new file. Join validates the national inventory before
writing. --partial is for inspection only. When staging a candidate, copy
the versioned directory from its public/ql-cz/ into public/ql-cz/ and
its two JSON files into src/map-lab/region/. Run the tests and client build.
Retain existing assets while old clients can still request them.

    node --test tests/plzen-map-lab.test.mjs tests/plzen-region.test.mjs
    VITE_QL_LAYER=test npm run build
    npm run budget

Earlier entries are historical records. Their coverage, asset paths,
arguments and test URLs apply to their respective releases.

## Edition 06 · Western Bohemia

The 625 original municipal cells have been recomputed in the same Mercator
plane as the game. The choice of equirectangular northing in the earlier UI
caused increasing drift with latitude. The new projection uses the same
scale as the 3D layer at its origin, including at the most distant villages.
Beyond municipal coverage, 18,011 additional occupied 400 m cells
hold 442,726 regional outlines. They come from real mapped buildings.
They are scenery only and do not add destinations to the game.

| District | Municipalities with a preview | New outlines |
|---|---:|---:|
| Plzeň-sever | 98 | 61,577 |
| Plzeň-jih | 99 | 55,365 |
| Plzeň-město | 15 | 14,851 |
| Klatovy | 94 | 69,162 |
| Rokycany | 68 | 38,308 |
| Tachov | 51 | 35,500 |
| Domažlice | 76 | 39,857 |
| Karlovy Vary | 56 | 53,034 |
| Cheb | 40 | 42,020 |
| Sokolov | 38 | 33,052 |

Municipal geometry takes priority by cell. In the regional set, 250
objects use tagged height and 179,098 use storeys to estimate height.
The remaining 263,378 use deterministic estimates based on footprint
and building type. Roof geometry outside the survey is illustrative. Blank
forest and farmland stay on the ordinary basemap. Multipolygon courtyards
are preserved. The overlay models above-ground structures. A map record
does not imply that a given address exists or can be visited.

The regional database is separate from the municipal files.
© OpenStreetMap contributors. Available under ODbL 1.0.
https://www.openstreetmap.org/copyright
The public Geofabrik extracts cover Plzeňský and Karlovarský kraj
from 2026-12-17T21:20:51.000Z. See src/map-lab/region/manifest.json for source URL,
SHA-256, district coverage, packet contents, municipal anchors and
simplified outline data used only for the study locator.
Reference counts come from https://csu.gov.cz/plk/charakteristiky-okresu and https://csu.gov.cz/kvk/okresy.

Each regional file groups at most 6 × 6 cells. The game reads up to four
cells at a time, shares overlapping fetches and caches at most four packets.
A worker builds facades and roofs. Turning around a fixed camera centre
reuses geometry. At street zoom, test a switch between City, QuestLayer
and Original in Manětín, Cheb, Karlovy Vary, Přeštice and central Plzeň. Check district edges
where normal buildings should stay visible outside the model.

Rebuild the city survey first, then the regional database with Node 24 and
the existing locked dependencies. The optional fourth command argument
writes road centre lines for a separate offline study. The game uses its
existing vector basemap. Use fresh output directories to avoid obsolete
packets and replace generated files only after checking coverage.

    node scripts/build-plzen-region.mjs plzensky-latest.osm.pbf karlovarsky-latest.osm.pbf /tmp/plzen-region
    node --test tests/plzen-map-lab.test.mjs tests/plzen-region.test.mjs

The following log describes earlier builds. The counts, coordinates and
transfer sizes in those entries belong to their respective versions.

## Edition 05 · regional layer in the game client

Existing players start on Original. The Map section in Settings now offers
Original, City and QuestLayer. The December client also exposes the same
three choices in the on-map Filter. Selection is local to this browser.
It is independent of demo vs GPS, the 3D character and the virtual world.
The optional test link remains available in a test build or Vite development.

| Before and owner | After to test | Why |
|---|---|---|
| A demo link was required in `src/GameMap.tsx`. | Choose a style in Settings or the December map filter. Open Explore, zoom to street level, return to Original. | Use the real game view and the same camera and actor. |
| The study reduced resolution while dragging. | The study keeps the same render buffer. The client shares MapLibre's native WebGL context. Rotation with a fixed centre only updates camera matrices. | Eliminate the soft intermediate frame. |
| City batches were created synchronously on the map thread. | `geometry.worker.ts` builds meshes and lighting away from UI input and transfers typed arrays. An unavailable worker uses the direct builder. | Move generation out of interactive frames. |
| The survey was hard-coded to 25 cells. | `footprints.ts` looks up actual coverage, with sparse edge masks. The 625 files load as separate asset URLs. | Keep uncharted neighbours on the usual basemap. |

The full survey conversion covers 113 source sheets including the western
Stribro series. There are 63,144 building records, 48,652 tree coordinates
and 24,480 light positions in 625 building cells. Each cell covers 400 metres
on each side. The outer bounds span 14 × 14.4 km, with gaps. Records measure
parts, not verified addresses or accessible quests. The four-cell maximum
across the index is 705,205 compressed bytes, excluding scripts and basemap.
The original 25 files remain byte-for-byte identical. The additional street
furniture remains limited to the two original sites.

Regenerate the assets with Node 24, system unzip and existing dependencies.
Pass the directory containing the three named KML archives from the manifest.

```sh
node scripts/build-plzen-lab.mjs /path/to/archives /tmp/plzen-build
diff -qr /tmp/plzen-build src/map-lab/city
```

Outside coverage, below zoom 15.8, in the globe and in overview, use the
original map. Disable the layer with Original. Compare a cold entry, several
full turns, rapid toggling, a boundary crossing and returning from background
on physical Safari and Android before release. Test first-load and panorama
performance on actual hardware. The test build requires the existing matching
test API. There are no server, dependency or data-collection changes.

## Archive of earlier prototypes

The following sections describe earlier scope, implementation and rollout
estimates. Edition 05 above supersedes the demo link, counts and exclusions.

## What we are testing

Can a player recognise Republic Square, find themselves and pick the next
activity in five seconds? On 18 December 2026 the public entry redirected a
fresh visit to Test Layer. At the square the player, bot, photos, titles,
countdown and direction guide competed for the same space. The world menu
offered GotchiGO and MetaLayer separately. The production welcome screen did
not identify a revision. The December 14 client at `8e9f2375` contains the
matching map filter, area search, stories and walks. Treat that as source
evidence, not a confirmed server build ID.

| Before and owner | After to test | Why |
|---|---|---|
| `src/GameMap.tsx` uses OpenFreeMap Positron with a 16 m extrusion cap and a separate landmark source. | A switchable 3D pass across the 2 × 2 km centre, delivered in 400 m cells. | Recover roof shape and scale at the same camera. |
| `src/map-landmarks.ts` finds POIs inside merged multipolygons. | Assign each complete surveyed shell to one cell. Mask old polygons that overlap loaded data. | A cathedral must not turn a whole block into a monument. |
| `src/map-sky.ts` paints the current view phase. | Use the same phase for slate, plaster, windows and lamps. | Manual light changes stay separate from actor schedules. |
| `src/zone-altar-layer.ts` already shares GL with MapLibre. | One disposable custom layer, drawn under play overlays, no independent animation loop. | Keep zone objects, camera, inputs and tile attribution intact. |
| `src/GameMap.tsx` and `src/MapFilter.tsx` draw and filter activities. | Compare neutral architecture and a more selective game treatment. Keep the existing filter and clickable targets. | Avoid obscuring the goal or hiding data when testing the art. |

## Architecture decision

Keep the georeferenced map. Replacing it with the voxel renderer in
`src/layer/` would require rebuilding projection, touch gestures and hit tests.
A palette-only variant cannot test silhouettes. Extend the existing scene
with a lazy, disposable layer in Test Layer or local development. Load small local survey cells for the active view. Keep MapLibre as the
base and fallback. Never fetch the city archive at runtime.
Use original stepped details, deep purple outlines, small bright inlays and
warm windows. Keep the current player and existing assets intact. Nothing in
this experiment grants a visit, moves a player or calls a reward endpoint.

## Work sequence and handoffs

Estimates are cumulative person-days from kickoff, excluding data approvals,
field scheduling and individually authored monuments beyond the three named here.

| Stage | Owner and parallel work | Evidence needed to proceed |
|---|---|---|
| 0 · establish baseline | Integrator freezes the source, camera, footprint contract and switch. QA records the same scene before edits. | A reversible control with no writes to world state. |
| 1 · square, 2–4 days | Geometry and art work independently on the same local metres. UX compares original, buildings and game treatments. | A cathedral silhouette, roof and window variants, day and night, working rollback, a transfer measurement. |
| 2 · playable centre, 8–15 days | Data compiles a reviewed 2 × 2 km pack. Art adds town hall and Great Synagogue. UX resolves marker collisions and tests one existing walk. | No jump across tile boundaries. The same goal remains selectable through a narrow street. |
| 3 · repeatability, 25–50 days | Data and rendering add terrain, levels of detail, revisioned tiles and cache limits. | A second city and a hillside village pass the same checks with missing data. |
| 4 · coverage, 60–120+ days | Operations measures transfer, cache, storage and update costs before a regional rollout. | Repeatable imports and rollback by region. Manual exceptions have their own budget. |

### Agent scopes

1. **Integrator** owns the GameMap hook, flag, layer order, performance
   counters, release decision and rollback. Freeze the interface before forks.
2. **GIS** owns the offline importer and provenance manifest. Evaluate Plzeň
   sets [238](https://opendata.plzen.eu/public/opendata/detail/238),
   [163](https://opendata.plzen.eu/public/opendata/detail/163) and
   [130](https://opendata.plzen.eu/public/opendata/detail/130). Verify rights
   per export, CRS, altitude datum, tile seam and building alignment before
   distribution. Deliver stable IDs, bounds, local metres and missing-data cases.
3. **3D art** owns roof generation, silhouette and materials. Develop against
   fixtures while GIS checks the exports. Validate the survey mesh against
   field views, including the church clock and synagogue entrance.
4. **Gameplay UX** owns the player, selected objective and secondary label
   hierarchy. Keep UI offsets separate from geography. Check keyboard focus,
   touch, sheet, guide, filters and active target priority.
5. **QA** independently replays the baseline and both variants, then tests
   loss of network, missing tiles, context restoration, background/resume,
   rapid toggles, globe and exit. Report regressions to the integrator.

Parallel work starts after stage 0. Only the integrator edits the map entry
point. GIS and art exchange fixtures. QA compares one frozen build at a time.

## Field gates before widening the test

- 4 of 5 new testers point to self and objective within five seconds.
  Ask locals to identify the square without labels.
- At least 30 fps in 95% of moving seconds during a ten-minute walk on both
  iPhone 17 Pro Safari and a named mid-range Android Chrome. Record battery,
  thermal throttling, frame gaps and peak memory against the original.
- At most 2 MB **additional transferred bytes** for the first sample, with a
  cold cache and the same camera. Compare network traces, not just bundle size.
- Verify 360 × 640, 390 × 844, 844 × 390, 1280 × 720, 1440 × 900,
  reduced motion and enlarged text. Keep map attribution accessible.
- No change in selected IDs, filters, movement, GPS, NPC schedule, proximity,
  XP or rewards. A direction guide is not a verified walking route.
- If frame time fails, keep only the landmarks and fewer facade details.
  If orientation fails, iterate on labels and camera before importing more cities.

## Pilot handoff

The portable patch applies to the December client at `8e9f2375` and the
local demo at `71bbd70b`. In a clean checkout use `git apply --check`
before applying it. Compare the deployed release with the checkout before
making any changes on a server. There are no backend or database changes.

1. Use the existing test build (`VITE_QL_LAYER=test npm run build`) or
   local development. Open the Plzeň city demo with `?mapLab=plzen`.
   For URLs with another query parameter append `&mapLab=plzen`.
   Centre on Republic Square around 13.377612 E, 49.747447 N at zoom 17.
2. Start in C (game accents), try B (town) and A (original). Keep the
   camera and quest fixed. Repeat with the sky control. The selection is
   transient. Drop the parameter and reload to remove the lab entirely.
   GPS play, globe, overview, an inactive map or a normal release skip it.
3. Only B and C request 3D assets. At zoom 15.8 or higher the centre
   must be within 1,000 m of the origin on both axes. Test the westward
   transition from the cathedral to the Great Synagogue across x = -200 m.
   Switch to A or leave the demo while loading and check for late callbacks.
4. Run `node --test tests/{plzen-map-lab,map-landmarks,day-night,map-motion,map-explore}.test.mjs`
   in a shell with brace expansion. Recheck the build and `npm run budget`.
   The focused tests cover geometry and simulated lifecycle. Run the full
   suite on a host that allows a loopback listener. Measure touch, live
   tiles, depth ordering and the field gates above before inviting testers.

## Survey edition 02

The original block study has been superseded by municipal geometry. The
first milestone now has a working data import. The second has a 2 km
asset pack and UI experiments. A field-tested quest remains outstanding.

| Before and source | Implemented change | Why and limits |
|---|---|---|
| Procedural roof and shortened church in `src/map-lab/model.ts` | `scripts/build-plzen-lab.mjs` triangulates each KML multipatch face on its dominant plane and rounds to 0.1 m. | Preserve surveyed ridge lines. Per-building ground is flattened, below-grade vertices clamped. No terrain mesh. |
| Decorative avenues | `src/map-lab/city/` stores separate surveyed point sets. | No row of invented trees on the square. Foliage, luminaire shapes, clock, glass, doors and paving are illustrative. Light points can include fixtures mounted on buildings. |
| Clashing player and activity pins | `src/map-lab/labels.ts` reserves the player first and the objective next. CSS translation and dotted lines leave MapLibre coordinates and existing actions intact. | Up to 48 visible candidates. Crowded views can still have collisions. B and A clear offsets. |
| Duplicate volumes from two 3D sources | `src/map-lab/layer.ts` masks the base using polygon distance only after a draw. It restores only its own filter and aborts outdated requests. | The 5 m inset is a compromise for block edges. A polygon crossing a boundary needs visual QA. |

### Provenance and reproducibility

The three sources are City of Plzeň open-data exports. Catalogue pages,
archive SHA-256 digests, the six source map sheets, and per-cell SHA-256
digests and counts are listed in `src/map-lab/city/manifest.json`.

- [3D budovy Plzeň 2024](https://opendata.plzen.eu/public/opendata/detail/238)
  (GEOPREAL as credited in the [catalogue](https://opendata.plzen.eu/public/opendata/dataset/238)),
  `2024_3D_Plzen_KML.zip`.
- [Pasport stromů](https://opendata.plzen.eu/public/opendata/detail/163)
  (SVSMP), `stromy_KML.zip`.
- [Světelná místa](https://opendata.plzen.eu/public/opendata/detail/130),
  `svetelnamista_KML.zip`.

Use Node 24, the project dependencies and Info-ZIP unzip. Keep the three
original archives outside the app. Regenerate in a fresh directory with
`node scripts/build-plzen-lab.mjs /path/to/archives /path/to/scratch`.
Compare the manifest and run the focused suite. Archives can change on the
portal. Review changed extents and municipal attribution before publication.
The importer expects the 2024 KML schema and rejects unsupported holes.
It only reads the specified members and never unpacks third-party paths.

At this revision the 25 compressed assets contain 4,457 building records,
268,866 mesh triangles before decorative geometry, 3,769 tree records and
2,826 light positions. The compressed centre cell is 239,675 bytes. All
25 together occupy 2,102,348 bytes. These are file sizes, not a network
measurement. Up to sixteen cells load for the current camera (600 m reach).
Thirty-six decoded cells are retained after a successful refresh. Each batch builds one mesh.
The game does not need the standalone study or its local software renderer.

The cathedral, town hall and Great Synagogue use municipal object IDs ending
100681, 100682 and 101758. Mesh heights after quantization are 100.7 m,
36.8 m and 40.7 m. These are rendering values relative to the source datum,
not official measurements of the monuments. Windows are generated only on
eligible spans and reduced when zoomed out. Neither variant touches GPS,
bot behaviour, player data, balances, quest state, or server configuration.

## Edition 03 · close views of the roofscape

Edition 02 gave Arcade flat surfaces and plain rectangular panes. This pass
keeps the original, Town and reduced-detail mesh visually unchanged. It uses
a single locally generated 1024 × 1024 RGBA atlas for roof materials, lit and
unlit windows, dormers and portals in the same mesh. UVs follow the roof
orientation. The same geometry drives the offline study and the custom layer.

- The survey remains the source of the shell. Decorative details are artwork.
  Dormers, chimneys, window placement, glazing, finials and trim are illustrative.
  No changes to the survey files, activity data, location or rewards.
- The close view starts at zoom 16.45. Sort buildings by distance before the
  facade budget, add detailed windows and roof furniture within 180 m of a
  focus snapped to 100 m, plus the landmarks in the loaded cells. Keep the
  roof pattern on other visible buildings. No extra per-frame rebuild.
- For a fixed-camera comparison use Arcade and switch the preview detail
  checkbox off and back on. Check the three gables of City Hall, the cathedral
  nave and both towers of the synagogue in daylight and after dark. The
  optional live basemap requires WebGL and a network connection.
- Artifact 03 is a cumulative patch on a clean baseline. The independent
  preview and render tests do not establish device frame rates or GPU output.

## Edition 04 · streets at pedestrian scale

The player must still be able to locate the active target after streets and
furniture make the square busier. Inspect the same camera at noon and dusk,
with and without the player, and with the overlapping-target test enabled.

| Before and owner | After to test | Why |
|---|---|---|
| `src/map-lab/model.ts` had a flat plane and simplified lampposts. | `streets.ts` adds street fixtures at two pilot sites. Keep measured lamp coordinates, add stylised planters, and leave the middle open. | Give the user a sense of scale while retaining a readable route to the goal. |
| The neutral base carried no surface detail. | `pavement.ts` makes local paving, curb patterns, projected shadows and warm pools of light. | The pattern stays stationary while the camera turns, in both the offline and GL views. |
| The Arcade close view showed residential panes at street level. | Five stylised shopfronts beside City Hall have their own awnings and original enamel signs. | Distinguish the corners without new map markers, POIs or rewards. |
| `layer.ts` only disposed the city mesh. | Dispose of each ground plane, material and local texture on refresh or exit. | No per-frame shadow pass or separate asset downloads. |

Scope is Republic Square and the frontage of the Great Synagogue. The street
layout, crossings, decorative paving, cafe terraces and planted street trees
are visual experiments, not navigation data or a real business directory.
All other cells keep the existing treatment. Original, Town, GPS and reduced
detail are unchanged. In the interactive study, leave Domy 03 enabled and
switch Ulice 04 off for the previous view. Posun mapy or Shift and the arrow
keys move the study camera. The embedded live basemap has its own controls.
Check transition edges and frame times on physical devices before promotion.

## Tile data on the server

The regional packets (`ql-cz/`, about 212 MB) and the scenery packets
(`ql-sites-08/`, about 108 MB) are not in git. On the VPS they sit once in
`/opt/ps3000/apps/questlayer-shared/map-data/` (override with `MAP_DATA_DIR`),
outside every release, so a deploy never drops them. The server answers
`/ql-cz/…` and `/ql-sites-08/…` from that folder when it exists, otherwise from
`dist/`. For local work copy both folders into `public/` (they are gitignored);
the tests that read them are skipped when neither `public/` nor `MAP_DATA_DIR`
has them.
