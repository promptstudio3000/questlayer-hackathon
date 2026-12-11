// A small picture for a mapped place (POI quests, local stories): a photo of
// the place when the story has one, else an emblem for its kind (castle,
// fountain, ...), so generated quest pins don't all look alike.
const EMBLEMS: Record<string, string> = {
  castle: "🏰",
  ruins: "🏚️",
  memorial: "🕯️",
  monument: "🎖️",
  information_board: "🪧",
  nature_reserve: "🌿",
  trailhead: "🥾",
  sculpture: "🗿",
  museum: "🏛️",
  historic_building: "🏛️",
  viewpoint: "🔭",
  observatory: "🔭",
  artwork: "🎨",
  street_art: "🎨",
  landmark_tower: "🗼",
  music_venue: "🎵",
  fountain: "⛲",
  bridge: "🌉",
  lake_walk: "🦆",
  river_walk: "🌊",
  landmark_tree: "🌳",
  park: "🌳",
  garden: "🌷",
  library: "📚",
  sports_ground: "⚽",
  plaza: "🏙️",
  picnic_site: "🧺",
  market: "🧺",
  church: "⛪",
  chapel: "⛪",
  place_of_worship: "⛪",
  playground: "🛝",
  peak: "⛰️",
  cave: "🕳️",
  spring: "💧",
};

/** The emblem for a place category, or "" for an unknown one. */
export function placeEmblem(category: string | null | undefined): string {
  return (category && EMBLEMS[category]) || "";
}
