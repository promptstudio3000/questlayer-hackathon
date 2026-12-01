// Pixel art and drawing of Portal Watch. Like the Hop, every sprite is drawn here
// from a small grid of letters: no image files, no borrowed art. The board stands
// upright on a phone and lies on its side on a wide, short screen.
import { FOES, TOWERS, WATCH, spotAt, type FoeType, type TowerType, type WatchPurse, type WatchRun, type WatchSpot } from "../../../server/layer/watch-game.mjs";
import type { Alchemica } from "../../../server/layer/gotchiverse-finds.mjs";
import { GOTCHI, GOTCHI_BODY, LICK, LICK_BODY, SHARD_COLOUR, sprite, type Sprite } from "./hop-art";

const THROWER = [
  "................",
  "......dddd......",
  ".....dllccd.....",
  "....dllccccd....",
  "....dlccccsd....",
  "....dccccssd....",
  ".....dccssd.....",
  "..b...dssd...b..",
  "..bb..dddd..bb..",
  "...bbbwwwwbbb...",
  "....dwwwwwwd....",
  "...dgggggggGd...",
  "...dgGggggGgd...",
  "..dgggGggGgggd..",
  "..dGggggggggGd..",
  "..dddddddddddd..",
];
const BURNER = [
  "................",
  ".......yy.......",
  "......yooy......",
  "......yoRoy.....",
  ".....yoRRoy.....",
  "....yoRRRRoy....",
  "....yoRRRRoy....",
  ".....yoRRoy.....",
  "..dddddddddddd..",
  "..dmmmmmmmmmmd..",
  "...dmMmmmmMmd...",
  "....dmmmmmmd....",
  ".....dmmmmd.....",
  "....dggggggd....",
  "...dgGggggGgd...",
  "...dddddddddd...",
];
const PORTAL = [
  "....pppppppp....",
  "...pPPPPPPPPp...",
  "..pPPmmmmmmPPp..",
  ".pPPmMMMMMMmPPp.",
  ".pPmMMwwwwMMmPp.",
  "pPPmMwwMMwwMmPPp",
  "pPmMMwMwwMwMMmPp",
  "pPmMwwMwwMwwMmPp",
  "pPmMwwMwwMwwMmPp",
  "pPmMMwMwwMwMMmPp",
  "pPPmMwwMMwwMmPPp",
  "pPPmMMwwwwMMmPPp",
  "pPPmmMMMMMMmmPPp",
  "pPPPmmmmmmmmPPPp",
  "pPPPPPPPPPPPPPPp",
  "pppppppppppppppp",
];
// The Ironhide wears a helm over the same body as every Lickquidator.
const IRONHIDE = ["................", "...dddddddddd...", "..dhhhhhhhhhhd..", ".dhHhhhhhhhhHhd.", ".dhhhhhhhhhhhhd.", ...LICK.slice(5)];
const CROWN = [
  ".y..y..yy..y..y.",
  ".yy.yy.yy.yy.yy.",
  ".yyyyyyyyyyyyyy.",
  ".yryyyybbyyyyry.",
  ".yyyyyyyyyyyyyy.",
];

