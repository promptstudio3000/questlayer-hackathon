// Node 24, system unzip. 3 arc-second SRTM3 files from
// https://amos.fav.zcu.cz/projects/pigeon/data/srtm3-cze/
import fs from "node:fs";
import { execFileSync } from "node:child_process";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { deflateSync, crc32 } from "node:zlib";
import { createHash } from "node:crypto";
export function readDEM(dir) {
  const rasters = [],
    source = {};
  let voids = 0;
  for (let y = 48; y <= 51; y++)
    for (let x = 12; x <= 18; x++) {
      const name = "N" + y + "E0" + x + ".hgt.zip",
        f = join(dir, name);
      source[name] = createHash("sha256")
        .update(fs.readFileSync(f))
        .digest("hex");
      const b = execFileSync("unzip", ["-p", f], { maxBuffer: 4000000 });
      if (b.length !== 1201 * 1201 * 2)
        throw Error("Unexpected SRTM3 size " + name);
      const v = new Int16Array(1201 * 1201),
        q = [];
      for (let i = 0; i < v.length; i++) {
        v[i] = b.readInt16BE(i * 2);
        if (v[i] < -150 || v[i] > 3000) {
          q.push(i);
          v[i] = -32768;
        }
      }
      voids += q.length;
      let todo = q;
      while (todo.length) {
        const src = v.slice(),
          next = [];
        for (const i of todo) {
          let sum = 0,
            n = 0;
          for (const j of [
            i - 1201,
            i + 1201,
            ...(i % 1201 ? [i - 1] : []),
            ...(i % 1201 < 1200 ? [i + 1] : []),
          ])
            if (src[j] > -32768) {
              sum += src[j];
              n++;
            }
          if (n) v[i] = Math.round(sum / n);
          else next.push(i);
        }
        if (todo.length === next.length)
          throw Error("Unusable elevations " + name);
        todo = next;
      }
      rasters.push(v);
    }
  const height = (longitude, latitude) => {
    const u = Math.max(12, Math.min(18.999999, longitude)),
      v = Math.max(48.000001, Math.min(51.999999, latitude));
    const x = Math.floor(u),
      y = Math.floor(v),
      grid = rasters[(y - 48) * 7 + x - 12];
    const a = (u - x) * 1200,
      b = Math.min(1199.999999, (1 + y - v) * 1200),
      i = Math.floor(a),
      j = Math.floor(b);
    const k = j * 1201 + i,
      s = a - i,
      t = b - j;
    return (
      (grid[k] * (1 - s) + grid[k + 1] * s) * (1 - t) +
      (grid[k + 1201] * (1 - s) + grid[k + 1202] * s) * t
    );
  };
  return { height, source, voids };
}
function word(n) {
  const b = Buffer.alloc(4);
  b.writeUInt32BE(n);
  return b;
}
function chunk(type, buf) {
  const a = Buffer.concat([Buffer.from(type), buf]);
  return Buffer.concat([word(buf.length), a, word(crc32(a))]);
}
function png(raw) {
  return Buffer.concat([
    Buffer.from("89504e470d0a1a0a", "hex"),
    chunk(
      "IHDR",
      Buffer.concat([word(256), word(256), Buffer.from([8, 2, 0, 0, 0])]),
    ),
    chunk("IDAT", deflateSync(raw, { level: 5 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}
export const bounds = [12, 48.45, 19, 51.15];
export function bake(dir, out) {
  const { height, source, voids } = readDEM(dir),
    files = {},
    [w, s, e, n] = bounds;
  for (let z = 8; z <= 11; z++) {
    const m = 2 ** z,
      tx = (u) => m * (u / 360 + 0.5),
      ty = (v) =>
        (m * (1 - Math.asinh(Math.tan((v * Math.PI) / 180)) / Math.PI)) / 2;
    for (let x = Math.floor(tx(w)); x <= Math.floor(tx(e)); x++) {
      fs.mkdirSync(join(out, String(z), String(x)), { recursive: true });
      const lons = Array.from(
        { length: 256 },
        (_, i) => ((x + (i + 0.5) / 256) * 360) / m - 180,
      );
      for (let y = Math.floor(ty(n)); y <= Math.floor(ty(s)); y++) {
        const raw = Buffer.alloc(256 * 769);
        let p = 0;
        for (let j = 0; j < 256; j++) {
          const lat =
            (Math.atan(
              Math.sinh(Math.PI * (1 - (2 * (y + (j + 0.5) / 256)) / m)),
            ) *
              180) /
            Math.PI;
          raw[p++] = 1;
          let last = 0;
          for (let i = 0; i < 256; i++) {
            // Terrarium RGB, elevations rounded to 1/4 m. PNG Sub filter.
            const v = 8388608 + 64 * Math.round(height(lons[i], lat) * 4);
            raw[p++] = (v >> 16) - (last >> 16);
            raw[p++] = (v >> 8) - (last >> 8);
            raw[p++] = v - last;
            last = v;
          }
        }
        const data = png(raw),
          id = z + "/" + x + "/" + y + ".png";
        files[id] = createHash("sha256").update(data).digest("hex");
        fs.writeFileSync(join(out, id), data);
      }
    }
    console.log(z, Object.keys(files).length);
  }
  fs.writeFileSync(
    join(out, "manifest.json"),
    JSON.stringify({
      name: "NASA SRTM3",
      url: "https://amos.fav.zcu.cz/projects/pigeon/data/srtm3-cze/",
      encoding: "terrarium",
      bounds,
      minzoom: 8,
      maxzoom: 11,
      voids,
      source,
      files,
    }),
  );
}
if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
)
  bake(process.argv[2], process.argv[3] || "public/ql-sites-08/terrain");
