import test from "node:test";
import assert from "node:assert/strict";
import {
  REALM_TOTAL, REALM_ACT_ONE, HALF_TOTAL, PARCEL_SIZES, SIZE_SHARE, CITAADEL_ROWS, CITAADEL_WALLS, ZONES, GREAT_PORTAL, DAY_PORTAL,
  citaadelDistrictAt, citaadelDistricts, districtsNear, districtParcels, estateOpen,
  estateSummary, estateSurface, mirrorBlock, mirrorZ, parcelAt, parcelById, parcelsNear,
} from "../server/layer/realm-estate.mjs";
import {
  ESTATE_LIMIT, GUILD, GUILD_GAMES, SPAWN, cleanLink, estateAction, estateOwnerAt, estateView, guildParcels, mayBuildAt, parcelPrice, parcelsOf,
} from "../server/layer/gotchiverse-estate.mjs";
import { researchSites } from "../server/layer/northern-fieldwork.mjs";
import { atlasRegions } from "../server/layer/gotchiverse-world.mjs";

const rich = () => ({ fud: 1e6, fomo: 1e6, alpha: 1e6, kek: 1e6 });
function realm() {
  const p = { id: "ada", name: "Ada", balance: 100, alchemica: rich() };
  return { w: { players: { ada: p }, receipts: [], treasury: 0 }, p };
}
const on = (parcel) => ({ x: parcel.x + parcel.width / 2, y: 20, z: parcel.z + parcel.depth / 2 });
const openLots = (size) => parcelsNear(SPAWN.night.x, SPAWN.night.z, 500).filter((q) => q.open && q.size === size && !guildParcels().has(q.id));

test("the register holds the 420,069 parcels of the REALM, split between the two halves", () => {
  const s = estateSummary();
  assert.equal(REALM_TOTAL, 420069);
  assert.equal(s.total, REALM_TOTAL);
  assert.equal(HALF_TOTAL.night + HALF_TOTAL.day, REALM_TOTAL);
  assert.ok(Math.abs(HALF_TOTAL.night - HALF_TOTAL.day) <= 1);
  let actOne = 0;
  for (const side of ["night", "day"]) {
    const zones = s.halves[side];
    assert.equal(zones.citaadel.total + zones.grid.total + zones.beyond.total, HALF_TOTAL[side]);
    actOne += zones.citaadel.total + zones.grid.total;
    for (const zone of Object.values(zones)) assert.equal(zone.humble + zone.reasonable + zone.spacious + zone.paartner, zone.total);
  }
  assert.equal(actOne, REALM_ACT_ONE, "the Citaadel and the Grid together hold the parcels of Act One");
  assert.ok(s.reach.citaadel < s.reach.grid && s.reach.grid < s.reach.beyond, "zones lie in rings around the Great Portal");
});

test("two parcels in five are Humble, two are Reasonable and one is Spacious, as the old REALM chart gives", () => {
  const s = estateSummary(), count = { humble: 0, reasonable: 0, spacious: 0, paartner: 0 };
  for (const side of ["night", "day"]) for (const zone of Object.values(s.halves[side])) for (const size of Object.keys(count)) count[size] += zone[size];
  for (const [size, share] of Object.entries(SIZE_SHARE)) assert.ok(Math.abs(count[size] / REALM_TOTAL - share) < 0.01, size + " holds " + (count[size] / REALM_TOTAL * 100).toFixed(1) + " %");
  assert.ok(count.paartner > 0 && count.paartner < REALM_TOTAL / 500, "Paartner parcels stay a rarity");
  // The Citaadel alone keeps close to the same mix, so a newcomer meets every size.
  const inner = s.halves.night.citaadel;
  for (const [size, share] of Object.entries(SIZE_SHARE)) assert.ok(Math.abs(inner[size] / inner.total - share) < 0.05, size + " in the Citaadel");
});

