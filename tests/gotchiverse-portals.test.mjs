import test from "node:test";
import assert from "node:assert/strict";
import { PORTAL_REACH, COURT_PORTAL, courtPortal, homePortal, portalById, portalTwin, portalsNear } from "../server/layer/realm-portals.mjs";
import { portalAction, portalView } from "../server/layer/gotchiverse-portals.mjs";
import { SPAWN, estateAction, guildParcels } from "../server/layer/gotchiverse-estate.mjs";
import { estateSurface, mirrorZ, parcelById, parcelsNear } from "../server/layer/realm-estate.mjs";
import { EQUATOR_Z } from "../server/layer/gotchiverse-world.mjs";
import { SEA_LEVEL } from "../server/layer/world.mjs";

const seed = 0x51a7e, h = { id: "gotchiverse", seed, code: null };
function realm() {
  const p = { id: "ada", name: "Ada", balance: 100, alchemica: { fud: 1e6, fomo: 1e6, alpha: 1e6, kek: 1e6 } };
  return { w: { players: { ada: p }, receipts: [], treasury: 0 }, p };
}
const ride = (w, p, r, from, to) => { let landed = null; const message = portalAction(w, p, h, r, "portal-travel", { from, to }, (spot, half) => { landed = { ...spot, half }; }); return { message, landed }; };

test("every wild portal stands on dry open ground of its own half and has a twin on the other", () => {
  const night = portalsNear(seed, SPAWN.night.x, SPAWN.night.z, 900).filter((portal) => portal.kind === "wild");
  assert.ok(night.length > 40, "the beacon network becomes the portal network");
  for (const portal of night) {
    assert.equal(portal.half, "night");
    assert.ok(portal.z < EQUATOR_Z);
    assert.ok(portal.y > SEA_LEVEL);
    assert.notEqual(estateSurface(portal.x, portal.z), "lot", "a portal never stands on somebody's parcel");
    assert.deepEqual(portalById(seed, portal.id), portal);
    const twin = portalTwin(seed, portal);
    assert.deepEqual([twin.half, twin.x, twin.z, twin.id], ["day", portal.x, mirrorZ(portal.z), "d:" + portal.id.slice(2)]);
    assert.equal(portalTwin(seed, twin).id, portal.id);
  }
  const day = portalsNear(seed, SPAWN.day.x, SPAWN.day.z, 900).filter((portal) => portal.kind === "wild");
  assert.deepEqual(day.map((portal) => portal.id.slice(2)).sort(), night.map((portal) => portal.id.slice(2)).sort(), "the Day half mirrors the Night half");
  const sorted = portalsNear(seed, 0, 0, 600).map((portal) => Math.hypot(portal.x, portal.z));
  assert.deepEqual(sorted, [...sorted].sort((a, b) => a - b), "nearest first");
  assert.equal(portalById(seed, "n:nowhere"), null);
  assert.equal(portalById(seed, "q:1"), null);
});

test("nobody begins without a portal: one stands in the court of each half", () => {
  const { w, p } = realm(), at = { x: SPAWN.night.x, y: 16, z: SPAWN.night.z };
  assert.ok(Math.hypot(COURT_PORTAL.x - at.x, COURT_PORTAL.z - at.z) > PORTAL_REACH, "the court portal does not swallow the spawn point");
  const view = portalView(w, p, h, at);
  assert.equal(view.here, null);
  assert.equal(view.near[0].id, "c:n");
  const court = courtPortal(seed, "night"), here = portalView(w, p, h, court);
  assert.equal(here.here.name, "Court Portal");
  assert.deepEqual(here.ways.map((way) => way.to), ["twin", "row", "town"]);
});

test("the lift always works: no price, no lighting, down into the Day and back up into the Night", () => {
  const { w, p } = realm(), court = courtPortal(seed, "night"), before = JSON.stringify(w);
  const down = ride(w, p, court, "c:n", "twin");
  assert.match(down.message, /daylight/);
  assert.deepEqual([down.landed.half, down.landed.x, down.landed.z], ["day", court.x, mirrorZ(court.z)]);
  assert.equal(JSON.stringify(w), before, "a ride costs nothing and stores nothing");
  const up = ride(w, p, down.landed, "c:d", "twin");
  assert.match(up.message, /night/);
  assert.deepEqual([up.landed.half, up.landed.x, up.landed.z], ["night", court.x, court.z]);
  const wild = portalsNear(seed, 0, 0, 400).find((portal) => portal.kind === "wild");
  const far = ride(w, p, wild, wild.id, "twin");
  assert.deepEqual([far.landed.x, far.landed.z], [wild.x, mirrorZ(wild.z)]);
  assert.match(ride(w, p, wild, wild.id, "court").message, /Court/);
});

