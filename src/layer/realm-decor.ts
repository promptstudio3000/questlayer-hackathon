// Official Aavegotchi decor of the realm, from the models of the old Gotchiverse: the
// court of palms, cacti and desert flowers around the Day Court Portal, the stone watchers
// and ROFL statues of Guild Row on both halves. For the eye and for the feet only: a statue stands in the
// way of a step, but nothing here holds state or reaches the server.
// Files and their sources: public/art/gotchiverse-local.
import * as THREE from "three";
import { officialModel, type OfficialAsset } from "./official-models";
import { COURT_PORTAL } from "../../server/layer/realm-portals.mjs";
import { mirrorZ } from "../../server/layer/realm-estate.mjs";

/** A piece stands at a spot of the Night half; on the Day half its twin stands at the mirrored spot. */
type Piece = { asset: OfficialAsset; x: number; z: number; height: number; yaw: number; on: "day" | "both" };
/** Pieces are raised once the explorer comes this near, so a far court costs nothing. */
const SIGHT = 240;
/** How far a piece stands in the way, as a share of its height from its middle. Bushes and small pots are stepped through. */
const GIRTH: Partial<Record<OfficialAsset, number>> = {
  "palm-1": 0.055, "palm-2": 0.055, column: 0.2, "statue-mage": 0.19, "statue-barb": 0.28,
  "pottery-big": 0.3, "pottery-tall": 0.2, "rofl-legend": 0.45, "rofl-paampkin": 0.42, "rofl-poker": 0.6, cactus: 0.1,
};
/** How far around its middle a piece hides the view, as a share of its height, where that is wider than its girth. */
const BULK: Partial<Record<OfficialAsset, number>> = { "statue-barb": 0.5, "statue-mage": 0.24, column: 0.26, cactus: 0.3 };
/** A palm's crown: this share of its height across, and it begins this far up the trunk. */
const CROWN = { reach: 0.3, from: 0.55 };

const court = (asset: OfficialAsset, dx: number, dz: number, height: number, yaw = 0): Piece => ({ asset, x: COURT_PORTAL.x + dx, z: COURT_PORTAL.z + dz, height, yaw, on: "day" });
const row = (asset: OfficialAsset, x: number, z: number, height: number, yaw = 0): Piece => ({ asset, x, z, height, yaw, on: "both" });
const dayRow = (asset: OfficialAsset, x: number, z: number, height: number, yaw = 0): Piece => ({ asset, x, z, height, yaw, on: "day" });
const ring = (count: number, radius: number, turn: number, make: (n: number, dx: number, dz: number, angle: number) => Piece) =>
  Array.from({ length: count }, (_, n) => { const angle = turn + (n * Math.PI * 2) / count; return make(n, Math.cos(angle) * radius, Math.sin(angle) * radius, angle); });

const PIECES: Piece[] = [
  // The Day court: a ring of palms, four columns at the pad, two stone watchers, pots and ROFLs.
  ...ring(8, 11.5, Math.PI / 8, (n, dx, dz, angle) => court(n % 2 ? "palm-2" : "palm-1", dx, dz, n % 2 ? 9.4 : 7.6, angle * 3)),
  ...ring(4, 5.2, Math.PI / 4, (_, dx, dz) => court("column", dx, dz, 4.4)),
  ...ring(6, 14.5, 0.3, (n, dx, dz, angle) => court("bush", dx, dz, 1.1 + (n % 3) * 0.25, angle)),
  court("statue-mage", -7.4, 0, 5.4, Math.PI / 2),
  court("statue-barb", 7.4, 0, 4.8, -Math.PI / 2),
  court("pottery-big", -8.6, 5.4, 2.3), court("pottery-tall", -7.3, 6.3, 1.7), court("pottery-tiny", -9.1, 6.9, 0.7),
  court("pottery-big", 8.6, -5.4, 2.3), court("pottery-tall", 7.3, -6.3, 1.7), court("pottery-tiny", 9.1, -6.9, 0.7),
  court("rofl-paampkin", -2.6, 8.2, 1.7, Math.PI), court("rofl-legend", 2.8, 8.4, 1.1, Math.PI),
  // Between the palms: two tall cacti, two barrel cacti and tufts of desert flowers, as in the old Aarena.
  court("cactus", 9.2, 9.2, 3.4, 0.7), court("cactus", -9.2, -9.2, 3, 3.6),
  court("cactus-small", -9.2, 9.2, 1, 0.4), court("cactus-small", 9.2, -9.2, 0.9, 2.1),
  ...[60, 120, 240, 300].flatMap((deg, n) => [-0.12, 0.12].map((spread, k): Piece => {
    const angle = (deg * Math.PI) / 180 + spread, radius = 9.6 + k * 0.5;
    return court("flower-desert", Math.cos(angle) * radius, Math.sin(angle) * radius, 0.5 + ((n + k) % 2) * 0.12, n * 1.3 + k);
  })),
  // Guild Row, both halves: watchers at the street's mouth, ROFLs along the kerb across from the game houses.
  row("statue-mage", 100.5, -3.5, 5.4, Math.PI / 2), row("statue-barb", 100.5, 11.5, 4.8, Math.PI / 2),
  row("rofl-poker", 128, 10.4, 1.5, Math.PI), row("rofl-legend", 144, 10.4, 1.6, Math.PI), row("rofl-paampkin", 160, 10.4, 2.3, Math.PI),
  row("pottery-big", 111, 10.6, 2.3), row("pottery-tall", 112.6, 10.9, 1.7), row("pottery-tiny", 136, 10.8, 0.7), row("pottery-tall", 152, 10.8, 1.7),
  // The Day's Guild Row is a street of palms.
  dayRow("palm-1", 120, 11.2, 7.2, 0.4), dayRow("palm-2", 168, 11.2, 8.8, 1.9), dayRow("palm-1", 184, 11.2, 7.4, 3.1), dayRow("palm-2", 200, 11.2, 9, 4.4),
  dayRow("bush", 176, 11.1, 1.2, 0.8), dayRow("bush", 192, 11.1, 1.3, 2.2),
  dayRow("cactus", 132, 11.2, 3.2, 0.6), dayRow("cactus", 156, 11.2, 2.8, 2.4),
  dayRow("cactus-small", 140, 11, 0.9), dayRow("cactus-small", 196, 11, 1, 1.2),
  ...[116, 124, 148, 164, 180, 188].map((x, n) => dayRow("flower-desert", x, 11, 0.5 + (n % 2) * 0.08, n * 1.1)),
];

