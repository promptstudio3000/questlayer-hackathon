#!/usr/bin/env node
// Import "local stories" (place quests) from an external quest pipeline
// database (pilot.sqlite, wave108 format) into a deterministic pack in
// server/local-stories/ (docs/LOCAL-STORIES.md).
//
// Two kinds of story:
// - "editorial": rows in stage "shortlisted" with a reviewed draft. Title and
//   clue come from the draft; they stay only when every number in them
//   appears in the source evidence, otherwise the row goes to the review list.
// - "fact": every other row with usable source evidence. Title = place name
//   (with the municipality when the name is generic), clue = a short visit
//   line, no model text at all.
// For both, the reveal a player sees is a source sentence word for word,
// never a model's rewrite, because model reveals sometimes invent facts.
// `tale` is a hook for a short creative story written later per place
// (filled by a separate story pass); a re-import keeps existing tales.
//
// Usage: node scripts/quests/import-local-stories.mjs <pilot.sqlite> --country CZ|ES
//          [--roster <coverage roster json>] [--tales <tales json>] [--out server/local-stories]
import { DatabaseSync } from "node:sqlite";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const args = process.argv.slice(2);
const file = args.find((a, i) => !a.startsWith("--") && !args[i - 1]?.startsWith("--"));
const opt = (name, fallback) => {
  const i = args.indexOf("--" + name);
  return i >= 0 ? args[i + 1] : fallback;
};
if (!file) {
  console.error("usage: import-local-stories.mjs <pilot.sqlite> --country CZ|ES [--roster file] [--out dir]");
  process.exit(2);
}
const country = opt("country", "CZ").toUpperCase();
const outDir = opt("out", "server/local-stories");
const localLang = { CZ: "cs", ES: "es" }[country];
if (!localLang) throw new Error("Unsupported country " + country);

// Municipality names from the coverage roster (optional).
const places = new Map();
const rosterFile = opt("roster", null);
if (rosterFile) {
  const roster = JSON.parse(readFileSync(rosterFile, "utf8"));
  for (const a of roster.areas ?? []) places.set(a.areaId ?? a.id, a.name);
}

const outFile = join(outDir, `${country.toLowerCase()}.json`);
const tales = new Map();
if (existsSync(outFile))
  for (const s of JSON.parse(readFileSync(outFile, "utf8")).stories ?? []) if (s.tale) tales.set(s.id, s.tale);
// New tales from the story pass: { "<sourceId>": { "en": "...", "cs": "..." } }.
const talesFile = opt("tales", null);
if (talesFile)
  for (const [id, tale] of Object.entries(JSON.parse(readFileSync(talesFile, "utf8")))) {
    const t = Object.fromEntries(["en", "cs"].filter((l) => typeof tale?.[l] === "string" && tale[l].trim()).map((l) => [l, tale[l].replace(/\s+/g, " ").trim().slice(0, 400)]));
    if (t.en) tales.set(id, t);
  }

const sourceSha = createHash("sha256").update(readFileSync(file)).digest("hex");
const db = new DatabaseSync(file, { readOnly: true });
const rows = db
  .prepare("SELECT source_id, stage, packet, draft FROM places WHERE country=? ORDER BY source_id")
  .all(country);