test("a portal is ridden only from its own pad, and closed or unknown ways are refused", () => {
  const { w, p } = realm(), court = courtPortal(seed, "night");
  assert.throws(() => ride(w, p, { x: court.x + PORTAL_REACH + 1, y: court.y, z: court.z }, "c:n", "twin"), /Step onto a portal/);
  assert.throws(() => ride(w, p, court, "c:d", "twin"), /Step onto a portal/, "a portal of the other half is out of reach");
  assert.throws(() => ride(w, p, court, "c:n", "town"), /still being raised/);
  assert.throws(() => ride(w, p, court, "c:n", "home:n1"), /no such way/, "nobody rides to land they do not keep");
  assert.throws(() => ride(w, p, court, "c:n", "court"), /no such way/, "a portal does not lead to itself");
  assert.throws(() => portalAction(w, p, h, court, "portal-light", {}, () => {}), /Unknown portal action/);
  assert.throws(() => portalAction(w, p, { ...h, code: "ABCD" }, court, "portal-travel", { from: "c:n", to: "twin" }, () => {}), /uncharted frontier/);
  assert.deepEqual(portalView(w, p, { ...h, code: "ABCD" }, court).near, []);
});

test("Guild Row is one ride away from every portal, on both halves", () => {
  const { w, p } = realm();
  for (const side of ["night", "day"]) {
    const court = courtPortal(seed, side), row = ride(w, p, court, court.id, "row");
    const house = [...guildParcels().values()].find((lot) => lot.parcel.half === side).parcel;
    assert.equal(row.landed.half, side);
    assert.equal(estateSurface(row.landed.x, row.landed.z), "lot");
    assert.ok(row.landed.x >= house.x && row.landed.x < house.x + house.width);
    const there = portalView(w, p, h, row.landed);
    assert.equal(there.here.name, "Guild Row");
    assert.ok(there.ways.some((way) => way.to === "court" && way.open));
    assert.ok(!there.ways.some((way) => way.to === "twin"), "a home portal serves its own half");
  }
});

test("every parcel an explorer keeps gains a home portal that all portals lead to", () => {
  const { w, p } = realm();
  const lot = parcelsNear(SPAWN.night.x, SPAWN.night.z, 500).find((q) => q.open && q.size === "humble" && !guildParcels().has(q.id));
  assert.equal(portalById(seed, "h:" + lot.id).parcel, lot.id);
  const corner = homePortal(seed, lot);
  assert.equal(portalView(w, p, h, corner).here, null, "open land carries no portal");
  assert.throws(() => ride(w, p, corner, corner.id, "court"), /Step onto a portal/);
  estateAction(w, p, {}, { x: lot.x + 1, y: 20, z: lot.z + 1 }, "estate-buy", { parcel: lot.id }, "2026-11-21");
  const day = courtPortal(seed, "day"), home = ride(w, p, day, "c:d", "home:" + lot.id);
  assert.match(home.message, /your own door/);
  assert.deepEqual([home.landed.half, home.landed.x, home.landed.z], ["night", corner.x, corner.z]);
  const view = portalView(w, p, h, home.landed);
  assert.equal(view.here.id, corner.id);
  assert.match(view.here.name, /Ada’s Humble parcel/);
  assert.ok(view.ways.some((way) => way.to === "court"));
  const bob = (w.players.bob = { id: "bob", name: "Bob", balance: 0, alchemica: { fud: 0, fomo: 0, alpha: 0, kek: 0 } });
  assert.ok(!portalView(w, bob, h, day).ways.some((way) => way.to.startsWith("home:")), "another explorer is offered no door to Ada's land");
  assert.match(ride(w, bob, corner, corner.id, "court").message, /Court/, "a visitor may still leave by her portal");
  assert.equal(parcelById(lot.id).id, lot.id);
});
