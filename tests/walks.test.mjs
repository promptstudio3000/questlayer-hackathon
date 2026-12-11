// Themed walks (docs/WALKS.md): an ordered route of real places on one
// theme, one small question per stop, the next stop only on the map.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { latLngToCell, cellToLatLng } from "h3-js";
import { openDatabase, createPlayer } from "../server/database.mjs";
import { ensureWorld, worldView } from "../server/world.mjs";
import { advanceRoute } from "../server/game.mjs";
import { planCellPoiQuests, staticPoiSource } from "../server/poi-quests.mjs";
import { setLocalStoryPacks, withLocalStories } from "../server/local-stories.mjs";
import { WALK_XP, setWalkPack } from "../server/walks.mjs";

const NOW = Date.parse("2026-11-02T11:00:00Z");
const cell = latLngToCell(50.08, 14.42, 7);
const [clat, clng] = cellToLatLng(cell);
const at = (dn, de) => ({ lat: clat + dn / 110540, lng: clng + de / (111320 * Math.cos((clat * Math.PI) / 180)) });
const S0 = at(0, 0),
  S1 = at(300, 0),
  S2 = at(300, 400);
const WALK = {
  id: "walk-test",
  city: "praha",
  cityName: "Praha",
  country: "CZ",
  lang: "cs",
  title: "Up to the Old Tower",
  theme: "heights",
  teaser: "A fountain, a plague column and the tower over the square.",
  lengthM: 800,
  stops: [
    {
      id: "osm:n9001",
      name: "Fountain",
      category: "fountain",
      ...S0,
      fact: { text: "Kašna byla postavena roku 1837.", lang: "cs", en: "The fountain was built in 1837.", source: { url: "https://example.org/k", publisher: "Town" } },
      about: null,
      game: { type: "year", prompt: "Which year?", options: ["1777", "1837", "1897"], answer: "1837" },
    },
    {
      id: "osm:n9002",
      name: "Plague column",
      category: "monument",
      ...S1,
      fact: null,
      about: { text: "morový sloup", lang: "cs", en: "plague column", source: null },
      game: { type: "compass", prompt: "Which way?", options: ["North", "East", "South", "West"], answer: "East" },
    },
    {
      id: "osm:n9003",
      name: "Old Tower",
      category: "lookout_tower",
      ...S2,
      fact: null,
      about: null,
      look: "Count the windows under the roof.",
      game: { type: "notebook", prompt: "When was the fountain built?", options: ["1837", "1901", "1650"], answer: "1837", from: 0 },
    },
  ],
};
const PACK = { schema: "questlayer.walks/1", release: "test", walks: [WALK] };
const mapData = {
  fetcher: async () =>
    new Response(JSON.stringify({ elements: [{ type: "way", id: 1, tags: { highway: "footway" }, geometry: [{ lat: clat, lon: clng }, { lat: clat + 0.002, lon: clng }] }] }), {
      headers: { "content-type": "application/json" },
    }),
};
const fix = (p, t) => ({ lat: p.lat, lng: p.lng, accuracy: 5, timestamp: t });

async function world(db) {
  return ensureWorld(db, { lat: clat, lng: clng }, false, NOW, { mapData, poiSource: staticPoiSource([]) });
}

test("a walk starting in the cell becomes an ordered route that shows only its next stop", async (t) => {
  setWalkPack(PACK);
  t.after(() => setWalkPack(null));
  const db = openDatabase(":memory:");
  try {
    const player = createPlayer(db, "Walker", NOW);
    const w = await world(db);
    const view = worldView(db, w.id, player, { now: NOW });
    const q = view.quests.find((x) => x.walk);
    assert.ok(q, "the walk is on the map");
    assert.equal(q.kind, "route");
    assert.equal(q.title, "Up to the Old Tower");
    assert.equal(q.xp, WALK_XP.stop * 3);
    assert.equal(q.gold_u, 0);
    assert.equal(q.checkpointCount, 3);
    assert.equal(q.stops.length, 1, "only the next stop is drawn");
    assert.deepEqual(q.nextPoint, { lat: S0.lat, lng: S0.lng });
    assert.equal(q.walk.stop.name, "Fountain");
    assert.deepEqual(q.walk.stop.game.options, ["1777", "1837", "1897"]);
    assert.equal(q.walk.stop.game.answer, undefined, "the answer stays on the server");
    assert.equal(q.walk.finale.name, "Old Tower");
    assert.deepEqual(q.walk.notebook, []);
    const zone = view.zones.find((z) => z.id === q.zone_id);
    assert.equal(zone.source, "walk");
    assert.equal(zone.walk.theme, "heights");
    // Another load the same day adds nothing.
    await world(db);
    assert.equal(worldView(db, w.id, player, { now: NOW }).quests.filter((x) => x.walk).length, 1);
  } finally {
    db.close();
  }
});

