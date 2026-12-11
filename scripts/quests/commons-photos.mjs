#!/usr/bin/env node
// Finds a Wikimedia Commons photo for each local story place (docs/LOCAL-STORIES.md
// "Photos"): files geotagged within 80 m whose title names the place, or for a
// landmark-like category the nearest one within 20 m. Writes
// { [storyId]: { file, thumb, author, license, licenseUrl, page } } to --out.
// Resumable: an existing --out file is kept and only missing ids are asked.
// Usage: node scripts/quests/commons-photos.mjs server/local-stories/cz.json ... --out photos.json
import { readFileSync, writeFileSync, existsSync } from "node:fs";

const args = process.argv.slice(2);
const outAt = args.indexOf("--out");
const out = outAt >= 0 ? args[outAt + 1] : "commons-photos.json";
const packs = args.filter((a, i) => a.endsWith(".json") && i !== outAt + 1);
const UA = "QuestLayerImport/1.0 (https://questlayer.promptstudio3000.com; local stories photos)";
const API = "https://commons.wikimedia.org/w/api.php";
const LANDMARK = new Set(["castle", "ruins", "fountain", "bridge", "landmark_tower", "museum", "historic_building", "observatory"]);
const BAD = /\b(map|mapa|mapy|plan|plán|logo|znak|erb|coat of arms|wappen|flag|vlajka|diagram|schema|scan|sken|text|dokument|document)\b/i;

const done = existsSync(out) ? JSON.parse(readFileSync(out, "utf8")) : {};
// A pick whose file details never came back is asked again.
for (const [id, v] of Object.entries(done)) if (v && !v.thumb) delete done[id];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function api(params) {
  const url = `${API}?${new URLSearchParams({ format: "json", formatversion: "2", ...params })}`;
  for (let i = 0; i < 8; i++) {
    const res = await fetch(url, { headers: { "User-Agent": UA } });
    if (res.ok) return res.json();
    // Commons asks clients to back off (429): wait as long as it says, or longer each time.
    const wait = Number(res.headers.get("retry-after")) || 0;
    await sleep(Math.max(wait * 1000, 5000 * (i + 1) ** 2));
  }
  throw Error(`commons: ${url}`);
}
const fold = (s) => String(s).normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase();
const words = (s) => fold(s).split(/[^a-z0-9]+/).filter((w) => w.length >= 4 && !["kostel", "kaple", "pomnik", "socha", "obec", "hrad", "zamek", "iglesia", "castillo", "ermita", "plaza", "fuente", "puente", "torre"].includes(w));
const plain = (html) => String(html || "").replace(/<[^>]*>/g, "").replace(/\s+/g, " ").trim();

const stories = packs.flatMap((p) => JSON.parse(readFileSync(p, "utf8")).stories);
let asked = 0, found = Object.values(done).filter(Boolean).length;
const pending = [];
const queue = stories.filter((s) => !(s.id in done));
async function one(s) {
  const geo = await api({ action: "query", list: "geosearch", gscoord: `${s.lat}|${s.lng}`, gsradius: "80", gsnamespace: "6", gslimit: "20" });
  const files = (geo.query?.geosearch || []).filter((f) => /\.(jpe?g|png|webp)$/i.test(f.title) && !BAD.test(fold(f.title)));
  const named = words(s.name);
  // Every distinctive word of a short name, two of a longer one (so a town
  // name alone never matches a photo of something else there).
  const need = Math.min(2, named.length);
  const byName = files.find((f) => need && named.filter((w) => fold(f.title).includes(w)).length >= need);
  const near = LANDMARK.has(s.category) ? files.find((f) => f.dist <= 15) : null;
  const pick = byName || near;
  done[s.id] = pick ? { file: pick.title } : null;
  if (pick) pending.push(s.id);
  if (++asked % 100 === 0) {
    await info();
    writeFileSync(out, JSON.stringify(done));
    console.log(`${asked} asked, ${found} photos`);
  }
}
async function worker() {
  for (let s; (s = queue.shift()); ) {
    await one(s);
    await sleep(800);
  }
}
await worker(); // one request at a time: Commons rate-limits shared hosts
await info();
writeFileSync(out, JSON.stringify(done));
console.log(`done: ${asked} asked, ${found} photos of ${stories.length}`);

async function info() {
  while (pending.length) {
    const ids = pending.splice(0, 40);
    const titles = [...new Set(ids.map((id) => done[id].file))];
    const r = await api({ action: "query", prop: "imageinfo", titles: titles.join("|"), iiprop: "url|extmetadata", iiurlwidth: "320", iiextmetadatafilter: "Artist|LicenseShortName|LicenseUrl|Restrictions" });
    const meta = new Map();
    for (const p of r.query?.pages || []) {
      const ii = p.imageinfo?.[0];
      const m = ii?.extmetadata || {};
      const license = plain(m.LicenseShortName?.value);
      if (!ii?.thumburl || !license || plain(m.Restrictions?.value)) continue;
      meta.set(p.title, { thumb: ii.thumburl, page: ii.descriptionurl, author: plain(m.Artist?.value).slice(0, 80) || "Unknown author", license, licenseUrl: m.LicenseUrl?.value || null });
    }
    for (const id of ids) {
      const m = meta.get(done[id].file);
      if (m) { done[id] = { file: done[id].file, ...m }; found++; }
      else done[id] = null;
    }
    await sleep(500);
  }
}
