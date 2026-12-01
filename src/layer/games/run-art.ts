// Pixel art and drawing of Portal Run: the rift road seen from the side. Every
// sprite is drawn here from a small grid of letters (the gotchi, the
// Lickquidator and the shards are those of Alchemica Hop), so the game ships no
// image files and borrows no one's art. Distances come from the shared engine
// (server/layer/run-game.mjs) in thousandths of a pace.
import { RUN, type Run, type RunAttack, type RunTrack } from "../../../server/layer/run-game.mjs";
import type { Alchemica } from "../../../server/layer/gotchiverse-finds.mjs";
import { GOTCHI, GOTCHI_BODY, LICK, LICK_BODY, SHARD_COLOUR, shard, sprite, type Sprite } from "./hop-art";

const GOTCHI_LOW = [
  "................",
  "....oooooooo....",
  "..oowwwwwwwwoo..",
  ".owwweewweewwwo.",
  "owwwwepwwepwwwwo",
  "owwcwwwmmwwwcwwo",
  ".owwwwwwwwwwwwo.",
  "..osswosswosso..",
  "...oo..oo..oo...",
];
const THORN = [
  "....d.....",
  "...dGd..d.",
  ".d.dgd.dGd",
  "dGddgGddgd",
  "dgGdggdgGd",
  ".dgggpggd.",
  "dGgdgggdgd",
  "dddddddddd",
];
const CROWN = [
  "..d...d..d...d..",
  ".dyd.dydddyd.dyd",
  ".dyydyybbyydyyd.",
  "..dyyyyyyyyyyd..",
  "...dddddddddd...",
];
const PAINT = {
  skyTop: "#0b0620", skyLow: "#2b1263", far: "#1b0f43", farLit: "#2a1860", mid: "#3a1c7c", midLit: "#6a3fd0",
  lip: "#b98cff", lipDark: "#6a3fd0", dirt: "#24124f", dirtDark: "#170a36", speck: "#3a2170", stone: "#3a2470", stoneLit: "#5b3a9e",
  void: "#05020d", voidGlow: "#5b22c9", cloud: "#26124f", cloudLit: "#6a4ac0", tongue: "#ff5f8f", tongueLit: "#ffb1c8", tongueDark: "#3a0a20",
  gate: "#fa34f3", gateCyan: "#35e6ff", bar: "#c2b6ff", barDark: "#4b3a8a", ink: "#f4eaff", danger: "#ff2f6a", gold: "#ffd35a",
};
const WARDEN_BODY = { d: "#12051f", k: "#4b1d8f", l: "#7a3fe0", m: "#ffd35a", y: "#ff2f5a", t: "#ff5f8f" };
const SHADE_BODY = { d: "#0b0418", k: "#2b1257", l: "#3d1c78", m: "#ff2fa8", y: "#ff2fa8", t: "#5a1c4a" };
const WHITE = Object.fromEntries([..."dklmytowsepc"].map((letter) => [letter, "#ffffff"]));

export type RunArt = {
  gotchi: Sprite; low: Sprite; hurt: Sprite; hurtLow: Sprite; lick: Sprite; shade: Sprite; thorn: Sprite;
  warden: Sprite; flash: Sprite; crown: Sprite; shards: Record<Alchemica, Sprite>;
};
export function createRunArt(): RunArt {
  const hurt = { ...GOTCHI_BODY, w: "#ffd9e6", s: "#ffb1c8", o: "#e0347a" };
  return {
    gotchi: sprite(GOTCHI, GOTCHI_BODY), low: sprite(GOTCHI_LOW, GOTCHI_BODY), hurt: sprite(GOTCHI, hurt), hurtLow: sprite(GOTCHI_LOW, hurt),
    lick: sprite(LICK, LICK_BODY), shade: sprite(LICK, SHADE_BODY), thorn: sprite(THORN, { d: "#0b2a17", g: "#1f8a45", G: "#5dff8c", p: "#ff5f8f" }),
    warden: sprite(LICK, WARDEN_BODY), flash: sprite(LICK, WHITE), crown: sprite(CROWN, { d: "#3a2205", y: "#ffd35a", b: "#35e6ff" }),
    shards: { fud: shard("fud"), fomo: shard("fomo"), alpha: shard("alpha"), kek: shard("kek") },
  };
}

/**
 * How the road sits on the canvas: `px` device pixels to a pixel of art (whole, so the art stays crisp), a pace
 * is twelve of them, `ground` is the road's top edge and `gx` where the gotchi runs. At least thirteen paces show.
 */
