// Pixel art and drawing of Gate Siege, the defence of the Great Battle. It shares the
// sprites of Portal Watch (watch-art.ts) and adds the stone, the Prism, the Chime and the
// four new Lickquidators; every sprite is a small grid of letters drawn here. The field
// stands upright on a phone and lies on its side on a wide, short screen.
import {
  FOES, PORTAL, RIFT, SIEGE, TOWERS, boostAt, centreOf,
  type SiegeFoeType, type SiegePurse, type SiegeRun, type SiegeSpot, type SiegeTowerType,
} from "../../../server/layer/siege-game.mjs";
import type { Alchemica } from "../../../server/layer/gotchiverse-finds.mjs";
import { LICK, LICK_BODY, SHARD_COLOUR, sprite, type Sprite } from "./hop-art";
import { createWatchArt } from "./watch-art";

const PRISM = [
  "................",
  ".......dd.......",
  "......dwad......",
  ".....dwaaad.....",
  ".....dwaaAd.....",
  "....dwaaaAAd....",
  "....dwaaAAAd....",
  ".....dwaAAd.....",
  "......dAAd......",
  ".......dd.......",
  "....dddddddd....",
  "...dgggggggGd...",
  "...dgGggggGgd...",
  "..dgggGggGgggd..",
  "..dGggggggggGd..",
  "..dddddddddddd..",
];
const CHIME = [
  "................",
  ".......dd.......",
  "......dkkd......",
  ".....dkKKkd.....",
  "....dkKwwKkd....",
  "....dkKKKKkd....",
  "....dkkkkkkd....",
  "...dkkkkkkkkd...",
  "...ddddddddddd..",
  ".......dd.......",
  "......dyyd......",
  "....dddddddd....",
  "...dgGggggGgd...",
  "..dgggGggGgggd..",
  "..dGggggggggGd..",
  "..dddddddddddd..",
];
const STONE = [
  "................",
  "................",
  "...dddddddddd...",
  "..dGGGGgggGGGd..",
  "..dGgggggggggd..",
  ".dGggGgggggGgd..",
  ".dgggggggGgggGd.",
  ".dgGggggggggggd.",
  ".dggggGgggggGgd.",
  ".dGgggggggGgggd.",
  ".dgggGgggggggGd.",
  "..dggggggGgggd..",
  "..dsssssssssd...",
  "...dddddddddd...",
  "................",
  "................",
];
// A Gulpwing is a Lickquidator with wings; a Splitmaw shows the seam it will split along.
const WINGS = ["ww............ww", "wWw..........wWw", ".wWw........wWw.", "..ww........ww.."];
const GULPWING = [...LICK.slice(0, 6), ...LICK.slice(6, 10).map((row, i) => WINGS[i].split("").map((c, j) => (c === "." ? row[j] : c)).join("")), ...LICK.slice(10)];
const SPLITMAW = LICK.map((row, i) => (i > 2 && i < 14 ? row.slice(0, 7) + (row[7] === "." ? "." : "s") + row.slice(8) : row));

