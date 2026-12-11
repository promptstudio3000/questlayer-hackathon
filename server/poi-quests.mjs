// POI quests in every H3 street cell (docs/WORLDS-PLAN.md C.3 points 1-6, task
// W6). A street world (`demo:<h3r7>:<day>:v2`, never a city world or the
// arena) gets up to six quests per local day from the checked POI file that
// the W3 worker builds on the VPS. Nothing here calls a model or a map API:
// the file is read locally, read-only, and only when the first player loads
// the cell that day (lazy materialisation, once per world).
//
// Determinism: the choice depends only on (layerId, cell, local date, policy)
// and on the POI ids used in the same cell during the three previous local
// days (72 h rotation). A player's position, wallet, login time or request
// order never changes it.
//
// Rewards: XP only, plus one cosmetic chest per cell and day that mints an
// Aura (the ordinary chest path; editions are uncapped). Street coins
// are unchanged. No GOLD, no NEAR: gold_u is always 0 here.
import { DatabaseSync } from "node:sqlite";
import { existsSync, realpathSync, statSync } from "node:fs";
import { cellToParent, isValidCell, getResolution } from "h3-js";
import { assert, distance, hash } from "./domain.mjs";
import { organicRing } from "./spatial/organic-shape.mjs";
import { atomic } from "./database.mjs";
import { localDateBounds, shiftDate } from "./spatial/calendar.mjs";
import { poiQuestActivity } from "./quest-templates.mjs";
import { flavourText } from "./ai/flavour.mjs";
import { LOCAL_STORY_TEMPLATE, localStoryText, withLocalStories } from "./local-stories.mjs";
import { isWalkStop } from "./walks.mjs";
import { DEFAULT_LAYER } from "./worlds/registry.mjs";
import { TEST_LAYER } from "./native/network.mjs";
import { CLUE_XP, MAX_CLUES_PER_CELL, buildLandmarkClue, clueReady } from "./landmark-clue.mjs";
import {
  ensureModuleVersion,
  registerModuleSchema,
} from "./schema-compatibility.mjs";

export const POI_QUEST_POLICY = "poi-quests-v1";
export const DEFAULT_POI_DB = "/var/lib/questlayer-poi/current.sqlite";
export const MAX_POI_QUESTS_PER_CELL = 6;
export const MAX_POI_HUNTS_PER_CELL = 2; // the plan allows up to 3 trails
export const MAX_POI_CHESTS_PER_CELL = 1;
export const MIN_POI_GAP_M = 250;
export const POI_ROTATION_DAYS = 3; // 72 h
export const HUNT_STOPS = 3;
export const MAX_STORIES_PER_CELL = 3;
export const POI_TARGET_RADIUS_M = 40;
export const POI_XP = Object.freeze({ visit: 40, hunt: 90, chest: 60, clue: CLUE_XP.correct });
const MAX_CELL_POIS = 2000;
const REOPEN_CHECK_MS = 60_000;

// Category hunts only for kinds a player can recognise on the street.
const HUNT_EXCLUDED = new Set(["other_named", "information_board", "bench_with_view"]);

const LABELS = {
  park: ["park", "parks"],
  garden: ["garden", "gardens"],
  plaza: ["square", "squares"],
  viewpoint: ["viewpoint", "viewpoints"],
  fountain: ["fountain", "fountains"],
  monument: ["monument", "monuments"],
  memorial: ["memorial", "memorials"],
  artwork: ["artwork", "artworks"],
  street_art: ["mural", "murals"],
  castle: ["castle", "castles"],
  ruins: ["ruin", "ruins"],
  historic_building: ["historic building", "historic buildings"],
  museum: ["museum", "museums"],
  library: ["library", "libraries"],
  market: ["market", "markets"],
  bridge: ["bridge", "bridges"],
  river_walk: ["riverside walk", "riverside walks"],
  lake_walk: ["lakeside walk", "lakeside walks"],
  trailhead: ["trailhead", "trailheads"],
  nature_reserve: ["nature reserve", "nature reserves"],
  observatory: ["observatory", "observatories"],
  landmark_tower: ["tower", "towers"],
  sculpture: ["sculpture", "sculptures"],
  picnic_site: ["picnic spot", "picnic spots"],
  information_board: ["information board", "information boards"],
  music_venue: ["music venue", "music venues"],
  sports_ground: ["sports ground", "sports grounds"],
  skate_park: ["skate park", "skate parks"],
  bench_with_view: ["bench with a view", "benches with a view"],
  other_named: ["place", "places"],
};
const label = (category, plural = false) =>
  (LABELS[category] || ["place", "places"])[plural ? 1 : 0];