export type RunView = { width: number; height: number; px: number; pace: number; ground: number; gx: number; ratio: number };
export function layoutRun(width: number, height: number, ratio = 1): RunView {
  const px = Math.max(1, Math.floor(Math.min(width / (13 * 12), height / (7 * 12)))), pace = px * 12;
  // On a tall phone the road sits higher, so the play is not squeezed against the buttons and the rift shows below.
  const below = Math.max(pace * 1.2, height * (height > width * 1.1 ? 0.34 : 0.2));
  return { width, height, px, pace, ground: Math.round(height - below), gx: Math.round(width * 0.3), ratio };
}
/**
 * Past the last gate the gotchi glides a little way into the Warden's hall (the gate seals behind it); the Warden
 * stands and its cage hangs this far past the end of the road. Only the picture moves: the engine keeps the gotchi
 * at the end of the road.
 */
export const HALL = 1800, WARDEN_AT = HALL + 5000, CAGE_AT = HALL + 8000;
/** How far into the hall the gotchi has glided at a (fractional) tick. */
const glide = (run: Run, t: number) => (run.phase === "warden" && run.warden ? HALL * Math.min(1, (t - run.warden.since) / 24) : 0);

export type RunFx = { kind: "shard" | "hit" | "banish" | "gate" | "strike" | "freed"; x: number; y: number; at: number; text?: string; tint?: string };
/** What the stage remembers between frames: the effects, a shake and where the gotchi was a tick ago (for smooth motion). */
export type RunStageState = { fx: RunFx[]; shake: number; prev: { x: number; y: number; lead: number }; freedAt: number };
const FX_LIFE: Record<RunFx["kind"], number> = { shard: 800, hit: 500, banish: 600, gate: 900, strike: 700, freed: 1800 };
export const runFxAlive = (fx: RunFx, now: number) => now - fx.at < FX_LIFE[fx.kind];

function mix(n: number) {
  let h = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}
const fract = (n: number) => n - Math.floor(n);
const VEIN = [SHARD_COLOUR.fud, SHARD_COLOUR.alpha, SHARD_COLOUR.kek, SHARD_COLOUR.fomo];

/** The danger the stage shows: what the Warden is about to do and what answers it. */
export const CALL: Record<RunAttack, "jump" | "slide" | "low"> = { sweep: "jump", stomp: "jump", swing: "slide", spit: "low" };

