#!/usr/bin/env node
// Builds server/walks/walks.json, the themed walks pack (docs/WALKS.md), from
//   --pilot  the generated walks (scripts/quests/walks/select.py output):
//            ordered stops with the source sentence of each story place and
//            the OpenStreetMap / Wikidata data of the other places;
//   --texts  a folder of hand-written walk texts (b*.json): title, theme,
//            teaser, the finale question with the words of the source it
//            rests on ("evidence"), English translations of the facts.
// Every fact stays the source's own sentence; the English text is a
// translation shown next to it. A question whose evidence is not in the
// source sentence stops the build. Stop games come from rules here, never
// from a model: a year or a height found in the data, or the compass.
//
//   node scripts/quests/build-walk-pack.mjs --pilot pilot4.json --texts texts/ [--out server/walks/walks.json]
import { readFileSync, readdirSync, writeFileSync, mkdirSync } from "node:fs";
import { createHash } from "node:crypto";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const args = Object.fromEntries(
  process.argv.slice(2).reduce((out, a, i, all) => (a.startsWith("--") ? [...out, [a.slice(2), all[i + 1]]] : out), []),
);
if (!args.pilot || !args.texts) {
  console.error("usage: build-walk-pack.mjs --pilot <pilot.json> --texts <dir> [--out <walks.json>] [--release <name>]");
  process.exit(2);
}
const OUT = args.out || join(ROOT, "server", "walks", "walks.json");
const CITY = {
  praha: { country: "CZ", lang: "cs", name: "Praha" },
  plzen: { country: "CZ", lang: "cs", name: "Plzeň" },
  brno: { country: "CZ", lang: "cs", name: "Brno" },
  madrid: { country: "ES", lang: "es", name: "Madrid" },
  barcelona: { country: "ES", lang: "es", name: "Barcelona" },
};
const THEMES = new Set(["town", "heights", "river", "nature", "palaces", "baroque", "stone", "art"]);
const GENERIC = { "Vyhlídka": "Viewpoint", "vyhlídka": "Viewpoint", "Mirador": "Viewpoint", "Mural": "Mural", "Olmo": "Elm", "Almez": "Hackberry tree", "Olivo": "Olive tree", "Magnolio": "Magnolia" };
const NOW_YEAR = new Date().getUTCFullYear();

const ENTITIES = { amp: "&", quot: '"', apos: "'", lt: "<", gt: ">", nbsp: " ", ldquo: "“", rdquo: "”", lsquo: "‘", rsquo: "’", ordf: "ª", ordm: "º", uuml: "ü", ntilde: "ñ", aacute: "á", eacute: "é", iacute: "í", oacute: "ó", uacute: "ú", hellip: "…", ndash: "–", mdash: "—" };
const unescape = (s) =>
  String(s ?? "")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&([a-z]+);/gi, (m, n) => ENTITIES[n.toLowerCase()] ?? m)
    .replace(/\s+/g, " ")
    .trim();
const hash = (s) => createHash("sha1").update(s).digest();
/** Deterministic shuffle by a seed string. */
function shuffle(list, seed) {
  const h = hash(seed);
  return list
    .map((v, i) => ({ v, k: h.readUInt16BE((i * 2) % 18) ^ (i * 7919) }))
    .sort((a, b) => a.k - b.k)
    .map((x) => x.v);
}
const pickN = (list, n, seed) => shuffle(list, seed).slice(0, n);

// Local story packs: where each story's sentence comes from.
const stories = new Map();
for (const c of ["cz", "es"])
  try {
    for (const s of JSON.parse(readFileSync(join(ROOT, "server", "local-stories", `${c}.json`), "utf8")).stories) stories.set(s.id, s);
  } catch {}

const pilot = JSON.parse(readFileSync(args.pilot, "utf8"));
const texts = {};
for (const f of readdirSync(args.texts).filter((f) => /^b\d+\.json$/.test(f)).sort())
  Object.assign(texts, JSON.parse(readFileSync(join(args.texts, f), "utf8")));

const years = (text) => [...new Set((text.match(/(?<![\d.,])(1[0-9]{3}|20[0-2][0-9])(?![\d])/g) || []).map(Number))].filter((y) => y <= NOW_YEAR);
const num = (v) => {
  const n = Number(String(v ?? "").replace(",", ".").replace(/\s*m$/, ""));
  return Number.isFinite(n) ? n : null;
};

