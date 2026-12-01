// Portals and land of the Gotchiverse in the open world. Every small portal is a
// standing ring with a quiet beam; surveyed parcels show their borders, and a kept
// parcel with a link carries a game house and its sign. Where things stand comes
// from the shared pure register (realm-estate.mjs) and the server's view of who
// keeps what; this file only draws them.
import * as THREE from "three";
import { parcelsNear, type Parcel } from "../../server/layer/realm-estate.mjs";
import type { NamedPortal } from "../../server/layer/gotchiverse-portals.mjs";
import type { ParcelView } from "../../server/layer/gotchiverse-estate.mjs";
import { officialModel } from "./official-models";

export type RealmView = { portals: NamedPortal[]; kept: ParcelView[] };
export type RealmOptions = {
  phone: boolean; reducedMotion: boolean;
  /** Height of the drawn ground at a point. */
  groundAt: (x: number, z: number) => number;
  label: (text: string, color: string) => THREE.Sprite;
  disposeLabel: (sprite: THREE.Sprite) => void;
};

const PORTAL_HEX = { wild: 0xb88cff, court: 0xffd36e, home: 0x5ff0d0 } as const;
const LOT_RGBA = { open: [0.92, 0.88, 1, 0.34], mine: [1, 0.83, 0.43, 0.95], guild: [0.37, 0.94, 0.82, 0.9], kept: [0.72, 0.55, 1, 0.85] } as const;
const PORTALS = 48, BORDER_SIGHT = 66, LABEL_SIGHT = 46;
const hue = (text: string) => { let h = 7; for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) | 0; return ((h >>> 0) % 360) / 360; };

