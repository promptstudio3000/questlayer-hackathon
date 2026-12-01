// Drawing of Crystal Hunt. A quiet puzzle gets a flat look of its own (after the
// soft, clean shapes of Licky's Escape), unlike the pixel art of the Hop and the
// Watch: raised tiles of quarry earth, sunken pits where a spade went in, cut
// gems in the colours of Alchemica and a small lantern ghost who does the digging.
// Everything is drawn here with plain shapes: no image files, no borrowed art.
import { HUNT, VEINS, type HuntCell, type HuntFace, type HuntQuarry } from "../../../server/layer/hunt-game.mjs";
import type { Alchemica } from "../../../server/layer/gotchiverse-finds.mjs";
import { SHARD_COLOUR } from "./hop-art";

const LIGHT: Record<Alchemica, string> = { fud: "#c9ffd6", fomo: "#ffd0c4", alpha: "#d2fbff", kek: "#ecd4ff" };
const DARK: Record<Alchemica, string> = { fud: "#0f7a2f", fomo: "#9c2410", alpha: "#0b7f92", kek: "#5a1c9c" };
/** The colour a glow number is written in: a cold one for a lone crystal, warmer as more sleep around. */
export const GLOW_INK = ["#8f80c4", "#9dffb8", "#ffd35a", "#ffab5a", "#ff7a9a", "#ff5ad1", "#ff5ad1", "#ff5ad1", "#ff5ad1"];

/** How the quarry sits on the canvas: always square, centred, with a rim around it. */
export type HuntView = { width: number; height: number; cell: number; left: number; top: number; gap: number };
export function layoutHunt(width: number, height: number): HuntView {
  const room = Math.min(width, height), cell = Math.max(16, Math.floor((room * 0.94) / HUNT.size));
  const gap = Math.max(2, Math.round(cell * 0.06));
  return { width, height, cell, gap, left: Math.floor((width - cell * HUNT.size) / 2), top: Math.floor((height - cell * HUNT.size) / 2) };
}
/** The canvas point at the middle of a cell. */
export const centreOf = (view: HuntView, cell: number): [number, number] =>
  [view.left + ((cell % HUNT.size) + 0.5) * view.cell, view.top + (Math.floor(cell / HUNT.size) + 0.5) * view.cell];
/** The cell under a canvas point, or null outside the quarry. */
export function cellAt(view: HuntView, x: number, y: number): number | null {
  const col = Math.floor((x - view.left) / view.cell), row = Math.floor((y - view.top) / view.cell);
  return col < 0 || row < 0 || col >= HUNT.size || row >= HUNT.size ? null : row * HUNT.size + col;
}

/** Short-lived marks added by the stage: a spade going in, a gem leaping out, the ring of a chime, a word floating up. */
export type HuntFx =
  | { kind: "dust"; cell: number; at: number }
  | { kind: "gem"; cell: number; colour: string; at: number }
  | { kind: "chime"; cell: number; at: number }
  | { kind: "text"; cell: number; text: string; colour: string; at: number };
/** `last` is the cell dug or chimed last: the ghost waits over it while no cell is in hand. */
export type HuntStageState = { fx: HuntFx[]; digging: number | null; since: number; last: number | null };
const FX_LIFE: Record<HuntFx["kind"], number> = { dust: 480, gem: 700, chime: 900, text: 1100 };
export const huntFxAlive = (fx: HuntFx, now: number) => now - fx.at < FX_LIFE[fx.kind];