export const POI_HUNT_SCHEMA = registerModuleSchema({
  name: "poi-quests",
  version: 1,
  sql: `CREATE TABLE IF NOT EXISTS poi_hunt_stops(quest_id TEXT NOT NULL REFERENCES quests(id),player_id TEXT NOT NULL REFERENCES players(id),stop INTEGER NOT NULL CHECK(stop>=0),fix_at INTEGER NOT NULL,created_at INTEGER NOT NULL,PRIMARY KEY(quest_id,player_id,stop))`,
});
const schemaReady = new WeakSet();
export function ensurePoiQuestSchema(db) {
  if (schemaReady.has(db)) return;
  ensureModuleVersion(db, POI_HUNT_SCHEMA);
  schemaReady.add(db);
}

// ---------------------------------------------------------------------------
// Read-only adapter over the W3 POI file (schema questlayer.poi/1).

function cleanName(value) {
  if (typeof value !== "string") return null;
  const text = value.replace(/[\u0000-\u001f\u007f<>]/g, "").replace(/\s+/g, " ").trim();
  return text ? text.slice(0, 80) : null;
}

function parseFacts(value) {
  if (!value) return null;
  try {
    const facts = JSON.parse(value);
    return facts && typeof facts === "object" && !Array.isArray(facts) ? facts : null;
  } catch {
    return null;
  }
}

/**
 * Rows are { id, category, name, notability, lat, lng, wikidata, facts } with
 * lat/lng = the path target; facts are the Wikidata ones (landmark clues).
 */
export function poiRowsFromFile(db, cell) {
  const rows = db
    .prepare(
      "SELECT id,category,name,notability,path_ref,wikidata,facts FROM poi WHERE h3r5=? AND h3r7=? AND safety='ok' AND path_ref IS NOT NULL ORDER BY id LIMIT ?",
    )
    .all(cellToParent(cell, 5), cell, MAX_CELL_POIS);
  const out = [];
  for (const r of rows) {
    let target;
    try {
      target = JSON.parse(r.path_ref);
    } catch {
      continue;
    }
    if (
      !Number.isFinite(target?.lat) ||
      !Number.isFinite(target?.lng) ||
      Math.abs(target.lat) > 85 ||
      Math.abs(target.lng) > 180
    )
      continue;
    out.push({
      id: String(r.id),
      category: String(r.category),
      name: cleanName(r.name),
      notability: Math.max(0, Number(r.notability) || 0),
      lat: target.lat,
      lng: target.lng,
      wikidata: /^Q\d+$/.test(r.wikidata || "") ? r.wikidata : null,
      facts: parseFacts(r.facts),
    });
  }
  return out;
}

/** Wrong-answer pool for landmark clues: places with Wikidata facts in the res-5 area. */
export function cluePoolFromFile(db, cell) {
  return db
    .prepare(
      "SELECT id,category,facts FROM poi WHERE h3r5=? AND safety='ok' AND facts IS NOT NULL ORDER BY id LIMIT 400",
    )
    .all(cellToParent(cell, 5))
    .map((r) => ({ id: String(r.id), category: String(r.category), facts: parseFacts(r.facts) }))
    .filter((r) => r.facts);
}