export function createRealmLayer(scene: THREE.Scene, options: RealmOptions) {
  const root = new THREE.Group();
  root.name = "Gotchiverse portals and land";
  scene.add(root);
  const time = { value: 0 };

  // ---- portals: pad, standing ring, a swirling veil and a thin beam, all instanced
  const padGeo = new THREE.CylinderGeometry(1.7, 1.95, 0.24, 10);
  const ringGeo = new THREE.TorusGeometry(1.32, 0.17, 6, 26);
  const veilGeo = new THREE.CircleGeometry(1.2, 22);
  const beamGeo = new THREE.CylinderGeometry(0.07, 0.3, 16, 6, 1, true);
  beamGeo.translate(0, 8, 0);
  const padMat = new THREE.MeshLambertMaterial({ color: 0x3a2a78, flatShading: true });
  const ringMat = new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0x554080, flatShading: true });
  const veilMat = new THREE.ShaderMaterial({
    uniforms: { time }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    vertexShader: `varying vec2 at; varying vec3 tint;
      void main(){at=uv*2.-1.;
        #ifdef USE_INSTANCING_COLOR
        tint=instanceColor;
        #else
        tint=vec3(1.);
        #endif
        gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}`,
    fragmentShader: `uniform float time; varying vec2 at; varying vec3 tint;
      void main(){float r=length(at), a=atan(at.y,at.x);
        float swirl=.5+.5*sin(a*3.+r*7.-time*2.2), core=smoothstep(1.,.1,r);
        gl_FragColor=vec4(tint*(.35+.65*swirl)+vec3(.5)*pow(core,4.),(.3+.5*swirl)*smoothstep(1.,.82,r));
        #include <colorspace_fragment>
      }`,
  });
  const beamMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.2, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const pads = new THREE.InstancedMesh(padGeo, padMat, PORTALS), rings = new THREE.InstancedMesh(ringGeo, ringMat, PORTALS);
  const veils = new THREE.InstancedMesh(veilGeo, veilMat, PORTALS), beams = new THREE.InstancedMesh(beamGeo, beamMat, PORTALS);
  for (const mesh of [pads, rings, veils, beams]) { mesh.count = 0; mesh.frustumCulled = false; root.add(mesh); }
  veils.renderOrder = beams.renderOrder = 2;
  // Colour buffers must exist before the first frame compiles the veil shader.
  const white = new THREE.Color(1, 1, 1);
  for (const mesh of [rings, veils, beams]) { mesh.setColorAt(0, white); }
  type Stand = { portal: NamedPortal; y: number; turn: number; tag: THREE.Sprite; key: string };
  let stands: Stand[] = [], standsDirty = true;

  // ---- land: borders of the parcels around the explorer, game houses on kept lots
  const borderMat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide });
  let borders: THREE.Mesh | null = null, bordersAt = new THREE.Vector2(Infinity, Infinity), bordersDirty = true;
  const houses = new THREE.Group();
  root.add(houses);
  const stoneMat = new THREE.MeshLambertMaterial({ color: 0x4a3690, flatShading: true }), trimMat = new THREE.MeshLambertMaterial({ color: 0xffd36e, flatShading: true, emissive: 0x4a3200 });
  const box = new THREE.BoxGeometry(1, 1, 1), screenGeo = new THREE.PlaneGeometry(1, 1);
  const screens: THREE.MeshBasicMaterial[] = [];
  let kept = new Map<string, ParcelView>(), houseTags: { tag: THREE.Sprite; x: number; z: number }[] = [];
  let aaltars: { dispose(): void }[] = [];

  const matrix = new THREE.Matrix4(), quat = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), at = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), size = new THREE.Vector3(), none = new THREE.Vector3(0, 0, 0), tint = new THREE.Color();
  const part = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, sx: number, sy: number, sz: number) => {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z); mesh.scale.set(sx, sy, sz);
    return mesh;
  };

  /** The Aaltar's pink gold glows a little by itself, so it reads as kindled under the Night sky too. */
  const kindle = (model: THREE.Object3D) => model.traverse((n) => {
    if (!(n instanceof THREE.Mesh) || !/pinkgold/i.test(n.name)) return;
    const mat = n.material as THREE.MeshStandardMaterial;
    if (mat.emissive) { mat.emissive.copy(mat.color); mat.emissiveIntensity = 0.55; }
  });

  function raiseHouses() {
    for (const aaltar of aaltars) aaltar.dispose();
    aaltars = [];
    for (const child of [...houses.children]) { houses.remove(child); child.traverse((n) => { if (n instanceof THREE.Sprite) options.disposeLabel(n); }); }
    for (const mat of screens) mat.dispose();
    screens.length = 0; houseTags = [];
    for (const lot of kept.values()) {
      // Every kept parcel shows its Aaltar, as in the old Gotchiverse: the first thing a keeper owns.
      // It stands in the middle of the lot and is only drawn; blocks may be built around it.
      if (!lot.guild) {
        const stand = new THREE.Group(), x = lot.x + lot.width / 2, z = lot.z + lot.depth / 2;
        stand.position.set(x, options.groundAt(x, z), z);
        houses.add(stand);
        // About a third of the lot's short side, between 3 and 6 blocks across; the model is 0.585 as tall as wide.
        const across = Math.min(6, Math.max(3, Math.min(lot.width, lot.depth) * 0.3));
        aaltars.push(officialModel(stand, "aaltar", across * 0.585, { onReady: kindle }));
      }
      if (!lot.link) continue;
      const house = new THREE.Group(), big = lot.guild;
      // A Guild house stands in the middle of its lot; a keeper's sign stands by the home portal, clear of the build.
      const x = big ? lot.x + lot.width / 2 : lot.x + Math.min(5, lot.width - 1.5), z = big ? lot.z + lot.depth / 2 : lot.z + 1.5, y = options.groundAt(x, z);
      const s = big ? 1 : 0.55, glow = new THREE.MeshBasicMaterial({ color: new THREE.Color().setHSL(hue(lot.link.title), 0.85, 0.62), side: THREE.DoubleSide });
      screens.push(glow);
      house.add(
        part(box, stoneMat, 0, 0.15 * s, 0, 6.4 * s, 0.3 * s, 4.2 * s),
        part(box, stoneMat, -2.5 * s, 2 * s, 0, 0.6 * s, 3.7 * s, 0.6 * s), part(box, stoneMat, 2.5 * s, 2 * s, 0, 0.6 * s, 3.7 * s, 0.6 * s),
        part(box, trimMat, 0, 4.05 * s, 0, 6.2 * s, 0.5 * s, 0.9 * s),
        part(screenGeo, glow, 0, 2.05 * s, 0, 4.3 * s, 3.2 * s, 1),
      );
      house.position.set(x, y, z);
      const tag = options.label(lot.link.title, lot.guild ? "#5ff0d0" : "#ffd36e");
      tag.position.set(0, 5.2 * s + 0.4, 0); tag.scale.multiplyScalar(big ? 1.5 : 1.1);
      house.add(tag);
      houseTags.push({ tag, x, z });
      houses.add(house);
    }
  }

  function drawBorders(x: number, z: number) {
    bordersAt.set(x, z); bordersDirty = false;
    if (borders) { root.remove(borders); borders.geometry.dispose(); borders = null; }
    // The register answers for the half the spot stands on, so the Day half shows its own lots.
    const lots = parcelsNear(x, z, BORDER_SIGHT).filter((lot: Parcel) => lot.open);
    if (!lots.length) return;
    const positions: number[] = [], colors: number[] = [], index: number[] = [], heights = new Map<number, number>();
    const ground = (px: number, pz: number) => {
      const key = px * 65536 + pz;
      let y = heights.get(key);
      if (y === undefined) { y = options.groundAt(px, pz) + 0.09; heights.set(key, y); }
      return y;
    };
    // One flat strip per block of border, laid just inside the lot so neighbours do not overlap.
    const strip = (ax: number, az: number, bx: number, bz: number, nx: number, nz: number, c: readonly number[]) => {
      const w = c[3] > 0.5 ? 0.22 : 0.12, n = positions.length / 3;
      positions.push(ax, ground(ax, az), az, bx, ground(bx, bz), bz, bx + nx * w, ground(bx, bz), bz + nz * w, ax + nx * w, ground(ax, az), az + nz * w);
      for (let k = 0; k < 4; k++) colors.push(c[0], c[1], c[2], c[3]);
      index.push(n, n + 1, n + 2, n, n + 2, n + 3);
    };
    for (const lot of lots) {
      const view = kept.get(lot.id), c = view ? (view.mine ? LOT_RGBA.mine : view.guild ? LOT_RGBA.guild : LOT_RGBA.kept) : LOT_RGBA.open;
      const x0 = lot.x, z0 = lot.z, x1 = lot.x + lot.width, z1 = lot.z + lot.depth;
      for (let px = x0; px < x1; px++) { strip(px, z0, px + 1, z0, 0, 1, c); strip(px, z1, px + 1, z1, 0, -1, c); }
      for (let pz = z0; pz < z1; pz++) { strip(x0, pz, x0, pz + 1, 1, 0, c); strip(x1, pz, x1, pz + 1, -1, 0, c); }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 4));
    geo.setIndex(index);
    borders = new THREE.Mesh(geo, borderMat);
    borders.frustumCulled = false; borders.renderOrder = 1;
    root.add(borders);
  }

  return {
    /** Server view: named portals in sight and the kept parcels nearby. */
    setView(view: RealmView) {
      const prev = new Map(stands.map((s) => [s.key, s]));
      const next: Stand[] = [];
      let changed = false;
      for (const portal of view.portals.slice(0, PORTALS)) {
        const key = portal.id + "|" + portal.name + "|" + portal.kind;
        const reused = prev.get(key);
        if (reused) {
          prev.delete(key);
          reused.portal = portal;
          next.push(reused);
        } else {
          changed = true;
          const tag = options.label(portal.name, "#" + PORTAL_HEX[portal.kind].toString(16).padStart(6, "0"));
          const y = options.groundAt(portal.x, portal.z);
          tag.position.set(portal.x, y + (portal.kind === "home" ? 3.2 : 4.1), portal.z); tag.visible = false;
          root.add(tag);
          next.push({ portal, y, turn: hue(portal.id) * Math.PI, tag, key });
        }
      }
      for (const dropped of prev.values()) { changed = true; root.remove(dropped.tag); options.disposeLabel(dropped.tag); }
      if (changed || next.length !== stands.length) standsDirty = true;
      stands = next;
      const before = [...kept.values()].map((lot) => lot.id + (lot.link?.title ?? "") + lot.mine).join("|");
      kept = new Map(view.kept.map((lot) => [lot.id, lot]));
      if (before !== [...kept.values()].map((lot) => lot.id + (lot.link?.title ?? "") + lot.mine).join("|")) { raiseHouses(); bordersDirty = true; }
    },
    update(t: number, pos: THREE.Vector3) {
      time.value = options.reducedMotion ? 0 : t;
      const animateRings = !options.reducedMotion && stands.length > 0;
      if (standsDirty || animateRings) {
        stands.forEach((stand, i) => {
          const { portal } = stand;
          const home = portal.kind === "home", s = home ? 0.72 : 1;
          size.set(s, s, s);
          if (standsDirty) {
            tint.set(PORTAL_HEX[portal.kind]);
            at.set(portal.x, stand.y + 0.12, portal.z); quat.identity();
            pads.setMatrixAt(i, matrix.compose(at, quat, size));
            beams.setMatrixAt(i, home ? matrix.compose(at, quat, none) : matrix); beams.setColorAt(i, tint);
            rings.setColorAt(i, tint);
            veils.setColorAt(i, tint);
          }
          quat.setFromAxisAngle(up, stand.turn + (options.reducedMotion ? 0 : t * 0.35));
          at.set(portal.x, stand.y + 1.75 * s + (options.reducedMotion ? 0 : Math.sin(t * 1.3 + stand.turn) * 0.07), portal.z);
          rings.setMatrixAt(i, matrix.compose(at, quat, size));
          veils.setMatrixAt(i, matrix);
        });
        pads.count = rings.count = veils.count = beams.count = stands.length;
        if (standsDirty) {
          pads.instanceMatrix.needsUpdate = true;
          beams.instanceMatrix.needsUpdate = true;
          if (beams.instanceColor) beams.instanceColor.needsUpdate = true;
          if (rings.instanceColor) rings.instanceColor.needsUpdate = true;
          if (veils.instanceColor) veils.instanceColor.needsUpdate = true;
          standsDirty = false;
        }
        rings.instanceMatrix.needsUpdate = true;
        veils.instanceMatrix.needsUpdate = true;
      }
      for (const stand of stands) {
        const { portal } = stand, far = Math.hypot(portal.x - pos.x, portal.z - pos.z);
        stand.tag.visible = far < (portal.kind === "home" ? 14 : LABEL_SIGHT) && far > 3;
      }
      beamMat.opacity = 0.16 + (options.reducedMotion ? 0 : 0.06 * Math.sin(t * 1.7));
      for (const h of houseTags) h.tag.visible = Math.hypot(h.x - pos.x, h.z - pos.z) < 90;
      if (bordersDirty || Math.hypot(pos.x - bordersAt.x, pos.z - bordersAt.y) > 14) drawBorders(pos.x, pos.z);
    },
    /** The terrain under the borders changed (chunks streamed in or blocks were edited). */
    redraw() { bordersDirty = true; },
    dispose() {
      for (const aaltar of aaltars) aaltar.dispose();
      scene.remove(root);
      for (const stand of stands) options.disposeLabel(stand.tag);
      root.traverse((n) => { if (n instanceof THREE.Sprite) options.disposeLabel(n); });
      borders?.geometry.dispose();
      for (const mesh of [pads, rings, veils, beams]) mesh.dispose();
      [padGeo, ringGeo, veilGeo, beamGeo, box, screenGeo].forEach((g) => g.dispose());
      [padMat, ringMat, veilMat, beamMat, borderMat, stoneMat, trimMat, ...screens].forEach((m) => m.dispose());
    },
  };
}
export type RealmLayer = ReturnType<typeof createRealmLayer>;
