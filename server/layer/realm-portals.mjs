// Portals of the Gotchiverse layer (pure and deterministic, shared by browser and
// server). Every beacon of the wilderness is a small portal: a lift that always
// works, with no lighting and no price. It leads to the same place on the other
// half of the world (Night above the equator, Day below it) and to the home
// portal that stands on every parcel an explorer owns.
//
// The network is the beacon network of world.mjs, so nothing new is stored. The
// Day half mirrors the Night half across the equator. One more portal stands in
// the court where explorers first set foot, so nobody begins without one.
import { beaconsNear, beaconById, column, SEA_LEVEL } from "./world.mjs";
import { EQUATOR_Z } from "./gotchiverse-world.mjs";
import { estateSurface, halfAt, mirrorBlock, mirrorZ, parcelById } from "./realm-estate.mjs";

/** How close an explorer stands to a portal to ride it. */
export const PORTAL_REACH = 5;
/** The court portal of the Night half, on the east edge of Lantern Court clear of spawn and arch landing. The Day half mirrors it. */
export const COURT_PORTAL = Object.freeze({ x: 22.5, z: 1.5 });
// The Day half is the Night half mirrored, so its ground is read from the mirrored column.
const land = (seed, x, z) => column(seed, Math.floor(x), z < EQUATOR_Z ? Math.floor(z) : mirrorBlock(Math.floor(z)), true).height;
const ground = (seed, x, z) => Math.max(land(seed, x, z), SEA_LEVEL) + 1;

function wild(seed, side, b) {
  // Beacons are laid in the frame of the Night half; those past the equator belong to no half.
  if (b.z + 0.5 >= EQUATOR_Z) return null;
  const x = b.x + 0.5, z = side === "night" ? b.z + 0.5 : mirrorZ(b.z + 0.5);
  // A portal never stands on somebody's lot: there the parcel's own portal serves.
  if (estateSurface(x, z) === "lot") return null;
  // The beacon network was laid over the older terrain; a portal needs dry land on its own half.
  if (land(seed, x, z) <= SEA_LEVEL) return null;
  return { id: (side === "night" ? "n:" : "d:") + b.id, kind: "wild", half: side, x, z, y: ground(seed, x, z) };
}
/** The portal of the court where explorers arrive, one on each half. */
export function courtPortal(seed, side) {
  const x = COURT_PORTAL.x, z = side === "night" ? COURT_PORTAL.z : mirrorZ(COURT_PORTAL.z);
  return { id: side === "night" ? "c:n" : "c:d", kind: "court", half: side, x, z, y: ground(seed, x, z) };
}
/** The portal that stands in the corner of a parcel once somebody owns it. */
export function homePortal(seed, parcel) {
  const x = parcel.x + 1.5, z = parcel.z + 1.5;
  return { id: "h:" + parcel.id, kind: "home", half: parcel.half, x, z, y: ground(seed, x, z), parcel: parcel.id };
}
/** Portals within a radius, nearest first. `owned` lists the ids of bought parcels to include their home portals. */
export function portalsNear(seed, x, z, radius, owned = []) {
  const side = halfAt(z), out = [];
  for (const b of beaconsNear(seed, x, side === "night" ? z : mirrorZ(z), radius)) {
    const p = wild(seed, side, b);
    if (p) out.push(p);
  }
  const court = courtPortal(seed, side);
  if (Math.hypot(court.x - x, court.z - z) <= radius) out.push(court);
  for (const id of owned) {
    const parcel = parcelById(id);
    if (!parcel || parcel.half !== side) continue;
    const p = homePortal(seed, parcel);
    if (Math.hypot(p.x - x, p.z - z) <= radius) out.push(p);
  }
  return out.sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z));
}
export function portalById(seed, id) {
  if (id === "c:n" || id === "c:d") return courtPortal(seed, id === "c:n" ? "night" : "day");
  const m = /^([ndh]):(.{1,24})$/.exec(String(id));
  if (!m) return null;
  if (m[1] === "h") { const parcel = parcelById(m[2]); return parcel ? homePortal(seed, parcel) : null; }
  const b = beaconById(seed, m[2]);
  return b ? wild(seed, m[1] === "n" ? "night" : "day", b) : null;
}
/**
 * Where a wild or court portal sets an explorer down on the other half: the same
 * place, mirrored. The lift always arrives, on a landing above the water if the far side is sea.
 */
export function portalTwin(seed, portal) {
  if (portal.kind === "court") return courtPortal(seed, portal.half === "night" ? "day" : "night");
  if (portal.kind !== "wild") return null;
  const side = portal.half === "night" ? "day" : "night", x = portal.x, z = mirrorZ(portal.z);
  return { id: (side === "night" ? "n:" : "d:") + portal.id.slice(2), kind: "wild", half: side, x, z, y: ground(seed, x, z) };
}