/**
 * A POI source backed by the SQLite file the W3 worker publishes. The file is
 * a symlink swapped atomically on each import; the adapter reopens it when the
 * target changes (checked at most once a minute). A missing or unreadable file
 * reports `available() === false` and never throws on the request path.
 */
const cellQueries = new WeakMap();
export function openPoiFileSource(path = process.env.POI_DB_PATH || DEFAULT_POI_DB, { clock = Date.now } = {}) {
  let db = null,
    opened = null,
    checkedAt = -Infinity,
    version = null;
  function refresh() {
    const now = clock();
    if (now - checkedAt < REOPEN_CHECK_MS && (db || checkedAt > -Infinity)) return db;
    checkedAt = now;
    let real = null;
    try {
      if (existsSync(path)) {
        real = realpathSync(path);
        real = `${real}:${statSync(real).mtimeMs}`;
      }
    } catch {
      real = null;
    }
    if (real === opened && db) return db;
    try {
      db?.close();
    } catch {}
    db = null;
    opened = null;
    version = null;
    if (!real) return null;
    try {
      const next = new DatabaseSync(path, { readOnly: true });
      const schema = next.prepare("SELECT value FROM meta WHERE key='schema'").get()?.value;
      if (schema !== "questlayer.poi/1") {
        next.close();
        return null;
      }
      version = next.prepare("SELECT value FROM meta WHERE key='version'").get()?.value || null;
      db = next;
      opened = real;
    } catch {
      db = null;
    }
    return db;
  }
  return {
    kind: "file",
    available: () => !!refresh(),
    version: () => (refresh() ? version : null),
    cellPois(cell) {
      const handle = refresh();
      if (!handle) return null;
      try {
        return poiRowsFromFile(handle, cell);
      } catch {
        return null;
      }
    },
    // True when the import mapped this res-7 cell (its street paths or a
    // place): demo city clips abroad are answered from the file, not live.
    hasCell(cell) {
      const handle = refresh();
      if (!handle) return false;
      try {
        let q = cellQueries.get(handle);
        if (!q) {
          q = {
            path: handle.prepare("SELECT 1 FROM path_cell WHERE h3r7=?"),
            poi: handle.prepare("SELECT 1 FROM poi WHERE h3r7=? LIMIT 1"),
          };
          cellQueries.set(handle, q);
        }
        return !!(q.path.get(cell) || q.poi.get(cell));
      } catch {
        return false;
      }
    },
    cluePool(cell) {
      const handle = refresh();
      if (!handle) return [];
      try {
        return cluePoolFromFile(handle, cell);
      } catch {
        return [];
      }
    },
    close() {
      try {
        db?.close();
      } catch {}
      db = null;
    },
  };
}

/** Test/operator source over an in-memory list of POI rows. */
export function staticPoiSource(rows, { version = "static" } = {}) {
  return {
    kind: "static",
    available: () => true,
    version: () => version,
    cellPois: (cell) => rows.filter((r) => r.h3r7 === cell).map((r) => ({ ...r })),
    cluePool: () => rows.filter((r) => r.facts).map((r) => ({ ...r })),
  };
}

let defaultSource = null;
export function defaultPoiSource() {
  if (process.env.POI_QUESTS === "off") return null;
  defaultSource ||= openPoiFileSource();
  return defaultSource;
}

// ---------------------------------------------------------------------------
// Pure, deterministic plan for one cell and day.

const unit = (seed, id) => parseInt(hash(`${seed}:${id}`).slice(0, 13), 16) / 2 ** 52;

/**
 * planCellPoiQuests({ layerId, cell, day, pois, recent, policy })
 * -> { seed, quests: [{ template, category, pois: [...] , chest }] }
 *
 * - seed = hash(layerId, cell, day, policy);
 * - every target at least MIN_POI_GAP_M from every other target of the day;
 * - POIs used in this cell in the previous 72 h only when nothing else fits;
 * - notable places (Wikidata sitelinks) get a slightly higher chance;
 * - at most MAX_POI_QUESTS_PER_CELL quests, of which at most
 *   MAX_POI_HUNTS_PER_CELL category hunts and one chest;
 * - up to MAX_CLUES_PER_CELL single visits to named places with Wikidata
 *   facts become landmark clues (most notable first, never the chest).
 */
