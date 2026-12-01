// Portals and the land register as the whole local server plays them: the realm
// view, the lift, the Day half beyond the equator, and building on a kept parcel.
import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { openDatabase } from "../server/database.mjs";
import { createLayerStore } from "../server/layer/store.mjs";
import { parcelsNear, estateSurface, mirrorZ } from "../server/layer/realm-estate.mjs";
import { findsNear, tideOf, zoneAt } from "../server/layer/gotchiverse-finds.mjs";
import { guildParcels, parcelPrice } from "../server/layer/gotchiverse-estate.mjs";
import { BLOCK, SEA_LEVEL, EQUATOR_Z, column } from "../server/layer/world.mjs";

function world(t) {
  const previous = process.env.GOTCHIVERSE_LOCAL; process.env.GOTCHIVERSE_LOCAL = "1";
  t.after(() => { if (previous === undefined) delete process.env.GOTCHIVERSE_LOCAL; else process.env.GOTCHIVERSE_LOCAL = previous; });
  const db = openDatabase(":memory:"); t.after(() => db.close());
  const clock = { tick: Date.UTC(2026, 10, 21, 9, 0, 0) };
  const store = createLayerStore(db, { now: () => clock.tick }), g = store.gotchiverse;
  const join = (name) => {
    const player = { name, id: name.toLowerCase() };
    db.prepare("INSERT INTO players(id,name,created_at) VALUES(?,?,?)").run(player.id, player.name, clock.tick);
    const scope = g.status(player).id;
    return {
      player, scope,
      stand: (at) => db.prepare("INSERT INTO ml_explorers(layer,player_id,x,y,z,seen_at) VALUES(?,?,?,?,?,?) ON CONFLICT(layer,player_id) DO UPDATE SET x=excluded.x,y=excluded.y,z=excluded.z,seen_at=excluded.seen_at")
        .run(scope, player.id, at.x, at.y ?? 15, at.z, clock.tick),
      where: () => db.prepare("SELECT x,y,z FROM ml_explorers WHERE layer=? AND player_id=?").get(scope, player.id),
      act: (action, payload = {}, id = randomUUID()) => g.action(player, { action, payload, scope, requestId: id }),
      realm: () => g.realm(player),
      status: () => g.status(player),
      collect: (id) => g.collect(player, { scope, id }),
      walk: (to) => store.expedition.move(player, scope, to),
      build: (x, y, z) => store.expedition.edit(player, { layer: scope, x, y, z, block: BLOCK.wood, expected: BLOCK.air, requestId: randomUUID() }),
    };
  };
  /** There is deliberately no action that grants Alchemica, so a test fills the purse in the saved state. */
  const fund = (id) => {
    const w = JSON.parse(db.prepare("SELECT body FROM gv.gv_local_state WHERE id=1").get().body);
    Object.assign(w.players[id], { balance: 100, alchemica: { fud: 1e5, fomo: 1e5, alpha: 1e5, kek: 1e5 } });
    db.prepare("UPDATE gv.gv_local_state SET body=? WHERE id=1").run(JSON.stringify(w));
  };
  return { join, fund, seed: g.status({ name: "Probe", id: "probe" })?.seed };
}

test("the realm view names the Court Portal and Guild Row, and the lift carries an explorer there for nothing", (t) => {
  const { join } = world(t), ada = join("Ada");
  ada.stand({ x: 0, z: 10 });
  const far = ada.realm();
  assert.equal(far.scope, ada.scope);
  assert.equal(far.portals.here, null, "a portal is ridden standing on it");
  const court = far.portals.near.find((portal) => portal.kind === "court");
  assert.ok(court, "the court portal is in sight of the spawn");
  assert.equal(far.estate.near.filter((lot) => lot.guild && lot.link).length, guildParcels().size / 2, "the Night half shows its Guild game houses");
  ada.stand(court);
  const view = ada.realm();
  assert.equal(view.portals.here.id, court.id);
  assert.throws(() => ada.act("portal-travel", { from: court.id, to: "nowhere" }), /no such way/);
  const row = view.portals.ways.find((way) => way.to === "row");
  assert.ok(row?.open);
  const ride = ada.act("portal-travel", { from: court.id, to: "row" });
  assert.match(ride.message, /Guild Row/);
  assert.deepEqual({ ...ada.where() }, { x: row.x, y: row.y, z: row.z });
  assert.equal(ride.balance, 0, "travel costs nothing");
  assert.deepEqual(ride.alchemica, { fud: 0, fomo: 0, alpha: 0, kek: 0 });
  assert.equal(ride.portals.here.kind, "home", "the lift sets the explorer down on the Guild Row portal");
});

