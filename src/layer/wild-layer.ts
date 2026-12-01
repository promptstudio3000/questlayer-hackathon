// The living land in the open world: dwellers who stroll round their doorsteps,
// Lickquidators on their beats and the cairns of a survey. Who lives where is the
// shared pure function the server validates against (gotchiverse-wild.mjs); this
// file draws them, notices a touch and plays what the server confirmed. A Lickquidator
// that hunts the explorer (Tier 2 and 3 land, gotchiverse-pouch.mjs) is drawn where the
// presence check last put it, closing in between the answers as the server moves it.
import * as THREE from "three";
import {
  BONK_TOUCH, MARK_REACH, TALK_TOUCH, dwellerSpot, dwellersNear, lickById, lickSpot, licksNear,
  type Dweller, type Lick, type LickMark, type Survey,
} from "../../server/layer/gotchiverse-wild.mjs";
import { SPAWN } from "../../server/layer/gotchiverse-estate.mjs";
import { HUNT, type HuntView } from "../../server/layer/gotchiverse-pouch.mjs";
import { officialModel } from "./official-models";

export type WildState = {
  day: string; tide: number; tier: number; licks: Record<string, LickMark>; epic: Survey | null;
  /** Dwellers whose errand is done today, whether more errands or surveys may be taken, and who waits for a letter. */
  done: string[]; errandsOpen: boolean; surveysOpen: boolean; letterFor: string | null;
  /** Gotchis the explorer set free in Portal Run (a Guild game); they float in the Guild yard by Lantern Court. */
  guests: string[];
};
type Spot = { x: number; y: number; z: number };
export type WildOptions = {
  seed: number; phone: boolean; reducedMotion: boolean;
  /** Where a creature may stand near a column: on the drawn ground, clear of walls; null hides it. */
  spotFor: (x: number, z: number) => Spot | null;
  groundAt: (x: number, z: number) => number;
  onBonk: (id: string) => void;
  onCairn: (n: number) => void;
  label: (text: string, color: string) => THREE.Sprite;
  disposeLabel: (sprite: THREE.Sprite) => void;
};

const ROLE_HEX: Record<Dweller["role"], number> = { forager: 0x3df06b, prospector: 0xff7a3c, fisher: 0x35e6ff, stargazer: 0xb65cff, courier: 0xffd36e, shepherd: 0xfff1c1, cartographer: 0xff8ad8 };
const hex = (n: number) => "#" + n.toString(16).padStart(6, "0");

