#!/usr/bin/env node
// Reduces the raw photo picks (scripts/quests/commons-photos.mjs and
// wikidata-photos.mjs) to server/local-stories/photos.json, with a short
// credit line: Commons "Artist" fields often hold a reuse request instead of
// a name; those become "Wikimedia Commons contributor" (the file page, linked
// under the photo, keeps the full attribution).
// Usage: node scripts/quests/build-photos.mjs <raw.json> [server/local-stories/photos.json]
import { readFileSync, writeFileSync } from "node:fs";

export function creditName(text) {
  const t = String(text || "").replace(/\s+/g, " ").trim();
  let m;
  if ((m = t.match(/^This (?:image|photo|file) is (?:a )?work (?:of|by) ([^.(]{2,60})/i))) return m[1].trim();
  if ((m = t.match(/^(?:The )?original uploader was ([^ ].{1,50}?) at /i))) return m[1].trim();
  if (!t || /appreciate|notif|please|licen[cs]e|reus|credit|hyperlink|available under|basically/i.test(t) || t.length > 60)
    return "Wikimedia Commons contributor";
  return t;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [raw, out = "server/local-stories/photos.json"] = process.argv.slice(2);
  const picks = JSON.parse(readFileSync(raw, "utf8"));
  const photos = {};
  for (const [id, v] of Object.entries(picks))
    if (v?.thumb) photos[id] = { thumb: v.thumb, page: v.page, author: creditName(v.author), license: v.license, licenseUrl: v.licenseUrl };
  writeFileSync(out, JSON.stringify(photos));
  console.log(`${Object.keys(photos).length} photos -> ${out}`);
}
