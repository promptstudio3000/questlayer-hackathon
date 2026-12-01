// Pixel art and drawing of Alchemica Hop. Every sprite is drawn here from a small
// grid of letters, so the game ships no image files and borrows no one's art.
// The look is flat and bright on purpose: a game board, not the voxel world.
import { HOP, lickGlide, type HopRun, type HopRow } from "../../../server/layer/hop-game.mjs";
import type { Alchemica } from "../../../server/layer/gotchiverse-finds.mjs";

export const SHARD_COLOUR: Record<Alchemica, string> = { fud: "#3df06b", fomo: "#ff5a3c", alpha: "#35e6ff", kek: "#b65cff" };
const SHARD_LIGHT: Record<Alchemica, string> = { fud: "#c9ffd6", fomo: "#ffd0c4", alpha: "#d2fbff", kek: "#ecd4ff" };
const SHARD_DARK: Record<Alchemica, string> = { fud: "#0f7a2f", fomo: "#9c2410", alpha: "#0b7f92", kek: "#5a1c9c" };

export type Sprite = HTMLCanvasElement;
export function sprite(rows: string[], palette: Record<string, string>): Sprite {
  const canvas = document.createElement("canvas");
  canvas.width = rows[0].length; canvas.height = rows.length;
  const ctx = canvas.getContext("2d")!;
  rows.forEach((line, y) => [...line].forEach((letter, x) => {
    const colour = palette[letter];
    if (colour) { ctx.fillStyle = colour; ctx.fillRect(x, y, 1, 1); }
  }));
  return canvas;
}

export const GOTCHI = [
  "................",
  "....oooooooo....",
  "...owwwwwwwwo...",
  "..owwwwwwwwwwo..",
  "..owwwwwwwwwwo..",
  "..owwwwwwwwwwo..",
  ".oowweewweewwoo.",
  "owowwepwwepwwowo",
  "owowwwwwwwwwwowo",
  ".oowcwwmmwwcwoo.",
  "..owwwwwwwwwwo..",
  "..owwwwwwwwwwo..",
  "..osswwwwwwsso..",
  "..oswoswwsowso..",
  "..oso.osso.oso..",
  "...o...oo...o...",
];
export const LICK = [
  "................",
  "..d...dddd...d..",
  ".dkd.dkkkkd.dkd.",
  ".dkkdkkkkkkdkkd.",
  "..dkkkkkkkkkkd..",
  ".dkkmmkkkkmmkkd.",
  ".dkkmykkkkmykkd.",
  "dkkkkkkkkkkkkkkd",
  "dkkkddddddddkkkd",
  "dkkdtttttttttdkd",
  "dkkkdttttttdkkkd",
  ".dkkkdttttdkkkd.",
  ".dlkkkdttdkkkld.",
  ".dldkkkddkkkdld.",
  "..d.dkd..dkd.d..",
  ".....d....d.....",
];
const THORN = [
  "................",
  "......d...d.....",
  "..d..dGd.dgd..d.",
  ".dGd.dgddggd.dGd",
  ".dggddgGgggddgd.",
  "..dgGdggggGdgd..",
  ".d.dgggGggggd.d.",
  "dGddggdgdgdggdGd",
  "dgGggdpdgdpdgggd",
  ".dgggggdgdgggGd.",
  "..dgGggggggggd..",
  ".dGgdggGgggdgGd.",
  "dggd.dggggd.dggd",
  ".dd...dddd...dd.",
  "................",
  "................",
];
export const HEART = [
  ".dd...dd.",
  "drrd.drrd",
  "drwrdrrrd",
  "drrrrrrrd",
  ".drrrrrd.",
  "..drrrd..",
  "...drd...",
  "....d....",
];
export function shard(kind: Alchemica): Sprite {
  return sprite([
    ".....dd.....",
    "....dlld....",
    "...dllccd...",
    "..dllccccd..",
    ".dllccccccd.",
    "dllccccccssd",
    "dlccccccsssd",
    ".dccccccssd.",
    "..dccccssd..",
    "...dccssd...",
    "....dssd....",
    ".....dd.....",
  ], { d: "#160b2e", l: SHARD_LIGHT[kind], c: SHARD_COLOUR[kind], s: SHARD_DARK[kind] });
}

