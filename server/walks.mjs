// Themed walks (docs/WALKS.md): a walking route of 3-6 real places on one
// theme that ends at a strong finale (a castle, a lookout, a great tree).
// The pack server/walks/walks.json is built by
// scripts/quests/build-walk-pack.mjs from OpenStreetMap, Wikidata and the
// local stories; every fact is the source's own sentence, shown with an
// English translation. A walk is an ordered route quest: the map shows only
// the next stop, each stop asks one small question (a year, a height, the
// compass), and the finale asks a question the notebook answers. Rewards are
// personal XP only: per stop, plus a bonus per right answer, paid at the end.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { getResolution, isValidCell, latLngToCell } from "h3-js";
import { hash } from "./domain.mjs";
import { atomic } from "./database.mjs";
import { organicRing } from "./spatial/organic-shape.mjs";
import { poiQuestActivity } from "./quest-templates.mjs";
import { ensureModuleVersion, registerModuleSchema } from "./schema-compatibility.mjs";
import {
  POI_QUEST_POLICY,
  POI_TARGET_RADIUS_M,
  isAutoCityWorld,
  isReviewedCityWorld,
  isStreetWorld,
  poiPlayWindow,
} from "./poi-quests.mjs";
import { localStory } from "./local-stories.mjs";

export const WALK_TEMPLATE = "themed-walk";
export const WALK_XP = Object.freeze({ stop: 30, answer: 20 });
export const MAX_WALKS_PER_CELL = 3;
const FILE = process.env.WALKS_FILE || join(dirname(fileURLToPath(import.meta.url)), "walks", "walks.json");

let loaded = null;
function index(pack) {
  const out = { byId: new Map(), byCell: new Map(), stopIds: new Set(), photos: new Map(), release: null, count: 0 };
  if (pack?.schema !== "questlayer.walks/1" || !Array.isArray(pack.walks)) return out;
  out.release = pack.release || null;
  for (const w of pack.walks) {
    if (!w?.id || !Array.isArray(w.stops) || w.stops.length < 2) continue;
    if (!w.stops.every((s) => Number.isFinite(s?.lat) && Number.isFinite(s?.lng))) continue;
    out.byId.set(w.id, w);
    const cell = latLngToCell(w.stops[0].lat, w.stops[0].lng, 7);
    if (!out.byCell.has(cell)) out.byCell.set(cell, []);
    out.byCell.get(cell).push(w);
    for (const s of w.stops) {
      out.stopIds.add(s.id);
      if (s.photo?.thumb) out.photos.set(s.id, s.photo);
    }
    out.count++;
  }
  return out;
}
/** The pack, loaded once. WALKS=off turns walks off. */
function pack() {
  if (loaded) return loaded;
  if (process.env.WALKS === "off") return (loaded = index(null));
  try {
    loaded = index(JSON.parse(readFileSync(FILE, "utf8")));
  } catch (error) {
    if (error?.code !== "ENOENT") console.warn("walks: pack skipped", error?.message || error);
    loaded = index(null);
  }
  return loaded;
}
/** Test hook: use this pack instead of the file (null = reload the file). */
export function setWalkPack(value) {
  loaded = value ? index(value) : null;
}
export const walkById = (id) => pack().byId.get(id) || null;
export const walksStartingIn = (cell) => (pack().byCell.get(cell) || []).slice();
/** Places that belong to a walk: they are not offered again as single story visits. */
export const isWalkStop = (id) => pack().stopIds.has(id);
export const walkRelease = () => ({ release: pack().release, count: pack().count });
/** A walk stop's own Commons photo (stops that are not local stories carry it in the pack). */
export const walkStopPhoto = (id) => pack().photos.get(id) || null;

export const WALK_SCHEMA = registerModuleSchema({
  name: "walks",
  version: 1,
  sql: `CREATE TABLE IF NOT EXISTS walk_answers(quest_id TEXT NOT NULL REFERENCES quests(id),player_id TEXT NOT NULL REFERENCES players(id),stop INTEGER NOT NULL CHECK(stop>=0),choice TEXT,correct INTEGER NOT NULL CHECK(correct IN (0,1)),created_at INTEGER NOT NULL,PRIMARY KEY(quest_id,player_id,stop))`,
});
const schemaReady = new WeakSet();
export function ensureWalkSchema(db) {
  if (schemaReady.has(db)) return;
  ensureModuleVersion(db, WALK_SCHEMA);
  schemaReady.add(db);
}