export type SiegeArt = ReturnType<typeof createWatchArt> & { stone: Sprite; towers: Record<SiegeTowerType, Sprite>; foes: Record<SiegeFoeType, Sprite> };
export function createSiegeArt(): SiegeArt {
  const watch = createWatchArt(), base = { d: "#160b2e", g: "#6f6a8c", G: "#9a94bd" };
  return {
    ...watch,
    stone: sprite(STONE, { d: "#160b2e", g: "#5d5878", G: "#8c86ad", s: "#3a3552" }),
    towers: {
      ...watch.towers,
      prism: sprite(PRISM, { ...base, w: "#e9fdff", a: "#35e6ff", A: "#0b7f92" }),
      chime: sprite(CHIME, { ...base, k: "#b65cff", K: "#ecd4ff", w: "#ffffff", y: "#ffd35a" }),
    },
    foes: {
      ...watch.foes,
      flyer: sprite(GULPWING, { ...LICK_BODY, k: "#1f9fb0", l: "#6fe3f0", w: "#e9fdff", W: "#9fdfff" }),
      hidden: sprite(LICK, { ...LICK_BODY, k: "#3b3456", l: "#5f5684", y: "#9a94bd" }),
      healer: sprite(LICK, { ...LICK_BODY, k: "#2f9d55", l: "#7fe39d", y: "#ffd35a" }),
      splitter: sprite(SPLITMAW, { ...LICK_BODY, k: "#c46a1c", l: "#ffb15c", s: "#2a1206" }),
    },
  };
}
const FOE_SIZE: Record<SiegeFoeType, number> = { lickling: 0.38, lick: 0.58, runner: 0.5, brute: 0.76, flyer: 0.6, hidden: 0.58, healer: 0.62, splitter: 0.66, king: 1.04 };
export const TOWER_COLOUR: Record<SiegeTowerType, string> = { thrower: SHARD_COLOUR.fud, burner: SHARD_COLOUR.fomo, prism: SHARD_COLOUR.alpha, chime: SHARD_COLOUR.kek };

/** How the field sits on the canvas. On a wide, short canvas it lies on its side: the rift on the left, the Portal on the right. */
export type SiegeView = { width: number; height: number; cell: number; left: number; top: number; flip: boolean };
export function layoutSiege(width: number, height: number): SiegeView {
  const flip = width > height * 1.15, across = flip ? SIEGE.rows : SIEGE.cols, down = flip ? SIEGE.cols : SIEGE.rows;
  const cell = Math.max(12, Math.floor(Math.min(width / across, height / down)));
  return { width, height, cell, flip, left: Math.floor((width - cell * across) / 2), top: Math.floor((height - cell * down) / 2) };
}
export const pointOf = (view: SiegeView, col: number, row: number): [number, number] =>
  view.flip ? [view.left + row * view.cell, view.top + col * view.cell] : [view.left + col * view.cell, view.top + row * view.cell];
/** The field point (col, row, as fractions) under a canvas point, or null off the field. */
export function fieldAt(view: SiegeView, x: number, y: number): [number, number] | null {
  const a = (x - view.left) / view.cell, b = (y - view.top) / view.cell, [col, row] = view.flip ? [b, a] : [a, b];
  return col < 0 || row < 0 || col >= SIEGE.cols || row >= SIEGE.rows ? null : [col, row];
}

export type SiegeFx =
  | { kind: "shot"; from: SiegeSpot; to: SiegeSpot; tower: SiegeTowerType; blast: number; at: number }
  | { kind: "bolt"; to: SiegeSpot; at: number }
  | { kind: "poof"; where: SiegeSpot; spoil: SiegePurse; at: number }
  | { kind: "ring"; where: SiegeSpot; colour: string; at: number }
  | { kind: "text"; where: SiegeSpot; text: string; colour: string; at: number }
  | { kind: "banner"; text: string; at: number };
/** `prev` holds where each foe stood one tick ago, so its walk is drawn smoothly between ticks. */
export type SiegeStageState = { fx: SiegeFx[]; shake: number; path: number[]; prev: Map<number, SiegeSpot> };
const FX_LIFE: Record<SiegeFx["kind"], number> = { shot: 130, bolt: 320, poof: 620, ring: 420, text: 800, banner: 1700 };
export const fxAlive = (fx: SiegeFx, now: number) => now - fx.at < FX_LIFE[fx.kind];
const KINDS: Alchemica[] = ["fud", "fomo", "alpha", "kek"];