export function createWildLayer(scene: THREE.Scene, options: WildOptions) {
  const root = new THREE.Group();
  root.name = "Gotchiverse dwellers";
  scene.add(root);
  const FOLK = options.phone ? 4 : 6, PROWLERS = options.phone ? 3 : 5, FOLK_SIGHT = 78, LICK_SIGHT = 104;
  const hatGeo = new THREE.ConeGeometry(0.34, 0.5, 6), bandGeo = new THREE.CylinderGeometry(0.46, 0.46, 0.08, 10);
  const noteGeo = new THREE.OctahedronGeometry(0.2, 0);
  const noteMat = new THREE.MeshBasicMaterial({ color: 0xffe14d });
  const bodyGeo = new THREE.SphereGeometry(0.7, 10, 8), bodyMat = new THREE.MeshLambertMaterial({ color: 0x6a3fd0 });
  const stoneGeo = new THREE.DodecahedronGeometry(0.5, 0), stoneMat = new THREE.MeshLambertMaterial({ color: 0xb9a8d8 }), doneMat = new THREE.MeshLambertMaterial({ color: 0x5ff0d0, emissive: 0x1a6a58 });
  const beamGeo = new THREE.CylinderGeometry(0.08, 0.3, 14, 6, 1, true);
  beamGeo.translate(0, 7, 0);
  const beamMat = new THREE.MeshBasicMaterial({ color: 0xff8ad8, transparent: true, opacity: 0.26, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const hatMats = new Map<number, THREE.MeshLambertMaterial>();
  const hatMat = (color: number) => { let m = hatMats.get(color); if (!m) hatMats.set(color, m = new THREE.MeshLambertMaterial({ color, emissive: new THREE.Color(color).multiplyScalar(0.18) })); return m; };

  type Folk = { dweller: Dweller; base: Spot; group: THREE.Group; model: { dispose(): void }; tag: THREE.Sprite; note: THREE.Mesh; yaw: number };
  type Prowler = { lick: Lick; group: THREE.Group; model: { dispose(): void }; tag: THREE.Sprite; fallback: THREE.Mesh; popped: number; lastTouch: number; spin: number; placed: boolean; ring: THREE.Mesh; tongue: THREE.Mesh; loot: THREE.Mesh; lash: number };
  const folk = new Map<string, Folk>(), prowlers = new Map<string, Prowler>();
  type Guest = { name: string; group: THREE.Group; model: { dispose(): void }; tag: THREE.Sprite; base: Spot; phase: number; yaw: number };
  let guests: Guest[] = [], wanted: string[] = [], seatedFor = "";
  const sparkMat = new THREE.MeshBasicMaterial({ color: 0x9dffb8 });
  // The hunt: a ring of the lick's reach on the ground, the long tongue, and a glowing purse on the one that swallowed half the pouch.
  const ringGeo = new THREE.RingGeometry(HUNT.reach - 0.18, HUNT.reach, 40);
  ringGeo.rotateX(-Math.PI / 2);
  const ringMat = new THREE.MeshBasicMaterial({ color: 0xff4fa3, transparent: true, opacity: 0.35, depthWrite: false, side: THREE.DoubleSide });
  const tongueGeo = new THREE.BoxGeometry(0.22, 0.12, 1);
  tongueGeo.translate(0, 0, 0.5);
  const tongueMat = new THREE.MeshBasicMaterial({ color: 0xff4fa3 });
  const lootMat = new THREE.MeshBasicMaterial({ color: 0xffd36e });
  let hunt: HuntView | null = null, huntAt = 0;
  const hunters = new Map<string, { x: number; z: number; tell: number | null }>();
  /** The Guild yard: a ring of places east of the Lantern Court spawn; a place on a wall is skipped. */
  const YARD = { x: SPAWN.night.x + 9, z: SPAWN.night.z + 4 };
  function yardSpots(count: number) {
    const out: Spot[] = [], centre = YARD;
    for (const radius of [4.5, 6.5, 8.5]) for (let i = 0; i < 8 && out.length < count; i++) {
      const a = (i / 8) * Math.PI * 2 + radius, spot = options.spotFor(centre.x + Math.cos(a) * radius, centre.z + Math.sin(a) * radius);
      if (spot && out.every((o) => Math.hypot(o.x - spot.x, o.z - spot.z) > 2.2)) out.push(spot);
    }
    return out;
  }
  /** Seats the wanted guests once the yard's ground is drawn (the explorer is near); a place is found again when the list changes. */
  function seatGuests(pos: THREE.Vector3) {
    const names = wanted;
    if (names.join("|") === seatedFor || Math.hypot(pos.x - YARD.x, pos.z - YARD.z) > 60) return;
    const spots = yardSpots(names.length);
    if (names.length && !spots.length) return;
    seatedFor = names.join("|");
    for (const g of guests) { g.model.dispose(); options.disposeLabel(g.tag); root.remove(g.group); }
    guests = names.slice(0, spots.length).map((name, n) => {
      const group = new THREE.Group(), base = spots[n];
      const model = officialModel(group, "starter", 1.25, { floor: 0.55 });
      const spark = new THREE.Mesh(noteGeo, sparkMat);
      spark.position.y = 2.75; spark.scale.setScalar(0.7);
      const tag = options.label(name, "#9dffb8");
      tag.position.y = 2.35;
      group.add(spark, tag);
      group.position.set(base.x, base.y, base.z);
      root.add(group);
      return { name, group, model, tag, base, phase: n * 1.7, yaw: 0 };
    });
  }
  let cairns: { n: number; group: THREE.Group; tag: THREE.Sprite; stones: THREE.Mesh[]; x: number; z: number; done: boolean; lastTouch: number }[] = [];
  let state: WildState | null = null, scanned = -Infinity, lastX = Infinity, lastZ = Infinity;
  const hits = new Map<string, LickMark>(), goal = new THREE.Vector3();

  function addFolk(dweller: Dweller) {
    const base = options.spotFor(dweller.x, dweller.z);
    if (!base) return;
    const group = new THREE.Group(), color = ROLE_HEX[dweller.role];
    const model = officialModel(group, "starter", 1.5, { floor: 0.34 });
    const hat = new THREE.Mesh(hatGeo, hatMat(color)), band = new THREE.Mesh(bandGeo, hatMat(color));
    hat.position.y = 2.2; band.position.y = 1.96;
    const note = new THREE.Mesh(noteGeo, noteMat);
    note.position.y = 3.25;
    const tag = options.label(dweller.name, hex(color));
    tag.position.y = 2.85;
    group.add(hat, band, note, tag);
    group.position.set(base.x, base.y, base.z);
    root.add(group);
    folk.set(dweller.id, { dweller, base, group, model, tag, note, yaw: 0 });
  }
  function addProwler(lick: Lick) {
    const group = new THREE.Group();
    const fallback = new THREE.Mesh(bodyGeo, bodyMat);
    fallback.position.y = 0.8;
    group.add(fallback);
    const model = officialModel(group, lick.kind === "speedy" ? "lick-speedy" : "lick-soldier", lick.kind === "speedy" ? 1.7 : 2.0, { onReady() { fallback.visible = false; } });
    const tag = options.label(lick.tier > 1 ? "Lickquidator · Tier " + lick.tier : "Lickquidator", lick.tier === 1 ? "#7bea9a" : lick.tier === 2 ? "#ffd36e" : "#ff7a7a");
    tag.position.y = 2.7;
    const ring = new THREE.Mesh(ringGeo, ringMat), tongue = new THREE.Mesh(tongueGeo, tongueMat), loot = new THREE.Mesh(noteGeo, lootMat);
    ring.position.y = 0.06; ring.visible = false;
    tongue.position.set(0, 1.05, 0.5); tongue.visible = false;
    loot.position.y = 3.2; loot.scale.setScalar(1.3); loot.visible = false;
    group.add(tag, ring, tongue, loot);
    root.add(group);
    prowlers.set(lick.id, { lick, group, model, tag, fallback, popped: 0, lastTouch: 0, spin: 0, placed: false, ring, tongue, loot, lash: 0 });
  }
  const dropFolk = (id: string) => { const f = folk.get(id); if (!f) return; f.model.dispose(); options.disposeLabel(f.tag); root.remove(f.group); folk.delete(id); };
  const dropProwler = (id: string) => { const p = prowlers.get(id); if (!p) return; p.model.dispose(); options.disposeLabel(p.tag); root.remove(p.group); prowlers.delete(id); };

  function raiseCairns() {
    for (const c of cairns) { options.disposeLabel(c.tag); root.remove(c.group); }
    cairns = (state?.epic?.marks ?? []).map((mark) => {
      const group = new THREE.Group(), stones: THREE.Mesh[] = [];
      [[0, 0.4, 0, 1.25], [0.06, 1.1, -0.04, 0.9], [-0.04, 1.62, 0.05, 0.6]].forEach(([x, y, z, s]) => {
        const stone = new THREE.Mesh(stoneGeo, mark.done ? doneMat : stoneMat);
        stone.position.set(x, y, z); stone.scale.setScalar(s); stone.rotation.y = s * 2.1;
        stones.push(stone); group.add(stone);
      });
      if (!mark.done) group.add(new THREE.Mesh(beamGeo, beamMat));
      const tag = options.label(mark.done ? mark.name + " ✓" : mark.name, mark.done ? "#5ff0d0" : "#ff8ad8");
      tag.position.y = 3; group.add(tag);
      group.position.set(mark.x, options.groundAt(mark.x, mark.z), mark.z);
      root.add(group);
      return { n: mark.n, group, tag, stones, x: mark.x, z: mark.z, done: mark.done, lastTouch: 0 };
    });
  }

  /** Keeps the nearest few of each kind in the scene. */
  function scan(pos: THREE.Vector3) {
    const near = dwellersNear(options.seed, pos.x, pos.z, FOLK_SIGHT)
      .sort((a, b) => Math.hypot(a.x - pos.x, a.z - pos.z) - Math.hypot(b.x - pos.x, b.z - pos.z)).slice(0, FOLK);
    const keep = new Set(near.map((d) => d.id));
    for (const id of [...folk.keys()]) if (!keep.has(id)) dropFolk(id);
    for (const d of near) if (!folk.has(d.id)) addFolk(d);
    seatGuests(pos);
    if (!state) return;
    const beat = licksNear(options.seed, state.tide, pos.x, pos.z, LICK_SIGHT).filter((l) => !hits.get(l.id)?.gone)
      .sort((a, b) => Math.hypot(a.x - pos.x, a.z - pos.z) - Math.hypot(b.x - pos.x, b.z - pos.z)).slice(0, PROWLERS);
    const stay = new Set(beat.map((l) => l.id));
    // A hunter is kept in the scene however far it chased; so is the one that holds the swallowed half.
    for (const [id, p] of prowlers) if (!stay.has(id) && !p.popped && !hunters.has(id) && hunt?.spill?.lick !== id) dropProwler(id);
    for (const l of beat) if (!prowlers.has(l.id)) addProwler(l);
    for (const id of hunters.keys()) if (!prowlers.has(id)) { const l = lickById(options.seed, id); if (l) addProwler(l); }
  }

  return {
    setState(next: WildState) {
      const fresh = !state || state.tide !== next.tide, epicKey = (s: WildState | null) => s?.epic ? s.epic.from + s.epic.marks.map((m) => +m.done).join("") : "";
      const cairnsChanged = epicKey(state) !== epicKey(next);
      state = next;
      wanted = next.guests ?? [];
      if (wanted.join("|") !== seatedFor) scanned = -Infinity;
      // The server's count wins, except for a bonk it has not yet heard of.
      for (const [id, mark] of Object.entries(next.licks)) { const mine = hits.get(id); if (!mine || mark.hits >= mine.hits) hits.set(id, { ...mark }); }
      if (cairnsChanged) raiseCairns();
      if (fresh) scanned = -Infinity;
    },
    /** The hunt as the presence check answered it (null: nothing hunts here). */
    setHunt(next: HuntView | null) {
      const now = performance.now();
      hunt = next; huntAt = now;
      const keep = new Set(next?.hunters.map((h) => h.id) ?? []);
      for (const id of [...hunters.keys()]) if (!keep.has(id)) hunters.delete(id);
      for (const h of next?.hunters ?? []) {
        const mine = hunters.get(h.id);
        // The tell is timed from now; a lick told earlier lashes when it ends.
        hunters.set(h.id, { x: h.x, z: h.z, tell: h.tell === null ? null : now + h.tell });
        if (!mine) scanned = -Infinity;
      }
    },
    /** The server's answer to a bonk: the Lickquidator leaps on, or pops out of the realm. */
    settleBonk(id: string, count: number, gone: boolean) {
      hunters.delete(id);
      hits.set(id, { hits: count, at: Date.now(), gone });
      const p = prowlers.get(id);
      if (p) { p.spin = 1; if (gone) p.popped = performance.now(); }
    },
    /** The dweller close enough to talk to, with what the note over the head means. */
    nearestDweller(x: number, z: number): Dweller | null {
      let best: Dweller | null = null, far = TALK_TOUCH;
      for (const f of folk.values()) { const d = Math.hypot(f.group.position.x - x, f.group.position.z - z); if (d < far) { far = d; best = f.dweller; } }
      return best;
    },
    update(t: number, pos: THREE.Vector3) {
      const moved = Math.hypot(pos.x - lastX, pos.z - lastZ);
      if (moved > 10 || (moved > 0.75 && t - scanned > 1.2) || t - scanned > 5.0) { scanned = t; lastX = pos.x; lastZ = pos.z; scan(pos); }
      const clock = Date.now() / 1000, still = options.reducedMotion;
      for (const f of folk.values()) {
        const far = Math.hypot(f.group.position.x - pos.x, f.group.position.z - pos.z), stroll = dwellerSpot(f.dweller, still ? 0 : clock);
        const x = f.base.x + (stroll.x - f.dweller.x), z = f.base.z + (stroll.z - f.dweller.z);
        // A dweller stops and turns to whoever comes close.
        if (far > 7) f.group.position.set(x, options.groundAt(x, z), z);
        const want = far > 7 ? stroll.heading : Math.atan2(pos.x - f.group.position.x, pos.z - f.group.position.z);
        let turn = want - f.yaw;
        turn = Math.atan2(Math.sin(turn), Math.cos(turn));
        f.yaw += turn * 0.12;
        f.group.rotation.y = f.yaw;
        const open = !!state && (f.dweller.role === "cartographer" ? state.surveysOpen && state.tier >= f.dweller.tier : state.errandsOpen && !state.done.includes(f.dweller.id));
        f.note.visible = state?.letterFor === f.dweller.id || open;
        f.note.position.y = 3.25 + (still ? 0 : Math.sin(t * 2.4 + f.dweller.phase) * 0.09);
        f.note.rotation.y = still ? 0 : t * 1.6;
        f.tag.visible = far < 42;
      }
      const now = performance.now();
      for (const [id, p] of prowlers) {
        if (p.popped) {
          const age = (now - p.popped) / 320;
          if (age >= 1) { dropProwler(id); continue; }
          p.group.scale.setScalar(1 - age); p.group.position.y += 0.05; p.group.rotation.y += 0.5;
          continue;
        }
        const mark = hits.get(id), hunter = hunters.get(id);
        let spot = lickSpot(p.lick, clock, mark?.hits ?? 0);
        if (hunter) {
          // Between two answers it keeps closing in, as the server moves it, never nearer than HUNT.keep.
          const dx = pos.x - hunter.x, dz = pos.z - hunter.z, d = Math.hypot(dx, dz), since = Math.min(0.7, (now - huntAt) / 1000);
          const stride = Math.max(0, Math.min((HUNT.speed[p.lick.kind] ?? HUNT.speed.soldier) * since, d - HUNT.keep));
          spot = { x: hunter.x + (d ? (dx / d) * stride : 0), z: hunter.z + (d ? (dz / d) * stride : 0), heading: Math.atan2(dx, dz) };
        }
        const telling = !!hunter && hunter.tell !== null && now < hunter.tell;
        if (hunter && hunter.tell !== null && now >= hunter.tell) { hunter.tell = null; p.lash = now; }
        const y = options.groundAt(spot.x, spot.z) + (still ? 0 : Math.abs(Math.sin(t * (telling ? 16 : p.lick.kind === "speedy" ? 9 : 5) + p.lick.phase)) * (telling ? 0.06 : 0.12));
        // A leap is flown, not teleported: the body glides to its new place on the beat.
        p.group.position.lerp(goal.set(spot.x, y, spot.z), p.placed ? (hunter ? 0.35 : 0.22) : 1);
        p.placed = true;
        p.spin = Math.max(0, p.spin - 0.06);
        p.group.rotation.y = spot.heading + p.spin * Math.PI * 4;
        // While it hunts its reach shows on the ground; the tell lights it up; the lick lashes the tongue out.
        p.ring.visible = !!hunter;
        const lashing = now - p.lash < 260;
        p.tongue.visible = telling || lashing;
        p.tongue.scale.z = lashing ? HUNT.reach : telling ? 0.6 + (still ? 0 : 0.25 * Math.sin(t * 20)) : 0.6;
        p.loot.visible = hunt?.spill?.lick === id;
        if (p.loot.visible) { p.loot.rotation.y = still ? 0 : t * 2.2; p.loot.position.y = 3.2 + (still ? 0 : Math.sin(t * 3) * 0.12); }
        const far = Math.hypot(p.group.position.x - pos.x, p.group.position.z - pos.z);
        p.tag.visible = far < 46;
        if (far <= BONK_TOUCH && Math.abs(p.group.position.y - pos.y) < 4 && now - p.lastTouch > 650) { p.lastTouch = now; options.onBonk(id); }
      }
      for (const c of cairns) {
        if (c.done) continue;
        if (Math.hypot(c.x - pos.x, c.z - pos.z) <= MARK_REACH - 5 && now - c.lastTouch > 2500) { c.lastTouch = now; options.onCairn(c.n); }
      }
      // The freed gotchis float by the yard and turn to their rescuer when it comes near.
      for (const g of guests) {
        const far = Math.hypot(g.base.x - pos.x, g.base.z - pos.z);
        g.group.position.y = g.base.y + (still ? 0 : Math.sin(t * 1.8 + g.phase) * 0.14);
        const want = far < 9 ? Math.atan2(pos.x - g.base.x, pos.z - g.base.z) : g.phase + (still ? 0 : t * 0.25);
        let turn = want - g.yaw;
        turn = Math.atan2(Math.sin(turn), Math.cos(turn));
        g.yaw += turn * 0.08;
        g.group.rotation.y = g.yaw;
        g.tag.visible = far < 40;
      }
      beamMat.opacity = 0.2 + (still ? 0 : 0.08 * Math.sin(t * 1.9));
      const glowing = [...hunters.values()].some((h) => h.tell !== null && now < h.tell);
      ringMat.opacity = glowing ? 0.55 + (still ? 0.2 : 0.25 * Math.sin(t * 18)) : 0.28;
    },
    dispose() {
      for (const id of [...folk.keys()]) dropFolk(id);
      for (const id of [...prowlers.keys()]) dropProwler(id);
      for (const c of cairns) options.disposeLabel(c.tag);
      for (const g of guests) { g.model.dispose(); options.disposeLabel(g.tag); }
      scene.remove(root);
      [hatGeo, bandGeo, noteGeo, bodyGeo, stoneGeo, beamGeo, ringGeo, tongueGeo].forEach((g) => g.dispose());
      [noteMat, bodyMat, stoneMat, doneMat, beamMat, sparkMat, ringMat, tongueMat, lootMat, ...hatMats.values()].forEach((m) => m.dispose());
    },
  };
}