test("the Citaadel keeps the districts of the original map inside its painted walls, and every explorer starts in District 1", () => {
  // Districts 2 to 49 once each, and District 1 in its six parts.
  assert.deepEqual(CITAADEL_ROWS.flat().sort(), [...Array.from({ length: 48 }, (_, n) => String(n + 2)), "1a", "1b", "1c", "1d", "1e", "1f"].sort());
  const city = atlasRegions.find((region) => region.id === "the-citaadel");
  assert.deepEqual([CITAADEL_WALLS.x1 - CITAADEL_WALLS.x0, CITAADEL_WALLS.z1 - CITAADEL_WALLS.z0], [city.width, city.depth], "the walls are the painted city");
  const night = citaadelDistricts("night"), day = citaadelDistricts("day");
  assert.deepEqual(night.map((d) => d.id), CITAADEL_ROWS.slice(0, 3).flat(), "the upper three rows of the map lie on the Night half");
  assert.deepEqual(day.map((d) => d.id), CITAADEL_ROWS.slice(3).flat(), "the lower three on the Day half");
  // The owner's rule: the start is always in District 1, on both halves.
  assert.equal(citaadelDistrictAt(SPAWN.night.x, SPAWN.night.z).id, "1b");
  assert.equal(citaadelDistrictAt(SPAWN.day.x, SPAWN.day.z).id, "1e");
  for (const lot of guildParcels().values()) assert.match(lot.parcel.citaadel, /^1[cd]$/, "Guild Row stands in District 1 too");
  for (const d of night) {
    // The map is folded along the Ring: a district of the Night half lies over the district the map draws below it.
    const twin = day.find((t) => t.column === d.column && t.row === 5 - d.row);
    assert.deepEqual([twin.x0, twin.width, twin.depth, twin.z0 + twin.depth], [d.x0, d.width, d.depth, mirrorZ(d.z0)], "District " + d.id + " lies over District " + twin.id);
    assert.equal(citaadelDistrictAt(d.x0, d.z0).id, d.id);
    assert.equal(citaadelDistrictAt(d.x0 + d.width - 1, d.z0 + d.depth - 1).id, d.id);
    assert.equal(citaadelDistrictAt(twin.x0 + 1, twin.z0 + 1).id, twin.id);
  }
  // Neighbours on the map stay neighbours on the ground: 1a lies west of 1b, 5 north of 1a, 3 west of 1a, and 1e across the Ring from 1b.
  const at = (id) => [...night, ...day].find((d) => d.id === id);
  assert.equal(at("1a").x0 + at("1a").width, at("1b").x0);
  assert.equal(at("5").z0 + at("5").depth, at("1a").z0);
  assert.equal(at("3").x0 + at("3").width, at("1a").x0);
  assert.equal(at("1e").z0, mirrorZ(at("1b").z0 + at("1b").depth));
  assert.equal(citaadelDistrictAt(CITAADEL_WALLS.x0 - 1, CITAADEL_WALLS.z0 + 1), null, "the Grid begins outside the walls");
  // The landmarks the old map kept outside the walls stay in the Grid.
  for (const id of ["the-aarena", "daark-forest", "yield-fields", "phaantastic-grounds"]) {
    const region = atlasRegions.find((r) => r.id === id);
    assert.ok(region, id);
    assert.equal(citaadelDistrictAt(region.x, region.z), null, region.name + " lies in the Grid");
  }
  // Every parcel inside the walls carries its district, and no other land is on sale.
  const s = estateSummary();
  assert.equal(Object.values(s.citaadel).reduce((sum, n) => sum + n, 0), estateOpen() * 2);
  // The Great Portal and its sanctuary fill Districts 6 and 13, which the old map left empty as well.
  assert.deepEqual([citaadelDistrictAt(GREAT_PORTAL.x, GREAT_PORTAL.z).id, citaadelDistrictAt(DAY_PORTAL.x, DAY_PORTAL.z).id], ["6", "13"]);
  for (const id of CITAADEL_ROWS.flat()) if (id !== "6" && id !== "13") assert.ok(s.citaadel[id] > 0, "District " + id + " holds no parcel");
  assert.equal(s.open, estateOpen() * 2);
  assert.equal(ZONES[0].last.night, estateOpen());
  assert.equal(s.halves.night.citaadel.total, estateOpen());
  for (const serial of [1, 500, estateOpen()]) {
    const lot = parcelById("n" + serial), twin = parcelById("d" + serial);
    assert.equal(lot.citaadel, citaadelDistrictAt(lot.x + lot.width / 2, lot.z + lot.depth / 2).id);
    assert.equal(twin.citaadel, citaadelDistrictAt(twin.x + twin.width / 2, twin.z + twin.depth / 2).id);
    assert.notEqual(twin.citaadel, lot.citaadel, "each number exists once in the world");
    for (const [x, z] of [[lot.x, lot.z], [lot.x + lot.width, lot.z + lot.depth]]) assert.ok(x >= CITAADEL_WALLS.x0 && x <= CITAADEL_WALLS.x1 && z >= CITAADEL_WALLS.z0 && z <= CITAADEL_WALLS.z1, "the Citaadel stays inside its walls");
  }
  assert.equal(parcelById("n" + (estateOpen() + 1)).citaadel, null);
});

