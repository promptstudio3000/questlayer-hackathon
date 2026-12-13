// Local stories (docs/LOCAL-STORIES.md): reviewed place quests from the
// external quest database, shown as POI visits with the source sentence.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { latLngToCell, cellToLatLng } from "h3-js";
import { openDatabase, createPlayer } from "../server/database.mjs";
import { ensureWorld, worldView } from "../server/world.mjs";
import { claimQuest } from "../server/game.mjs";
import { planCellPoiQuests, staticPoiSource, POI_XP } from "../server/poi-quests.mjs";
import { LOCAL_STORY_TEMPLATE, localStoryPhoto, localStoryText, setLocalStoryPacks, withLocalStories } from "../server/local-stories.mjs";

const NOW = Date.parse("2026-11-02T11:00:00Z");
const cell = latLngToCell(50.08, 14.42, 7);
const [clat, clng] = cellToLatLng(cell);

function grid() {
  const out = [];
  let n = 0;
  for (let i = -6; i <= 6; i++)
    for (let j = -6; j <= 6; j++) {
      const lat = clat + (i * 150) / 110540,
        lng = clng + (j * 150) / (111320 * Math.cos((clat * Math.PI) / 180));
      if (latLngToCell(lat, lng, 7) !== cell) continue;
      out.push({ id: `osm:n${1000 + n}`, category: ["park", "fountain", "monument"][n % 3], name: `Place ${n}`, notability: 0, lat, lng, h3r7: cell });
      n++;
    }
  return out;
}
const POIS = grid();
const STORY = {
  id: POIS[7].id,
  name: "Old farmstead",
  category: "information_board",
  lat: POIS[7].lat,
  lng: POIS[7].lng,
  title: { cs: "Zjisti, kam šly lísky", en: "Trace where the plums went" },
  clue: { cs: "Najdi chalupu na panelu sedm.", en: "Find the farmhouse on panel seven." },
  reveal: { cs: "Ovoce se na zimu konzervovalo sušením." },
  source: { url: "https://example.org/panel7", publisher: "Municipality" },
};
// A story place the POI file does not hold.
const EXTRA = { ...STORY, id: "cz-landmark:1", name: "Hidden spring", lat: POIS[30].lat + 0.0004, lng: POIS[30].lng };
const PACK = { country: "CZ", lang: "cs", stories: [STORY, EXTRA] };

const mapData = {
  fetcher: async () =>
    new Response(JSON.stringify({ elements: [{ type: "way", id: 1, tags: { highway: "footway" }, geometry: [{ lat: clat, lon: clng }, { lat: clat + 0.002, lon: clng }] }] }), {
      headers: { "content-type": "application/json" },
    }),
};

test("story places are marked in the cell and missing ones are added", (t) => {
  setLocalStoryPacks([PACK]);
  t.after(() => setLocalStoryPacks(null));
  const rows = withLocalStories(POIS, cell);
  assert.equal(rows.find((p) => p.id === STORY.id).story, 2, "an editorial story ranks above a fact story");
  assert.equal(rows.find((p) => p.id === EXTRA.id).name, "Hidden spring");
  assert.equal(rows.length, POIS.length + 1);
  assert.equal(withLocalStories(POIS, latLngToCell(49.74, 13.37, 7)), POIS, "a cell without stories is unchanged");
});

test("the cell plan picks story places first, as single visits, never hunts, chests or clues", (t) => {
  setLocalStoryPacks([PACK]);
  t.after(() => setLocalStoryPacks(null));
  const plan = planCellPoiQuests({ cell, day: "2026-11-02", pois: withLocalStories(POIS, cell) });
  const stories = plan.quests.filter((q) => q.template === LOCAL_STORY_TEMPLATE);
  assert.equal(stories.length, 2);
  for (const q of stories) assert.ok(!q.chest && q.pois.length === 1);
  for (const q of plan.quests.filter((q) => q.template !== LOCAL_STORY_TEMPLATE))
    for (const p of q.pois) assert.ok(!p.story);
});

test("story text follows the language; the reveal is the source sentence", (t) => {
  setLocalStoryPacks([PACK]);
  t.after(() => setLocalStoryPacks(null));
  const cs = localStoryText(STORY.id, "cs"),
    en = localStoryText(STORY.id, "en");
  assert.equal(cs.title, "Zjisti, kam šly lísky");
  assert.equal(en.description, "Find the farmhouse on panel seven.");
  assert.equal(en.story.reveal, "Ovoce se na zimu konzervovalo sušením.");
  assert.equal(en.story.revealLang, "cs");
  assert.equal(en.story.sourceUrl, "https://example.org/panel7");
  assert.equal(localStoryText("osm:n0", "en"), null);
});

test("a story quest is a POI visit that pays the visit XP and shows its story", async (t) => {
  setLocalStoryPacks([PACK]);
  t.after(() => setLocalStoryPacks(null));
  const db = openDatabase(":memory:");
  try {
    const player = createPlayer(db, "Walker", NOW);
    const w = await ensureWorld(db, { lat: clat, lng: clng }, false, NOW, { mapData, poiSource: staticPoiSource(POIS) });
    const story = worldView(db, w.id, player, { now: NOW, lang: "cs" }).quests.find((q) => q.story);
    assert.ok(story, "a story quest is on the map");
    assert.equal(story.kind, "visit");
    assert.equal(story.gold_u, 0);
    assert.equal(story.title, "Zjisti, kam šly lísky");
    assert.equal(story.activity.templateId, "poi-visit");
    const r = claimQuest(db, player, story.id, { lat: story.lat, lng: story.lng, accuracy: 5, timestamp: NOW }, NOW);
    assert.equal(r.xp, POI_XP.visit * (story.tier === 3 ? 2 : 1));
  } finally {
    db.close();
  }
});

