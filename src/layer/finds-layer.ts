// Finds in the open world: Alchemica shards that return with every tide and the
// day's QGOLD coins. The list is the shared pure function the server validates
// against (gotchiverse-finds.mjs); this file only draws it, notices when the
// explorer touches one and plays the result the server confirmed.
import * as THREE from "three";
import { FIND_TOUCH, MAGNET_REACH, findsNear, type Alchemica, type Find, type RainCoin } from "../../server/layer/gotchiverse-finds.mjs";

export const ALCHEMICA_HEX: Record<Alchemica, number> = { fud: 0x3df06b, fomo: 0xff5a3c, alpha: 0x35e6ff, kek: 0xb65cff };
const QGOLD_HEX = 0xffc83d;

export type FindsState = {
  tide: number; tier: number; cap: number; count: number; taken: string[]; magnet: number; compass: boolean;
  coins: (RainCoin & { amount: number; claimed: boolean })[];
};
export type FindTouch = { id: string; coin: boolean };
export type FindRefusal = "tier" | "full";
type Spot = { x: number; y: number; z: number };
export type FindsOptions = {
  seed: number; south: boolean; phone: boolean; reducedMotion: boolean;
  /** Where a find may hover: on the drawn ground, moved out of walls and trunks; null hides it. */
  spotFor: (x: number, z: number) => Spot | null;
  onTouch: (touch: FindTouch) => void;
  onRefused: (reason: FindRefusal, tier: number) => void;
  label: (text: string, color: string) => THREE.Sprite;
  disposeLabel: (sprite: THREE.Sprite) => void;
};

const SIGHT = 104, CAPACITY = 220, COIN_CAPACITY = 48;