export type WatchArt = { gotchi: Sprite; portal: Sprite; crown: Sprite; towers: Record<TowerType, Sprite>; foes: Record<FoeType, Sprite> };
export function createWatchArt(): WatchArt {
  const stone = { d: "#160b2e", g: "#6f6a8c", G: "#9a94bd" };
  return {
    gotchi: sprite(GOTCHI, GOTCHI_BODY),
    portal: sprite(PORTAL, { p: "#2a1260", P: "#6a2ee0", m: "#fa34f3", M: "#b65cff", w: "#f4eaff" }),
    crown: sprite(CROWN, { y: "#ffd35a", r: "#ff4f7b", b: "#35e6ff" }),
    towers: {
      thrower: sprite(THROWER, { ...stone, l: "#c9ffd6", c: "#3df06b", s: "#0f7a2f", b: "#b0773a", w: "#e6c58a" }),
      burner: sprite(BURNER, { ...stone, y: "#ffd35a", o: "#ff9a3c", R: "#ff5a3c", m: "#4a3a66", M: "#7a66a8" }),
    },
    foes: {
      lick: sprite(LICK, LICK_BODY),
      lickling: sprite(LICK, { ...LICK_BODY, k: "#a887f5", l: "#cdbbff" }),
      runner: sprite(LICK, { ...LICK_BODY, k: "#d1408f", l: "#f07ab8", y: "#ffd35a" }),
      brute: sprite(IRONHIDE, { ...LICK_BODY, k: "#4d5a7a", l: "#7f90b8", h: "#aeb9d6", H: "#e6ecff" }),
      king: sprite(LICK, { ...LICK_BODY, k: "#8a1f6b", l: "#c94fa0", y: "#ffd35a" }),
    },
  };
}
/** How large a foe is drawn, as a share of a cell. */
const FOE_SIZE: Record<FoeType, number> = { lickling: 0.38, lick: 0.58, runner: 0.5, brute: 0.76, king: 1.04 };
export const TOWER_COLOUR: Record<TowerType, string> = { thrower: SHARD_COLOUR.fud, burner: SHARD_COLOUR.fomo };

/** How the board sits on the canvas. On a wide, short canvas it lies on its side: the lane runs left to right. */
export type WatchView = { width: number; height: number; cell: number; left: number; top: number; flip: boolean };
export function layoutWatch(width: number, height: number): WatchView {
  const flip = width > height * 1.15, across = flip ? WATCH.rows : WATCH.cols, down = flip ? WATCH.cols : WATCH.rows;
  const cell = Math.max(12, Math.floor(Math.min(width / across, height / down)));
  return { width, height, cell, flip, left: Math.floor((width - cell * across) / 2), top: Math.floor((height - cell * down) / 2) };
}
/** The canvas point of a board point given in cells (fractions allowed). */
export const pointOf = (view: WatchView, col: number, row: number): [number, number] =>
  view.flip ? [view.left + row * view.cell, view.top + col * view.cell] : [view.left + col * view.cell, view.top + row * view.cell];
/** The board point (col, row, as fractions) under a canvas point, or null outside the board. */
export function boardAt(view: WatchView, x: number, y: number): [number, number] | null {
  const a = (x - view.left) / view.cell, b = (y - view.top) / view.cell, [col, row] = view.flip ? [b, a] : [a, b];
  return col < 0 || row < 0 || col >= WATCH.cols || row >= WATCH.rows ? null : [col, row];
}

/** Short-lived marks the browser adds to a run to show what happened. */
export type WatchFx =
  | { kind: "shot"; from: WatchSpot; to: WatchSpot; tower: TowerType; blast: number; at: number }
  | { kind: "bolt"; to: WatchSpot; at: number }
  | { kind: "poof"; where: WatchSpot; spoil: WatchPurse; at: number }
  | { kind: "ring"; where: WatchSpot; colour: string; at: number }
  | { kind: "text"; where: WatchSpot; text: string; colour: string; at: number }
  | { kind: "banner"; text: string; at: number };
export type WatchStageState = { fx: WatchFx[]; shake: number };
const FX_LIFE: Record<WatchFx["kind"], number> = { shot: 130, bolt: 320, poof: 620, ring: 420, text: 800, banner: 1700 };
export const fxAlive = (fx: WatchFx, now: number) => now - fx.at < FX_LIFE[fx.kind];

const KINDS: Alchemica[] = ["fud", "fomo", "alpha", "kek"];

