// What the map shows (owner, 14 Dec 2026): the player can hide kinds of quest
// places so a busy city map shows only what they want to play right now.
// Presentation only: hidden places still exist and still count; the place the
// player has open or is being guided to always stays on the map.
import type { Quest, World, Zone } from "./types";

export type MapKind = "walks" | "stories" | "places" | "zones";
export const MAP_KINDS: readonly MapKind[] = ["walks", "stories", "places", "zones"];
const KEY = "questlayer.mapFilter";

/** A zone's kind on the map: a walk start, a place with a local story, another quest place, or a big zone. */
export function zoneMapKind(zone: Zone, quests: readonly Quest[]): MapKind {
  if (zone.walk || zone.source === "walk") return "walks";
  if (zone.source === "poi" || zone.poi) {
    return quests.some((q) => q.zone_id === zone.id && q.story) ? "stories" : "places";
  }
  return "zones";
}

/** Kinds the player hid, remembered on this device. */
export function loadHiddenKinds(): Set<MapKind> {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || "[]");
    return new Set((Array.isArray(raw) ? raw : []).filter((k): k is MapKind => MAP_KINDS.includes(k)));
  } catch {
    return new Set();
  }
}

export function saveHiddenKinds(hidden: ReadonlySet<MapKind>) {
  try {
    if (hidden.size) localStorage.setItem(KEY, JSON.stringify([...hidden]));
    else localStorage.removeItem(KEY);
  } catch {}
}

/** How many places of each kind the world holds. */
export function mapKindCounts(world: Pick<World, "zones" | "quests"> | null | undefined): Record<MapKind, number> {
  const counts: Record<MapKind, number> = { walks: 0, stories: 0, places: 0, zones: 0 };
  for (const z of world?.zones || []) counts[zoneMapKind(z, world!.quests)]++;
  return counts;
}

/**
 * The world as the map draws it: zones of hidden kinds left out, except the
 * ones in `keep` (open, guided or recommended). The same object when nothing is hidden.
 */
export function filterMapWorld<W extends Pick<World, "zones" | "quests">>(world: W | null, hidden: ReadonlySet<MapKind>, keep: ReadonlySet<string>): W | null {
  if (!world || !hidden.size) return world;
  const zones = world.zones.filter((z) => keep.has(z.id) || !hidden.has(zoneMapKind(z, world.quests)));
  return zones.length === world.zones.length ? world : { ...world, zones };
}