export function drawRun(ctx: CanvasRenderingContext2D, v: RunView, art: RunArt, run: Run, stage: RunStageState, now: number, frac: number, calm: boolean) {
  const { px, pace, ground, gx } = v, track = run.track, t = run.tick + frac;
  const x = stage.prev.x + (run.x - stage.prev.x) * frac, y = Math.max(0, stage.prev.y + (run.y - stage.prev.y) * frac);
  const lead = stage.prev.lead + (run.lead - stage.prev.lead) * frac;
  const into = glide(run, t), cam = Math.min(x, track.end) + into;
  const shake = !calm && now < stage.shake ? Math.round(Math.sin(now / 18) * px) : 0;
  const X = (wx: number) => Math.round(gx + ((wx - cam) * pace) / 1000) + shake, Y = (wy: number) => Math.round(ground - (wy * pace) / 1000);
  ctx.imageSmoothingEnabled = false;
  drawSky(ctx, v, cam, now, calm);
  drawGround(ctx, v, track, X, cam);

  // The three portal gates, each a ring of light standing on the road.
  track.gates.forEach((gate, i) => {
    const sx = X(gate);
    if (sx < -pace * 2 || sx > v.width + pace * 2) return;
    const open = run.gates > i, cy = Y(1150), ry = Math.round(pace * 1.25), rx = Math.round(pace * 0.42);
    ctx.lineWidth = px * 2;
    ctx.strokeStyle = open ? PAINT.gateCyan : PAINT.gate;
    ctx.globalAlpha = 0.22; ctx.fillStyle = ctx.strokeStyle;
    ctx.beginPath(); ctx.ellipse(sx, cy, rx, ry, 0, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1; ctx.stroke();
    ctx.fillStyle = PAINT.stoneLit;
    ctx.fillRect(sx - rx - px * 2, ground - px * 3, px * 4, px * 3);
    ctx.fillRect(sx + rx - px * 2, ground - px * 3, px * 4, px * 3);
    label(ctx, v, i + 1 + " of " + RUN.stretches, sx, cy - ry - px * 4, open ? PAINT.gateCyan : PAINT.ink);
  });

  // Obstacles, shards and Lickquidators of the road.
  for (const item of track.items) {
    const a = X(item.x0), b = X(item.x1);
    if (b < -pace * 3 || a > v.width + pace * 3) continue;
    if (item.type === "thorn") ctx.drawImage(art.thorn, Math.round((a + b) / 2 - 5 * px), ground - 8 * px, 10 * px, 8 * px);
    else if (item.type === "bar") drawTongue(ctx, v, a, b, Y, t, calm);
    else if (item.type === "shard" && !run.taken.has(item.id)) {
      const bob = calm ? 0 : Math.round(Math.sin(now / 260 + item.id) * px), sy = Y(item.y ?? 500) + bob;
      if ((item.y ?? 0) > 1000) { ctx.globalAlpha = 0.25; ctx.fillStyle = SHARD_COLOUR[item.kind!]; ctx.beginPath(); ctx.arc(a, sy, px * 9, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1; }
      ctx.drawImage(art.shards[item.kind!], a - 6 * px, sy - 6 * px, 12 * px, 12 * px);
    }
  }
  for (const lick of run.licks) {
    if (run.gone.has(lick.id)) continue;
    const at = lick.wake === null ? lick.x0 : lick.x0 - RUN.walk * Math.max(0, t - lick.wake), sx = X(at);
    if (sx < -pace * 2 || sx > v.width + pace * 2) continue;
    const hop = lick.wake === null || calm ? 0 : Math.round(Math.abs(Math.sin((t + lick.id * 3) / 5)) * 3 * px);
    ctx.drawImage(art.lick, sx - 8 * px, ground - 16 * px - hop, 16 * px, 16 * px);
  }

  drawWarden(ctx, v, art, run, X, Y, now, calm, stage.freedAt);
  drawCage(ctx, v, art, run, X, now, stage.freedAt, calm);
  drawGotchi(ctx, v, art, run, x + into, y, X, Y, now, calm);

  // The wave of Lickquidators behind: a wall of shadows when it is near, a glow at the edge when it is not.
  if (run.phase === "road") {
    const front = X(x - lead);
    if (front > -pace * 2) {
      const fog = ctx.createLinearGradient(front - pace * 4, 0, front + pace * 0.5, 0);
      fog.addColorStop(0, "rgb(8 3 20 / .95)"); fog.addColorStop(1, "rgb(8 3 20 / 0)");
      ctx.fillStyle = fog; ctx.fillRect(0, 0, Math.max(0, front + pace * 0.5), v.height);
      for (let row = 0; row < 4; row++) for (let col = 0; col < 3; col++) {
        const bob = calm ? 0 : Math.round(Math.sin(now / 140 + row * 1.7 + col) * 2 * px);
        ctx.drawImage(art.shade, front - (col + 1) * 13 * px - (row % 2) * 6 * px, ground - (16 + row * 13) * px + bob, 16 * px, 16 * px);
      }
    }
    const near = 1 - Math.min(1, Math.max(0, (lead - 1500) / 5000));
    if (near > 0) {
      const edge = ctx.createLinearGradient(0, 0, pace * 2.5, 0);
      edge.addColorStop(0, `rgb(255 47 106 / ${0.15 + 0.45 * near * (calm ? 1 : 0.75 + 0.25 * Math.sin(now / 160))})`); edge.addColorStop(1, "rgb(255 47 106 / 0)");
      ctx.fillStyle = edge; ctx.fillRect(0, 0, pace * 2.5, v.height);
    }
  }

  // Effects last, over everything.
  for (const fx of stage.fx) {
    const age = (now - fx.at) / FX_LIFE[fx.kind];
    if (age < 0 || age >= 1) continue;
    const sx = X(fx.x), sy = Y(fx.y);
    ctx.globalAlpha = 1 - age;
    if (fx.kind === "hit" || fx.kind === "strike") burst(ctx, sx, sy, px * (6 + age * 10), fx.kind === "hit" ? PAINT.danger : "#ffffff", px);
    else if (fx.kind === "banish") { ctx.fillStyle = "#a06cf0"; for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; ctx.fillRect(Math.round(sx + Math.cos(a) * age * pace) - px, Math.round(sy + Math.sin(a) * age * pace) - px, px * 2, px * 2); } }
    else if (fx.kind === "gate") { ctx.strokeStyle = PAINT.gateCyan; ctx.lineWidth = px * 2; ctx.beginPath(); ctx.ellipse(sx, sy, pace * (0.4 + age), pace * (1.25 + age), 0, 0, Math.PI * 2); ctx.stroke(); }
    else if (fx.kind === "shard" || fx.kind === "freed") { ctx.fillStyle = fx.tint ?? PAINT.gold; for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2 + age * 3; ctx.fillRect(Math.round(sx + Math.cos(a) * px * 8) - px, Math.round(sy + Math.sin(a) * px * 8) - px, px * 2, px * 2); } }
    if (fx.text) label(ctx, v, fx.text, sx, Math.max(Math.round(18 * v.ratio), sy - px * 10 - Math.round(age * pace * 0.8)), fx.tint ?? PAINT.ink);
    ctx.globalAlpha = 1;
  }
}