export const GOTCHI_BODY = { o: "#6a2ee0", w: "#ffffff", s: "#e3d8ff", e: "#3a1787", p: "#fa34f3", c: "#ffb1e2", m: "#3a1787" };
export const LICK_BODY = { d: "#190a33", k: "#7b3fd1", l: "#a06cf0", m: "#ffffff", y: "#ff2fa8", t: "#ff5f8f" };
export type HopArt = { gotchi: Sprite; hurt: Sprite; lick: Sprite; thorn: Sprite; heart: Sprite; shards: Record<Alchemica, Sprite> };
export function createArt(): HopArt {
  const body = GOTCHI_BODY;
  return {
    gotchi: sprite(GOTCHI, body),
    hurt: sprite(GOTCHI, { ...body, w: "#ffd9e6", s: "#ffb1c8", o: "#e0347a" }),
    lick: sprite(LICK, LICK_BODY),
    thorn: sprite(THORN, { d: "#0b2a17", g: "#1f8a45", G: "#5dff8c", p: "#ff5f8f" }),
    heart: sprite(HEART, { d: "#3a0a20", r: "#ff4f7b", w: "#ffd6e2" }),
    shards: { fud: shard("fud"), fomo: shard("fomo"), alpha: shard("alpha"), kek: shard("kek") },
  };
}

/** How the board sits on the canvas. `cell` is whole pixels so the pixel art stays crisp. */
export type HopView = { width: number; height: number; cell: number; left: number; rows: number };
export function layout(width: number, height: number): HopView {
  const cell = Math.max(24, Math.floor(Math.min(width / HOP.cols, height / 8.5)));
  return { width, height, cell, left: Math.floor((width - cell * HOP.cols) / 2), rows: Math.ceil(height / cell) + 2 };
}

/** What the browser adds to a run to draw it: the eased camera, the hop in flight and short-lived sparks. */
export type HopStageState = {
  camera: number;
  hop: { fromRow: number; fromCol: number; at: number } | null;
  sparks: { row: number; col: number; kind: Alchemica | "hit" | "gate"; at: number }[];
  shake: number;
};
export const HOP_FLIGHT_MS = 110;

const GROUND: Record<HopRow["kind"], [string, string]> = {
  start: ["#2a2350", "#2f2859"], gate: ["#3b1d7a", "#44228a"], calm: ["#1c1a45", "#211f4f"], thorn: ["#14302f", "#183837"], prowl: ["#2b1238", "#321541"],
};