test("serial one lies nearest the Great Portal and every id leads back to its own ground", () => {
  const first = parcelById("n1"), last = parcelById("n" + HALF_TOTAL.night);
  const far = (q) => Math.hypot(q.x - GREAT_PORTAL.x, q.z - GREAT_PORTAL.z);
  assert.equal(first.zone, "citaadel");
  assert.equal(last.zone, "beyond");
  assert.ok(far(first) < far(last));
  assert.equal(parcelById("n" + (HALF_TOTAL.night + 1)), null);
  assert.equal(parcelById("x7"), null);
  for (const serial of [1, 2, 977, estateOpen(), estateOpen() + 1, 3359, 31014, ZONES[1].last.night, ZONES[1].last.night + 1, HALF_TOTAL.night]) {
    const q = parcelById("n" + serial), size = PARCEL_SIZES[q.size];
    // A Spacious parcel lies either way, as in the old REALM: 32 by 64 or 64 by 32.
    assert.deepEqual([q.width, q.depth].sort(), [size.width, size.depth].sort());
    assert.equal(q.open, serial <= estateOpen(), "land opens in waves, the Citaadel first");
    assert.equal(q.zone, serial <= estateOpen() ? "citaadel" : serial <= ZONES[1].last.night ? "grid" : "beyond");
    assert.equal(q.citaadel !== null, q.zone === "citaadel");
    for (const [dx, dz] of [[0, 0], [q.width - 1, q.depth - 1]]) assert.equal(parcelAt(q.x + dx, q.z + dz)?.id, q.id);
    assert.equal(estateSurface(q.x, q.z), "lot");
  }
});

test("the Day half mirrors the Night half across the equator", () => {
  assert.equal(mirrorZ(mirrorZ(-41.5)), -41.5);
  assert.equal(mirrorBlock(mirrorBlock(-42)), -42);
  for (const serial of [1, 3359, 20000]) {
    const n = parcelById("n" + serial), d = parcelById("d" + serial);
    assert.equal(d.half, "day");
    assert.deepEqual([d.x, d.width, d.depth, d.size, d.zone], [n.x, n.width, n.depth, n.size, n.zone]);
    assert.equal(d.z, mirrorBlock(n.z + n.depth - 1));
    assert.equal(parcelAt(n.x, mirrorBlock(n.z))?.id, d.id);
  }
});

test("districts keep clear of each other, of the spawn court and of every authored site", () => {
  const districts = districtsNear(SPAWN.night.x, SPAWN.night.z, 1200);
  assert.ok(districts.length > 20);
  for (const d of districts) {
    const lots = districtParcels(d.id), taken = new Set();
    assert.equal(lots.length, d.count);
    for (const q of lots) for (let x = q.x; x < q.x + q.width; x += 8) for (let z = q.z; z < q.z + q.depth; z += 8) {
      const key = x + "," + z;
      assert.ok(!taken.has(key), "two parcels share ground at " + key);
      taken.add(key);
    }
  }
  assert.equal(parcelAt(SPAWN.night.x, SPAWN.night.z), null);
  assert.equal(estateSurface(SPAWN.night.x, SPAWN.night.z), null);
  for (const site of researchSites) assert.equal(estateSurface(site.x, site.z), null, site.id + " stands on the estate");
  for (const region of atlasRegions) if (region.biome !== "city" && region.biome !== "fields") assert.equal(parcelAt(region.x, region.z), null, region.name + " carries a parcel at its heart");
});