export function createRealmDecor(scene: THREE.Scene, options: { day: boolean; groundAt: (x: number, z: number) => number }) {
  const root = new THREE.Group();
  root.name = "Gotchiverse official decor";
  scene.add(root);
  const waiting = PIECES.filter((piece) => piece.on === "both" || options.day)
    .map((piece) => ({ ...piece, z: options.day ? mirrorZ(piece.z) : piece.z, yaw: options.day ? Math.PI - piece.yaw : piece.yaw }));
  const raised: { dispose(): void }[] = [];
  /** What stands in the way: middle, foot, top and reach of every raised piece that has a girth. */
  const standing: { x: number; z: number; foot: number; top: number; reach: number; veil: number; palm: boolean; stand: THREE.Group }[] = [];
  let checked = -Infinity;
  return {
    /**
     * True when a body of this radius and height at (x, y, z) would stand inside a piece and came closer to
     * its middle than it was at (fromX, fromZ). A step away is always free, so nobody is ever held inside one.
     */
    blocks(x: number, y: number, z: number, radius: number, tall: number, fromX: number, fromZ: number) {
      for (const piece of standing) {
        const dx = x - piece.x, dz = z - piece.z, reach = piece.reach + radius, far = dx * dx + dz * dz;
        if (far >= reach * reach || y >= piece.top || y + tall <= piece.foot) continue;
        if ((fromX - piece.x) ** 2 + (fromZ - piece.z) ** 2 > far) return true;
      }
      return false;
    },
    /**
     * A piece that stands between the eye and the explorer, or around the eye itself, is not drawn for that
     * moment, so a column or a palm crown never fills the view. A piece beside or beyond the explorer stays.
     */
    clearView(eye: THREE.Vector3, pos: THREE.Vector3) {
      const vx = pos.x - eye.x, vz = pos.z - eye.z, span = vx * vx + vz * vz || 1;
      for (const piece of standing) {
        const along = ((piece.x - eye.x) * vx + (piece.z - eye.z) * vz) / span, t = Math.min(1, Math.max(0, along));
        const dx = piece.x - (eye.x + vx * t), dz = piece.z - (eye.z + vz * t), off = dx * dx + dz * dz;
        // Once hidden, a piece comes back a little later than it left, so it does not flicker at the edge.
        const veil = piece.veil + (piece.stand.visible ? 0 : 0.3), sight = eye.y + (pos.y + 1 - eye.y) * t;
        let hidden = along < 0.92 && off < veil * veil && sight < piece.top + 0.5;
        if (!hidden && piece.palm) {
          const crown = CROWN.reach * (piece.top - piece.foot) + (piece.stand.visible ? 0 : 0.3);
          hidden = (piece.x - eye.x) ** 2 + (piece.z - eye.z) ** 2 < crown * crown && eye.y > piece.foot + CROWN.from * (piece.top - piece.foot);
        }
        piece.stand.visible = !hidden;
      }
    },
    /** Raises the pieces that have come into sight. Cheap: looked at once a second. */
    update(seconds: number, pos: THREE.Vector3) {
      if (!waiting.length || seconds - checked < 1) return;
      checked = seconds;
      for (let n = waiting.length - 1; n >= 0; n--) {
        const piece = waiting[n];
        if (Math.hypot(piece.x - pos.x, piece.z - pos.z) > SIGHT) continue;
        waiting.splice(n, 1);
        const stand = new THREE.Group(), foot = options.groundAt(piece.x, piece.z), girth = GIRTH[piece.asset];
        stand.position.set(piece.x, foot, piece.z);
        root.add(stand);
        if (girth) standing.push({
          x: piece.x, z: piece.z, foot, top: foot + piece.height, reach: girth * piece.height, stand,
          veil: (BULK[piece.asset] ?? girth) * piece.height + 0.35, palm: piece.asset.startsWith("palm"),
        });
        raised.push(officialModel(stand, piece.asset, piece.height, { yaw: piece.yaw }));
      }
    },
    dispose() {
      for (const model of raised) model.dispose();
      scene.remove(root);
    },
  };
}