function rounded(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}
/** A cut gem: a six-sided stone with a light crown and a dark pavilion. */
function gem(ctx: CanvasRenderingContext2D, kind: Alchemica, x: number, y: number, size: number, alpha = 1) {
  const w = size * 0.5, h = size * 0.56, top = y - h * 0.5, crown = y - h * 0.12;
  ctx.globalAlpha = alpha;
  ctx.fillStyle = DARK[kind];
  ctx.beginPath(); ctx.moveTo(x - w, crown); ctx.lineTo(x, y + h * 0.5); ctx.lineTo(x + w, crown); ctx.closePath(); ctx.fill();
  ctx.fillStyle = SHARD_COLOUR[kind];
  ctx.beginPath(); ctx.moveTo(x - w * 0.42, crown); ctx.lineTo(x, y + h * 0.5); ctx.lineTo(x + w * 0.42, crown); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(x - w, crown); ctx.lineTo(x - w * 0.55, top); ctx.lineTo(x + w * 0.55, top); ctx.lineTo(x + w, crown); ctx.closePath(); ctx.fill();
  ctx.fillStyle = LIGHT[kind];
  ctx.beginPath(); ctx.moveTo(x - w * 0.42, crown); ctx.lineTo(x - w * 0.2, top); ctx.lineTo(x + w * 0.2, top); ctx.lineTo(x + w * 0.42, crown); ctx.closePath(); ctx.fill();
  ctx.globalAlpha = alpha * 0.9;
  ctx.fillStyle = "#ffffff";
  ctx.beginPath(); ctx.ellipse(x - w * 0.18, top + h * 0.16, w * 0.12, h * 0.05, -0.4, 0, Math.PI * 2); ctx.fill();
  ctx.globalAlpha = 1;
}
/** The lost thing of the quarry: a little golden keepsake on a loop of cord. */
function keepsake(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, alpha = 1) {
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = "#e6c58a"; ctx.lineWidth = Math.max(1.5, size * 0.05);
  ctx.beginPath(); ctx.arc(x, y - size * 0.2, size * 0.16, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke();
  ctx.fillStyle = "#b7832f";
  ctx.beginPath(); ctx.arc(x, y + size * 0.06, size * 0.24, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#ffd35a";
  ctx.beginPath(); ctx.arc(x, y + size * 0.04, size * 0.19, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#fff3c4";
  ctx.beginPath(); ctx.arc(x - size * 0.06, y - size * 0.02, size * 0.06, 0, Math.PI * 2); ctx.fill();
  ctx.globalAlpha = 1;
}
/** A four-pointed glint. */
function glint(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, colour: string) {
  ctx.fillStyle = colour;
  ctx.beginPath();
  ctx.moveTo(x, y - size); ctx.quadraticCurveTo(x, y, x + size, y); ctx.quadraticCurveTo(x, y, x, y + size); ctx.quadraticCurveTo(x, y, x - size, y); ctx.quadraticCurveTo(x, y, x, y - size);
  ctx.fill();
}
/** The digger: a round little gotchi ghost with a lantern whose light follows the oil left. */
export function ghost(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, light: number, now: number, calm: boolean) {
  const bob = calm ? 0 : Math.sin(now / 420) * size * 0.05, top = y - size * 0.5 + bob, w = size * 0.4;
  // The lantern's halo first, so the ghost stands in its light.
  const lx = x + w * 1.15, ly = y + size * 0.08 + bob;
  if (light > 0) {
    const halo = ctx.createRadialGradient(lx, ly, 0, lx, ly, size * (0.4 + light * 0.5));
    halo.addColorStop(0, "rgb(255 211 90 / " + (0.25 + light * 0.35) + ")"); halo.addColorStop(1, "rgb(255 211 90 / 0)");
    ctx.fillStyle = halo; ctx.beginPath(); ctx.arc(lx, ly, size * (0.4 + light * 0.5), 0, Math.PI * 2); ctx.fill();
  }
  ctx.fillStyle = "#f4eaff";
  ctx.beginPath();
  ctx.moveTo(x - w, top + w);
  ctx.arc(x, top + w, w, Math.PI, 0);
  ctx.lineTo(x + w, top + size * 0.86);
  // A hem of three scallops.
  for (let n = 0; n < 3; n++) {
    const from = x + w - (2 * w * n) / 3, to = x + w - (2 * w * (n + 1)) / 3;
    ctx.quadraticCurveTo((from + to) / 2, top + size * (n % 2 ? 0.78 : 1.0), to, top + size * 0.86);
  }
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = "#d9c8f7";
  ctx.beginPath(); ctx.ellipse(x + w * 0.45, top + size * 0.62, w * 0.35, size * 0.18, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#160b2e";
  ctx.beginPath(); ctx.ellipse(x - w * 0.36, top + w * 0.95, w * 0.15, w * 0.22, 0, 0, Math.PI * 2); ctx.ellipse(x + w * 0.36, top + w * 0.95, w * 0.15, w * 0.22, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#ff9fc6";
  ctx.beginPath(); ctx.ellipse(x - w * 0.62, top + w * 1.32, w * 0.14, w * 0.08, 0, 0, Math.PI * 2); ctx.ellipse(x + w * 0.62, top + w * 1.32, w * 0.14, w * 0.08, 0, 0, Math.PI * 2); ctx.fill();
  // The lantern on its handle.
  ctx.strokeStyle = "#4a3a66"; ctx.lineWidth = Math.max(1.5, size * 0.035);
  ctx.beginPath(); ctx.moveTo(x + w * 0.85, y - size * 0.06 + bob); ctx.lineTo(lx, ly - size * 0.12); ctx.stroke();
  rounded(ctx, lx - size * 0.09, ly - size * 0.11, size * 0.18, size * 0.22, size * 0.05);
  ctx.fillStyle = "#4a3a66"; ctx.fill();
  rounded(ctx, lx - size * 0.06, ly - size * 0.07, size * 0.12, size * 0.14, size * 0.03);
  ctx.fillStyle = light > 0 ? "#ffd35a" : "#6b5a8a"; ctx.fill();
}

type Paint = { rim: string; earth: string; earthTop: string; earthLow: string; pit: string; pitLow: string; rock: string; rockTop: string };
const PAINT: Paint = { rim: "#24164f", earth: "#7d63c4", earthTop: "#a28be3", earthLow: "#563d9e", pit: "#2b1b5e", pitLow: "#1d1146", rock: "#4b4573", rockTop: "#7a73a6" };

/**
 * Draws the quarry. `reveal` is the whole quarry once the hunt is over: what was
 * never dug is shown faintly, so the digger sees where the crystals slept.
 */
export function drawHunt(
  ctx: CanvasRenderingContext2D, view: HuntView, face: HuntFace, stage: HuntStageState, now: number,
  selected: number | null, calm: boolean, reveal: HuntQuarry | null,
) {
  const { cell, gap, width, height } = view, cells = face.cells, size = cell - gap * 2;
  ctx.fillStyle = "#0c0720";
  ctx.fillRect(0, 0, width, height);
  rounded(ctx, view.left - gap * 3, view.top - gap * 3, cell * HUNT.size + gap * 6, cell * HUNT.size + gap * 6, cell * 0.28);
  ctx.fillStyle = PAINT.rim; ctx.fill();
  const corner = (n: number) => [view.left + (n % HUNT.size) * cell + gap, view.top + Math.floor(n / HUNT.size) * cell + gap] as const;
  const radius = size * 0.2;
  for (let n = 0; n < cells.length; n++) {
    const c: HuntCell = cells[n], [x, y] = corner(n), [mx, my] = centreOf(view, n);
    const digging = stage.digging === n && !calm, wobble = digging ? Math.sin((now - stage.since) / 30) * size * 0.03 : 0;
    if (c.rock) {
      rounded(ctx, x, y, size, size, radius); ctx.fillStyle = PAINT.pit; ctx.fill();
      ctx.fillStyle = PAINT.rock;
      ctx.beginPath(); ctx.ellipse(mx, my + size * 0.06, size * 0.38, size * 0.32, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = PAINT.rockTop;
      ctx.beginPath(); ctx.ellipse(mx - size * 0.06, my - size * 0.04, size * 0.26, size * 0.18, -0.2, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "rgb(255 255 255 / .35)";
      ctx.beginPath(); ctx.ellipse(mx - size * 0.14, my - size * 0.1, size * 0.08, size * 0.04, -0.4, 0, Math.PI * 2); ctx.fill();
      continue;
    }
    if (c.dug) {
      rounded(ctx, x, y, size, size, radius); ctx.fillStyle = PAINT.pitLow; ctx.fill();
      rounded(ctx, x + size * 0.04, y + size * 0.07, size * 0.92, size * 0.89, radius * 0.9); ctx.fillStyle = PAINT.pit; ctx.fill();
      if (c.dug !== "crystal") {
        if (c.dug === "relic") keepsake(ctx, mx, my, size * 0.8);
        const glow = c.glow ?? 0;
        if (c.dug === "earth" && glow > 0) {
          const halo = ctx.createRadialGradient(mx, my, 0, mx, my, size * 0.48);
          halo.addColorStop(0, GLOW_INK[glow] + "55"); halo.addColorStop(1, GLOW_INK[glow] + "00");
          ctx.fillStyle = halo; ctx.fillRect(x, y, size, size);
        }
        if (c.dug === "earth") {
          ctx.font = `800 ${Math.round(size * (glow ? 0.46 : 0.32))}px system-ui, sans-serif`;
          ctx.textAlign = "center"; ctx.textBaseline = "middle";
          ctx.fillStyle = GLOW_INK[glow];
          ctx.fillText(glow ? String(glow) : "·", mx, my + size * 0.03);
        } else if (glow > 0) {
          ctx.font = `800 ${Math.round(size * 0.24)}px system-ui, sans-serif`;
          ctx.textAlign = "right"; ctx.textBaseline = "bottom";
          ctx.fillStyle = GLOW_INK[glow];
          ctx.fillText(String(glow), x + size * 0.92, y + size * 0.96);
        }
        if (c.glint) glint(ctx, x + size * 0.8, y + size * 0.2, size * 0.1, "#ffd35a");
      }
      continue;
    }
    // Unturned earth: a raised tile with a lit top edge.
    rounded(ctx, x, y + size * 0.06, size, size * 0.94, radius); ctx.fillStyle = PAINT.earthLow; ctx.fill();
    rounded(ctx, x + wobble, y, size, size * 0.9, radius); ctx.fillStyle = PAINT.earth; ctx.fill();
    rounded(ctx, x + size * 0.12 + wobble, y + size * 0.08, size * 0.76, size * 0.1, size * 0.05); ctx.fillStyle = PAINT.earthTop; ctx.fill();
    const slept = reveal ? reveal.vein[n] : -1;
    if (slept >= 0) gem(ctx, VEINS[slept].kind, mx, my - size * 0.04, size * 0.66, 0.55);
    else if (reveal && reveal.relic === n) keepsake(ctx, mx, my - size * 0.04, size * 0.6, 0.6);
    if (c.sings === true && slept < 0) {
      // A chime heard crystal here: soft rings that breathe.
      const beat = calm ? 0.5 : (Math.sin(now / 300 + n) + 1) / 2;
      ctx.strokeStyle = "rgb(53 230 255 / " + (0.55 + beat * 0.4) + ")"; ctx.lineWidth = Math.max(2, size * 0.06);
      ctx.beginPath(); ctx.arc(mx, my - size * 0.04, size * (0.2 + beat * 0.06), 0, Math.PI * 2); ctx.stroke();
      ctx.globalAlpha = 0.5; ctx.beginPath(); ctx.arc(mx, my - size * 0.04, size * (0.32 + beat * 0.06), 0, Math.PI * 2); ctx.stroke(); ctx.globalAlpha = 1;
    } else if (c.sings === false && slept < 0) {
      ctx.fillStyle = "rgb(22 11 46 / .4)";
      ctx.beginPath(); ctx.arc(mx, my - size * 0.04, size * 0.1, 0, Math.PI * 2); ctx.fill();
    }
  }
  // Veins dug whole are joined by a band of their colour, and the gems sit on it.
  VEINS.forEach((vein, v) => {
    if (!face.whole[v] || vein.length < 2) return;
    const mine = cells.map((c, n) => (c.vein === v ? n : -1)).filter((n) => n >= 0);
    const [ax, ay] = centreOf(view, mine[0]), [bx, by] = centreOf(view, mine[mine.length - 1]), band = size * 0.62;
    ctx.globalAlpha = 0.3; ctx.fillStyle = SHARD_COLOUR[vein.kind];
    rounded(ctx, Math.min(ax, bx) - band / 2, Math.min(ay, by) - band / 2, Math.abs(bx - ax) + band, Math.abs(by - ay) + band, band / 2); ctx.fill();
    ctx.globalAlpha = 1;
  });
  cells.forEach((c, n) => { if (c.dug === "crystal" && c.kind) { const [mx, my] = centreOf(view, n); gem(ctx, c.kind, mx, my, size * 0.86); } });
  // The cell in hand.
  if (selected !== null && !cells[selected]?.rock) {
    const [x, y] = corner(selected);
    ctx.strokeStyle = "#ffd35a"; ctx.lineWidth = Math.max(3, size * 0.07);
    rounded(ctx, x - gap * 0.5, y - gap * 0.5, size + gap, size + gap, radius * 1.1); ctx.stroke();
  }
  // The ghost floats at the upper corner of the cell in hand, or of the cell it worked last; it rests once the hunt is over.
  const spot = reveal ? null : selected ?? stage.digging ?? stage.last ?? 2;
  if (spot !== null) {
    const [gx, gy] = centreOf(view, spot);
    ghost(ctx, gx + cell * 0.36, gy - cell * 0.46, cell * 0.56, Math.min(1, face.oil / HUNT.oil), now, calm);
  }
  for (const fx of stage.fx) {
    const t = (now - fx.at) / FX_LIFE[fx.kind], [mx, my] = centreOf(view, fx.cell);
    if (t < 0 || t >= 1) continue;
    if (fx.kind === "dust") {
      ctx.fillStyle = "#a28be3";
      for (let k = 0; k < 7; k++) {
        const angle = (k / 7) * Math.PI * 2 + fx.cell, far = calm ? 0.3 : 0.25 + t * 0.4;
        ctx.globalAlpha = (1 - t) * 0.8;
        ctx.beginPath(); ctx.arc(mx + Math.cos(angle) * size * far, my + Math.sin(angle) * size * far, size * 0.06 * (1 - t * 0.5), 0, Math.PI * 2); ctx.fill();
      }
    } else if (fx.kind === "gem") {
      for (let k = 0; k < 5; k++) {
        const angle = (k / 5) * Math.PI * 2 - Math.PI / 2, far = size * (0.35 + t * (calm ? 0 : 0.35));
        ctx.globalAlpha = 1 - t;
        glint(ctx, mx + Math.cos(angle) * far, my + Math.sin(angle) * far, size * 0.1 * (1 - t * 0.4), k % 2 ? "#ffffff" : fx.colour);
      }
    } else if (fx.kind === "chime") {
      const reach = cell * (0.6 + t * 1.0);
      ctx.globalAlpha = (1 - t) * 0.8; ctx.strokeStyle = "#35e6ff"; ctx.lineWidth = Math.max(2, size * 0.05);
      rounded(ctx, mx - reach, my - reach, reach * 2, reach * 2, reach * 0.4); ctx.stroke();
    } else {
      ctx.globalAlpha = t < 0.7 ? 1 : (1 - t) / 0.3;
      ctx.font = `800 ${Math.round(size * 0.3)}px system-ui, sans-serif`;
      ctx.textAlign = "center"; ctx.textBaseline = "middle";
      const rise = calm ? 0 : t * size * 0.6, lift = Math.max(size * 0.22 - my + size * 0.45 + rise, 0);
      ctx.lineWidth = 4; ctx.strokeStyle = "#160b2e"; ctx.strokeText(fx.text, mx, my - size * 0.45 - rise + lift);
      ctx.fillStyle = fx.colour; ctx.fillText(fx.text, mx, my - size * 0.45 - rise + lift);
    }
    ctx.globalAlpha = 1;
  }
}

/** A still strip of the quarry for the game's card in the games sheet. */
export function drawHuntBanner(canvas: HTMLCanvasElement) {
  const ratio = Math.min(2, devicePixelRatio || 1), box = canvas.getBoundingClientRect();
  canvas.width = Math.max(1, Math.round(box.width * ratio)); canvas.height = Math.max(1, Math.round(box.height * ratio));
  const ctx = canvas.getContext("2d")!, w = canvas.width, h = canvas.height, cell = Math.floor(h / 2.2), cols = Math.ceil(w / cell) + 1;
  ctx.fillStyle = PAINT.rim; ctx.fillRect(0, 0, w, h);
  const top = Math.round((h - cell * 2) / 2), left = Math.round((w - cols * cell) / 2), size = cell - 6;
  // A fixed little patch: earth, pits with their glow, a vein of FOMO dug whole and a KEK gem still to come.
  const plan = "eeg2KeeRe1ffeeg0e" + "e3eeFFFe2eAreeee", glows: Record<string, number> = { "0": 0, "1": 1, "2": 2, "3": 3 };
  for (let r = 0; r < 2; r++) for (let c = 0; c < cols; c++) {
    const mark = plan[(r * 17 + c) % plan.length], x = left + c * cell + 3, y = top + r * cell + 3, mx = x + size / 2, my = y + size / 2;
    if (mark === "e" || mark === "K" || mark === "A") {
      rounded(ctx, x, y + size * 0.06, size, size * 0.94, size * 0.2); ctx.fillStyle = PAINT.earthLow; ctx.fill();
      rounded(ctx, x, y, size, size * 0.9, size * 0.2); ctx.fillStyle = PAINT.earth; ctx.fill();
      if (mark !== "e") { ctx.strokeStyle = "#35e6ff"; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(mx, my - 2, size * 0.24, 0, Math.PI * 2); ctx.stroke(); }
      continue;
    }
    rounded(ctx, x, y, size, size, size * 0.2); ctx.fillStyle = PAINT.pit; ctx.fill();
    if (mark === "R") { ctx.fillStyle = PAINT.rock; ctx.beginPath(); ctx.ellipse(mx, my + 2, size * 0.36, size * 0.3, 0, 0, Math.PI * 2); ctx.fill(); }
    else if (mark === "F") gem(ctx, "fomo", mx, my, size * 0.8);
    else if (mark === "f") gem(ctx, "fud", mx, my, size * 0.8);
    else if (mark === "r") keepsake(ctx, mx, my, size * 0.8);
    else if (mark in glows) {
      ctx.font = `800 ${Math.round(size * 0.46)}px system-ui, sans-serif`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.fillStyle = GLOW_INK[glows[mark]]; ctx.fillText(glows[mark] ? mark : "·", mx, my);
    }
  }
  ghost(ctx, left + cell * 4.6, top + cell * 0.5, cell * 0.8, 1, 0, true);
}