test("the Guild keeps one game house for every community game beside both spawn points", () => {
  const lots = [...guildParcels().values()];
  assert.equal(lots.length, GUILD_GAMES.length * 2);
  for (const side of ["night", "day"]) {
    const row = lots.filter((lot) => lot.parcel.half === side);
    assert.deepEqual(row.map((lot) => lot.link.title).sort(), GUILD_GAMES.map((game) => game.title).sort());
    for (const lot of row) {
      assert.equal(lot.parcel.size, "reasonable");
      assert.ok(Math.hypot(lot.parcel.x - SPAWN[side].x, lot.parcel.z - SPAWN[side].z) < 200, "a short walk from the court");
      assert.deepEqual(cleanLink(lot.link), lot.link, "guild links obey the rule owners obey");
    }
  }
  const { w, p } = realm(), house = lots[0].parcel;
  assert.equal(estateOwnerAt(w, house.x, house.z), GUILD.id);
  assert.equal(mayBuildAt(w, p, house.x, house.z), false);
  const here = estateView(w, p, {}, on(house)).here;
  assert.equal(here.guild, true);
  assert.equal(here.owner, GUILD.name);
  assert.ok(here.link.url.startsWith("https://"));
  assert.throws(() => estateAction(w, p, {}, on(house), "estate-buy", { parcel: house.id }, "2026-11-21"), /Guild/);
});

test("a deed is signed on the spot, paid in Alchemica, and its fee returns to the treasury", () => {
  const { w, p } = realm(), lot = openLots("humble")[0], price = parcelPrice(lot);
  assert.equal(mayBuildAt(w, p, lot.x, lot.z), false, "open land is nobody's to build on");
  assert.throws(() => estateAction(w, p, {}, { x: lot.x + 60, y: 20, z: lot.z }, "estate-buy", { parcel: lot.id }, "2026-11-21"), /Walk to the land/);
  const message = estateAction(w, p, {}, on(lot), "estate-buy", { parcel: lot.id }, "2026-11-21");
  assert.match(message, /deed is signed/);
  assert.equal(p.alchemica.fud, 1e6 - price.fud);
  assert.equal(p.alchemica.kek, 1e6 - price.kek);
  assert.equal(p.balance, 100 - price.qgold);
  assert.equal(w.treasury, price.qgold, "the fee is kept, never destroyed");
  assert.deepEqual(w.receipts.at(-1), { id: "deed:" + lot.id, player: "ada", amount: -price.qgold, source: "deed", date: "2026-11-21", status: "confirmed locally" });
  assert.deepEqual(parcelsOf(w, p), [lot.id]);
  assert.equal(mayBuildAt(w, p, lot.x, lot.z), true);
  assert.equal(mayBuildAt(w, { id: "bob" }, lot.x, lot.z), false);
  assert.equal(mayBuildAt(w, p, SPAWN.night.x, SPAWN.night.z), null, "the estate has no say off its lots");
  assert.throws(() => estateAction(w, p, {}, on(lot), "estate-buy", { parcel: lot.id }, "2026-11-21"), /already yours/);
  const bob = (w.players.bob = { id: "bob", name: "Bob", balance: 100, alchemica: rich() });
  assert.throws(() => estateAction(w, bob, {}, on(lot), "estate-buy", { parcel: lot.id }, "2026-11-21"), /already has a keeper/);
  const view = estateView(w, bob, {}, on(lot));
  assert.equal(view.here.owner, "Ada");
  assert.equal(view.here.districtName, "District " + lot.citaadel, "the panel names the district of the original map");
  assert.equal(view.here.mine, false);
  assert.equal(view.here.price, null);
});

