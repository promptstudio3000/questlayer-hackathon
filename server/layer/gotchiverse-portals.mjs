// Riding the portals of the Gotchiverse layer. A portal is a lift: it always
// works, asks no price and needs no lighting. Lighting a portal remains a step of
// a quest, never a toll.
//
// From a wild portal or a court an explorer may cross to the same place on the
// other half of the world: down into the Day, up into the Night. From every portal the way is open to the court of the
// current half, to Guild Row with its game houses, and to the home portal of each
// parcel the explorer keeps. The lift to the Ring is listed but still closed.
//
// Nothing is stored: portals are computed by realm-portals.mjs and ownership is
// read from the estate. Action: portal-travel (wired by prefix "portal-").
import { assert } from "../domain.mjs";
import { regionAt } from "./gotchiverse-world.mjs";
import { halfAt, mirrorZ, parcelById, PARCEL_SIZES } from "./realm-estate.mjs";
import { PORTAL_REACH, courtPortal, homePortal, portalById, portalTwin, portalsNear } from "./realm-portals.mjs";
import { guildParcels, keeperOf, keptParcels, parcelsOf } from "./gotchiverse-estate.mjs";
import { DARK_NOTE, beaconsDark } from "./gotchiverse-battle.mjs";

/** How far the world view lists portals, for markers and the compass. */
export const PORTAL_SIGHT = 320;
const HALF_NAME = Object.freeze({ night: "the Night half", day: "the Day half" });
const other = (side) => (side === "night" ? "day" : "night");
/** The half an explorer stands on. A voyage beyond the charts has no portals at all. */
const sideOf = (h, r) => h.half ?? halfAt(r.z);
const within = (portal, r, reach) => !!r && Math.hypot(portal.x - r.x, portal.z - r.z) <= reach;
/** The first game house of Guild Row on a half; its home portal serves the whole row. */
function rowPortal(seed, side) {
  for (const lot of guildParcels().values()) if (lot.parcel.half === side) return homePortal(seed, lot.parcel);
  return null;
}

function named(w, seed, portal) {
  if (portal.kind === "court") return { ...portal, name: "Court Portal", note: "Where every explorer first sets foot on " + HALF_NAME[portal.half] + "." };
  if (portal.kind === "home") {
    const parcel = parcelById(portal.parcel), keeper = keeperOf(w, parcel.id);
    const whose = keeper === "guild" ? "Guild Row" : (w.players[keeper]?.name ?? "An explorer") + "’s " + PARCEL_SIZES[parcel.size].name + " parcel";
    return { ...portal, name: whose, note: "A home portal on parcel " + parcel.id.toUpperCase() + "." };
  }
  // The Day half mirrors the Night half, so a portal is named after the land of its Night twin.
  const land = regionAt(portal.x, portal.half === "night" ? portal.z : mirrorZ(portal.z))?.name;
  return { ...portal, name: land ? "Portal of " + land : "Wayside Portal", note: "A small portal of " + HALF_NAME[portal.half] + "." };
}

const MAX_DISCOVERED_PORTALS = 24;
/** Records a visited wild Wayside Portal so the explorer can fast-travel back to that region later. */
export function discoverPortal(p, seed, portal) {
  if (!p || !portal || portal.kind !== "wild") return false;
  const baseId = portal.id.slice(2);
  const land = regionAt(portal.x, portal.half === "night" ? portal.z : mirrorZ(portal.z))?.name ?? null;
  p.portals ??= [];
  if (p.portals.some((entry) => entry.id === baseId || (land && entry.land === land))) return false;
  if (p.portals.length >= MAX_DISCOVERED_PORTALS) return false;
  p.portals.push({ id: baseId, land: land ?? "Wayside Portal" });
  return true;
}