function drawSky(ctx: CanvasRenderingContext2D, v: RunView, cam: number, now: number, calm: boolean, rift = true) {
  const { width, ground, pace, px } = v, sky = ctx.createLinearGradient(0, 0, 0, ground);
  sky.addColorStop(0, PAINT.skyTop); sky.addColorStop(1, PAINT.skyLow);
  ctx.fillStyle = sky; ctx.fillRect(0, 0, width, ground);
  const shift = (paces: number, rate: number) => (cam / 1000) * pace * rate + paces;
  // Stars, barely moving.
  for (let i = 0; i < 70; i++) {
    const h = mix(i + 11), sx = Math.round(fract((h & 0xffff) / 65536 - shift(0, 0.03) / (width + 40)) * (width + 40)) - 20, sy = Math.round(((h >>> 16) / 65536) * ground * 0.8);
    ctx.globalAlpha = calm ? 0.7 : 0.45 + 0.4 * Math.abs(Math.sin(now / 900 + i));
    ctx.fillStyle = i % 9 === 0 ? PAINT.gateCyan : PAINT.ink;
    ctx.fillRect(sx, sy, px, px);
  }
  ctx.globalAlpha = 1;
  // The rift itself, a ring of light over the road.
  if (rift) drawRift(ctx, v, cam);
  // Far towers of the Citaadel, then crystal crags nearer by.
  scenery(ctx, v, cam);
}
function drawRift(ctx: CanvasRenderingContext2D, v: RunView, cam: number) {
  const { width, ground, pace, px } = v, shift = (paces: number, rate: number) => (cam / 1000) * pace * rate + paces;
  const rx = Math.round(width * 0.8 - shift(0, 0.02)), ry = Math.round(ground * 0.28), r = pace * 1.6;
  const glow = ctx.createRadialGradient(rx, ry, r * 0.4, rx, ry, r * 1.6);
  glow.addColorStop(0, "rgb(250 52 243 / .35)"); glow.addColorStop(1, "rgb(250 52 243 / 0)");
  ctx.fillStyle = glow; ctx.fillRect(rx - r * 2, ry - r * 2, r * 4, r * 4);
  ctx.lineWidth = px * 2; ctx.strokeStyle = "#ff8af8"; ctx.beginPath(); ctx.arc(rx, ry, r, 0, Math.PI * 2); ctx.stroke();
  ctx.lineWidth = px; ctx.strokeStyle = PAINT.gateCyan; ctx.beginPath(); ctx.arc(rx, ry, r - px * 3, 0, Math.PI * 2); ctx.stroke();
}
function scenery(ctx: CanvasRenderingContext2D, v: RunView, cam: number) {
  const { ground, pace, px } = v;
  layer(v, cam, 0.15, pace * 3, (n, sx, w) => {
    const h = mix(n * 31 + 7), tall = pace * (2 + (h % 5) * 0.6);
    ctx.fillStyle = PAINT.far; ctx.fillRect(sx, ground - tall, w - px * 2, tall);
    ctx.fillStyle = PAINT.farLit; ctx.fillRect(sx + px * 2, ground - tall + px * 3, px * 2, px * 2);
    if (h & 8) { ctx.fillStyle = PAINT.far; ctx.fillRect(sx + Math.round(w / 3), ground - tall - pace * 0.8, px * 4, pace * 0.8); }
  });
  layer(v, cam, 0.45, pace * 2, (n, sx, w) => {
    const h = mix(n * 17 + 3);
    if (h % 3 === 0) return;
    const tall = pace * (0.6 + (h % 4) * 0.35), mid = sx + Math.round(w / 2);
    ctx.fillStyle = PAINT.mid;
    ctx.beginPath(); ctx.moveTo(mid - px * 6, ground); ctx.lineTo(mid, ground - tall); ctx.lineTo(mid + px * 6, ground); ctx.fill();
    ctx.fillStyle = PAINT.midLit;
    ctx.beginPath(); ctx.moveTo(mid, ground - tall); ctx.lineTo(mid + px * 2, ground - tall * 0.4); ctx.lineTo(mid, ground); ctx.fill();
  });
}
/** A band of scenery that slides by at `rate` of the road's speed, cut into pieces `size` wide. */
function layer(v: RunView, cam: number, rate: number, size: number, piece: (n: number, sx: number, w: number) => void) {
  const offset = ((cam / 1000) * v.pace * rate) - v.gx, first = Math.floor(offset / size);
  for (let n = first; n * size - offset < v.width; n++) piece(n, Math.round(n * size - offset), Math.round(size));
}

