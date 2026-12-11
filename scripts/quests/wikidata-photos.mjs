#!/usr/bin/env node
// Second photo source for local story places (docs/LOCAL-STORIES.md "Photos"):
// Wikidata items with an image (P18) within 150 m whose label names the place.
// Input: CSV exports of the Wikidata query service (item,label,lat,lon,image),
// e.g. every Czech item with an image. Then asks Commons for the thumbnail,
// author and licence (50 files a request) and merges into --out (the same
// file as scripts/quests/commons-photos.mjs; existing photos are kept).
// Usage: node scripts/quests/wikidata-photos.mjs <packs...> --csv a.csv --csv b.csv --out photos.json
import { readFileSync, writeFileSync, existsSync } from "node:fs";

const args = process.argv.slice(2);
const value = (flag) => args.flatMap((a, i) => (a === flag ? [args[i + 1]] : []));
const out = value("--out")[0] || "commons-photos.json";
const csvs = value("--csv");
const packs = args.filter((a, i) => a.endsWith(".json") && args[i - 1] !== "--out" && args[i - 1] !== "--csv");
const UA = "QuestLayerImport/1.0 (https://questlayer.promptstudio3000.com; local stories photos)";
const done = existsSync(out) ? JSON.parse(readFileSync(out, "utf8")) : {};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const fold = (s) => String(s).normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase();
const GENERIC = new Set(["kostel", "kaple", "pomnik", "socha", "obec", "hrad", "zamek", "iglesia", "castillo", "ermita", "plaza", "fuente", "puente", "torre", "sv", "svateho", "svate", "san", "santa", "sant", "de", "la", "el", "del", "les", "los", "las", "and", "the"]);
const words = (s) => fold(s).split(/[^a-z0-9]+/).filter((w) => w.length >= 3 && !GENERIC.has(w));
const BAD = /\.(svg|pdf|tif|tiff|djvu|ogg|webm|gif)$|\b(map|mapa|plan|logo|znak|erb|coat|wappen|escudo|bandera|flag|vlajka|location)\b/i;

// item rows by ~1 km grid tile
const grid = new Map();
const key = (lat, lng) => `${Math.round(lat * 100)}:${Math.round(lng * 70)}`;
for (const file of csvs)
  for (const line of readFileSync(file, "utf8").split(/\r?\n/).slice(1)) {
    const m = line.match(/^([^,]+),("(?:[^"]|"")*"|[^,]*),([^,]+),([^,]+),(.+)$/);
    if (!m) continue;
    const label = m[2].startsWith('"') ? m[2].slice(1, -1).replace(/""/g, '"') : m[2];
    const lat = Number(m[3]), lng = Number(m[4]);
    const file = decodeURIComponent(m[5].trim().split("/Special:FilePath/")[1] || "");
    if (!file || BAD.test(fold(file)) || !Number.isFinite(lat)) continue;
    const k = key(lat, lng);
    if (!grid.has(k)) grid.set(k, []);
    grid.get(k).push({ label, lat, lng, file });
  }
const dist = (a, b) => {
  const r = Math.PI / 180, x = (b.lng - a.lng) * r * Math.cos(((a.lat + b.lat) / 2) * r), y = (b.lat - a.lat) * r;
  return Math.hypot(x, y) * 6371000;
};
const stories = packs.flatMap((p) => JSON.parse(readFileSync(p, "utf8")).stories);
const picks = new Map();
for (const s of stories) {
  if (done[s.id]?.thumb) continue;
  const named = words(s.name);
  if (!named.length) continue;
  const need = Math.min(2, named.length);
  const [la, lo] = [Math.round(s.lat * 100), Math.round(s.lng * 70)];
  let best = null;
  for (let i = -1; i <= 1; i++)
    for (let j = -1; j <= 1; j++)
      for (const it of grid.get(`${la + i}:${lo + j}`) || []) {
        const d = dist(s, it);
        if (d > 150) continue;
        const label = fold(it.label);
        if (named.filter((w) => label.includes(w)).length < need) continue;
        if (!best || d < best.d) best = { ...it, d };
      }
  if (best) picks.set(s.id, `File:${best.file}`);
}
console.log(`matched ${picks.size} of ${stories.length} (already had ${Object.values(done).filter((v) => v?.thumb).length})`);

const plain = (html) => String(html || "").replace(/<[^>]*>/g, "").replace(/\s+/g, " ").trim();
async function api(params) {
  const url = `https://commons.wikimedia.org/w/api.php?${new URLSearchParams({ format: "json", formatversion: "2", ...params })}`;
  for (let i = 0; i < 8; i++) {
    const res = await fetch(url, { headers: { "User-Agent": UA } });
    if (res.ok) return res.json();
    const wait = Number(res.headers.get("retry-after")) || 0;
    await sleep(Math.max(wait * 1000, 5000 * (i + 1) ** 2));
  }
  throw Error("commons: rate limited");
}
const titles = [...new Set(picks.values())];
const meta = new Map();
for (let i = 0; i < titles.length; i += 50) {
  const r = await api({ action: "query", prop: "imageinfo", titles: titles.slice(i, i + 50).join("|"), iiprop: "url|extmetadata", iiurlwidth: "330", iiextmetadatafilter: "Artist|LicenseShortName|LicenseUrl|Restrictions" });
  const norm = new Map((r.query?.normalized || []).map((n) => [n.to, n.from]));
  for (const p of r.query?.pages || []) {
    const ii = p.imageinfo?.[0], m = ii?.extmetadata || {};
    const license = plain(m.LicenseShortName?.value);
    if (!ii?.thumburl || !license || plain(m.Restrictions?.value)) continue;
    const info = { thumb: ii.thumburl, page: ii.descriptionurl, author: plain(m.Artist?.value).slice(0, 80) || "Unknown author", license, licenseUrl: m.LicenseUrl?.value || null };
    meta.set(p.title, info);
    if (norm.has(p.title)) meta.set(norm.get(p.title), info);
  }
  process.stdout.write(`\r${Math.min(i + 50, titles.length)}/${titles.length}`);
  await sleep(3000);
}
let added = 0;
for (const [id, title] of picks) {
  const m = meta.get(title) || meta.get(title.replace(/_/g, " "));
  if (m) { done[id] = { file: title, ...m }; added++; }
}
writeFileSync(out, JSON.stringify(done));
console.log(`\nadded ${added}; photos now ${Object.values(done).filter((v) => v?.thumb).length}`);
