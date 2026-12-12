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
  // Photos (scripts/quests/commons-photos.mjs): { id: { thumb, page, author, license, licenseUrl } }.
  let photos = {};
  try {
    photos = JSON.parse(readFileSync(join(DIR, "photos.json"), "utf8")) || {};
  } catch {}
  for (const file of files) {
    try {
      const pack = JSON.parse(readFileSync(join(DIR, file), "utf8"));
      if (pack.schema !== "questlayer.local-stories/1" || !Array.isArray(pack.stories)) continue;
      loaded.releases.push({ release: pack.release, country: pack.country, count: pack.stories.length });
      for (const s of pack.stories) {
        if (!s?.id || !Number.isFinite(s.lat) || !Number.isFinite(s.lng)) continue;
        const story = { ...s, country: pack.country, lang: pack.lang, photo: usablePhoto(s.photo || photos[s.id]) };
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
      const story = { ...s, country: pack.country, lang: pack.lang, photo: usablePhoto(s.photo) };
      loaded.byId.set(s.id, story);
      const cell = latLngToCell(s.lat, s.lng, 7);
      if (!loaded.byCell.has(cell)) loaded.byCell.set(cell, []);
      loaded.byCell.get(cell).push(story);
    }
}

// Only Commons thumbnails, fetched by the server (GET /api/story-photo), never by the player.
export const PHOTO_HOSTS = new Set(["upload.wikimedia.org", "thumb.wikimedia.org"]);
function usablePhoto(p) {
  try {
    const thumb = p?.thumb && new URL(p.thumb);
    if (!thumb || !p.license || thumb.protocol !== "https:" || !PHOTO_HOSTS.has(thumb.host)) return null;
    thumb.search = "";
    return { thumb: thumb.toString(), page: p.page || null, author: String(p.author || "").slice(0, 80), license: String(p.license).slice(0, 40), licenseUrl: p.licenseUrl || null };
  } catch {
    return null;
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
      category: s.category || null,
      // A Commons photo of the place, served through our own server, credited.
      photo: s.photo
        ? {
            url: `/api/story-photo?id=${encodeURIComponent(s.id)}`,
            author: s.photo.author,
            license: s.photo.license,
            licenseUrl: s.photo.licenseUrl,
            page: s.photo.page,
          }
        : null,
    },
  };
}

const photoCache = new Map();
/**
 * The place photo's bytes, fetched once from Commons and kept in memory (the
 * last 400), so the player's device only talks to our server.
 * Returns { type, body } or null.
 */
async function fetchPhoto(fetcher, url) {
  const res = await fetcher(url, {
    headers: { "User-Agent": "QuestLayer/1.0 (https://questlayer.promptstudio3000.com; place photos)" },
    signal: AbortSignal.timeout(8000),
  });
  const type = res.headers.get("content-type") || "";
  if (!res.ok || !/^image\/(jpeg|png|webp)$/.test(type)) return null;
  const body = Buffer.from(await res.arrayBuffer());
  return body.length > 400_000 ? null : { type, body };
}

export async function localStoryPhoto(id, { fetcher = fetch, fallback = () => null } = {}) {
  // fallback: a walk stop's own photo (server/walks.mjs walkStopPhoto) for places that are not stories.
  const photo = localStory(id)?.photo || fallback(id);
  if (!photo) return null;
  if (photoCache.has(id)) {
    const hit = photoCache.get(id);
    photoCache.delete(id);
    photoCache.set(id, hit);
    return hit;
  }
  // The quest detail shows the photo full width: ask Commons for the 500 px step
  // of the same thumbnail first, then the stored size.
  const sharper = photo.thumb.replace(/\/330px-/, "/500px-");
  const hit = (sharper !== photo.thumb && (await fetchPhoto(fetcher, sharper).catch(() => null))) || (await fetchPhoto(fetcher, photo.thumb));
  if (!hit) return null;
  photoCache.set(id, hit);
  if (photoCache.size > 400) photoCache.delete(photoCache.keys().next().value);
  return hit;
}