function drawGround(ctx: CanvasRenderingContext2D, v: RunView, track: RunTrack, X: (wx: number) => number, cam: number) {
  const { width, height, ground, px, pace } = v;
  ctx.fillStyle = PAINT.dirt; ctx.fillRect(0, ground, width, height - ground);
  // Strata of the rift deep under the road, darker and darker, with a vein of crystal here and there.
  for (let band = 1; ground + band * pace * 0.9 < height; band++) {
    ctx.fillStyle = band % 2 ? PAINT.dirtDark : PAINT.speck;
    ctx.fillRect(0, ground + Math.round(band * pace * 0.9) - px, width, px * (band % 2 ? 2 : 1));
  }
  const deep = height - ground > pace * 3;
  if (deep) {
    const shade = ctx.createLinearGradient(0, ground + pace * 2, 0, height);
    shade.addColorStop(0, "rgb(5 2 13 / 0)"); shade.addColorStop(1, "rgb(5 2 13 / .7)");
    ctx.fillStyle = shade; ctx.fillRect(0, ground + pace * 2, width, height - ground - pace * 2);
  }
  // Pebbles in the earth, every half pace, by a fixed pattern so they move with the road.
  const left = cam - (v.gx * 1000) / pace, firstTile = Math.floor(left / 500);
  for (let n = firstTile; ; n++) {
    const sx = X(n * 500);
    if (sx > width) break;
    const h = mix(n);
    ctx.fillStyle = PAINT.speck;
    ctx.fillRect(sx + (h % 5) * px, ground + px * (3 + ((h >>> 4) % 9)), px * 2, px);
    if (h & 16) ctx.fillRect(sx + ((h >>> 8) % 5) * px, ground + px * (12 + ((h >>> 12) % 12)), px, px);
    if (deep && h % 11 === 0) {
      ctx.fillStyle = VEIN[(h >>> 6) % VEIN.length];
      const vy = ground + pace * 1.6 + ((h >>> 9) % 5) * pace * 0.45;
      ctx.fillRect(sx, vy, px * 2, px * 2); ctx.fillRect(sx + px * 2, vy - px, px * 2, px * 2); ctx.fillRect(sx + px * 4, vy + px, px, px);
    }
  }
  // Past the last gate the road turns to the flagstones of the Warden's hall.
  const hall = X(track.end);
  if (hall < width) {
    ctx.fillStyle = PAINT.stone; ctx.fillRect(Math.max(0, hall), ground, width, px * 4);
    ctx.fillStyle = PAINT.stoneLit;
    for (let sx = hall; sx < width; sx += px * 12) if (sx >= -px * 12) ctx.fillRect(sx, ground, px * 10, px);
  }
  ctx.fillStyle = PAINT.lip; ctx.fillRect(0, ground, Math.max(0, Math.min(width, hall)), px);
  ctx.fillStyle = PAINT.lipDark; ctx.fillRect(0, ground + px, Math.max(0, Math.min(width, hall)), px);
  // Pits open in the road down into the rift.
  for (const item of track.items) {
    if (item.type !== "pit") continue;
    const a = X(item.x0), b = X(item.x1);
    if (b < 0 || a > width) continue;
    const deep = ctx.createLinearGradient(0, ground, 0, height);
    deep.addColorStop(0, PAINT.void); deep.addColorStop(1, PAINT.voidGlow);
    ctx.fillStyle = deep; ctx.fillRect(a, ground, b - a, height - ground);
    ctx.fillStyle = PAINT.dirtDark; ctx.fillRect(a - px, ground, px * 2, height - ground); ctx.fillRect(b - px, ground, px * 2, height - ground);
  }
}