export function planCellPoiQuests({
  layerId = DEFAULT_LAYER.id,
  cell,
  day,
  pois,
  recent = new Set(),
  policy = POI_QUEST_POLICY,
  avoid = [],
  pool = null,
  nowYear,
}) {
  assert(isValidCell(cell) && getResolution(cell) === 7, "A POI plan needs an H3 res-7 cell.");
  assert(/^\d{4}-\d{2}-\d{2}$/.test(day), "A POI plan needs a local date.");
  const seed = hash(`${layerId}:${cell}:${day}:${policy}`);
  const seen = new Set();
  const ranked = (pois || [])
    .filter((p) => p && typeof p.id === "string" && !seen.has(p.id) && seen.add(p.id))
    .map((p) => {
      // Weighted sampling key (Efraimidis-Spirakis): u^(1/w), w in [1, 1.5].
      const weight = 1 + Math.min(50, p.notability || 0) / 100;
      return { ...p, fresh: !recent.has(p.id), key: unit(seed, p.id) ** (1 / weight) };
    })
    // Story places (server/local-stories.mjs) come first among fresh places.
    .sort((a, b) => b.fresh - a.fresh || (b.story || 0) - (a.story || 0) || b.key - a.key || (a.id < b.id ? -1 : 1));
  // `avoid`: targets already on the map (an auto city's own zones) keep the gap too.
  const picked = avoid.filter((p) => Number.isFinite(p?.lat) && Number.isFinite(p?.lng));
  const used = new Set();
  const spaced = (p, extra = []) =>
    [...picked, ...extra].every((q) => distance(q, p) >= MIN_POI_GAP_M);
  const quests = [];

  // Hunts first, so they get room: categories in ranked order, freshest first.
  const categories = [];
  for (const p of ranked)
    if (!p.story && !HUNT_EXCLUDED.has(p.category) && !categories.includes(p.category)) categories.push(p.category);
  for (const category of categories) {
    if (quests.length >= MAX_POI_HUNTS_PER_CELL) break;
    // Keep room for at least two single visits.
    if (ranked.length - used.size < HUNT_STOPS + 2) break;
    const stops = [];
    for (const p of ranked) {
      if (p.story || p.category !== category || used.has(p.id) || !spaced(p, stops)) continue;
      stops.push(p);
      if (stops.length === HUNT_STOPS) break;
    }
    if (stops.length < HUNT_STOPS) continue;
    for (const s of stops) {
      picked.push(s);
      used.add(s.id);
    }
    quests.push({ template: "poi-category-hunt", category, pois: stops });
  }
  let stories = 0;
  for (const p of ranked) {
    if (quests.length >= MAX_POI_QUESTS_PER_CELL) break;
    if (used.has(p.id) || !spaced(p)) continue;
    // Stories leave room for other kinds of places (a cell full of wayside crosses reads poorly).
    if (p.story && stories >= MAX_STORIES_PER_CELL) continue;
    if (p.story) stories++;
    picked.push(p);
    used.add(p.id);
    quests.push({ template: p.story ? LOCAL_STORY_TEMPLATE : "poi-visit", category: p.category, pois: [p] });
  }
  // The chest goes to the most notable single visit (ties: plan order).
  let chest = -1;
  quests.forEach((q, i) => {
    if (q.template !== "poi-visit") return;
    if (chest < 0 || q.pois[0].notability > quests[chest].pois[0].notability) chest = i;
  });
  if (chest >= 0 && MAX_POI_CHESTS_PER_CELL > 0) quests[chest].chest = true;
  // Landmark clues: the answer is a Wikidata fact, the wrong options come
  // from other kinds of places nearby (or neighbouring centuries).
  const wrongPool = pool || pois || [];
  let clues = 0;
  quests
    .map((q, i) => ({ q, i }))
    .filter(({ q }) => q.template === "poi-visit" && !q.chest && clueReady(q.pois[0]))
    .sort((a, b) => b.q.pois[0].notability - a.q.pois[0].notability || a.i - b.i)
    .forEach(({ q }) => {
      if (clues >= MAX_CLUES_PER_CELL) return;
      const clue = buildLandmarkClue({ poi: q.pois[0], pool: wrongPool, seed, nowYear });
      if (!clue) return;
      q.template = "landmark-clue";
      q.clue = clue;
      clues++;
    });
  return {
    seed,
    quests: quests.map((q) => ({
      ...q,
      pois: q.pois.map(({ fresh, key, ...p }) => p),
    })),
  };
}