test("price grows with size and with nearness to the Great Portal, and poverty is refused in plain words", () => {
  const humble = parcelPrice({ size: "humble", zone: "beyond" }), paartner = parcelPrice({ size: "paartner", zone: "citaadel" });
  assert.deepEqual(humble, { qgold: 1, fud: 300, fomo: 150, alpha: 75, kek: 30 });
  assert.ok(paartner.fud > humble.fud * 30 && paartner.qgold > humble.qgold);
  const { w, p } = realm(), lot = openLots("humble")[0];
  p.alchemica.alpha = 3;
  assert.match(estateView(w, p, {}, on(lot)).here.refusal, /more ALPHA/);
  assert.throws(() => estateAction(w, p, {}, on(lot), "estate-buy", { parcel: lot.id }, "2026-11-21"), /more ALPHA/);
  p.alchemica = rich(); p.balance = 0;
  assert.match(estateView(w, p, {}, on(lot)).here.refusal, /QGOLD/);
  assert.equal(w.treasury, 0);
});

test("one explorer keeps at most four parcels, and unsurveyed land is not for sale", () => {
  const { w, p } = realm(), lots = openLots("humble").slice(0, ESTATE_LIMIT + 1);
  lots.slice(0, ESTATE_LIMIT).forEach((lot) => estateAction(w, p, {}, on(lot), "estate-buy", { parcel: lot.id }, "2026-11-21"));
  assert.equal(estateView(w, p, {}, on(lots[0])).mine.length, ESTATE_LIMIT);
  assert.throws(() => estateAction(w, p, {}, on(lots[ESTATE_LIMIT]), "estate-buy", { parcel: lots[ESTATE_LIMIT].id }, "2026-11-21"), /as many as one explorer may keep/);
  const closed = parcelById("n" + (estateOpen() + 1)), far = parcelById("n" + HALF_TOTAL.night), other = realm();
  assert.throws(() => estateAction(other.w, other.p, {}, on(closed), "estate-buy", { parcel: closed.id }, "2026-11-21"), /The Grid is not yet surveyed/);
  assert.throws(() => estateAction(other.w, other.p, {}, on(far), "estate-buy", { parcel: far.id }, "2026-11-21"), /The Beyond is not yet surveyed/);
  assert.throws(() => estateAction(other.w, other.p, {}, on(closed), "estate-buy", { parcel: "n0" }, "2026-11-21"), /No such parcel/);
});

test("a keeper hangs one link on a parcel, and only a plain https address is accepted", () => {
  const { w, p } = realm(), lot = openLots("reasonable")[0];
  assert.throws(() => estateAction(w, p, {}, on(lot), "estate-link", { parcel: lot.id, title: "My arcade", url: "https://example.org/" }, "2026-11-21"), /Only the keeper/);
  estateAction(w, p, {}, on(lot), "estate-buy", { parcel: lot.id }, "2026-11-21");
  // A link may be changed from anywhere: the keeper need not stand on the land.
  assert.match(estateAction(w, p, {}, null, "estate-link", { parcel: lot.id, title: "  My   arcade ", url: "https://example.org/play?x=1" }, "2026-11-21"), /My arcade/);
  assert.deepEqual(estateView(w, p, {}, on(lot)).here.link, { title: "My arcade", url: "https://example.org/play?x=1" });
  estateAction(w, p, {}, null, "estate-link", { parcel: lot.id, title: "Second", url: "https://example.com/" }, "2026-11-21");
  assert.equal(w.estate.parcels[lot.id].link.title, "Second", "a new link replaces the old one");
  for (const url of ["http://example.org/", "javascript:alert(1)", "https://user:pw@example.org/", "https://localhost/", "https://exa mple.org/", "example.org", "https://" + "a".repeat(200) + ".org/"])
    assert.throws(() => cleanLink({ title: "House", url }), /https address|too long/, url);
  for (const title of ["", "x", "<b>bold</b>", "y".repeat(41)]) assert.throws(() => cleanLink({ title, url: "https://example.org/" }), /name of 2 to 40/);
  estateAction(w, p, {}, null, "estate-unlink", { parcel: lot.id }, "2026-11-21");
  assert.equal(estateView(w, p, {}, on(lot)).here.link, null);
  assert.ok(estateView(w, p, {}, on(lot)).near.some((q) => q.id === lot.id && q.mine), "kept land shows in the world around it");
});