export function drawWatch(
  ctx: CanvasRenderingContext2D, view: WatchView, art: WatchArt, run: WatchRun, stage: WatchStageState,
  now: number, frac: number, selected: number | null, calm: boolean,
) {
  const { cell, width, height } = view, field = run.field;
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = "#0c0720";
  ctx.fillRect(0, 0, width, height);
  const shake = stage.shake > now && !calm ? Math.round(Math.sin(now / 18) * 3) : 0;
  const corner = (col: number, row: number) => { const [x, y] = pointOf(view, col, row); return [x + shake, y] as const; };
  /** Canvas point of a lane spot (thousandths of a cell from a cell's middle). */
  const mid = (spot: WatchSpot) => { const [x, y] = corner(spot[0] / 1000 + 0.5, spot[1] / 1000 + 0.5); return [x, y] as const; };
  const text = (label: string, x: number, y: number, size: number, colour: string) => {
    ctx.font = `800 ${Math.round(size)}px system-ui, sans-serif`;
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.lineWidth = Math.max(3, size / 5); ctx.strokeStyle = "#160b2e"; ctx.lineJoin = "round";
    ctx.strokeText(label, x, y); ctx.fillStyle = colour; ctx.fillText(label, x, y);
  };

  // Ground and lane.
  for (let row = 0; row < WATCH.rows; row++) for (let col = 0; col < WATCH.cols; col++) {
    const [x, y] = corner(col, row), lane = field.index[row * WATCH.cols + col] >= 0;
    ctx.fillStyle = lane ? ((row + col) % 2 ? "#3a2a66" : "#40306f") : (row + col) % 2 ? "#1c1a45" : "#211f4f";
    ctx.fillRect(x, y, cell, cell);
  }
  // Footprints down the middle of the lane show which way the Lickquidators walk.
  ctx.fillStyle = "rgb(255 95 143 / .2)";
  const dot = Math.max(2, Math.round(cell * 0.08)), drift = calm ? 0 : (now / 900) % 1;
  for (let pos = drift * 500; pos < field.end; pos += 500) {
    const [x, y] = mid(spotAt(field, Math.floor(pos)));
    ctx.fillRect(Math.round(x - dot / 2), Math.round(y - dot / 2), dot, dot);
  }

  // The rift the Lickquidators step out of.
  const [rx, ry] = mid([field.lane[0][0] * 1000, field.lane[0][1] * 1000]), pulse = calm ? 0.5 : 0.5 + 0.5 * Math.sin(now / 300);
  ctx.fillStyle = "#12061f";
  ctx.beginPath(); ctx.ellipse(rx, ry, cell * 0.42, cell * 0.3, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = `rgb(255 47 168 / ${0.45 + pulse * 0.4})`; ctx.lineWidth = Math.max(2, cell * 0.06);
  ctx.beginPath(); ctx.ellipse(rx, ry, cell * 0.42, cell * 0.3, 0, 0, Math.PI * 2); ctx.stroke();

  // The cell in hand: its outline, and how far a tower there reaches.
  const ring = (cellIndex: number, reach: number, colour: string, dashed: boolean) => {
    const [x, y] = corner((cellIndex % WATCH.cols) + 0.5, Math.floor(cellIndex / WATCH.cols) + 0.5);
    ctx.save();
    ctx.strokeStyle = colour; ctx.lineWidth = 2; ctx.setLineDash(dashed ? [6, 5] : []);
    ctx.beginPath(); ctx.arc(x, y, (reach / 1000) * cell, 0, Math.PI * 2); ctx.stroke();
    ctx.globalAlpha = 0.07; ctx.fillStyle = colour; ctx.fill();
    ctx.restore();
  };
  if (selected !== null) {
    const tower = run.towers.get(selected), lane = field.index[selected] >= 0;
    if (tower) ring(selected, TOWERS[tower.type].levels[tower.level - 1].reach, TOWER_COLOUR[tower.type], false);
    else if (!lane) { ring(selected, TOWERS.thrower.levels[0].reach, TOWER_COLOUR.thrower, true); ring(selected, TOWERS.burner.levels[0].reach, TOWER_COLOUR.burner, true); }
    const [x, y] = corner(selected % WATCH.cols, Math.floor(selected / WATCH.cols));
    ctx.strokeStyle = "#ffd35a"; ctx.lineWidth = 3;
    ctx.strokeRect(x + 1.5, y + 1.5, cell - 3, cell - 3);
  }

  // Towers: the higher the level, the taller the tower and the more pips at its foot.
  for (const tower of run.towers.values()) {
    const [x, y] = corner(tower.cell % WATCH.cols, Math.floor(tower.cell / WATCH.cols)), size = Math.round(cell * (0.66 + tower.level * 0.09));
    ctx.fillStyle = "rgb(0 0 0 / .3)";
    ctx.fillRect(x + cell * 0.2, y + cell * 0.84, cell * 0.6, Math.max(2, cell * 0.07));
    ctx.drawImage(art.towers[tower.type], Math.round(x + (cell - size) / 2), Math.round(y + cell * 0.9 - size), size, size);
    const pip = Math.max(3, Math.round(cell * 0.09));
    for (let i = 0; i < tower.level; i++) {
      ctx.fillStyle = "#160b2e"; ctx.fillRect(x + cell * 0.1 + i * (pip + 2) - 1, y + cell * 0.1 - 1, pip + 2, pip + 2);
      ctx.fillStyle = i === 2 ? SHARD_COLOUR.kek : i === 1 ? SHARD_COLOUR.alpha : "#f4eaff"; ctx.fillRect(x + cell * 0.1 + i * (pip + 2), y + cell * 0.1, pip, pip);
    }
  }

  // The Great Portal at the end of the lane, and the gotchi on watch beside it.
  const last = field.lane[field.lane.length - 1], [px, py] = corner(last[0], last[1]), glow = cell * (0.62 + pulse * 0.08);
  const halo = ctx.createRadialGradient(px + cell / 2, py + cell / 2, cell * 0.2, px + cell / 2, py + cell / 2, glow);
  halo.addColorStop(0, "rgb(250 52 243 / .5)"); halo.addColorStop(1, "rgb(250 52 243 / 0)");
  ctx.fillStyle = halo; ctx.fillRect(px - cell * 0.4, py - cell * 0.4, cell * 1.8, cell * 1.8);
  ctx.drawImage(art.portal, Math.round(px + cell * 0.04), Math.round(py + cell * 0.04), Math.round(cell * 0.92), Math.round(cell * 0.92));
  const gs = Math.round(cell * 0.46), gx = Math.round(px + cell * 0.5), gy = Math.round(py + cell * 0.5);
  ctx.drawImage(art.gotchi, gx, gy, gs, gs);
  // The bolt's charge: an arc that closes round the gotchi, bright when it is ready.
  const charge = Math.max(0, Math.min(1, 1 - (run.boltAt - run.tick - frac) / WATCH.boltTicks));
  ctx.lineWidth = Math.max(2, cell * 0.06);
  ctx.strokeStyle = charge >= 1 ? `rgb(53 230 255 / ${0.7 + pulse * 0.3})` : "rgb(53 230 255 / .45)";
  ctx.beginPath(); ctx.arc(gx + gs / 2, gy + gs / 2, gs * 0.56, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * charge); ctx.stroke();

  // The Lickquidators, nearest the Portal drawn last.
  for (const foe of [...run.foes].sort((a, b) => a.pos - b.pos || a.id - b.id)) {
    const pace = FOES[foe.foe].pace, at = spotAt(field, Math.min(field.end, foe.pos + Math.floor((foe.slow > 0 ? pace >> 1 : pace) * frac)));
    const [x, y] = mid(at), size = Math.round(cell * FOE_SIZE[foe.foe]), bob = calm ? 0 : Math.round(Math.sin(now / 110 + foe.id) * cell * 0.03);
    ctx.fillStyle = "rgb(0 0 0 / .3)";
    ctx.fillRect(x - size * 0.3, y + size * 0.42, size * 0.6, Math.max(2, cell * 0.06));
    // A slowed Lickquidator wades through a pool of spirit light.
    if (foe.slow > 0) { ctx.fillStyle = "rgb(53 230 255 / .5)"; ctx.beginPath(); ctx.ellipse(x, y + size * 0.42, size * 0.56, size * 0.2, 0, 0, Math.PI * 2); ctx.fill(); }
    ctx.drawImage(art.foes[foe.foe], Math.round(x - size / 2), Math.round(y - size / 2 + bob), size, size);
    if (foe.foe === "king") ctx.drawImage(art.crown, Math.round(x - size * 0.35), Math.round(y - size / 2 + bob - size * 0.14), Math.round(size * 0.7), Math.round(size * 0.22));
    if (foe.hp < foe.max) {
      const w = Math.max(10, Math.round(size * 0.8)), h = Math.max(3, Math.round(cell * 0.07)), bx = Math.round(x - w / 2), by = Math.round(y - size / 2 + bob - h - 2);
      ctx.fillStyle = "#160b2e"; ctx.fillRect(bx - 1, by - 1, w + 2, h + 2);
      ctx.fillStyle = "#ff4f7b"; ctx.fillRect(bx, by, Math.max(1, Math.round((w * foe.hp) / foe.max)), h);
    }
  }

  for (const fx of stage.fx) {
    const age = (now - fx.at) / FX_LIFE[fx.kind];
    if (age >= 1) continue;
    if (fx.kind === "shot") {
      const [x1, y1] = mid(fx.from), [x2, y2] = mid(fx.to);
      ctx.strokeStyle = TOWER_COLOUR[fx.tower]; ctx.lineWidth = Math.max(2, cell * 0.07); ctx.globalAlpha = 1 - age;
      ctx.beginPath(); ctx.moveTo(x1, y1 - cell * 0.2); ctx.lineTo(x2, y2); ctx.stroke();
      if (fx.blast) { ctx.fillStyle = "rgb(255 154 60 / .35)"; ctx.beginPath(); ctx.arc(x2, y2, (fx.blast / 1000) * cell * (0.5 + age * 0.5), 0, Math.PI * 2); ctx.fill(); }
    } else if (fx.kind === "bolt") {
      const [x2, y2] = mid(fx.to);
      ctx.globalAlpha = 1 - age;
      if (age < 0.4) { ctx.strokeStyle = "#d2fbff"; ctx.lineWidth = Math.max(3, cell * 0.09); ctx.beginPath(); ctx.moveTo(gx + gs / 2, gy + gs / 2); ctx.lineTo(x2, y2); ctx.stroke(); }
      ctx.strokeStyle = "#35e6ff"; ctx.lineWidth = Math.max(3, cell * 0.08);
      ctx.beginPath(); ctx.arc(x2, y2, (WATCH.boltReach / 1000) * cell * (0.35 + age * 0.65), 0, Math.PI * 2); ctx.stroke();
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

/** A still strip of the game for its card in the games sheet. */
export function drawWatchBanner(canvas: HTMLCanvasElement, art: WatchArt) {
  const ratio = Math.min(2, devicePixelRatio || 1), box = canvas.getBoundingClientRect();
  canvas.width = Math.max(1, Math.round(box.width * ratio)); canvas.height = Math.max(1, Math.round(box.height * ratio));
  const ctx = canvas.getContext("2d")!, cell = Math.floor(canvas.height / 2), cols = Math.ceil(canvas.width / cell);
  ctx.imageSmoothingEnabled = false;
  for (let r = 0; r < 2; r++) for (let c = 0; c < cols; c++) {
    ctx.fillStyle = r ? ((r + c) % 2 ? "#3a2a66" : "#40306f") : (r + c) % 2 ? "#1c1a45" : "#211f4f";
    ctx.fillRect(c * cell, r * cell, cell, cell);
  }
  const put = (image: Sprite, col: number, row: number, scale = 0.8) => {
    const size = Math.round(cell * scale);
    ctx.drawImage(image, Math.round(col * cell + (cell - size) / 2), Math.round(row * cell + (cell - size) / 2), size, size);
  };
  const mid = Math.floor(cols / 2);
  put(art.towers.thrower, mid - 3, 0); put(art.towers.burner, mid, 0); put(art.towers.thrower, mid + 2, 0);
  put(art.foes.lick, mid - 4, 1, 0.66); put(art.foes.lickling, mid - 2.9, 1, 0.42); put(art.foes.runner, mid - 1.8, 1, 0.58); put(art.foes.brute, mid - 0.4, 1, 0.84);
  put(art.portal, mid + 3, 1, 0.94); put(art.gotchi, mid + 2.1, 1.1, 0.56);
}