// ---------------------------------------------------------------------------
// Materialisation into a street world.

// POI zones are irregular blobs, not circles (11 Nov 2026). The blob
// stays at least ~0.73× the radius from the spot, wider than the 25 m visit check.
const blob = (p, seed, radius = POI_TARGET_RADIUS_M) => organicRing(p, radius, seed, 20);

// One place per street-world cell is a Tier 3 zone (11 Nov 2026): shown
// on the map but locked until the explorer reaches Tier 3 in the vault
// (server/staker-gates.mjs placeTier). It is a plain visit, never the chest,
// a hunt or a clue, and only when the cell has at least three quests so the
// free places stay. Tier 3 zones are bigger and pay double visit XP.
export const POI_TIER3_RADIUS_M = 70;
export const POI_TIER3_XP_FACTOR = 2;
export function tier3PoiIndex(quests) {
  if (quests.length < 3) return -1;
  for (let i = quests.length - 1; i >= 0; i--) {
    const q = quests[i];
    if (!q.chest && q.template === "poi-visit") return i;
  }
  return -1;
}

export function isStreetWorld(manifest) {
  return !!manifest && !manifest.cityId && !manifest.arena && typeof manifest.region === "string" && !manifest.region.startsWith("city-");
}
/**
 * Auto cities (W5, unreviewed map data): POI quests per H3 cell inside the
 * city, in the GPS world and in the Test Layer's city demo ("/?brno") alike.
 */
export function isAutoCityWorld(manifest) {
  return !!manifest && !!manifest.cityId && manifest.cityStatus === "auto";
}
/**
 * Reviewed cities (Plzeň), GPS world and city demo alike, keep their own
 * zones and add POI quests per H3 cell around them, so a walk anywhere in the
 * city finds something nearby. POI_QUESTS_REVIEWED_CITIES=off turns it off.
 */
export function isReviewedCityWorld(manifest) {
  return (
    process.env.POI_QUESTS_REVIEWED_CITIES !== "off" &&
    !!manifest &&
    !!manifest.cityId &&
    manifest.cityStatus !== "auto"
  );
}

/** World ids of the same cell on the previous POI_ROTATION_DAYS local days. */
function recentPoiIds(db, manifest, cell) {
  const ids = [];
  for (let d = 1; d <= POI_ROTATION_DAYS; d++)
    ids.push(`demo:${manifest.region}:${shiftDate(manifest.day, -d)}:v2`);
  const recent = new Set();
  for (const row of db
    .prepare(
      `SELECT metadata FROM quests WHERE world_id IN (${ids.map(() => "?").join(",")}) AND json_valid(metadata) AND json_extract(metadata,'$.poi') IS NOT NULL`,
    )
    .all(...ids))
  {
    const poi = JSON.parse(row.metadata).poi;
    // A city world holds many cells: rotation is per cell.
    if (poi?.cell && poi.cell !== cell) continue;
    for (const id of poi?.ids || []) recent.add(id);
  }
  return recent;
}

/**
 * Play hours of the default layer (08:00-20:00), clamped to the local day.
 * The Test Layer is a demo: its places stay open all day, like its zones, so
 * a visitor at any hour finds quests to play. World keeps its play hours.
 */