export function draw(ctx: CanvasRenderingContext2D, view: HopView, art: HopArt, run: HopRun, stage: HopStageState, now: number, tick: number, calm: boolean) {
  const { cell, left, width, height } = view, cols = HOP.cols;
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = "#0c0720";
  ctx.fillRect(0, 0, width, height);
  // The gotchi stands a little above the lower edge so most of the view shows what lies ahead.
  const base = height - cell * 2.4, shakeX = stage.shake > now && !calm ? Math.round(Math.sin(now / 18) * 3) : 0;
  const y = (row: number) => Math.round(base - (row - stage.camera) * cell), x = (col: number) => left + shakeX + col * cell;
  const first = Math.floor(stage.camera) - 3, last = first + view.rows + 1;

  for (let n = last; n >= first; n--) {
    const top = y(n);
    if (n < 0) { ctx.fillStyle = "#150d33"; ctx.fillRect(x(0), top, cell * cols, cell); continue; }
    const row = run.course.row(n), [a, b] = GROUND[row.kind];
    for (let c = 0; c < cols; c++) { ctx.fillStyle = (n + c) % 2 ? a : b; ctx.fillRect(x(c), top, cell, cell); }
    if (row.kind === "prowl") {
      // A worn track where the Lickquidators pace.
      ctx.fillStyle = "rgb(255 95 143 / .16)";
      for (let c = 0; c < cols; c++) ctx.fillRect(x(c) + cell * 0.2, top + cell * 0.46, cell * 0.6, Math.max(2, cell * 0.08));
    }
    if (row.kind === "gate") {
      const pulse = calm ? 0.5 : 0.5 + 0.5 * Math.sin(now / 260), passed = run.gates >= n / HOP.gateEvery;
      ctx.fillStyle = passed ? "rgb(93 255 140 / .28)" : `rgb(250 52 243 / ${0.22 + pulse * 0.2})`;
      ctx.fillRect(x(0), top + cell * 0.3, cell * cols, cell * 0.4);
      ctx.fillStyle = passed ? "#5dff8c" : "#fa34f3";
      ctx.fillRect(x(0), top + cell * 0.46, cell * cols, Math.max(2, cell * 0.08));
      ctx.fillStyle = "#f4eaff";
      ctx.font = `700 ${Math.max(11, Math.round(cell * 0.3))}px system-ui, sans-serif`;
      ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.fillText(passed ? "SAFE" : "PORTAL GATE " + n / HOP.gateEvery, x(0) + (cell * cols) / 2, top + cell * 0.2);
    }
  }
  // Hedges close the field on both sides.
  ctx.fillStyle = "#0c0720";
  ctx.fillRect(0, 0, x(0), height); ctx.fillRect(x(cols), 0, width - x(cols), height);
  ctx.fillStyle = "#3b1d7a";
  ctx.fillRect(x(0) - 3, 0, 3, height); ctx.fillRect(x(cols), 0, 3, height);

  const pad = Math.round(cell * 0.14), size = cell - pad * 2;
  for (let n = last; n >= Math.max(0, first); n--) {
    const row = run.course.row(n), top = y(n);
    for (let c = 0; c < cols; c++) {
      if ((row.thorns >> c) & 1) ctx.drawImage(art.thorn, x(c) + pad / 2, top + pad / 2, cell - pad, cell - pad);
      const kind = row.shards[c];
      if (kind && !run.taken.has(n * cols + c)) {
        const bob = calm ? 0 : Math.round(Math.sin(now / 300 + n * 1.7 + c) * cell * 0.05), s = Math.round(cell * 0.5);
        ctx.fillStyle = "rgb(0 0 0 / .28)";
        ctx.fillRect(x(c) + cell * 0.32, top + cell * 0.78, cell * 0.36, Math.max(2, cell * 0.06));
        ctx.drawImage(art.shards[kind], x(c) + (cell - s) / 2, top + (cell - s) / 2 + bob - cell * 0.04, s, s);
      }
    }
    for (const lick of row.licks) {
      const at = lickGlide(lick, tick), wobble = calm ? 0 : Math.round(Math.sin(now / 120 + n) * cell * 0.04);
      ctx.fillStyle = "rgb(0 0 0 / .3)";
      ctx.fillRect(left + shakeX + at * cell + cell * 0.2, top + cell * 0.82, cell * 0.6, Math.max(2, cell * 0.07));
      ctx.drawImage(art.lick, left + shakeX + at * cell + pad, top + pad + wobble, size, size);
    }
  }

  // The gotchi, in flight for a moment after every hop.
  const flight = stage.hop ? Math.min(1, (now - stage.hop.at) / HOP_FLIGHT_MS) : 1;
  const fromRow = stage.hop?.fromRow ?? run.row, fromCol = stage.hop?.fromCol ?? run.col;
  const gx = left + shakeX + (fromCol + (run.col - fromCol) * flight) * cell, gy = base - (fromRow + (run.row - fromRow) * flight - stage.camera) * cell;
  const lift = Math.sin(Math.PI * flight) * cell * 0.22, blink = run.grace > 0 && Math.floor(now / 90) % 2 === 0;
  ctx.fillStyle = "rgb(0 0 0 / .32)";
  ctx.fillRect(gx + cell * 0.24, gy + cell * 0.84, cell * 0.52, Math.max(2, cell * 0.07));
  if (!blink || run.over) ctx.drawImage(run.grace > 0 || run.over === "hearts" ? art.hurt : art.gotchi, Math.round(gx + pad), Math.round(gy + pad - lift), size, size);

  for (const spark of stage.sparks) {
    const age = (now - spark.at) / 600;
    if (age >= 1) continue;
    const sx = x(spark.col) + cell / 2, sy = y(spark.row) + cell * 0.3 - age * cell * 0.9;
    ctx.globalAlpha = Math.min(1, 2 - age * 2);
    ctx.font = `800 ${Math.max(12, Math.round(cell * 0.34))}px system-ui, sans-serif`;
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.lineWidth = 3; ctx.strokeStyle = "#160b2e";
    const label = spark.kind === "hit" ? "Ouch!" : spark.kind === "gate" ? "Safe!" : "+" + spark.kind.toUpperCase();
    ctx.fillStyle = spark.kind === "hit" ? "#ff4f7b" : spark.kind === "gate" ? "#5dff8c" : SHARD_COLOUR[spark.kind];
    ctx.strokeText(label, sx, sy); ctx.fillText(label, sx, sy);
    ctx.globalAlpha = 1;
  }

  // The Lickquidator tide: a dark swell with watching eyes that climbs the field.
  const tideTop = Math.round(base - (run.tide / 1000 - stage.camera) * cell) + cell;
  if (tideTop < height) {
    const fade = ctx.createLinearGradient(0, tideTop - cell * 0.6, 0, tideTop + cell * 0.5);
    fade.addColorStop(0, "rgb(64 16 120 / 0)"); fade.addColorStop(1, "rgb(40 8 84 / .96)");
    ctx.fillStyle = fade;
    ctx.fillRect(0, tideTop - cell * 0.6, width, cell * 1.1);
    ctx.fillStyle = "rgb(40 8 84 / .96)";
    ctx.fillRect(0, tideTop + cell * 0.5, width, height);
    for (let i = 0; i < cols; i++) {
      const sway = calm ? 0 : Math.sin(now / 240 + i * 1.3) * cell * 0.1, ex = x(i) + cell * 0.3, ey = tideTop + cell * 0.25 + sway + (i % 2) * cell * 0.3;
      ctx.fillStyle = "#ff2fa8";
      ctx.fillRect(Math.round(ex), Math.round(ey), Math.max(3, cell * 0.1), Math.max(3, cell * 0.1));
      ctx.fillRect(Math.round(ex + cell * 0.26), Math.round(ey), Math.max(3, cell * 0.1), Math.max(3, cell * 0.1));
    }
  }

  // Night runs out along the top edge: the bar fills towards dawn.
  const day = Math.min(1, tick / HOP.maxTicks);
  ctx.fillStyle = "rgb(12 7 32 / .7)";
  ctx.fillRect(0, 0, width, 6);
  const dawn = ctx.createLinearGradient(0, 0, width, 0);
  dawn.addColorStop(0, "#6a2ee0"); dawn.addColorStop(0.7, "#fa34f3"); dawn.addColorStop(1, "#ffd35a");
  ctx.fillStyle = dawn;
  ctx.fillRect(0, 0, Math.round(width * day), 6);
}