function drawTongue(ctx: CanvasRenderingContext2D, v: RunView, a: number, b: number, Y: (wy: number) => number, t: number, calm: boolean) {
  const { px, pace } = v, bottom = Y(900), top = Y(2500), sway = calm ? 0 : Math.round(Math.sin(t / 9) * px), mid = Math.round((a + b) / 2);
  // A Lickquidator's tongue hangs out of a rift cloud, down to the height of a standing gotchi's eyes.
  const l = a + sway, w = b - a, round = Math.round(w / 2);
  ctx.fillStyle = PAINT.tongueDark;
  ctx.fillRect(l - px, top, w + px * 2, bottom - top - round);
  ctx.beginPath(); ctx.arc(l + round, bottom - round, round + px, 0, Math.PI); ctx.fill();
  ctx.fillStyle = PAINT.tongue;
  ctx.fillRect(l, top, w, bottom - top - round);
  ctx.beginPath(); ctx.arc(l + round, bottom - round, round, 0, Math.PI); ctx.fill();
  ctx.fillStyle = PAINT.tongueLit; ctx.fillRect(l + px * 2, top, px * 2, bottom - top - round - px * 2);
  ctx.fillStyle = "#d93a6e"; ctx.fillRect(l + round, top + px * 2, px, bottom - top - round - px * 3);
  // The cloud: three puffs, lit from above.
  for (const [dx, dy, r] of [[-0.55, 0.1, 0.5], [0.55, 0.1, 0.5], [0, -0.15, 0.62]]) {
    ctx.fillStyle = PAINT.cloudLit; ctx.beginPath(); ctx.arc(mid + dx * pace, top + dy * pace - px * 2, r * pace, 0, Math.PI * 2); ctx.fill();
  }
  for (const [dx, dy, r] of [[-0.55, 0.1, 0.5], [0.55, 0.1, 0.5], [0, -0.15, 0.62]]) {
    ctx.fillStyle = PAINT.cloud; ctx.beginPath(); ctx.arc(mid + dx * pace, top + dy * pace, r * pace, 0, Math.PI * 2); ctx.fill();
  }
  ctx.fillStyle = PAINT.danger; ctx.fillRect(mid - pace * 0.3, top - px, px * 2, px * 2); ctx.fillRect(mid + pace * 0.3 - px * 2, top - px, px * 2, px * 2);
  // A drip, so the eye reads the lower edge.
  if (!calm) { ctx.fillStyle = PAINT.tongueLit; ctx.fillRect(mid - px, bottom + Math.round(fract(t / 40) * pace * 0.6), px * 2, px * 2); }
}