export function poiPlayWindow(day, timezone, allDay = TEST_LAYER) {
  const { startsAt, endsAt } = localDateBounds(day, timezone);
  if (allDay) return { opensAt: startsAt, closesAt: endsAt };
  const hours = DEFAULT_LAYER.pack?.rules?.hours || DEFAULT_LAYER.pack?.hours;
  const [open, close] = Array.isArray(hours) && hours.length === 2 ? hours : ["08:00", "20:00"];
  const at = (hhmm) => {
    const [h, m] = String(hhmm).split(":").map(Number);
    return Number.isFinite(h) && Number.isFinite(m) ? startsAt + (h * 60 + m) * 60000 : null;
  };
  // A DST day shifts wall-clock hours by an hour; this stays within the day.
  const opensAt = Math.max(startsAt, at(open) ?? startsAt),
    closesAt = Math.min(endsAt, at(close) ?? endsAt);
  return opensAt < closesAt ? { opensAt, closesAt } : { opensAt: startsAt, closesAt: endsAt };
}

const EMPTY_NOTICE =
  "Nothing here yet. This area has no checked public places for quests today. Street coins still follow mapped paths.";

/**
 * Attach today's POI quests to a street world, or to one H3 cell of an auto
 * city world (the cell the player loads from), once. Two parallel calls create
 * one set: the job key and the quest rows are written in one transaction.
 * Returns the (possibly updated) manifest. Never throws for a missing POI file.
 * Reviewed cities (Plzeň) get them per cell too, next to their own zones.
 */