test("each stop takes one answer; right answers add XP at the finale and fill the notebook", async (t) => {
  setWalkPack(PACK);
  t.after(() => setWalkPack(null));
  const db = openDatabase(":memory:");
  try {
    const player = createPlayer(db, "Walker", NOW);
    const w = await world(db);
    const id = worldView(db, w.id, player, { now: NOW }).quests.find((x) => x.walk).id;
    let t1 = NOW + 600_000;
    const first = advanceRoute(db, player, id, fix(S0, t1), 0, t1, { answer: "1837" });
    assert.equal(first.awaiting, true);
    assert.deepEqual(first.walkAnswer, { correct: true, answer: "1837", choice: "1837" });
    const mid = worldView(db, w.id, player, { now: t1 }).quests.find((x) => x.id === id);
    assert.equal(mid.walk.stop.name, "Plague column");
    assert.deepEqual(mid.stops, [{ lat: S1.lat, lng: S1.lng }]);
    assert.equal(mid.walk.notebook.length, 1);
    assert.equal(mid.walk.notebook[0].fact.en, "The fountain was built in 1837.");
    assert.equal(mid.walk.notebook[0].question.correct, true);
    // A wrong answer still lets the walk go on.
    t1 += 600_000;
    const second = advanceRoute(db, player, id, fix(S1, t1), 1, t1, { answer: "West" });
    assert.equal(second.walkAnswer.correct, false);
    assert.equal(second.walkAnswer.answer, "East");
    t1 += 600_000;
    // Too far from the finale: no confirmation.
    assert.throws(() => advanceRoute(db, player, id, fix(S1, t1), 2, t1, { answer: "1837" }), /closer/);
    t1 += 600_000;
    const done = advanceRoute(db, player, id, fix(S2, t1), 2, t1, { answer: "1837" });
    assert.equal(done.xp, WALK_XP.stop * 3 + WALK_XP.answer * 2);
    assert.deepEqual(done.walk, { right: 2, asked: 3 });
    const end = worldView(db, w.id, player, { now: t1 }).quests.find((x) => x.id === id);
    assert.equal(end.completed, 1);
    assert.equal(end.walk.stop, null);
    assert.equal(end.walk.notebook.length, 3);
    assert.equal(end.walk.right, 2);
  } finally {
    db.close();
  }
});

test("a walk's places are not offered again as single story visits", (t) => {
  setWalkPack(PACK);
  setLocalStoryPacks([{ country: "CZ", lang: "cs", stories: [{ id: "osm:n9001", name: "Fountain", category: "fountain", ...S0, title: { en: "x" }, clue: { en: "y" }, reveal: { cs: "z" }, source: { url: "https://example.org" } }] }]);
  t.after(() => {
    setWalkPack(null);
    setLocalStoryPacks(null);
  });
  const db = openDatabase(":memory:");
  return world(db)
    .then((w) => {
      const quests = worldView(db, w.id, null, { now: NOW }).quests;
      assert.ok(!quests.some((q) => q.story), "the story place is played on the walk");
      assert.ok(quests.some((q) => q.walk));
      // The plan itself still ranks story places first when no walk claims them.
      setWalkPack({ schema: "questlayer.walks/1", walks: [] });
      const plan = planCellPoiQuests({ cell, day: "2026-11-02", pois: withLocalStories([], cell) });
      assert.equal(plan.quests[0].pois[0].id, "osm:n9001");
    })
    .finally(() => db.close());
});

test("the shipped pack: every stop teaches or asks something, facts carry an English text", () => {
  const pack = JSON.parse(readFileSync(new URL("../server/walks/walks.json", import.meta.url), "utf8"));
  assert.equal(pack.schema, "questlayer.walks/1");
  assert.ok(pack.walks.length >= 50);
  const ids = new Set();
  for (const w of pack.walks) {
    assert.ok(!ids.has(w.id), w.id + " is unique");
    ids.add(w.id);
    assert.ok(w.title && w.teaser && w.theme, w.id + " has its texts");
    assert.ok(w.stops.length >= 3 && w.stops.length <= 6, w.id + " has 3-6 stops");
    assert.equal(w.stops.at(-1).game?.type, "notebook", w.id + " ends with the notebook question");
    for (const s of w.stops) {
      assert.ok(s.fact || s.about || s.look || s.game, `${w.id}/${s.id} has something to learn or play`);
      if (s.fact) assert.ok(s.fact.text && s.fact.en, `${w.id}/${s.id}: fact with English text`);
      if (s.game) assert.ok(s.game.options.includes(s.game.answer), `${w.id}/${s.id}: the answer is an option`);
    }
  }
});
