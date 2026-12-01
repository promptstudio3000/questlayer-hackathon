// The small picture of the Aarena Duel on the games sheet: two gotchis face to
// face on the ringed floor, drawn in the same pixels as the other Guild games.
import { GOTCHI, GOTCHI_BODY, sprite } from "./hop-art";

export function drawDuelBanner(canvas: HTMLCanvasElement) {
  const ratio = Math.min(2, devicePixelRatio || 1), box = canvas.getBoundingClientRect();
  canvas.width = Math.max(1, Math.round(box.width * ratio)); canvas.height = Math.max(1, Math.round(box.height * ratio));
  const ctx = canvas.getContext("2d")!, w = canvas.width, h = canvas.height, px = Math.max(2, Math.round(h / 48));
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = "#120a2c"; ctx.fillRect(0, 0, w, h);
  // Stars, the four lamps of Alchemica on their pillars, and the floor with its ring.
  for (let n = 0; n < 40; n++) { ctx.fillStyle = n % 3 ? "#6c5aa8" : "#cdbdff"; ctx.fillRect(Math.round(((n * 97) % 101) / 101 * w / px) * px, Math.round(((n * 53) % 37) / 37 * h * 0.45 / px) * px, px, px); }
  const lamps = ["#b45cff", "#ff5d73", "#35e6ff", "#7dffb0"];
  for (let n = 0; n < 8; n++) {
    const x = Math.round((w * (n + 0.5)) / 8 / px) * px, tall = (5 + (n % 3) * 2) * px, base = Math.round((h * 0.56) / px) * px;
    ctx.fillStyle = "#2c1f63"; ctx.fillRect(x - px, base - tall, px * 3, tall);
    ctx.fillStyle = lamps[n % 4]; ctx.fillRect(x - px, base - tall - px * 2, px * 3, px * 2);
  }
  const floor = Math.round((h * 0.56) / px) * px;
  ctx.fillStyle = "#3a2a78"; ctx.fillRect(0, floor, w, h - floor);
  for (let x = 0; x < w; x += px * 6) { ctx.fillStyle = (x / (px * 6)) % 2 ? "#42318a" : "#35266e"; ctx.fillRect(x, floor + px * 2, px * 6, h - floor - px * 2); }
  ctx.fillStyle = "#7dffb0"; ctx.fillRect(Math.round(w * 0.14), floor + px * 9, Math.round(w * 0.72), px);
  const mine = sprite(GOTCHI, GOTCHI_BODY), theirs = sprite(GOTCHI, { ...GOTCHI_BODY, w: "#e2ccff", s: "#c9a8f5", o: "#b0208f", p: "#35e6ff" });
  const size = Math.round((h * 0.62) / 16) * 16, y = floor + px * 9 - size + px * 2, mid = Math.round(w / 2);
  ctx.drawImage(mine, mid - Math.round(size * 1.55), y, size, size);
  ctx.save(); ctx.translate(mid + Math.round(size * 1.55), y); ctx.scale(-1, 1); ctx.drawImage(theirs, 0, 0, size, size); ctx.restore();
  // A spirit bolt on its way and a guard raised against it.
  ctx.fillStyle = "#7df9ff"; ctx.fillRect(mid - px * 5, y + Math.round(size * 0.45), px * 7, px * 2);
  ctx.fillStyle = "#ffffff"; ctx.fillRect(mid + px, y + Math.round(size * 0.45), px * 2, px * 2);
  ctx.fillStyle = "rgb(250 52 243 / .55)"; ctx.fillRect(mid + Math.round(size * 0.48), y + px * 3, px * 2, size - px * 6);
}
