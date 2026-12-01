// The official Aavegotchi art of the local layer: every model the layer can raise ships as a GLB, and every
// GLB is accounted for in sources.json with its exact bytes and digest, so its origin can always be checked.
import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { readPng } from "../dev/gotchiverse-local/png-pixels.mjs";
import { deflateSync } from "node:zlib";

const folder = new URL("../public/art/gotchiverse-local/", import.meta.url);
const sources = JSON.parse(readFileSync(new URL("sources.json", folder), "utf8"));
const sha = (bytes) => createHash("sha256").update(bytes).digest("hex");

test("every GLB of the layer is listed in sources.json with its bytes and digest", () => {
  const listed = new Map(sources.map((entry) => [entry.localFile ?? entry.file, entry]));
  for (const name of readdirSync(folder).filter((file) => file.endsWith(".glb"))) {
    const entry = listed.get(name), bytes = readFileSync(new URL(name, folder));
    assert.ok(entry, name + " has no entry in sources.json");
    assert.match(entry.source, /^https:\/\//, name + " names where it came from");
    assert.equal(bytes.length, entry.localBytes ?? entry.bytes, name + " bytes");
    assert.equal(sha(bytes), entry.localSha256 ?? entry.sha256, name + " digest");
  }
});

test("every official model the layer can raise has its GLB", () => {
  const code = readFileSync(new URL("../src/layer/official-models.ts", import.meta.url), "utf8");
  const union = code.slice(code.indexOf("export type OfficialAsset"), code.indexOf("const templates")).replace(/\/\/.*$/gm, "");
  const ids = [...union.matchAll(/"([a-z0-9-]+)"/g)].map((match) => match[1]);
  assert.ok(ids.length >= 20 && ids.includes("cactus") && ids.includes("flower-desert"));
  const files = new Set(readdirSync(folder));
  for (const id of ids) assert.ok(files.has(id + ".glb"), id + ".glb is missing");
});

test("the atlas reader gives back the pixels a PNG was written with, under every row filter", () => {
  const width = 3, height = 5, rgb = Buffer.from(Array.from({ length: width * height * 3 }, (_, n) => (n * 37 + 11) % 256));
  const crc = (bytes) => { let c = ~0; for (const b of bytes) { c ^= b; for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1)); } return ~c >>> 0; };
  const chunk = (kind, body) => { const head = Buffer.alloc(4); head.writeUInt32BE(body.length); const tail = Buffer.alloc(4); tail.writeUInt32BE(crc(Buffer.concat([Buffer.from(kind), body]))); return Buffer.concat([head, Buffer.from(kind), body, tail]); };
  // Rows filtered with None, Sub, Up, Average and Paeth in turn.
  const at = (x, y) => (x < 0 || y < 0 ? 0 : rgb[y * width * 3 + x]);
  const lines = [];
  for (let y = 0; y < height; y++) {
    const filter = y % 5, line = [filter];
    for (let x = 0; x < width * 3; x++) {
      const left = at(x - 3, y), up = at(x, y - 1), corner = at(x - 3, y - 1), p = left + up - corner;
      const paeth = Math.abs(p - left) <= Math.abs(p - up) && Math.abs(p - left) <= Math.abs(p - corner) ? left : Math.abs(p - up) <= Math.abs(p - corner) ? up : corner;
      const add = [0, left, up, (left + up) >> 1, paeth][filter];
      line.push((at(x, y) - add + 256) & 255);
    }
    lines.push(...line);
  }
  const head = Buffer.alloc(13); head.writeUInt32BE(width, 0); head.writeUInt32BE(height, 4); head[8] = 8; head[9] = 2;
  const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk("IHDR", head), chunk("IDAT", deflateSync(Buffer.from(lines))), chunk("IEND", Buffer.alloc(0))]);
  const read = readPng(png);
  assert.equal(read.width, width); assert.equal(read.height, height);
  for (let n = 0; n < width * height; n++) assert.deepEqual([...read.rgba.slice(n * 4, n * 4 + 4)], [rgb[n * 3], rgb[n * 3 + 1], rgb[n * 3 + 2], 255]);
});