const clean = (s, max) =>
  typeof s === "string" ? s.replace(/<[^>]*>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim().slice(0, max) : "";
const numbers = (s) => s.match(/\d+/g) ?? [];
const sentence = (text) => {
  const t = text.replace(/^[\s…."„“]+|[\s…,;:]+$/g, "");
  return t ? t[0].toLocaleUpperCase() + t.slice(1) + (/[.!?"“”)]$/.test(t) ? "" : ".") : "";
};
const grounded = (text, evidence) => numbers(text).every((n) => evidence.includes(n));
const position = (packet) => {
  const lat = Number(packet.lat), lng = Number(packet.lng);
  return Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 85 && Math.abs(lng) <= 180
    ? { lat: Math.round(lat * 1e6) / 1e6, lng: Math.round(lng * 1e6) / 1e6 }
    : null;
};

// Evidence kinds that state facts about the place itself, best first.
const KIND_RANK = ["official-registry", "reviewed-local-source", "official-story", "institutional-publication", "local-archive", "local-story"];
const ENGLISH = /\b(the|and|of|with|instead|choose|find|look|this|which|from|seen|marked|is|are|near|path)\b/gi;

const ABBREVIATION = /\b(tzv|sv|r|č|tj|např|cca|resp|ev|St|Sta|Sto|Sr|Sra|Dr|Mª|núm|aprox|s|c)\.$/i;

/** Whole sentences, abbreviations ("tzv.", "sv.") kept inside their sentence. */
function sentencesOf(text) {
  const parts = text.split(/(?<=[.!?])\s+(?=[\p{Lu}\d„"«¿¡])/u);
  const out = [];
  for (const part of parts) {
    if (out.length && ABBREVIATION.test(out.at(-1))) out[out.length - 1] += " " + part;
    else out.push(part);
  }
  return out.map((x) => x.trim()).filter(Boolean);
}

/** Up to ~300 characters of whole sentences from the first part of an excerpt, unchanged; English pipeline notes are skipped. */
function factFrom(excerpt) {
  const head = clean(excerpt.split(" … ")[0], 2000);
  let out = "";
  for (const s of sentencesOf(head)) {
    if ((s.match(ENGLISH)?.length ?? 0) >= 2) continue;
    if (ABBREVIATION.test(s) && s === sentencesOf(head).at(-1)) break;
    const next = (out + " " + s).trim();
    if (out && next.length > 300) break;
    out = next;
    if (out.length >= 120) break;
  }
  return out.length > 320 ? "" : out;
}

/**
 * A source sentence worth revealing: a whole sentence (starts with a capital
 * letter or digit), at least seven words, not opening hours or an address,
 * and not English instructions from the pipeline.
 */
function usableFact(fact) {
  return (
    fact.length >= 40 &&
    /^[\p{Lu}\d]/u.test(fact) &&
    fact.split(/\s+/).length >= 7 &&
    !/\b\d{1,2}[:.]\d{2}\b.*\b\d{1,2}[:.]\d{2}\b/.test(fact) &&
    (fact.match(ENGLISH)?.length ?? 0) < 3
  );
}

/** The best source sentence of a row, with its source, or null. */
function bestEvidence(packet) {
  const usable = (packet.evidence ?? [])
    .filter((e) => /^https:\/\//.test(e.url ?? "") && typeof e.excerpt === "string")
    .map((e) => ({ e, fact: factFrom(e.excerpt) }))
    .filter(({ fact }) => usableFact(fact))
    .sort((a, b) => rank(a.e) - rank(b.e));
  return usable[0] ?? null;
}
const rank = (e) => (KIND_RANK.includes(e.kind) ? KIND_RANK.indexOf(e.kind) : KIND_RANK.length);

// A name that says what, not where ("boží muka", "socha sv. Floriána"):
// lower-case start, or a common heritage noun.
const GENERIC = /^(boží muka|kříž|krucifix|kamenný kříž|litinový kříž|smírčí kříž|pamětní kříž|socha|sousoší|mariánský sloup|morový sloup|výklenková kaple|kaple|kaplička|zvonice|radnice|fara|pranýř|kašna|pomník|památník|fuente|cruz|ermita|monumento|escultura|iglesia|plaza|creu|font)\b/i;
function placeTitle(name, packet) {
  const where = places.get(packet.municipalityId) ?? places.get(packet.areaId) ?? clean(packet.city ?? packet.areaLabel, 60);
  const base = name[0] ? name[0].toLocaleUpperCase() + name.slice(1) : name;
  return (GENERIC.test(name) || name === name.toLowerCase()) && where ? `${base} · ${where}` : base;
}

// A short visit line per kind of place (no facts in it).
const NATURE = new Set(["nature_reserve", "park", "garden", "lake_walk", "river_walk", "trailhead", "landmark_tree", "picnic_site", "viewpoint"]);
function visitClue(category, title) {
  if (NATURE.has(category))
    return {
      cs: `Dojdi k místu ${title} a chvíli se rozhlížej. Po návštěvě se dozvíš, co je na něm zvláštního.`,
      en: `Walk to ${title} and take a moment to look around. After your visit you will learn what makes it special.`,
      es: `Camina hasta ${title} y tómate un momento para mirar alrededor. Tras la visita sabrás qué lo hace especial.`,
    };
  return {
    cs: `Najdi ${title} a prohlédni si ho zblízka. Po návštěvě se dozvíš jeho příběh.`,
    en: `Find ${title} and take a close look. After your visit you will learn its story.`,
    es: `Encuentra ${title} y obsérvalo de cerca. Tras la visita conocerás su historia.`,
  };
}

const stories = [];
const review = [];
for (const row of rows) {
  let packet, draft = null;
  try {
    packet = JSON.parse(row.packet);
    if (row.draft) draft = JSON.parse(row.draft);
  } catch {
    review.push({ sourceId: row.source_id, reasons: ["unreadable-row"] });
    continue;
  }
  const at = position(packet);
  if (!at) {
    review.push({ sourceId: row.source_id, name: packet.name, reasons: ["bad-position"] });
    continue;
  }
  const evidence = (packet.evidence ?? []).map((e) => e.excerpt ?? "").join(" ");
  const name = clean(packet.name, 120);
  const base = { id: row.source_id, name, category: packet.category, ...at, areaId: packet.areaId ?? null };

  // Editorial: a reviewed draft from the pipeline.
  if (row.stage === "shortlisted" && draft) {
    const fact = clean(draft.fact, 400);
    const sourceUrl = packet.evidence?.find((e) => /^https:\/\//.test(e.url ?? ""))?.url ?? null;
    const reasons = [];
    if (!fact || !evidence.includes(fact.replace(/…/g, "").slice(0, 40))) reasons.push("fact-not-in-evidence");
    if (!sourceUrl) reasons.push("no-https-source");
    const title = {}, clue = {};
    for (const lang of [localLang, "en"]) {
      const t = draft.languages?.[lang];
      if (!t) continue;
      if (!grounded(t.title ?? "", evidence) || !grounded(t.clue ?? "", evidence)) {
        reasons.push("unsourced-number:" + lang);
        continue;
      }
      title[lang] = clean(t.title, 90);
      clue[lang] = clean(t.clue, 280);
    }
    if (!title[localLang] || !clue[localLang]) reasons.push("missing-local-text");
    if (!reasons.length) {
      stories.push({
        ...base,
        kind: "editorial",
        mechanic: draft.mechanic ?? null,
        title,
        clue,
        // The source sentence word for word; only the first letter and the full stop are added.
        reveal: { [localLang]: sentence(fact) },
        source: { url: sourceUrl, publisher: clean(packet.evidence?.[0]?.publisher, 160) || null },
        tale: tales.get(row.source_id) ?? null,
      });
      continue;
    }
    // A rejected draft still has its place and source: fall through to a fact story.
    review.push({ sourceId: row.source_id, name, reasons, fallback: "fact" });
  }

  // Fact: the place and one source sentence, no model text.
  const best = bestEvidence(packet);
  if (!best) {
    review.push({ sourceId: row.source_id, name, reasons: ["no-usable-source-sentence"] });
    continue;
  }
  const title = placeTitle(name, packet);
  stories.push({
    ...base,
    kind: "fact",
    mechanic: "visit",
    title: { [localLang]: clean(title, 120), en: clean(title, 120) },
    clue: Object.fromEntries(Object.entries(visitClue(packet.category, title)).filter(([l]) => l === localLang || l === "en")),
    reveal: { [localLang]: sentence(best.fact) },
    source: { url: best.e.url, publisher: clean(best.e.publisher, 160) || null },
    tale: tales.get(row.source_id) ?? null,
  });
}

const body = { schema: "questlayer.local-stories/1", country, lang: localLang, source: { file: "pilot.sqlite", sha256: sourceSha }, stories };
const json = JSON.stringify(body, null, 1) + "\n";
const release = `${country.toLowerCase()}-${createHash("sha256").update(json).digest("hex").slice(0, 8)}`;
mkdirSync(outDir, { recursive: true });
writeFileSync(outFile, JSON.stringify({ release, ...body }, null, 1) + "\n");
writeFileSync(join(outDir, `${country.toLowerCase()}-review.json`), JSON.stringify({ release, review }, null, 1) + "\n");
const byReason = {}, byKind = {};
for (const r of review) for (const x of r.reasons) byReason[x] = (byReason[x] ?? 0) + 1;
for (const s of stories) byKind[s.kind] = (byKind[s.kind] ?? 0) + 1;
console.log(JSON.stringify({ release, rows: rows.length, stories: stories.length, byKind, review: review.length, byReason }));