export function createFindsLayer(scene: THREE.Scene, options: FindsOptions) {
  const root = new THREE.Group();
  root.name = "Gotchiverse finds";
  scene.add(root);
  // A shard is a tall octahedron with a soft additive shell; colour is per instance.
  const gemGeo = new THREE.OctahedronGeometry(0.3, 0);
  gemGeo.scale(1, 1.75, 1);
  const gemMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const shellMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.26, blending: THREE.AdditiveBlending, depthWrite: false });
  const gems = new THREE.InstancedMesh(gemGeo, gemMat, CAPACITY), shells = new THREE.InstancedMesh(gemGeo, shellMat, CAPACITY);
  const coinGeo = new THREE.CylinderGeometry(0.44, 0.44, 0.1, 16);
  coinGeo.rotateX(Math.PI / 2);
  const coinMat = new THREE.MeshLambertMaterial({ color: QGOLD_HEX, emissive: 0x7a4a00 });
  const coins = new THREE.InstancedMesh(coinGeo, coinMat, COIN_CAPACITY);
  // A coin is rare, so a tall beam marks it from far away.
  const beamGeo = new THREE.CylinderGeometry(0.1, 0.34, 9, 8, 1, true);
  beamGeo.translate(0, 4.5, 0);
  const beamMat = new THREE.MeshBasicMaterial({ color: QGOLD_HEX, transparent: true, opacity: 0.3, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const beams = new THREE.InstancedMesh(beamGeo, beamMat, COIN_CAPACITY);
  for (const mesh of [gems, shells, coins, beams]) { mesh.frustumCulled = false; mesh.count = 0; root.add(mesh); }
  shells.renderOrder = 2; beams.renderOrder = 2;

  type Item = { id: string; coin: boolean; find?: Find; amount?: number; spot: Spot; phase: number; state: "idle" | "flying" | "pending"; since: number; refusedUntil: number };
  const items = new Map<string, Item>();
  const hidden = new Set<string>(); // collected this session, before the server list catches up
  let state: FindsState | null = null, dirty = true, lastX = Infinity, lastZ = Infinity, lastRefusal = 0;
  const effects: { points?: THREE.Points; sprite?: THREE.Sprite; born: number; life: number; velocity?: Float32Array }[] = [];
  const matrix = new THREE.Matrix4(), quat = new THREE.Quaternion(), scale = new THREE.Vector3(), at = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), tint = new THREE.Color();
  const grey = new THREE.Color(0x7a7396), pale = new THREE.Color(0xe6dcff);
  const phaseOf = (id: string) => { let h = 0; for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) | 0; return (h >>> 0) / 4294967296 * 6.283; };

  function refresh(x: number, z: number) {
    lastX = x; lastZ = z; dirty = false;
    if (!state) { items.clear(); return; }
    const taken = new Set(state.taken), keep = new Set<string>();
    for (const find of findsNear(options.seed, state.tide, x, z, SIGHT, !options.south)) {
      if (taken.has(find.id) || hidden.has(find.id)) continue;
      keep.add(find.id);
      if (items.has(find.id)) continue;
      const spot = options.spotFor(find.x, find.z);
      if (spot) items.set(find.id, { id: find.id, coin: false, find, spot, phase: phaseOf(find.id), state: "idle", since: 0, refusedUntil: 0 });
    }
    for (const coin of state.coins) {
      if (coin.claimed || hidden.has(coin.id) || Math.hypot(coin.x - x, coin.z - z) > SIGHT * 2.2) continue;
      keep.add(coin.id);
      if (items.has(coin.id)) continue;
      const spot = options.spotFor(coin.x, coin.z);
      if (spot) items.set(coin.id, { id: coin.id, coin: true, amount: coin.amount, spot, phase: phaseOf(coin.id), state: "idle", since: 0, refusedUntil: 0 });
    }
    for (const [id, item] of items) if (!keep.has(id) && item.state === "idle") items.delete(id);
  }

  function burst(spot: Spot, hex: number, text: string) {
    const n = options.reducedMotion ? 0 : 16;
    if (n) {
      const positions = new Float32Array(n * 3), velocity = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2, lift = 1.2 + Math.random() * 2.2, out = 0.9 + Math.random() * 1.6;
        positions.set([spot.x, spot.y, spot.z], i * 3);
        velocity.set([Math.cos(a) * out, lift, Math.sin(a) * out], i * 3);
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
      const points = new THREE.Points(geo, new THREE.PointsMaterial({ color: hex, size: 0.2, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
      points.frustumCulled = false;
      root.add(points);
      effects.push({ points, born: performance.now(), life: 650, velocity });
    }
    const sprite = options.label(text, "#" + hex.toString(16).padStart(6, "0"));
    sprite.position.set(spot.x, spot.y + 1.1, spot.z);
    root.add(sprite);
    effects.push({ sprite, born: performance.now(), life: 1300 });
  }

  return {
    /** Server view of the tide, the satchel and today's coins. */
    setState(next: FindsState) {
      const tideChanged = state?.tide !== next.tide;
      state = next;
      if (tideChanged) { hidden.clear(); items.clear(); }
      for (const id of next.taken) hidden.delete(id);
      dirty = true;
    },
    /** Result of a pick-up the server answered: gained is null when it refused. */
    settle(id: string, gained: Record<string, number> | null) {
      const item = items.get(id);
      if (!item) return;
      // A refusal is rare (the browser checks tier and satchel first): put it back and try again shortly.
      if (!gained) { item.state = "idle"; item.refusedUntil = performance.now() + 2500; return; }
      hidden.add(id);
      items.delete(id);
      const [kind, amount] = Object.entries(gained)[0] ?? [];
      if (kind) burst(item.spot, kind === "qgold" ? QGOLD_HEX : ALCHEMICA_HEX[kind as Alchemica] ?? 0xffffff, "+" + amount + " " + (kind === "qgold" ? "QGOLD" : kind.toUpperCase()));
    },
    update(t: number, pos: THREE.Vector3, chest: THREE.Vector3) {
      if (dirty || Math.hypot(pos.x - lastX, pos.z - lastZ) > 10) refresh(pos.x, pos.z);
      const now = performance.now(), reach = FIND_TOUCH + (state?.magnet ?? 0) * MAGNET_REACH;
      let g = 0, c = 0;
      for (const item of items.values()) {
        const { spot } = item, dx = spot.x - pos.x, dz = spot.z - pos.z, flat = Math.hypot(dx, dz), near = flat < reach && Math.abs(spot.y - pos.y) < 3.2;
        const bob = options.reducedMotion ? 0 : Math.sin(t * 2.1 + item.phase) * 0.14, spin = options.reducedMotion ? item.phase : t * (item.coin ? 2.6 : 1.3) + item.phase;
        let size = 1;
        at.set(spot.x, spot.y + 1.05 + bob, spot.z);
        if (item.state === "flying") {
          const k = Math.min(1, (now - item.since) / 220);
          at.lerp(chest, k * k); size = 1 - 0.7 * k;
          if (k >= 1) item.state = "pending";
        }
        if (item.state === "pending") {
          // The explorer already holds it; if the server never answers, put it back.
          if (now - item.since > 6000) { item.state = "idle"; item.refusedUntil = now + 8000; }
          continue;
        }
        quat.setFromAxisAngle(up, spin);
        if (item.coin) {
          if (c >= COIN_CAPACITY) continue;
          scale.setScalar(size);
          coins.setMatrixAt(c, matrix.compose(at, quat, scale));
          at.y = spot.y; scale.set(1, 1, 1);
          beams.setMatrixAt(c, matrix.compose(at, quat.identity(), scale));
          c++;
          if (near && item.state === "idle" && now > item.refusedUntil) { item.state = "flying"; item.since = now; options.onTouch({ id: item.id, coin: true }); }
          continue;
        }
        if (g >= CAPACITY) continue;
        const find = item.find!, sealed = !!state && find.tier > state.tier;
        tint.set(ALCHEMICA_HEX[find.kind]);
        if (sealed) { tint.lerp(grey, 0.72); size *= 0.72; }
        else if (find.rare) { tint.lerp(pale, 0.35); size *= 1.25 + 0.12 * Math.sin(t * 5 + item.phase); }
        scale.setScalar(size);
        gems.setMatrixAt(g, matrix.compose(at, quat, scale)); gems.setColorAt(g, tint);
        scale.setScalar(size * (1.55 + 0.12 * Math.sin(t * 3 + item.phase)));
        shells.setMatrixAt(g, matrix.compose(at, quat, scale)); shells.setColorAt(g, sealed ? tint.multiplyScalar(0.35) : tint);
        g++;
        if (!near || item.state !== "idle" || now < item.refusedUntil) continue;
        const refusal: FindRefusal | null = sealed ? "tier" : state && state.count >= state.cap ? "full" : null;
        if (refusal) {
          item.refusedUntil = now + 15_000;
          if (now - lastRefusal > 6000) { lastRefusal = now; options.onRefused(refusal, find.tier); }
          continue;
        }
        item.state = "flying"; item.since = now;
        options.onTouch({ id: item.id, coin: false });
      }
      const hadGems = gems.count > 0, hadCoins = coins.count > 0;
      gems.count = shells.count = g; coins.count = beams.count = c;
      if (g > 0 || hadGems) {
        gems.instanceMatrix.needsUpdate = shells.instanceMatrix.needsUpdate = true;
        if (gems.instanceColor) gems.instanceColor.needsUpdate = true;
        if (shells.instanceColor) shells.instanceColor.needsUpdate = true;
      }
      if (c > 0 || hadCoins) {
        coins.instanceMatrix.needsUpdate = beams.instanceMatrix.needsUpdate = true;
      }
      beamMat.opacity = 0.24 + 0.08 * Math.sin(t * 2.4);
      for (let i = effects.length - 1; i >= 0; i--) {
        const e = effects[i], age = (now - e.born) / e.life;
        if (age >= 1) {
          if (e.points) { root.remove(e.points); e.points.geometry.dispose(); (e.points.material as THREE.Material).dispose(); }
          if (e.sprite) { root.remove(e.sprite); options.disposeLabel(e.sprite); }
          effects.splice(i, 1);
          continue;
        }
        if (e.points && e.velocity) {
          const p = e.points.geometry.getAttribute("position") as THREE.BufferAttribute, step = 0.016;
          for (let k = 0; k < p.count; k++) { e.velocity[k * 3 + 1] -= 6 * step; p.setXYZ(k, p.getX(k) + e.velocity[k * 3] * step, p.getY(k) + e.velocity[k * 3 + 1] * step, p.getZ(k) + e.velocity[k * 3 + 2] * step); }
          p.needsUpdate = true;
          (e.points.material as THREE.PointsMaterial).opacity = 1 - age;
        }
        if (e.sprite) { e.sprite.position.y += 0.014; e.sprite.material.opacity = age < 0.6 ? 1 : 1 - (age - 0.6) / 0.4; }
      }
    },
    /** Nearest unclaimed coin of today, for the coin compass. */
    nearestCoin(x: number, z: number) {
      let best: { x: number; z: number; distance: number } | null = null;
      for (const coin of state?.coins ?? []) {
        if (coin.claimed || hidden.has(coin.id)) continue;
        const distance = Math.hypot(coin.x - x, coin.z - z);
        if (!best || distance < best.distance) best = { x: coin.x, z: coin.z, distance };
      }
      return best;
    },
    count: () => items.size,
    dispose() {
      scene.remove(root);
      for (const e of effects) { e.points?.geometry.dispose(); (e.points?.material as THREE.Material | undefined)?.dispose(); if (e.sprite) options.disposeLabel(e.sprite); }
      for (const mesh of [gems, shells, coins, beams]) mesh.dispose();
      [gemGeo, coinGeo, beamGeo].forEach((x) => x.dispose());
      [gemMat, shellMat, coinMat, beamMat].forEach((x) => x.dispose());
    },
  };
}
export type FindsLayer = ReturnType<typeof createFindsLayer>;