function yearGame(year, seed, prompt) {
  const offsets = [-150, -90, -60, -35, -20, 20, 35, 60, 90];
  const decoys = [];
  for (const o of shuffle(offsets, seed)) {
    const y = year + o;
    if (y > NOW_YEAR || y < 800 || decoys.some((d) => Math.abs(d - y) < 15)) continue;
    decoys.push(y);
    if (decoys.length === 2) break;
  }
  const options = [year, ...decoys].sort((a, b) => a - b).map(String);
  return { type: "year", prompt, options, answer: String(year) };
}
function metresGame(value, seed, prompt, type) {
  const v = Math.round(value);
  const factors = [0.45, 0.6, 1.5, 1.9, 2.4];
  const decoys = [];
  for (const f of shuffle(factors, seed)) {
    const d = Math.max(1, Math.round(v * f));
    if (d === v || decoys.includes(d) || Math.abs(d - v) < Math.max(3, v * 0.2)) continue;
    decoys.push(d);
    if (decoys.length === 2) break;
  }
  if (decoys.length < 2) return null;
  const options = [v, ...decoys].sort((a, b) => a - b).map((n) => `${n} m`);
  return { type, prompt, options, answer: `${v} m` };
}
const DIRS = ["North", "East", "South", "West"];
function bearing(a, b) {
  const r = Math.PI / 180,
    y = Math.sin((b.lng - a.lng) * r) * Math.cos(b.lat * r),
    x = Math.cos(a.lat * r) * Math.sin(b.lat * r) - Math.sin(a.lat * r) * Math.cos(b.lat * r) * Math.cos((b.lng - a.lng) * r);
  return ((Math.atan2(y, x) / r) + 360) % 360;
}
function metres(a, b) {
  const r = Math.PI / 180,
    x = (b.lng - a.lng) * r * Math.cos(((a.lat + b.lat) / 2) * r),
    y = (b.lat - a.lat) * r;
  return Math.hypot(x, y) * 6371000;
}