/** A still strip of the game for its card in the games sheet. */
export function drawBanner(canvas: HTMLCanvasElement, art: HopArt) {
  const ratio = Math.min(2, devicePixelRatio || 1), box = canvas.getBoundingClientRect();
  canvas.width = Math.max(1, Math.round(box.width * ratio)); canvas.height = Math.max(1, Math.round(box.height * ratio));
  const ctx = canvas.getContext("2d")!, cell = Math.floor(canvas.height / 2), cols = Math.ceil(canvas.width / cell);
  ctx.imageSmoothingEnabled = false;
  for (let r = 0; r < 2; r++) for (let c = 0; c < cols; c++) {
    const [a, b] = GROUND[r ? "calm" : "prowl"];
    ctx.fillStyle = (r + c) % 2 ? a : b;
    ctx.fillRect(c * cell, r * cell, cell, cell);
  }
  const pad = Math.round(cell * 0.12), put = (image: Sprite, col: number, row: number, scale = 1) => {
    const size = Math.round((cell - pad * 2) * scale);
    ctx.drawImage(image, col * cell + (cell - size) / 2, row * cell + (cell - size) / 2, size, size);
  };
  const mid = Math.floor(cols / 2);
  put(art.lick, mid + 2, 0); put(art.lick, Math.max(0, mid - 4), 0);
  put(art.shards.kek, mid, 0, 0.6); put(art.gotchi, mid, 1);
  put(art.shards.fud, mid - 2, 1, 0.6); put(art.shards.fomo, mid + 2, 1, 0.6); put(art.shards.alpha, mid + 4, 1, 0.6);
  put(art.thorn, mid - 4, 1); put(art.thorn, mid + 5, 0);
}