test("the shipped packs hold reviewed stories with a source and a local reveal", () => {
  for (const country of ["cz", "es"]) {
    const pack = JSON.parse(readFileSync(new URL(`../server/local-stories/${country}.json`, import.meta.url), "utf8"));
    assert.equal(pack.schema, "questlayer.local-stories/1");
    assert.ok(pack.stories.length > 100);
    for (const s of pack.stories) {
      assert.ok(s.title.en && s.clue.en, s.id + " has English text");
      assert.ok(s.reveal[pack.lang], s.id + " has the source sentence");
      assert.match(s.source.url, /^https:\/\//);
    }
  }
});

test("a story cell gets its stories even without the POI file", async (t) => {
  setLocalStoryPacks([PACK]);
  t.after(() => setLocalStoryPacks(null));
  const db = openDatabase(":memory:");
  try {
    const w = await ensureWorld(db, { lat: clat, lng: clng }, false, NOW, { mapData, poiSource: null });
    const stories = worldView(db, w.id, null, { now: NOW }).quests.filter((q) => q.story);
    assert.equal(stories.length, 2);
  } finally {
    db.close();
  }
});

test("a cell shows at most three stories, editorial ones first, and a tale when written", (t) => {
  const facts = POIS.slice(40, 46).map((p, i) => ({ ...STORY, id: p.id, lat: p.lat, lng: p.lng, kind: "fact", name: `Cross ${i}` }));
  setLocalStoryPacks([{ country: "CZ", lang: "cs", stories: [{ ...STORY, tale: { en: "They say the plums still dry here." } }, ...facts] }]);
  t.after(() => setLocalStoryPacks(null));
  const plan = planCellPoiQuests({ cell, day: "2026-11-02", pois: withLocalStories(POIS, cell) });
  const stories = plan.quests.filter((q) => q.template === LOCAL_STORY_TEMPLATE);
  assert.equal(stories.length, 3);
  assert.equal(stories[0].pois[0].id, STORY.id, "the editorial story is picked first");
  assert.equal(localStoryText(STORY.id, "cs").story.tale, "They say the plums still dry here.");
  assert.equal(localStoryText(facts[0].id, "en").story.tale, null);
});

test("a story photo is a credited Commons thumbnail served through our server", async () => {
  const photo = { thumb: "https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/X.jpg/320px-X.jpg", page: "https://commons.wikimedia.org/wiki/File:X.jpg", author: "Jana", license: "CC BY-SA 4.0", licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0" };
  setLocalStoryPacks([
    { country: "CZ", lang: "cs", stories: [{ ...STORY, photo }, { ...STORY, id: "osm:n9", photo: { ...photo, thumb: "https://evil.example/x.jpg" } }] },
  ]);
  try {
    const text = localStoryText(STORY.id, "en");
    assert.equal(text.story.photo.url, `/api/story-photo?id=${encodeURIComponent(STORY.id)}`);
    assert.equal(text.story.photo.author, "Jana");
    assert.equal(text.story.category, "information_board");
    // Only Commons thumbnails are ever fetched.
    assert.equal(localStoryText("osm:n9", "en").story.photo, null);
    let calls = 0;
    const fetcher = async (url) => {
      calls++;
      assert.equal(url, photo.thumb);
      return new Response(new Uint8Array([1, 2, 3]), { headers: { "content-type": "image/jpeg" } });
    };
    const first = await localStoryPhoto(STORY.id, { fetcher });
    assert.equal(first.type, "image/jpeg");
    assert.equal(first.body.length, 3);
    await localStoryPhoto(STORY.id, { fetcher });
    assert.equal(calls, 1, "cached after the first fetch");
    assert.equal(await localStoryPhoto("osm:n9", { fetcher }), null);
  } finally {
    setLocalStoryPacks(null);
  }
});

test("photo credits name the author, not a reuse request", async () => {
  const { creditName } = await import("../scripts/quests/build-photos.mjs");
  assert.equal(creditName("Jana Nováková"), "Jana Nováková");
  assert.equal(creditName("This image is a work by Miloslav Rejha (User:M.Rejha). When reusing, please credit"), "Miloslav Rejha");
  assert.equal(creditName("Original uploader was Manka at cs.wikipedia"), "Manka");
  assert.equal(creditName("I would appreciate being notified if you use my work outside Wikimedia."), "Wikimedia Commons contributor");
});

test("a 330 px story photo is fetched at 500 px first, the stored size when that fails", async () => {
  const photo = { thumb: "https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/Y.jpg/330px-Y.jpg", page: null, author: "Jana", license: "CC0", licenseUrl: null };
  setLocalStoryPacks([{ country: "CZ", lang: "cs", stories: [{ ...STORY, id: "osm:n77", photo }, { ...STORY, id: "osm:n78", photo }] }]);
  try {
    const asked = [];
    const ok = async (url) => { asked.push(url); return new Response(new Uint8Array([1]), { headers: { "content-type": "image/jpeg" } }); };
    assert.ok(await localStoryPhoto("osm:n77", { fetcher: ok }));
    assert.deepEqual(asked, [photo.thumb.replace("/330px-", "/500px-")]);
    asked.length = 0;
    const only330 = async (url) => { asked.push(url); return url.includes("/500px-") ? new Response("no", { status: 429 }) : ok(url); };
    assert.ok(await localStoryPhoto("osm:n78", { fetcher: only330 }));
    assert.equal(asked.at(-1), photo.thumb);
  } finally {
    setLocalStoryPacks(null);
  }
});