export function materializePoiQuests(db, manifest, { source = defaultPoiSource(), now = Date.now(), layerId = DEFAULT_LAYER.id, cell = null } = {}) {
  const street = isStreetWorld(manifest),
    auto = !street && (isAutoCityWorld(manifest) || isReviewedCityWorld(manifest));
  if ((!street && !auto) || now >= manifest.endsAt) return manifest;
  const target = street ? manifest.region : cell;
  if (!target || !isValidCell(target) || getResolution(target) !== 7) return manifest;
  const key = street ? `poi-quests:${manifest.id}` : `poi-quests:${manifest.id}:${target}`;
  const done = (m) => (street ? !!m.poiQuests : !!m.poiQuests?.cells?.[target]);
  if (done(manifest)) return manifest;
  // Without the POI file a cell still gets its local stories (server/local-stories.mjs).
  const available = !!source && source.available();
  if (!available && !withLocalStories([], target).length) return manifest;
  if (db.prepare("SELECT 1 FROM daily_jobs WHERE job_key=?").get(key)) {
    const row = db.prepare("SELECT manifest FROM worlds WHERE id=?").get(manifest.id);
    return row ? JSON.parse(row.manifest) : manifest;
  }
  let filePois = available ? source.cellPois(target) : [];
  if (!Array.isArray(filePois)) {
    if (!withLocalStories([], target).length) return manifest;
    filePois = [];
  }
  // A place on a themed walk (server/walks.mjs) is played on the walk, not alone.
  const pois = withLocalStories(filePois, target).filter((p) => !isWalkStop(p.id));
  return atomic(db, () => {
    const row = db.prepare("SELECT manifest FROM worlds WHERE id=?").get(manifest.id);
    if (!row) return manifest;
    const current = JSON.parse(row.manifest);
    if (done(current) || db.prepare("SELECT 1 FROM daily_jobs WHERE job_key=?").get(key)) return current;
    const existing = (current.zones || []).filter((z) => z.source === "poi").length;
    const plan = planCellPoiQuests({
      layerId,
      cell: target,
      day: current.day,
      pois,
      recent: recentPoiIds(db, current, target),
      avoid: (current.zones || []).flatMap((z) => (z.targets?.length ? z.targets : [z])),
      pool: [...pois, ...((typeof source?.cluePool === "function" && source.cluePool(target)) || [])],
      nowYear: new Date(now).getUTCFullYear(),
    });
    const { opensAt, closesAt } = poiPlayWindow(current.day, current.timezone);
    const zones = [];
    const tag = street ? "" : `${target}-`;
    const tier3 = street ? tier3PoiIndex(plan.quests) : -1;
    plan.quests.forEach((q, i) => {
      const slot = 100 + existing + i,
        zoneId = `${current.id}:zone:poi-${tag}${i}`,
        questId = `${current.id}:quest:poi-${tag}${i}:0`,
        first = q.pois[0],
        targets = q.pois.map((p) => ({ lat: p.lat, lng: p.lng }));
      const hunt = q.template === "poi-category-hunt",
        clue = q.template === "landmark-clue",
        story = q.template === LOCAL_STORY_TEMPLATE;
      const name = hunt
        ? `${label(q.category, true)[0].toUpperCase()}${label(q.category, true).slice(1)} hunt`
        : first.name || `${label(q.category)[0].toUpperCase()}${label(q.category).slice(1)}`;
      const tier = i === tier3 ? 3 : 1;
      const geometry = hunt
        ? { type: "MultiPolygon", coordinates: targets.map((t, n) => [blob(t, `${zoneId}:${n}`)]) }
        : { type: "Polygon", coordinates: [blob(first, zoneId, tier === 3 ? POI_TIER3_RADIUS_M : POI_TARGET_RADIUS_M)] };
      zones.push({
        id: zoneId,
        slot,
        name,
        tier,
        lat: first.lat,
        lng: first.lng,
        radius: 0,
        geometry,
        targets,
        kind: "discovery",
        sector: null,
        source: "poi",
        sourceId: `poi:${q.pois.map((p) => p.id).join("+")}`,
        poi: { category: q.category, ids: q.pois.map((p) => p.id) },
        opensAt,
        closesAt,
        color: tier === 3 ? "#c29222" : "#258b73",
      });
      const kind = q.chest ? "chest" : hunt ? "route" : "visit";
      const title = hunt
        ? `Find ${HUNT_STOPS} ${label(q.category, true)}`
        : q.chest
          ? `Chest at ${name}`
          : clue
            ? `Clue at ${name}`
            : story
              ? localStoryText(first.id, "en")?.title || `Story at ${name}`
              : `Visit ${name}`;
      const objective = hunt
        ? `Visit ${HUNT_STOPS} ${label(q.category, true)} in this area today, in any order.`
        : q.chest
          ? `Reach the chest next to ${name} and open it. It holds a cosmetic Aura.`
          : clue
            ? `Reach the marked public spot next to ${name}, then answer one question about it. The answer comes from Wikidata.`
            : story
              ? `Reach ${name}, look for the clue on the spot and confirm your visit to hear its story.`
              : `Reach the marked public spot next to ${name} and confirm your visit.`;
      const activity = poiQuestActivity(
        q.chest ? "cosmetic-chest" : story ? "poi-visit" : q.template,
        targets,
        { objective, policy: POI_QUEST_POLICY },
      );
      if (hunt)
        activity.steps.forEach((s, n) => {
          s.label = q.pois[n].name ? `${q.pois[n].name}` : `${label(q.category)} ${n + 1}`;
        });
      if (clue)
        activity.rewardConstraint = `Personal XP once: ${CLUE_XP.correct} for the right answer, ${CLUE_XP.miss} for the visit. One answer. No QGOLD or NEAR prize.`;
      if (q.chest)
        activity.rewardConstraint =
          "Personal XP once and a cosmetic Aura. No QGOLD or NEAR prize.";
      db.prepare(
        "INSERT INTO quests(id,world_id,title,description,lat,lng,tier,gold_u,xp,kind,opens_at,closes_at,zone_id,metadata) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
      ).run(
        questId,
        current.id,
        title.slice(0, 120),
        objective.slice(0, 280),
        targets.at(-1).lat,
        targets.at(-1).lng,
        tier,
        0,
        q.chest ? POI_XP.chest : hunt ? POI_XP.hunt : clue ? POI_XP.clue : POI_XP.visit * (tier === 3 ? POI_TIER3_XP_FACTOR : 1),
        kind,
        opensAt,
        closesAt,
        zoneId,
        JSON.stringify({
          zoneId,
          checkpoints: hunt ? targets : [],
          ...(hunt ? { unordered: true } : {}),
          ...(clue ? { clue: q.clue } : {}),
          activity,
          poi: {
            policy: POI_QUEST_POLICY,
            template: q.template,
            category: q.category,
            ids: q.pois.map((p) => p.id),
            names: q.pois.map((p) => p.name || null),
            cell: target,
            seed: plan.seed,
          },
        }),
      );
    });
    current.zones = [...current.zones, ...zones];
    if (street)
      current.poiQuests = {
        policy: POI_QUEST_POLICY,
        layerId,
        source: source?.version?.() || null,
        status: zones.length ? "ready" : "empty",
        count: zones.length,
        ...(zones.length ? {} : { notice: EMPTY_NOTICE }),
      };
    else {
      // An auto city keeps one count per cell a player has opened today.
      const cells = { ...(current.poiQuests?.cells || {}), [target]: zones.length };
      const count = Object.values(cells).reduce((n, c) => n + c, 0);
      current.poiQuests = {
        policy: POI_QUEST_POLICY,
        layerId,
        source: source?.version?.() || null,
        status: count ? "ready" : "empty",
        count,
        cells,
        ...(count ? {} : { notice: EMPTY_NOTICE }),
      };
    }
    db.prepare("UPDATE worlds SET manifest=? WHERE id=?").run(JSON.stringify(current), current.id);
    db.prepare("INSERT INTO daily_jobs VALUES (?,?)").run(key, now);
    return current;
  });
}

