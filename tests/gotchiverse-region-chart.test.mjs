import test from "node:test";
import assert from "node:assert/strict";
import {
  chartPoint,
  chartRegion,
  northPercent,
} from "../src/layer/chart-projection.ts";
import {
  regionAt,
  atlasRegions,
  SOUTH_CAMP,
  EQUATOR_Z,
} from "../server/layer/gotchiverse-world.mjs";
import { regionalSites } from "../server/layer/regional-sites.mjs";
import { openDatabase } from "../server/database.mjs";
import { createLayerStore } from "../server/layer/store.mjs";
import { randomUUID } from "node:crypto";
import { column, SEA_LEVEL } from "../server/layer/world.mjs";

test("the same permanent atlas covers north, the equator and each crew's current inset", () => {
  for (const r of atlasRegions) {
    const p = chartPoint(r.x, r.z, false);
    assert.ok(!p.outside, r.name);
  }
  assert.equal(northPercent(0, EQUATOR_Z).y, 100);
  assert.ok(
    chartPoint(SOUTH_CAMP.x, SOUTH_CAMP.z, true).y >
      chartPoint(0, EQUATOR_Z - 1, false).y,
  );
  assert.equal(chartRegion(12, 1, false, 0), "The Citaadel");
  assert.equal(chartRegion(61.5,92.5,false,0), "Windcut Reach");
  assert.equal(chartRegion(12, 192, true, 0), "Glasswater Fen");
  assert.equal(chartRegion(12, 192, true, 1), "Ember Shelf");
  assert.equal(chartRegion(-9000, 1, false, 0), "Beyond the chart");
  assert.ok(chartPoint(9000, 9000, true).outside);
});

test("both regional repairs require a physical visit, leave individual atlas entries and survive reload", (t) => {
  const db = openDatabase(":memory:");
  t.after(() => db.close());
  const previous = process.env.GOTCHIVERSE_LOCAL;
  process.env.GOTCHIVERSE_LOCAL = "1";
  t.after(() => {
    if (previous == null) delete process.env.GOTCHIVERSE_LOCAL;
    else process.env.GOTCHIVERSE_LOCAL = previous;
  });
  const now = Date.now(),
    game = createLayerStore(db, { now: () => now }).gotchiverse;
  const guest = { id: "Chart", name: "Chart" };
  db.prepare("INSERT INTO players(id,name,created_at) VALUES(?,?,?)").run(
    guest.id,
    guest.name,
    now,
  );
  const world = game.status(guest),
    sites = regionalSites(world.seed).filter((s) => s.kind === "landmark");
  assert.equal(sites.length, 2);
  for (const site of sites) {
    assert.equal(
      regionAt(site.x, site.z).name,
      site.id === "line-relay" ? "Broken Line" : "Poly Lakes",
    );
    const stand = (x, z) =>
      db
        .prepare(
          "INSERT INTO ml_explorers(layer,player_id,x,y,z,seen_at) VALUES(?,?,?,?,?,?) ON CONFLICT(layer,player_id) DO UPDATE SET x=excluded.x,y=excluded.y,z=excluded.z,seen_at=excluded.seen_at",
        )
        .run(world.id, guest.id, x, site.y, z, now);
    const action = (key = randomUUID()) =>
      game.action(guest, {
        action: "regional-landmark",
        scope: world.id,
        requestId: key,
        payload: { site: site.id },
      });
    stand(site.x + 18, site.z);
    assert.throws(() => action(), /Approach/);
    assert.ok(
      column(world.seed, Math.floor(site.x), Math.floor(site.z)).height >=
        SEA_LEVEL,
    );
    stand(site.x + 1, site.z);
    const receipt = randomUUID();
    assert.equal(action(receipt).trials.landmarks[site.id], true);
    assert.equal(action(receipt).trials.landmarks[site.id], true);
    assert.throws(() => action(), /Already restored/);
  }
  assert.deepEqual(game.state(guest).trials.landmarks, {
    "line-relay": true,
    "lake-sluice": true,
  });
});

test("the aerial camera covers the ward and projects an elevated goal, the farm and the expedition on the same ground axes",async()=>{
 const {surveyFrame,surveyPoint,surveyBounds}=await import("../src/layer/survey-stream.ts");
 const f=surveyFrame(12,1,false);
 assert.deepEqual(f,surveyFrame(-66,7,false));
 const farm=surveyPoint(f,-66,7),court=surveyPoint(f,12,1);
 assert.ok(farm.x<court.x && farm.x>0 && court.x<1);
 assert.ok(surveyPoint(f,12,1,26).y<court.y);
 assert.ok(surveyPoint(f,12,0).y<court.y && surveyPoint(f,12,0).x<court.x);
 for(const [x,z] of [[-83,-24],[-51,40],[12,1],[25,-18]]){
   const b=surveyBounds(f,16);assert.ok(Math.floor(x/16)>=b.x0 && Math.floor(x/16)<=b.x1 && Math.floor(z/16)>=b.z0 && Math.floor(z/16)<=b.z1);
 }
 assert.notDeepEqual(surveyFrame(15,212,true),f);
});