export function drawSiege(
  ctx: CanvasRenderingContext2D, view: SiegeView, art: SiegeArt, run: SiegeRun, stage: SiegeStageState,
  now: number, frac: number, selected: number | null, calm: boolean,
) {
  const { cell, width, height } = view;
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = "#0c0720";
  ctx.fillRect(0, 0, width, height);
  const shake = stage.shake > now && !calm ? Math.round(Math.sin(now / 18) * 3) : 0;
  const corner = (col: number, row: number) => { const [x, y] = pointOf(view, col, row); return [x + shake, y] as const; };
  const mid = (spot: SiegeSpot) => corner(spot[0] / 1000 + 0.5, spot[1] / 1000 + 0.5);
  const text = (label: string, x: number, y: number, size: number, colour: string) => {
    ctx.font = `800 ${Math.round(size)}px system-ui, sans-serif`;
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.lineWidth = Math.max(3, size / 5); ctx.strokeStyle = "#160b2e"; ctx.lineJoin = "round";
    ctx.strokeText(label, x, y); ctx.fillStyle = colour; ctx.fillText(label, x, y);
  };
  const pulse = calm ? 0.5 : 0.5 + 0.5 * Math.sin(now / 300);

  // The ground, and the way the Lickquidators will walk as the stones lie now.
  const onPath = new Set(stage.path);
  for (let row = 0; row < SIEGE.rows; row++) for (let col = 0; col < SIEGE.cols; col++) {
    const [x, y] = corner(col, row), here = row * SIEGE.cols + col;
    ctx.fillStyle = onPath.has(here) ? ((row + col) % 2 ? "#2e2357" : "#33285f") : (row + col) % 2 ? "#1c1a45" : "#211f4f";
    ctx.fillRect(x, y, cell, cell);
  }
  ctx.fillStyle = "rgb(255 95 143 / .24)";
  const dot = Math.max(2, Math.round(cell * 0.08));
  stage.path.forEach((here, i) => {
    if (i === 0 || (!calm && (i + Math.floor(now / 260)) % 3)) return;
    const [x, y] = mid(centreOf(here));
    ctx.fillRect(Math.round(x - dot / 2), Math.round(y - dot / 2), dot, dot);
  });

  // The rift.
  const [rx, ry] = mid(centreOf(RIFT));
  ctx.fillStyle = "#12061f";
  ctx.beginPath(); ctx.ellipse(rx, ry, cell * 0.42, cell * 0.3, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = `rgb(255 47 168 / ${0.45 + pulse * 0.4})`; ctx.lineWidth = Math.max(2, cell * 0.06);
  ctx.beginPath(); ctx.ellipse(rx, ry, cell * 0.42, cell * 0.3, 0, 0, Math.PI * 2); ctx.stroke();

  const ring = (at: number, reach: number, colour: string, dashed: boolean) => {
    const [x, y] = mid(centreOf(at));
    ctx.save();
    ctx.strokeStyle = colour; ctx.lineWidth = 2; ctx.setLineDash(dashed ? [6, 5] : []);
    ctx.beginPath(); ctx.arc(x, y, (reach / 1000) * cell, 0, Math.PI * 2); ctx.stroke();
    ctx.globalAlpha = 0.07; ctx.fillStyle = colour; ctx.fill();
    ctx.restore();
  };

  // Stones and towers: a tower stands on its stone; the higher its level, the taller it is.
  for (const here of run.stones) {
    const [x, y] = corner(here % SIEGE.cols, Math.floor(here / SIEGE.cols));
    ctx.drawImage(art.stone, Math.round(x), Math.round(y), cell, cell);
  }
  for (const tower of run.towers.values()) {
    const [x, y] = corner(tower.cell % SIEGE.cols, Math.floor(tower.cell / SIEGE.cols)), size = Math.round(cell * (0.66 + tower.level * 0.09));
    // A tower lifted by a Chime glows at its foot.
    if (tower.type !== "chime" && boostAt(run, tower.cell) > 0) { ctx.fillStyle = "rgb(182 92 255 / .35)"; ctx.fillRect(x + cell * 0.12, y + cell * 0.78, cell * 0.76, Math.max(3, cell * 0.12)); }
    ctx.drawImage(art.towers[tower.type], Math.round(x + (cell - size) / 2), Math.round(y + cell * 0.9 - size), size, size);
    const pip = Math.max(3, Math.round(cell * 0.09));
    for (let i = 0; i < tower.level; i++) {
      ctx.fillStyle = "#160b2e"; ctx.fillRect(x + cell * 0.1 + i * (pip + 2) - 1, y + cell * 0.1 - 1, pip + 2, pip + 2);
      ctx.fillStyle = i === 2 ? SHARD_COLOUR.kek : i === 1 ? SHARD_COLOUR.alpha : "#f4eaff"; ctx.fillRect(x + cell * 0.1 + i * (pip + 2), y + cell * 0.1, pip, pip);
    }
  }
  if (selected !== null) {
    const tower = run.towers.get(selected);
    if (tower) {
      const level = TOWERS[tower.type].levels[tower.level - 1];
      if (tower.type === "chime") ring(selected, 1500, TOWER_COLOUR.chime, false);
      else ring(selected, level.reach, TOWER_COLOUR[tower.type], false);
      if (level.sight) ring(selected, level.sight, TOWER_COLOUR.prism, true);
    } else ring(selected, TOWERS.thrower.levels[0].reach, TOWER_COLOUR.thrower, true);
    const [x, y] = corner(selected % SIEGE.cols, Math.floor(selected / SIEGE.cols));
    ctx.strokeStyle = "#ffd35a"; ctx.lineWidth = 3;
    ctx.strokeRect(x + 1.5, y + 1.5, cell - 3, cell - 3);
  }

  // The Great Portal at the foot of the field, with the gotchi and its bolt's charge.
  const [px, py] = corner(PORTAL % SIEGE.cols, Math.floor(PORTAL / SIEGE.cols)), glow = cell * (0.62 + pulse * 0.08);
  const halo = ctx.createRadialGradient(px + cell / 2, py + cell / 2, cell * 0.2, px + cell / 2, py + cell / 2, glow);
  halo.addColorStop(0, "rgb(250 52 243 / .5)"); halo.addColorStop(1, "rgb(250 52 243 / 0)");
  ctx.fillStyle = halo; ctx.fillRect(px - cell * 0.4, py - cell * 0.4, cell * 1.8, cell * 1.8);
  ctx.drawImage(art.portal, Math.round(px + cell * 0.04), Math.round(py + cell * 0.04), Math.round(cell * 0.92), Math.round(cell * 0.92));
  if (run.shield > 0) {
    ctx.strokeStyle = `rgb(182 92 255 / ${0.5 + pulse * 0.4})`; ctx.lineWidth = Math.max(2, cell * 0.05);
    ctx.beginPath(); ctx.arc(px + cell / 2, py + cell / 2, cell * 0.58, 0, Math.PI * 2); ctx.stroke();
  }
  const gs = Math.round(cell * 0.46), gx = Math.round(px + cell * 0.5), gy = Math.round(py + cell * 0.5);
  ctx.drawImage(art.gotchi, gx, gy, gs, gs);
  const charge = Math.max(0, Math.min(1, 1 - (run.boltAt - run.tick - frac) / SIEGE.boltTicks));
  ctx.lineWidth = Math.max(2, cell * 0.06);
  ctx.strokeStyle = charge >= 1 ? `rgb(53 230 255 / ${0.7 + pulse * 0.3})` : "rgb(53 230 255 / .45)";
  ctx.beginPath(); ctx.arc(gx + gs / 2, gy + gs / 2, gs * 0.56, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * charge); ctx.stroke();

  // The Lickquidators: on foot first, flyers above them. A hidden one is a shadow until a Prism sees it.
  for (const foe of [...run.foes].sort((a, b) => Number(a.fly) - Number(b.fly) || a.id - b.id)) {
    const before = stage.prev.get(foe.id) ?? [foe.x, foe.z], at: SiegeSpot = [before[0] + (foe.x - before[0]) * frac, before[1] + (foe.z - before[1]) * frac];
    const [x, y] = mid(at), size = Math.round(cell * FOE_SIZE[foe.foe]), bob = calm ? 0 : Math.round(Math.sin(now / 110 + foe.id) * cell * 0.03);
    const lift = foe.fly ? cell * 0.22 : 0;
    ctx.fillStyle = "rgb(0 0 0 / .3)";
    ctx.fillRect(x - size * 0.3, y + size * 0.42, size * 0.6, Math.max(2, cell * 0.06));
    if (foe.slow > 0) { ctx.fillStyle = "rgb(53 230 255 / .5)"; ctx.beginPath(); ctx.ellipse(x, y + size * 0.42, size * 0.56, size * 0.2, 0, 0, Math.PI * 2); ctx.fill(); }
    ctx.globalAlpha = foe.hidden && !foe.seen ? 0.32 : 1;
    ctx.drawImage(art.foes[foe.foe], Math.round(x - size / 2), Math.round(y - size / 2 + bob - lift), size, size);
    if (foe.foe === "king") ctx.drawImage(art.crown, Math.round(x - size * 0.35), Math.round(y - size / 2 + bob - size * 0.14), Math.round(size * 0.7), Math.round(size * 0.22));
    if (FOES[foe.foe].heals) { ctx.fillStyle = "#7fe39d"; const c = Math.max(3, Math.round(cell * 0.08)); ctx.fillRect(Math.round(x - c / 2), Math.round(y - size / 2 - lift - c * 2), c, c * 3); ctx.fillRect(Math.round(x - c * 1.5), Math.round(y - size / 2 - lift - c), c * 3, c); }
    ctx.globalAlpha = 1;
    if (foe.hp < foe.max && (!foe.hidden || foe.seen)) {
      const w = Math.max(10, Math.round(size * 0.8)), h = Math.max(3, Math.round(cell * 0.07)), bx = Math.round(x - w / 2), by = Math.round(y - size / 2 + bob - lift - h - 2);
      ctx.fillStyle = "#160b2e"; ctx.fillRect(bx - 1, by - 1, w + 2, h + 2);
      ctx.fillStyle = "#ff4f7b"; ctx.fillRect(bx, by, Math.max(1, Math.round((w * foe.hp) / foe.max)), h);
    }
  }

  for (const fx of stage.fx) {
    const age = (now - fx.at) / FX_LIFE[fx.kind];
    if (age >= 1) continue;
    if (fx.kind === "shot") {
      const [x1, y1] = mid(fx.from), [x2, y2] = mid(fx.to);
      ctx.strokeStyle = TOWER_COLOUR[fx.tower]; ctx.lineWidth = Math.max(2, cell * (fx.tower === "prism" ? 0.1 : 0.07)); ctx.globalAlpha = 1 - age;
      ctx.beginPath(); ctx.moveTo(x1, y1 - cell * 0.2); ctx.lineTo(x2, y2); ctx.stroke();
      if (fx.blast) { ctx.fillStyle = "rgb(255 154 60 / .35)"; ctx.beginPath(); ctx.arc(x2, y2, (fx.blast / 1000) * cell * (0.5 + age * 0.5), 0, Math.PI * 2); ctx.fill(); }
    } else if (fx.kind === "bolt") {
      const [x2, y2] = mid(fx.to);
      ctx.globalAlpha = 1 - age;
      if (age < 0.4) { ctx.strokeStyle = "#d2fbff"; ctx.lineWidth = Math.max(3, cell * 0.09); ctx.beginPath(); ctx.moveTo(gx + gs / 2, gy + gs / 2); ctx.lineTo(x2, y2); ctx.stroke(); }
      ctx.strokeStyle = "#35e6ff"; ctx.lineWidth = Math.max(3, cell * 0.08);
      ctx.beginPath(); ctx.arc(x2, y2, (SIEGE.boltReach / 1000) * cell * (0.35 + age * 0.65), 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = "rgb(53 230 255 / .22)"; ctx.fill();
    } else if (fx.kind === "poof") {
      const [x, y] = mid(fx.where), drops = KINDS.flatMap((kind) => Array<Alchemica>(fx.spoil[kind]).fill(kind)), s = Math.max(4, Math.round(cell * 0.14));
      ctx.globalAlpha = 1 - age;
      ctx.fillStyle = "#f4eaff";
      for (let i = 0; i < 4; i++) ctx.fillRect(Math.round(x + Math.cos(i * 1.6 + 0.4) * age * cell * 0.4), Math.round(y + Math.sin(i * 1.6 + 0.4) * age * cell * 0.4), dot, dot);
      drops.forEach((kind, i) => {
        ctx.fillStyle = "#160b2e"; ctx.fillRect(Math.round(x + (i - (drops.length - 1) / 2) * (s + 3) - s / 2) - 1, Math.round(y - cell * 0.2 - age * cell * 0.6) - 1, s + 2, s + 2);
        ctx.fillStyle = SHARD_COLOUR[kind]; ctx.fillRect(Math.round(x + (i - (drops.length - 1) / 2) * (s + 3) - s / 2), Math.round(y - cell * 0.2 - age * cell * 0.6), s, s);
      });
    } else if (fx.kind === "ring") {
      const [x, y] = mid(fx.where);
      ctx.globalAlpha = 1 - age; ctx.strokeStyle = fx.colour; ctx.lineWidth = Math.max(2, cell * 0.07);
      ctx.beginPath(); ctx.arc(x, y, cell * (0.25 + age * 0.45), 0, Math.PI * 2); ctx.stroke();
    } else if (fx.kind === "text") {
      const [x, y] = mid(fx.where);
      ctx.globalAlpha = Math.min(1, 2 - age * 2);
      text(fx.text, Math.max(cell, Math.min(width - cell, x)), y - cell * 0.3 - age * cell * 0.7, Math.max(12, cell * 0.34), fx.colour);
    } else {
      ctx.globalAlpha = Math.min(1, age * 8, 4 - age * 4);
      const size = Math.max(16, Math.min(cell * 0.5, width / (fx.text.length * 0.62)));
      ctx.fillStyle = "rgb(22 11 46 / .78)";
      ctx.fillRect(0, height * 0.16 - size, width, size * 2);
      text(fx.text, width / 2, height * 0.16, size, "#ffd35a");
    }
    ctx.globalAlpha = 1;
  }
}

/** A still strip of the game for its card in the games sheet: a maze wall with its towers, and the raid. */
export function drawSiegeBanner(canvas: HTMLCanvasElement, art: SiegeArt) {
  const ratio = Math.min(2, devicePixelRatio || 1), box = canvas.getBoundingClientRect();
  canvas.width = Math.max(1, Math.round(box.width * ratio)); canvas.height = Math.max(1, Math.round(box.height * ratio));
  const ctx = canvas.getContext("2d")!, cell = Math.floor(canvas.height / 2), cols = Math.ceil(canvas.width / cell);
  ctx.imageSmoothingEnabled = false;
  for (let r = 0; r < 2; r++) for (let c = 0; c < cols; c++) { ctx.fillStyle = (r + c) % 2 ? "#1c1a45" : "#211f4f"; ctx.fillRect(c * cell, r * cell, cell, cell); }
  const put = (image: Sprite, col: number, row: number, scale = 0.8) => {
    const size = Math.round(cell * scale);
    ctx.drawImage(image, Math.round(col * cell + (cell - size) / 2), Math.round(row * cell + (cell - size) / 2), size, size);
  };
  const mid = Math.floor(cols / 2);
  for (let c = mid - 5; c <= mid + 1; c++) put(art.stone, c, 0, 1);
  put(art.towers.thrower, mid - 4, 0); put(art.towers.prism, mid - 2, 0); put(art.towers.chime, mid - 1, 0); put(art.towers.burner, mid, 0);
  put(art.foes.flyer, mid - 4, 1, 0.6); put(art.foes.lick, mid - 3, 1, 0.58); put(art.foes.healer, mid - 2, 1, 0.62); put(art.foes.splitter, mid - 1, 1, 0.66); put(art.foes.brute, mid, 1, 0.8);
  put(art.portal, mid + 3, 1, 0.94); put(art.gotchi, mid + 2.1, 1.1, 0.56);
}
