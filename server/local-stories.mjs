// Local stories: editorial place quests from an external quest pipeline,
// imported by scripts/quests/import-local-stories.mjs into
// server/local-stories/<country>.json (docs/LOCAL-STORIES.md). A story
// belongs to one public place (the same id as the POI file, e.g.
// osm:n8182297515). POI quests (server/poi-quests.mjs) prefer story places
// in a cell, show the story's title and clue, and reveal the source sentence
// after the visit. Rewards stay those of a POI visit: XP only.
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { latLngToCell } from "h3-js";

export const LOCAL_STORY_TEMPLATE = "local-story";
const DIR = process.env.LOCAL_STORIES_DIR || join(dirname(fileURLToPath(import.meta.url)), "local-stories");

let loaded = null;

/** Loads every <country>.json pack once. LOCAL_STORIES=off disables them. */
function packs() {
  if (loaded) return loaded;
  loaded = { byId: new Map(), byCell: new Map(), releases: [] };
  if (process.env.LOCAL_STORIES === "off") return loaded;
  let files = [];
  try {
    files = readdirSync(DIR).filter((f) => /^[a-z]{2}\.json$/.test(f)).sort();
  } catch {
    return loaded;
  }
  for (const file of files) {
    try {
      const pack = JSON.parse(readFileSync(join(DIR, file), "utf8"));
      if (pack.schema !== "questlayer.local-stories/1" || !Array.isArray(pack.stories)) continue;
      loaded.releases.push({ release: pack.release, country: pack.country, count: pack.stories.length });
      for (const s of pack.stories) {
        if (!s?.id || !Number.isFinite(s.lat) || !Number.isFinite(s.lng)) continue;
        const story = { ...s, country: pack.country, lang: pack.lang };
        loaded.byId.set(s.id, story);
        const cell = latLngToCell(s.lat, s.lng, 7);
        if (!loaded.byCell.has(cell)) loaded.byCell.set(cell, []);
        loaded.byCell.get(cell).push(story);
      }
    } catch (error) {
      console.warn("local-stories: skipped", file, error?.message || error);
    }
  }
  return loaded;
}

/** Test hook: use these packs instead of the files (null = reload files). */
export function setLocalStoryPacks(list) {
  if (!list) {
    loaded = null;
    return;
  }
  loaded = { byId: new Map(), byCell: new Map(), releases: [] };
  for (const pack of list)
    for (const s of pack.stories) {
      const story = { ...s, country: pack.country, lang: pack.lang };
      loaded.byId.set(s.id, story);
      const cell = latLngToCell(s.lat, s.lng, 7);
      if (!loaded.byCell.has(cell)) loaded.byCell.set(cell, []);
      loaded.byCell.get(cell).push(story);
    }
}

export const localStory = (id) => packs().byId.get(id) || null;
export const localStoryReleases = () => packs().releases.slice();
export const allLocalStories = () => [...packs().byId.values()];

/**
 * The cell's POI rows with story places marked (`story`: 1 or 2) and the story
 * places the POI file lacks added as rows, so every story in the cell can be
 * picked. Rows keep the POI file's shape.
 */
export function withLocalStories(pois, cell) {
  const stories = packs().byCell.get(cell) || [];
  if (!stories.length) return pois;
  // `story` ranks the place: 2 = an editorial story with its own clue, 1 = a fact story.
  const rank = new Map(stories.map((s) => [s.id, s.kind === "fact" ? 1 : 2]));
  const rows = pois.map((p) => (rank.has(p.id) ? { ...p, story: rank.get(p.id) } : p));
  const have = new Set(rows.map((p) => p.id));
  for (const s of stories)
    if (!have.has(s.id))
      rows.push({ id: s.id, category: s.category || "other_named", name: s.name, notability: 0, lat: s.lat, lng: s.lng, wikidata: null, facts: null, story: rank.get(s.id) });
  return rows;
}

const pick = (texts, lang, local) => texts?.[lang] || texts?.en || texts?.[local] || "";

/** Player text of a story in a language (falls back to English, then the local one). */
export function localStoryText(id, lang = "en") {
  const s = localStory(id);
  if (!s) return null;
  const revealLang = s.reveal?.[lang] ? lang : s.lang;
  return {
    title: pick(s.title, lang, s.lang).slice(0, 120),
    description: pick(s.clue, lang, s.lang).slice(0, 280),
    story: {
      place: s.name,
      reveal: s.reveal?.[revealLang] || "",
      // A short legend written for the place (no new facts); English or Czech.
      tale: s.tale?.[lang] || s.tale?.en || null,
      revealLang,
      sourceUrl: s.source?.url || null,
      publisher: s.source?.publisher || null,
    },
  };
}