/**
 * Today's walks that start in this cell (street world: its own cell; city
 * world: the cell the player loads from), created once per cell and day.
 * Returns the (possibly updated) manifest. Never throws for a missing pack.
 */
export function materializeWalks(db, manifest, { now = Date.now(), cell = null } = {}) {
  const street = isStreetWorld(manifest),
    city = !street && (isAutoCityWorld(manifest) || isReviewedCityWorld(manifest));
  if ((!street && !city) || now >= manifest.endsAt) return manifest;
  const target = street ? manifest.region : cell;
  if (!target || !isValidCell(target) || getResolution(target) !== 7) return manifest;
  if (manifest.walks?.cells?.[target] !== undefined) return manifest;
  const candidates = walksStartingIn(target);
  if (!candidates.length) return manifest;
  const key = `walks:${manifest.id}:${target}`;
  return atomic(db, () => {
    const row = db.prepare("SELECT manifest FROM worlds WHERE id=?").get(manifest.id);
    if (!row) return manifest;
    const current = JSON.parse(row.manifest);
    if (current.walks?.cells?.[target] !== undefined || db.prepare("SELECT 1 FROM daily_jobs WHERE job_key=?").get(key)) return current;
    // A few walks a day per cell, rotating by day when a cell has more.
    const chosen = candidates
      .map((w) => ({ w, k: hash(`${current.day}:${w.id}`) }))
      .sort((a, b) => (a.k < b.k ? -1 : a.k > b.k ? 1 : 0))
      .slice(0, MAX_WALKS_PER_CELL)
      .map((x) => x.w);
    const { opensAt, closesAt } = poiPlayWindow(current.day, current.timezone);
    const before = (current.zones || []).filter((z) => z.source === "walk").length;
    const zones = chosen.map((w, i) => {
      const zoneId = `${current.id}:zone:walk-${target}-${i}`,
        questId = `${current.id}:quest:walk-${target}-${i}:0`,
        start = w.stops[0],
        finale = w.stops.at(-1),
        targets = w.stops.map((s) => ({ lat: s.lat, lng: s.lng }));
      const objective = `A ${(w.lengthM / 1000).toFixed(1)} km walk with ${w.stops.length} stops to ${finale.name}. Start at ${start.name}; each stop asks one question and tells you something true about the place.`;
      const activity = poiQuestActivity(WALK_TEMPLATE, targets, { objective, policy: POI_QUEST_POLICY });
      activity.steps.forEach((s) => {
        s.label = `Stop ${s.index + 1}`;
      });
      activity.rewardConstraint = `Personal XP once after the finale: ${WALK_XP.stop} XP a stop and ${WALK_XP.answer} XP for each right answer. No QGOLD or NEAR prize.`;
      db.prepare(
        "INSERT INTO quests(id,world_id,title,description,lat,lng,tier,gold_u,xp,kind,opens_at,closes_at,zone_id,metadata) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
      ).run(
        questId,
        current.id,
        String(w.title).slice(0, 120),
        String(w.teaser).slice(0, 280),
        finale.lat,
        finale.lng,
        1,
        0,
        WALK_XP.stop * w.stops.length,
        "route",
        opensAt,
        closesAt,
        zoneId,
        // The walk is kept with the quest, so a new pack never changes a walk in progress.
        JSON.stringify({ zoneId, checkpoints: targets, activity, walk: w }),
      );
      return {
        id: zoneId,
        slot: 5000 + before + i,
        name: String(w.title).slice(0, 120),
        tier: 1,
        lat: start.lat,
        lng: start.lng,
        radius: 0,
        geometry: { type: "Polygon", coordinates: [organicRing(start, POI_TARGET_RADIUS_M, zoneId, 20)] },
        targets: [{ lat: start.lat, lng: start.lng }],
        kind: "discovery",
        sector: null,
        source: "walk",
        sourceId: `walk:${w.id}`,
        walk: { id: w.id, theme: w.theme, finale: finale.category },
        opensAt,
        closesAt,
        color: "#258b73",
      };
    });
    current.zones = [...(current.zones || []), ...zones];
    current.walks = { cells: { ...(current.walks?.cells || {}), [target]: zones.length } };
    db.prepare("UPDATE worlds SET manifest=? WHERE id=?").run(JSON.stringify(current), current.id);
    db.prepare("INSERT INTO daily_jobs VALUES (?,?)").run(key, now);
    return current;
  });
}