function drawGotchi(ctx: CanvasRenderingContext2D, v: RunView, art: RunArt, run: Run, x: number, y: number, X: (wx: number) => number, Y: (wy: number) => number, now: number, calm: boolean) {
  const { px, pace, ground } = v, low = run.slide > 0 && run.y === 0, hurt = run.stumble > 0 || (run.phase === "warden" && run.grace > RUN.graceTicks - 12);
  let sx = X(x);
  // Before the Warden a dash is a lunge: far into its face while it reels, a short burst otherwise.
  if (run.phase === "warden" && run.dash > 0) {
    const reach = run.warden?.state === "reel" ? WARDEN_AT - HALL - 1400 : 900, k = Math.sin(((RUN.dashTicks - run.dash) / RUN.dashTicks) * Math.PI);
    sx += Math.round((reach * pace * k) / 1000);
  }
  if (y > 0) {
    const s = Math.max(0.35, 1 - y / 2200);
    ctx.globalAlpha = 0.35; ctx.fillStyle = "#000";
    ctx.beginPath(); ctx.ellipse(sx, ground + px, pace * 0.45 * s, px * 2, 0, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1;
  }
  const blink = run.grace > 0 && Math.floor(now / 90) % 2 === 0;
  const body = low ? (hurt ? art.hurtLow : art.low) : hurt ? art.hurt : art.gotchi, rows = low ? 9 : 16;
  const bob = y === 0 && !low && !calm && run.phase === "road" ? (Math.floor(run.tick / 5) % 2) * px : 0;
  const top = Y(y) - rows * px - bob;
  if (run.dash > 0 && !calm) {
    for (const [back, alpha] of [[pace * 0.9, 0.18], [pace * 0.45, 0.35]] as const) {
      ctx.globalAlpha = alpha; ctx.drawImage(body, sx - 8 * px - back, top, 16 * px, rows * px);
    }
    ctx.globalAlpha = 0.6; ctx.fillStyle = PAINT.gateCyan;
    for (let i = 0; i < 3; i++) ctx.fillRect(sx - pace * (1 + i * 0.3), top + px * (4 + i * 4), pace * 0.6, px);
    ctx.globalAlpha = 1;
  }
  if (low && !calm) { ctx.fillStyle = PAINT.lip; ctx.globalAlpha = 0.5; ctx.fillRect(sx - 10 * px - (run.tick % 4) * px, ground - 2 * px, px * 2, px * 2); ctx.globalAlpha = 1; }
  ctx.globalAlpha = blink ? 0.45 : 1;
  ctx.drawImage(body, sx - 8 * px, top, 16 * px, rows * px);
  ctx.globalAlpha = 1;
}

function drawWarden(ctx: CanvasRenderingContext2D, v: RunView, art: RunArt, run: Run, X: (wx: number) => number, Y: (wy: number) => number, now: number, calm: boolean, freedAt: number) {
  const { px, pace, ground, gx } = v, wx = X(run.track.end + WARDEN_AT);
  if (wx > v.width + pace * 3) return;
  const w = run.warden, size = 32 * px, state = w?.state ?? "rest", attack = w?.attack?.type ?? null;
  const tell = w && state === "tell" && w.attack ? 1 - w.timer / w.attack.tell : 0;
  let dx = 0, dy = calm ? 0 : Math.round(Math.sin(now / 320) * px), tilt = 0;
  const fallen = run.over === "freed" ? Math.min(1, (now - freedAt) / 900) : 0;
  if (run.over) dy = Math.round(fallen * pace * 0.8);
  else if (state === "tell") { dx = Math.round(pace * 0.4 * tell); if (attack === "stomp") dy = -Math.round(pace * 1.3 * tell); }
  else if (state === "strike") dx = -Math.round(pace * 0.8);
  else if (state === "daze") { dy = Math.round(pace * 0.15); tilt = calm ? 0 : Math.sin(now / 200) * 0.12; }
  else if (state === "reel") dx = Math.round(pace * 0.6);
  const left = wx - size / 2 + dx, top = ground - size + dy;
  // The warning, drawn on the gotchi's own place: low for a sweep or a stomp (jump), high for a swing or spit (slide).
  if (!run.over && state === "tell" && attack) {
    const blink = calm || Math.floor(now / 120) % 2 === 0, high = attack === "swing" || attack === "spit";
    ctx.globalAlpha = blink ? 0.32 : 0.16; ctx.fillStyle = PAINT.danger;
    if (high) ctx.fillRect(gx - pace, Y(1550), pace * 2, Y(700) - Y(1550));
    else ctx.fillRect(gx - pace, Y(480), pace * 2, ground - Y(480));
    ctx.globalAlpha = 1;
  }
  // The blow itself.
  if (!run.over && state === "strike" && attack) {
    const from = left + px * 4;
    if (attack === "sweep") band(ctx, gx - pace * 1.2, from, Y(450), ground - px, px);
    else if (attack === "swing") band(ctx, gx - pace * 1.2, from, Y(1500), Y(720), px);
    else if (attack === "stomp") {
      ctx.strokeStyle = PAINT.gold; ctx.lineWidth = px * 2;
      for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.ellipse(gx + i * pace * 0.9, ground, pace * 0.5, pace * 0.45, 0, Math.PI, Math.PI * 2); ctx.stroke(); }
    }
  }
  if (!run.over && attack === "spit" && (state === "tell" || state === "strike")) {
    const k = state === "strike" ? 1 : Math.max(0, tell * 1.25 - 0.25), from = left + px * 6, sy0 = top + size * 0.55, sy1 = Y(1050);
    const sx = Math.round(from + (gx - from) * k), sy = Math.round(sy0 + (sy1 - sy0) * k - Math.sin(k * Math.PI) * pace * 0.6);
    ctx.fillStyle = PAINT.tongueDark; ctx.fillRect(sx - px * 3, sy - px * 3, px * 6, px * 6);
    ctx.fillStyle = "#9dff5a"; ctx.fillRect(sx - px * 2, sy - px * 2, px * 4, px * 4);
  }
  ctx.save();
  ctx.translate(left + size / 2, top + size);
  ctx.rotate(run.over === "freed" ? fallen * 0.5 : tilt);
  ctx.globalAlpha = 1 - fallen * 0.85;
  ctx.drawImage(!run.over && state === "reel" && w && w.timer > 18 ? art.flash : art.warden, -size / 2, -size, size, size);
  ctx.globalAlpha = 1;
  // The crown falls off a beaten Warden and rolls aside.
  if (fallen) ctx.translate(-fallen * pace * 1.2, fallen * size * 0.7);
  ctx.drawImage(art.crown, -size / 2, -size - 8 * px, size, 10 * px);
  ctx.restore();
  // Stars circle a dazed Warden: the moment to dash in.
  if (!run.over && state === "daze") {
    ctx.fillStyle = PAINT.gold;
    for (let i = 0; i < 3; i++) { const a = now / 220 + (i * Math.PI * 2) / 3; ctx.fillRect(Math.round(left + size / 2 + Math.cos(a) * size * 0.4) - px, Math.round(top - px * 10 + Math.sin(a) * px * 3), px * 3, px * 3); }
  }
}
/** A lashing tongue between two x positions and two heights. */
function band(ctx: CanvasRenderingContext2D, a: number, b: number, top: number, bottom: number, px: number) {
  ctx.fillStyle = PAINT.tongueDark; ctx.fillRect(a - px, top - px, b - a + px, bottom - top + px * 2);
  ctx.fillStyle = PAINT.tongue; ctx.fillRect(a, top, b - a, bottom - top);
  ctx.fillStyle = PAINT.tongueLit; ctx.fillRect(a + px * 2, top + px, b - a - px * 4, px);
}

