import test from "node:test";
import assert from "node:assert/strict";

const meters = (a, b) => {
  const dy = ((b.lat - a.lat) * Math.PI) / 180,
    dx = ((b.lng - a.lng) * Math.PI) / 180 * Math.cos((a.lat * Math.PI) / 180);
  return Math.hypot(dx, dy) * 6371000;
};

test("a settled map view searches the spots it shows, nearest to the middle first", async () => {
  const { autoSearchSpots } = await import("../src/map-explore.ts");
  const center = { lat: 49.7475, lng: 13.3776 };
  // About 3.2 km wide, 4.4 km tall: a phone at zoom 13.
  const box = [13.355, 49.728, 13.4, 49.767];
  const spots = autoSearchSpots(center, box);
  assert.deepEqual(spots[0], center);
  for (let i = 1; i < spots.length; i++) assert.ok(meters(center, spots[i - 1]) <= meters(center, spots[i]) + 1e-6);
  for (const s of spots) {
    assert.ok(s.lng >= box[0] && s.lng <= box[2] && s.lat >= box[1] && s.lat <= box[3], "inside the view");
    assert.ok(meters(center, s) <= 2601, "within reach of the middle");
  }
  // A narrow view keeps only the spots inside it.
  const narrow = autoSearchSpots(center, [13.37, 49.74, 13.385, 49.755]);
  assert.equal(narrow.length, 1);
});

test("the map filter hides kinds of quest places but never the open one", async () => {
  const { zoneMapKind, filterMapWorld, mapKindCounts } = await import("../src/map-filter.ts");
  const zones = [
    { id: "w", walk: { id: "walk-1", theme: "town", finale: "Castle" }, source: "walk" },
    { id: "s", source: "poi", poi: { category: "castle", ids: ["a"] } },
    { id: "p", source: "poi", poi: { category: "park", ids: ["b"] } },
    { id: "z", kind: "free" },
  ];
  const quests = [{ id: "qs", zone_id: "s", story: { place: "A" } }, { id: "qp", zone_id: "p" }];
  const world = { zones, quests };
  assert.deepEqual(zones.map((z) => zoneMapKind(z, quests)), ["walks", "stories", "places", "zones"]);
  assert.deepEqual(mapKindCounts(world), { walks: 1, stories: 1, places: 1, zones: 1 });
  assert.equal(filterMapWorld(world, new Set(), new Set()), world, "nothing hidden: the same world");
  const shown = filterMapWorld(world, new Set(["walks", "places"]), new Set(["p"]));
  assert.deepEqual(shown.zones.map((z) => z.id), ["s", "p", "z"]);
  assert.equal(shown.quests, quests);
});

test("the Test Layer explorer walks five times faster", async () => {
  const { demoTick, metersBetween, DEMO_WALK_MPS, DEMO_RUN_MPS, TEST_LAYER_PACE } = await import("../src/map-motion.ts");
  const from = { lat: 49.74, lng: 13.37 };
  const idle = { forward: true, back: false, left: false, right: false, run: false };
  assert.equal(TEST_LAYER_PACE, 5);
  const walk = demoTick(from, 90, { ...idle, pace: TEST_LAYER_PACE }, 1);
  assert.ok(Math.abs(metersBetween(from, walk.position) - DEMO_WALK_MPS * 5) < 0.2);
  const run = demoTick(from, 90, { ...idle, run: true, pace: TEST_LAYER_PACE }, 1);
  assert.ok(Math.abs(metersBetween(from, run.position) - DEMO_RUN_MPS * 5) < 0.5);
  // Turning keeps its speed.
  const turned = demoTick(from, 0, { ...idle, forward: false, right: true, pace: TEST_LAYER_PACE }, 0.1);
  assert.equal(turned.heading, 15);
});