/**
 * Records the answer given at a stop (before the progress moves on). A wrong
 * or missing answer still lets the walk go on; only right answers add XP.
 * Returns { correct, answer } or null for a stop without a question.
 */
export function recordWalkAnswer(db, { questId, player, walk, stop, choice, now }) {
  const game = walk?.stops?.[stop]?.game;
  if (!game) return null;
  ensureWalkSchema(db);
  const picked = typeof choice === "string" && game.options.includes(choice) ? choice : null;
  const correct = picked !== null && picked === game.answer;
  db.prepare(
    "INSERT OR IGNORE INTO walk_answers(quest_id,player_id,stop,choice,correct,created_at) VALUES (?,?,?,?,?,?)",
  ).run(questId, player, stop, picked, correct ? 1 : 0, now);
  return { correct, answer: game.answer, choice: picked };
}

function answers(db, questId, player) {
  if (!player) return new Map();
  ensureWalkSchema(db);
  return new Map(
    db
      .prepare("SELECT stop,choice,correct FROM walk_answers WHERE quest_id=? AND player_id=?")
      .all(questId, player)
      .map((r) => [r.stop, { choice: r.choice, correct: !!r.correct }]),
  );
}

/** The XP a finished walk pays: per stop, plus the right answers. */
export function walkXp(db, quest, walk, player) {
  const right = [...answers(db, quest.id, player).values()].filter((a) => a.correct).length;
  return { xp: quest.xp + right * WALK_XP.answer, right, asked: walk.stops.filter((s) => s.game).length };
}

// A local story's Commons photo of the place (server/local-stories.mjs), with its credit.
function photoOf(id) {
  const p = localStory(id)?.photo || walkStopPhoto(id);
  return p ? { url: `/api/story-photo?id=${encodeURIComponent(id)}`, author: p.author, license: p.license, licenseUrl: p.licenseUrl, page: p.page } : null;
}

/**
 * What the player sees of a walk: the theme, the stop ahead with its
 * question (never the answer), and a notebook of the stops already reached
 * with their facts and how the answers went. Places further on stay hidden.
 */
export function walkView(db, q, walk, player) {
  const done = q.completed ? walk.stops.length : Math.min(q.checkpoint || 0, walk.stops.length);
  const given = answers(db, q.id, player);
  const finale = walk.stops.at(-1);
  const next = done < walk.stops.length ? walk.stops[done] : null;
  return {
    id: walk.id,
    theme: walk.theme,
    city: walk.cityName || null,
    lengthM: walk.lengthM,
    stopCount: walk.stops.length,
    finale: { name: finale.name, category: finale.category },
    right: [...given.values()].filter((a) => a.correct).length,
    asked: walk.stops.filter((s) => s.game).length,
    answerXp: WALK_XP.answer,
    author: walk.author || null,
    stop: next
      ? {
          index: done,
          name: next.name,
          category: next.category,
          finale: done === walk.stops.length - 1,
          look: next.look || null,
          photo: photoOf(next.id),
          game: next.game ? { type: next.game.type, prompt: next.game.prompt, options: next.game.options.slice() } : null,
        }
      : null,
    notebook: walk.stops.slice(0, done).map((s, index) => {
      const a = given.get(index);
      return {
        index,
        name: s.name,
        category: s.category,
        photo: photoOf(s.id),
        fact: s.fact || null,
        about: s.about || null,
        ...(s.game ? { question: { prompt: s.game.prompt, answer: s.game.answer, choice: a?.choice ?? null, correct: !!a?.correct } } : {}),
      };
    }),
  };
}