/** Where a portal may send its rider. Closed ways are listed with their reason, so the panel can show them. */
function ways(w, p, seed, from) {
  const out = [], add = (to, portal, label, note) => { if (portal && portal.id !== from.id) out.push({ to, label, note, open: true, half: portal.half, x: portal.x, y: portal.y, z: portal.z }); };
  const twin = portalTwin(seed, from);
  if (twin) add("twin", twin, from.half === "night" ? "Sink into the Day" : "Rise into the Night", from.half === "night" ? "Safe daylight haven — peaceful building and Guild Row, no Lickquidators." : "2×–3× Alchemica shards, Lickquidators, Portal Bank and the Great Battle.");
  add("court", courtPortal(seed, from.half), "The Court", "Back to where your journey began.");
  add("row", rowPortal(seed, from.half), "Guild Row", "Community sites and Aavegotchi games kept open by the Gotchiverse Guild.");
  for (const id of parcelsOf(w, p)) {
    const parcel = parcelById(id);
    add("home:" + id, homePortal(seed, parcel), "Home, parcel " + id.toUpperCase(), "Your " + PARCEL_SIZES[parcel.size].name + " parcel on " + HALF_NAME[parcel.half] + ".");
  }
  const prefix = from.half === "night" ? "n:" : "d:";
  for (const entry of p.portals ?? []) {
    const target = portalById(seed, prefix + entry.id);
    if (target) add("wild:" + entry.id, target, "Portal of " + entry.land, "Discovered regional waypoint on " + HALF_NAME[from.half] + ".");
  }
  out.push({ to: "town", label: "The Ring", note: "The lift to the town on the Ring is still being raised.", open: false });
  // After a fallen Great Portal the wild beacons go dark for a day: only the way to the Court still answers there.
  if (from.kind === "wild" && beaconsDark(w)) for (const way of out) if (way.open && way.to !== "court") Object.assign(way, { open: false, note: DARK_NOTE });
  return out;
}

/** The portal an id names, if it stands: a home portal exists only on kept land. */
function standing(w, seed, id) {
  const portal = portalById(seed, id);
  return portal && (portal.kind !== "home" || keeperOf(w, portal.parcel)) ? portal : null;
}

/** What the portal panel and the world need: the portal within reach, its ways, and every portal in sight. */
export function portalView(w, p, h, r) {
  if (!r || h.code) return { reach: PORTAL_REACH, here: null, ways: [], near: [], discovered: (p.portals ?? []).length };
  const kept = keptParcels(w);
  const near = portalsNear(h.seed, r.x, r.z, PORTAL_SIGHT, kept).map((portal) => named(w, h.seed, portal));
  const here = near.find((portal) => within(portal, r, PORTAL_REACH)) ?? null;
  if (here?.kind === "wild") discoverPortal(p, h.seed, here);
  return { reach: PORTAL_REACH, here, ways: here ? ways(w, p, h.seed, here) : [], near, discovered: (p.portals ?? []).length };
}

/**
 * `move(spot, half)` sets the explorer down; the caller decides which layer holds
 * each half. The spot is the portal's own pad: a lift is ridden standing on it.
 */
export function portalAction(w, p, h, r, cmd, a, move) {
  assert(cmd === "portal-travel", "Unknown portal action.", 404);
  assert(!h.code, "Portals do not reach the uncharted frontier. Sail home to ride them again.", 409);
  const from = standing(w, h.seed, a?.from);
  assert(from && from.half === sideOf(h, r) && within(from, r, PORTAL_REACH), "Step onto a portal to ride it.", 409);
  if (from.kind === "wild") discoverPortal(p, h.seed, from);
  const way = ways(w, p, h.seed, from).find((t) => t.to === a?.to);
  assert(way, "This portal knows no such way.", 404);
  assert(way.open, way.note, 409);
  move({ x: way.x, y: way.y, z: way.z }, way.half);
  if (way.to === "twin") return way.half === "day" ? "The lift sinks through the Ring, and daylight opens beneath you." : "The lift rises through the Ring, and the long night folds around you.";
  if (way.to === "court") return "The lift sets you down in the Court.";
  if (way.to === "row") return "The lift sets you down on Guild Row, among the community sites.";
  if (way.to.startsWith("wild:")) return "The lift carries you across the realm to " + way.label + ".";
  return "The lift sets you down at your own door.";
}
