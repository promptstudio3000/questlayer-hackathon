#!/usr/bin/env node
// Import "local stories" (editorial place quests) from an external quest
// pipeline database (pilot.sqlite, wave108 format) into a deterministic pack
// in server/local-stories/. Only rows in stage "shortlisted" with a draft are
// taken. The reveal a player sees is always the source sentence (`fact`),
// never the model's rewrite, because model reveals sometimes invent facts.
// Titles and clues stay only when every number in them appears in the source
// evidence; otherwise the row goes to the review list instead of the pack.
//
// Usage: node scripts/quests/import-local-stories.mjs <pilot.sqlite> [--country CZ] [--out server/local-stories]
import { DatabaseSync } from "node:sqlite";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const args = process.argv.slice(2);
const file = args.find((a) => !a.startsWith("--"));
const opt = (name, fallback) => {
  const i = args.indexOf("--" + name);
  return i >= 0 ? args[i + 1] : fallback;
};
if (!file) {
  console.error("usage: import-local-stories.mjs <pilot.sqlite> [--country CZ] [--out dir]");
  process.exit(2);
}
const country = opt("country", "CZ").toUpperCase();
const outDir = opt("out", "server/local-stories");
const localLang = { CZ: "cs", ES: "es" }[country];
if (!localLang) throw new Error("Unsupported country " + country);

const sourceSha = createHash("sha256").update(readFileSync(file)).digest("hex");
const db = new DatabaseSync(file, { readOnly: true });
const rows = db
  .prepare("SELECT source_id, packet, draft FROM places WHERE stage='shortlisted' AND country=? AND draft IS NOT NULL ORDER BY source_id")
  .all(country);

const clean = (s, max) => (typeof s === "string" ? s.replace(/\s+/g, " ").trim().slice(0, max) : "");
const numbers = (s) => s.match(/\d+/g) ?? [];
const sentence = (text) => {
  const t = text.replace(/^[\s…."„“]+|[\s…,;:]+$/g, "");
  return t ? t[0].toLocaleUpperCase() + t.slice(1) + (/[.!?"“”)]$/.test(t) ? "" : ".") : "";
};
const grounded = (text, evidence) => numbers(text).every((n) => evidence.includes(n));

const stories = [];
const review = [];
for (const row of rows) {
  let packet, draft;
  try {
    packet = JSON.parse(row.packet);
    draft = JSON.parse(row.draft);
  } catch {
    review.push({ sourceId: row.source_id, reason: "unreadable-row" });
    continue;
  }
  const evidence = (packet.evidence ?? []).map((e) => e.excerpt ?? "").join(" ");
  const fact = clean(draft.fact, 400);
  const lat = Number(packet.lat), lng = Number(packet.lng);
  const sourceUrl = packet.evidence?.find((e) => /^https:\/\//.test(e.url ?? ""))?.url ?? null;
  const reasons = [];
  if (!fact || !evidence.includes(fact.replace(/…/g, "").slice(0, 40))) reasons.push("fact-not-in-evidence");
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 85 || Math.abs(lng) > 180) reasons.push("bad-position");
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
  if (reasons.length) {
    review.push({ sourceId: row.source_id, name: packet.name, reasons });
    continue;
  }
  stories.push({
    id: row.source_id,
    name: clean(packet.name, 120),
    category: packet.category,
    mechanic: draft.mechanic ?? null,
    lat: Math.round(lat * 1e6) / 1e6,
    lng: Math.round(lng * 1e6) / 1e6,
    areaId: packet.areaId ?? null,
    title,
    clue,
    // The source sentence word for word; only the first letter and the full stop are added.
    reveal: { [localLang]: sentence(fact) },
    source: { url: sourceUrl, publisher: clean(packet.evidence?.[0]?.publisher, 160) || null },
  });
}

const body = { schema: "questlayer.local-stories/1", country, lang: localLang, source: { file: "pilot.sqlite", sha256: sourceSha }, stories };
const json = JSON.stringify(body, null, 1) + "\n";
const release = `${country.toLowerCase()}-${createHash("sha256").update(json).digest("hex").slice(0, 8)}`;
mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, `${country.toLowerCase()}.json`), JSON.stringify({ release, ...body }, null, 1) + "\n");
writeFileSync(join(outDir, `${country.toLowerCase()}-review.json`), JSON.stringify({ release, review }, null, 1) + "\n");
const byReason = {};
for (const r of review) for (const x of r.reasons ?? [r.reason]) byReason[x] = (byReason[x] ?? 0) + 1;
console.log(JSON.stringify({ release, rows: rows.length, stories: stories.length, review: review.length, byReason }));