const problems = [];
const out = [];
for (const w of pilot) {
  const t = texts[w.id];
  if (!t) {
    problems.push(`${w.id}: no texts`);
    continue;
  }
  if (t.skip) continue;
  const city = CITY[w.city];
  if (!city) {
    problems.push(`${w.id}: unknown city ${w.city}`);
    continue;
  }
  if (!THEMES.has(t.theme)) problems.push(`${w.id}: unknown theme ${t.theme}`);
  const last = w.stops.length - 1;
  const finale = w.stops[last];
  const seen = new Set();
  const stops = w.stops.map((s, i) => {
    const story = stories.get(s.id);
    let fact = null;
    const original = unescape(s.fact);
    // One fact once per walk: a series sentence repeated on every statue says nothing new.
    if (original && !seen.has(original)) {
      seen.add(original);
      const en = t.en?.[String(i)];
      if (!en) problems.push(`${w.id}: stop ${i} has a fact but no English text`);
      fact = {
        text: original,
        lang: s.lang || city.lang,
        en: en || null,
        source: story?.source?.url ? { url: story.source.url, publisher: story.source.publisher || null } : null,
      };
    }
    // An OpenStreetMap place: Wikidata's own description (English if it has one).
    let about = null;
    if (s.src === "o") {
      const local = city.lang === "cs" ? s.wd?.csD : s.wd?.esD;
      const en = t.en?.[`d${i}`] || s.wd?.enD || null;
      const qid = s.osm?.wikidata && /^Q\d+$/.test(s.osm.wikidata) ? s.osm.wikidata : null;
      const wiki = s.osm?.wikipedia && /^(cs|es|en):/.test(s.osm.wikipedia) ? s.osm.wikipedia : null;
      if (en)
        about = {
          text: local ? unescape(local) : null,
          lang: city.lang,
          en: unescape(en),
          source: wiki
            ? { url: `https://${wiki.slice(0, 2)}.wikipedia.org/wiki/${encodeURIComponent(wiki.slice(3).replace(/ /g, "_"))}`, publisher: "Wikipedia" }
            : qid
              ? { url: `https://www.wikidata.org/wiki/${qid}`, publisher: "Wikidata" }
              : null,
        };
    }
    const seed = `${w.id}:${i}`;
    let game = null;
    if (i === last) {
      const q = t.q;
      const evidenceStop = w.stops[q.stop];
      if (!evidenceStop || !unescape(evidenceStop.fact).includes(q.evidence))
        problems.push(`${w.id}: question evidence "${q.evidence}" is not in stop ${q.stop}'s source sentence`);
      game = {
        type: "notebook",
        prompt: q.prompt,
        options: shuffle(q.options, `${w.id}:q`),
        answer: q.options[q.answer],
        from: q.stop,
      };
    } else {
      const ys = original ? years(original) : [];
      const inception = num(String(s.wd?.inception || "").slice(0, 4));
      const height = num(s.osm?.height) ?? num(s.wd?.height);
      const ele = num(s.osm?.ele) ?? num(s.wd?.ele);
      if (ys.length === 1 && ys[0] >= 1000) game = yearGame(ys[0], seed, "One year belongs to this place in the records. Which one?");
      else if (!original && inception && inception >= 1000 && inception <= NOW_YEAR) game = yearGame(inception, seed, "When does this place's story begin, by the records?");
      else if (height && height >= 4 && height <= 400 && ["tree", "lookout_tower", "castle", "chateau", "landmark_tower", "monument"].includes(s.cat))
        game = metresGame(height, seed, s.cat === "tree" ? "How tall is this tree? Look up and guess." : "How tall is it? Look up and guess.", "height");
      else if (ele && ele > 50 && ele < 3000 && ["peak", "viewpoint"].includes(s.cat))
        game = metresGame(ele, seed, "How high above the sea are you standing?", "elevation");
      if (!game && metres(s, finale) >= 150) {
        const b = bearing(s, finale);
        game = { type: "compass", prompt: "Which way lies the walk's finale from here?", options: DIRS.slice(), answer: DIRS[Math.round(b / 90) % 4] };
      }
    }
    // A generic local name ("Vyhlídka") reads as its English kind.
    const name = t.names?.[String(i)] || GENERIC[s.name] || s.name;
    // A bare viewpoint is still a stop: the view is the point.
    const look = s.kind === "editorial" && s.clue_en ? unescape(s.clue_en) : !original && !game && s.cat === "viewpoint" ? "Stop and take in the view before you walk on." : null;
    return {
      id: s.id,
      name: String(name).slice(0, 100),
      category: s.cat,
      lat: Math.round(s.lat * 1e6) / 1e6,
      lng: Math.round(s.lng * 1e6) / 1e6,
      ...(look ? { look } : {}),
      ...(story ? { story: true } : {}),
      fact,
      about,
      game,
    };
  });
  for (const s of stops) if (!s.fact && !s.about && !s.look && !s.game) problems.push(`${w.id}: stop ${s.id} has nothing to play or learn`);
  out.push({
    id: w.id,
    city: w.city,
    cityName: city.name,
    country: city.country,
    lang: city.lang,
    title: t.title,
    theme: t.theme,
    teaser: t.teaser,
    lengthM: Math.round(w.lengthM),
    stops,
  });
}
if (problems.length) {
  console.error(problems.join("\n"));
  process.exit(1);
}
const pack = {
  schema: "questlayer.walks/1",
  release: args.release || `walks-${new Date().toISOString().slice(0, 10)}`,
  attribution:
    "Facts: the local sources named on each stop. Places: © OpenStreetMap contributors (ODbL). Descriptions: Wikidata (CC0). Walk texts and translations: QuestLayer.",
  walks: out,
};
mkdirSync(dirname(OUT), { recursive: true });
writeFileSync(OUT, JSON.stringify(pack, null, 1) + "\n");
const games = {};
for (const w of out) for (const s of w.stops) if (s.game) games[s.game.type] = (games[s.game.type] || 0) + 1;
console.log(`${out.length} walks, ${out.reduce((n, w) => n + w.stops.length, 0)} stops ->`, OUT);
console.log("games", games, "cities", out.reduce((m, w) => ((m[w.city] = (m[w.city] || 0) + 1), m), {}));