// ---------------------------------------------------------------------------
// Category hunt progress: stops in any order.

export function huntVisited(db, questId, player) {
  if (!player) return new Set();
  ensurePoiQuestSchema(db);
  return new Set(
    db
      .prepare("SELECT stop FROM poi_hunt_stops WHERE quest_id=? AND player_id=?")
      .all(questId, player)
      .map((r) => r.stop),
  );
}

/** The unvisited stop nearest to the fix, or null. */
export function nearestOpenStop(checkpoints, visited, fix) {
  let best = null;
  checkpoints.forEach((p, i) => {
    if (visited.has(i)) return;
    const d = distance(fix, p);
    if (!best || d < best.distance) best = { index: i, distance: d, point: p };
  });
  return best;
}

export function recordHuntStop(db, questId, player, stop, fixAt, now) {
  ensurePoiQuestSchema(db);
  db.prepare(
    "INSERT OR IGNORE INTO poi_hunt_stops(quest_id,player_id,stop,fix_at,created_at) VALUES(?,?,?,?,?)",
  ).run(questId, player, stop, fixAt, now);
}


/**
 * Response-time title and description for a stored POI quest (W8 flavour):
 * the validated text from the nightly cache when one exists, else the stored
 * rule text. Read-only, synchronous, no model call. A chest keeps its own text
 * (the flavour templates describe a visit, not a chest). The activity's
 * objective and steps stay authoritative for what the quest requires.
 */
export function poiQuestText(db, quest, meta, { lang = "en", layerId = DEFAULT_LAYER.id } = {}) {
  const poi = meta?.poi;
  // A landmark clue keeps its rule text too: flavour built from the Wikidata
  // description could give the answer away.
  if (!poi || quest.kind === "chest" || poi.template === "landmark-clue" || !Array.isArray(poi.ids) || !poi.ids.length)
    return null;
  // A local story carries its own reviewed text and the source sentence.
  if (poi.template === LOCAL_STORY_TEMPLATE) return localStoryText(poi.ids[0], lang);
  try {
    const text = flavourText(db, {
      poi: { id: poi.ids[0], category: poi.category, name: poi.names?.[0] || null },
      template: poi.template,
      lang,
      layerId,
    });
    return text.source === "cache" ? { title: text.title, description: text.description } : null;
  } catch {
    return null;
  }
}