function drawCage(ctx: CanvasRenderingContext2D, v: RunView, art: RunArt, run: Run, X: (wx: number) => number, now: number, freedAt: number, calm: boolean) {
  const { px, pace, ground } = v, cx = X(run.track.end + CAGE_AT);
  if (cx > v.width + pace * 2) return;
  const open = run.over === "freed" ? Math.min(1, (now - freedAt) / 900) : 0, wide = 22 * px, tall = 26 * px, left = cx - wide / 2, top = ground - tall;
  // The prisoner, floating up and out once the cage opens.
  const rise = Math.round(open * pace * 1.6), bob = calm ? 0 : Math.round(Math.sin(now / 240) * px);
  ctx.drawImage(art.gotchi, cx - 8 * px, ground - 18 * px - rise + bob, 16 * px, 16 * px);
  const lift = Math.round(open * tall);
  ctx.fillStyle = PAINT.barDark; ctx.fillRect(left - px, top - px * 2 - lift, wide + px * 2, px * 3);
  ctx.fillStyle = PAINT.bar;
  for (let bx = left + px; bx < left + wide; bx += px * 4) ctx.fillRect(bx, top - lift, px, tall - px * 2);
  ctx.fillStyle = PAINT.barDark; ctx.fillRect(left - px, ground - px * 2, wide + px * 2, px * 2);
}

function burst(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, colour: string, px: number) {
  ctx.fillStyle = colour;
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; ctx.fillRect(Math.round(x + Math.cos(a) * r) - px, Math.round(y + Math.sin(a) * r) - px, px * 2, px * 2); }
}
function label(ctx: CanvasRenderingContext2D, v: RunView, text: string, x: number, y: number, colour: string) {
  ctx.font = `800 ${Math.round(13 * v.ratio)}px system-ui, sans-serif`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.lineWidth = Math.max(2, Math.round(3 * v.ratio)); ctx.strokeStyle = "rgb(12 7 32 / .9)"; ctx.strokeText(text, x, y);
  ctx.fillStyle = colour; ctx.fillText(text, x, y);
}

/** The picture on the games sheet: a gotchi over a thorn, a Lickquidator ahead, a gate beyond and the wave behind. */
export function drawRunBanner(canvas: HTMLCanvasElement) {
  const ratio = Math.min(2, devicePixelRatio || 1), box = canvas.getBoundingClientRect();
  canvas.width = Math.max(1, Math.round(box.width * ratio)); canvas.height = Math.max(1, Math.round(box.height * ratio));
  const ctx = canvas.getContext("2d")!, art = createRunArt(), w = canvas.width, h = canvas.height;
  const px = Math.max(1, Math.floor(h / 40)), pace = px * 12;
  const v: RunView = { width: w, height: h, px, pace, ground: Math.round(h - pace * 0.7), gx: Math.round(w * 0.42), ratio };
  ctx.imageSmoothingEnabled = false;
  drawSky(ctx, v, 40_000, 0, true, false);
  const track: RunTrack = { seed: 0, items: [{ id: 0, type: "thorn", x0: 39_600, x1: 40_400 }], gates: [], end: 1e9, caged: "" };
  const X = (wx: number) => Math.round(v.gx + ((wx - 40_000) * pace) / 1000);
  drawGround(ctx, v, track, X, 40_000);
  ctx.drawImage(art.thorn, v.gx - 5 * px, v.ground - 8 * px, 10 * px, 8 * px);
  ctx.drawImage(art.gotchi, v.gx - 8 * px, v.ground - 16 * px - Math.round(pace * 1.1), 16 * px, 16 * px);
  ctx.drawImage(art.lick, X(44_000) - 8 * px, v.ground - 16 * px, 16 * px, 16 * px);
  ctx.drawImage(art.shards.alpha, X(42_000) - 6 * px, v.ground - Math.round(pace * 1.6), 12 * px, 12 * px);
  const gate = X(47_500), ry = Math.round(pace * 1.1);
  ctx.lineWidth = px * 2; ctx.strokeStyle = PAINT.gate; ctx.beginPath(); ctx.ellipse(gate, v.ground - ry, Math.round(pace * 0.4), ry, 0, 0, Math.PI * 2); ctx.stroke();
  const fog = ctx.createLinearGradient(0, 0, pace * 3, 0);
  fog.addColorStop(0, "rgb(8 3 20 / .95)"); fog.addColorStop(1, "rgb(8 3 20 / 0)");
  ctx.fillStyle = fog; ctx.fillRect(0, 0, pace * 3, h);
  for (let row = 0; row < 2; row++) ctx.drawImage(art.shade, pace * 0.4 - row * 6 * px, v.ground - (16 + row * 13) * px, 16 * px, 16 * px);
}