test("the lift sinks into the Day half, a lasting mirror of the Night, and rises back", (t) => {
  const { join, seed } = world(t), ada = join("Ada");
  ada.stand({ x: 0, z: 10 });
  assert.equal(ada.status().day, undefined, "the Night half is the plain charted world");
  const court = ada.realm().portals.near.find((portal) => portal.kind === "court");
  ada.stand(court);
  const down = ada.realm().portals.ways.find((way) => way.to === "twin");
  assert.equal(down.open, true);
  assert.match(down.label, /Sink into the Day/);
  const ride = ada.act("portal-travel", { from: court.id, to: "twin" });
  assert.match(ride.message, /daylight opens beneath you/);
  const landed = { ...ada.where() };
  assert.deepEqual(landed, { x: court.x, y: down.y, z: mirrorZ(court.z) }, "the same place, mirrored across the equator");
  assert.ok(landed.z >= EQUATOR_Z);
  assert.equal(ada.status().day, true);
  assert.equal(ada.status().id, ada.scope, "both halves are one layer");
  // The ground of the Day half is the ground of the Night half, row for row.
  for (const [x, z] of [[16, 5], [-40, -200], [300, -900], [120, -44]])
    assert.deepEqual(column(seed, x, 2 * EQUATOR_Z - 1 - z, true), column(seed, x, z, true));
  assert.equal(down.y, column(seed, 16, 5, true).height + 1, "the lift sets down on that ground");
  const day = ada.realm();
  assert.equal(day.portals.here.id, "c:d");
  assert.equal(day.estate.near.filter((lot) => lot.guild && lot.link).length, guildParcels().size / 2, "the Day half has its own Guild game houses");
  assert.ok(day.estate.near.every((lot) => lot.half === "day"));
  // Nobody walks across the equator: a step to the far shore is set back.
  const stray = ada.walk({ x: landed.x, y: landed.y, z: EQUATOR_Z - 4 });
  assert.deepEqual(stray.corrected, landed);
  const up = day.portals.ways.find((way) => way.to === "twin");
  assert.match(up.label, /Rise into the Night/);
  ada.act("portal-travel", { from: "c:d", to: "twin" });
  assert.deepEqual({ ...ada.where() }, { x: court.x, y: court.y, z: court.z });
  assert.equal(ada.status().day, undefined);
});

test("the Day half has its own shards and its own parcels to keep and build on", (t) => {
  const { join, fund, seed } = world(t), ada = join("Ada");
  const tide = tideOf(Date.UTC(2026, 10, 21, 9, 0, 0));
  const night = findsNear(seed, tide, 12, 1, 150, true), dayside = findsNear(seed, tide, 12, mirrorZ(1), 150, true);
  assert.ok(night.length > 10 && dayside.length > 10, "both courts have shards about them");
  assert.ok(dayside.every((find) => find.z >= EQUATOR_Z && find.zone === zoneAt(seed, find.x, mirrorZ(find.z)).id), "a Day shard lies in the mirror of a Night region");
  assert.equal(new Set([...night, ...dayside].map((find) => find.id)).size, night.length + dayside.length, "a shard belongs to one half");
  assert.equal(zoneAt(seed, 0, mirrorZ(-700), true).id, "great-portal");
  const shard = dayside[0];
  ada.stand({ x: shard.x, y: shard.ground, z: shard.z });
  assert.equal(ada.collect(shard.id).gained[shard.kind], shard.amount);
  const lot = parcelsNear(120, mirrorZ(-44), 90).find((parcel) => parcel.open && parcel.half === "day" && parcel.size === "reasonable" && !guildParcels().has(parcel.id));
  const ground = column(seed, lot.x + 6, lot.z + 6, true).height;
  ada.stand({ x: lot.x + 8.5, z: lot.z + 8.5, y: ground + 1 });
  fund(ada.player.id);
  assert.match(ada.act("estate-buy", { parcel: lot.id }).message, /deed is signed/);
  assert.ok(ada.realm().portals.near.some((portal) => portal.id === "h:" + lot.id && portal.half === "day"));
  const built = ada.build(lot.x + 6, ground + 1, lot.z + 6);
  assert.ok(built.changes?.some(([x, y, z, block]) => x === lot.x + 6 && y === ground + 1 && z === lot.z + 6 && block === BLOCK.wood));
});

test("a keeper builds on a kept parcel, and nobody else may", (t) => {
  const { join, fund, seed } = world(t), ada = join("Ada"), bo = join("Bo");
  const lot = parcelsNear(120, -44, 90).find((parcel) => parcel.open && parcel.size === "reasonable" && !guildParcels().has(parcel.id));
  const at = { x: lot.x + 8.5, z: lot.z + 8.5 }, ground = column(seed, lot.x + 6, lot.z + 6, true).height;
  ada.stand({ ...at, y: ground + 1 }); bo.stand({ x: at.x + 1, z: at.z + 1, y: ground + 1 });
  assert.throws(() => ada.build(lot.x + 6, ground + 1, lot.z + 6), /your own land/, "open land belongs to nobody yet");
  assert.throws(() => ada.act("estate-buy", { parcel: lot.id }), /asks more FUD/);
  fund(ada.player.id);
  const price = parcelPrice(lot), deed = ada.act("estate-buy", { parcel: lot.id });
  assert.match(deed.message, /deed is signed/);
  assert.equal(deed.balance, 100 - price.qgold);
  assert.equal(deed.alchemica.fud, 1e5 - price.fud);
  assert.ok(ada.realm().portals.near.some((portal) => portal.id === "h:" + lot.id), "a kept parcel gains its home portal");
  assert.equal(estateSurface(lot.x + 6, lot.z + 6), "lot");
  const built = ada.build(lot.x + 6, ground + 1, lot.z + 6);
  assert.ok(built.changes?.some(([x, y, z, block]) => x === lot.x + 6 && y === ground + 1 && z === lot.z + 6 && block === BLOCK.wood));
  assert.throws(() => bo.build(lot.x + 10, ground + 1, lot.z + 10), /your own land/, "a neighbour cannot build on kept land");
  assert.ok(ground >= SEA_LEVEL);
});
