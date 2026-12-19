import type { NearbyActor } from "./nearby-action";
import { applyGoldLook } from "./gold-emotes";
import type { GoldMap } from "./gold-spend-client";
import type { NotePin } from "./gold-map-layer";
import {
  characterMarkerMarkup,
  STARTER_SPRITE,
  wearableArtUrl,
  starterMarkerMarkup,
} from "./character-art";
import { auraEdition } from "./aura-art-data.ts";
import { loadCharacterModel } from "./character-model-client";
import { DEMO_TICK_MS, moveMapMarker, metersBetween } from "./map-motion";
import {
  gameObjectMarkup,
  rasterizeGameObject,
  gameObjectArtUrl,
  questObjectPresentation,
  zoneObjectPresentation,
  type GameObjectOptions,
} from "./game-object-art";
import {
  zoneCountdown,
  zoneLandmarkLabel,
  totemHeight,
  zoneTotemFeatures,
  zoneWallFeatures,
  zoneAuraColor,
  beamFeatures,
} from "./zone-landmarks";
import type { NearbyExplorer, WornWearable } from "./types";
import type { ActorView } from "./actor-types";
import type { ActorsLayer } from "./actors-layer";
import type { MapRewardsLayer } from "./map-rewards-layer";
import type { GlobeClustersLayer } from "./globe-clusters-layer";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { api } from "./api";
import { distanceLabel } from "./app-bits";
import * as maplibregl from "maplibre-gl";
import mapWorkerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url";
maplibregl.setWorkerUrl(mapWorkerUrl);
import type { GeoJSONSource } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import "./art-world";
import type { Point, World, Zone, Item } from "./types";
import { prefersReducedMotion } from "./feedback";
import { MAP_PALETTES, nextSkyOverride, paintMapSky, readSkyOverride, saveSkyOverride, skyFor, skyLabel, viewPhase, type SkyOverride } from "./map-sky";
import { BUILDING_HEIGHT_CAP, LANDMARK_POI_CLASSES, geometryPolygons, landmarkFeatures } from "./map-landmarks";
import { Coins, MoonStars, Sun, SunHorizon, X } from "@phosphor-icons/react";
import "./map-sky.css";
// Phone map-first layout; lazy with the map, so the welcome screen skips it.
import "./phone-map.css";
import "./mobile-adventure.css";
import "./profile-community.css";
import "./secondary-surfaces.css";
import "./wearables.css";
import { tr } from "./i18n";
import type { QuestRoute } from "./quest-route";
import { mapKitUrl, questPinKind, questPinMarkup, mapGuidePoints } from "./map-kit";
import { placeEmblem } from "./place-emblem";
import { representativeZoneQuest } from "./game-object-art-data";
import type { ZoneAltarLayer } from "./zone-altar-layer";
import { TEST_LAYER } from "./play-here";
import { nearCzechia, requested as mapLabRequested } from "./map-lab/gate";
import { readLook, subscribeLook, previewLook } from "./map-lab/preferences";
import type { MapLab } from "./map-lab/layer";
import "./map-kit.css";
import "./map-hud.css";
import { questStopMarkers } from "./quest-route";
// Lubos 19 Dec 2026: zone areas are not drawn on the map (no fill, edge,
// glow or aura curtains); zones keep their pin, totem and the notice when
// you walk in, and quests load around the explorer.
const ZONE_OUTLINES = false;
type PawnScene = ReturnType<
  typeof import("./character-3d-scene").createCharacterScene
>;
export type GameMapProps = {
  active?: boolean;
  sheetExpanded: boolean;
  panelMode: string;
  onQuest: (questId: string) => void;
  onCoin?: (coinId: string) => void;
  overview: boolean;
  focusZone: Zone | null;
  /** The one place the player should head to next (coach / nearest quest). */
  nextZoneId?: string | null;
  selectedQuestId?: string | null;
  guideRequest?: { questId: string; revision: number } | null;
  /** Name of the quest or place the player chose to be guided to. */
  guideLabel?: string;
  /** Ends the guidance for good (the chip's X); without it the X only hides the line. */
  onGuideStop?: () => void;
  insideZoneId?: string | null;
  nativeTarget?: (Point & { label: string }) | null;
  nativeTargetKind?: "coin" | "route" | "discovery";
  playerTier?: number;
  now?: number;
  world: World | null;
  position: Point;
  arena: boolean;
  globe: boolean;
  equipped: Item[];
  others: NearbyExplorer[];
  /** Tap another explorer: open their card (what they wear, waves). */
  onPlayer?: (playerId: string) => void;
  /** Tapping your own explorer opens your profile overview. */
  onSelf?: () => void;
  /** The player zoomed the flat map out to its floor: show the 3D globe. */
  onZoomOutToGlobe?: () => void;
  /** Aavegotchi wearable clones the player wears (drawn on the starter). */
  wearables?: WornWearable[];
  /** Tap a wearable find: head there. */
  onWearableFind?: (coinId: string) => void;
  skinUrl?: string;
  map3D?: boolean;
  /**
   * Compass heading the explorer faces. The city demo pad sets it; real play
   * passes a reliable GPS course. Unknown direction keeps the last facing.
   */
  facing?: number;
  /** Chase view after movement/turning; independent of the initial portrait pose. */
  followBearing?: number;
  onZone: (z: Zone) => void;
  follow: boolean;
  onPan: () => void;
  /** Map centre after a player pan or zoom ends (not after follow moves), with the visible box [west, south, east, north]. */
  onMoveEnd?: (center: Point, zoom: number, bounds: [number, number, number, number]) => void;
  /** A tapped area label of the coins overlay: the map flies there and this
   *  loads that area's quests without walking (same as Search this area). */
  onPickArea?: (center: Point) => void;
  /** Places creators pinned (visit, trail start, chest); tap opens the quest. */
  creatorPlaces?: CreatorMapPlace[];
  onCreatorPlace?: (questId: string) => void;
  /** Today's demo world for roaming NPCs and monsters; null hides them. */
  actorsWorldId?: string | null;
  onActor?: (actor: ActorView) => void;
  onNearbyActors?: (worldId: string | null, actors: NearbyActor[]) => void;
  /** GOLD spending (QGOLD stream 4): own emote and frame, lures and place pins. */
  emote?: string | null;
  frame?: string | null;
  goldMap?: GoldMap | null;
  onPlacePin?: (id: string) => void;
  /** Free map notes near the player (Local chat · Notes). */
  notes?: readonly NotePin[];
  onNotePin?: (id: string) => void;
  /** A multi-stop walk: drawn from the explorer to the next stop and on. */
  route?: QuestRoute | null;
  /** NPCs waiting for the player's report (every step of their line done). */
  actorReports?: readonly string[];
  /** "Show me": pan to the nearest matching character (any distance). */
  actorFocus?: { revision: number; match: ActorFocusMatch } | null;
  /** A plain point the explorer chose to walk to: flagged and brought into view. */
  pointTarget?: { lat: number; lng: number; label: string; revision: number } | null;
  /** The "show me" result as player text; `found` false is a notice, not an error. */
  onActorFocus?: (text: string, found: boolean) => void;
  /** Draw player tasks and Secrets near the explorer (GPS play); tap opens them in Nearby. */
  marketPins?: boolean;
  onMarketPin?: (pin: MarketMapPin) => void;
};
export type ActorFocusMatch =
  | { actorId: string }
  | { kinds: readonly string[] };
export type MarketMapPin = {
  kind: "task" | "secret";
  id: string;
  title: string;
  lat: number;
  lng: number;
  radiusM: number;
  /** Share key of a private task or Secret, so the tap can open it. */
  k?: string | null;
};
export type CreatorMapPlace = {
  questId: string;
  title: string;
  template: "visit" | "trail" | "chest";
  lat: number;
  lng: number;
  /** The creator's own header photo; the pin shows it as a thumbnail. */
  photo?: string;
  creator?: string;
};
const CREATOR_PIN_NAME = {
  get visit() { return tr("Creator place"); },
  get trail() { return tr("Creator trail"); },
  get chest() { return tr("Creator chest"); },
};
function paintQuestPin(node: HTMLElement, kind: string, fallback: GameObjectOptions) {
  node.innerHTML = questPinMarkup(kind, fallback.state);
  const image = node.querySelector("img");
  image?.addEventListener("error", () => {
    const template = document.createElement("template");
    template.innerHTML = gameObjectMarkup(fallback);
    image.replaceWith(template.content);
  }, { once: true });
}
function decoratePlacePin(node: HTMLElement, photo: string | undefined, category: string | null | undefined) {
  const emblem = placeEmblem(category);
  if (photo) {
    const img = document.createElement("img");
    img.className = "place-pin-photo";
    img.alt = "";
    img.loading = "lazy";
    img.decoding = "async";
    img.addEventListener("error", () => {
      img.remove();
      node.classList.remove("has-place-photo");
    });
    img.src = photo;
    node.classList.add("has-place-photo");
    node.append(img);
  }
  if (emblem) {
    const badge = document.createElement("i");
    badge.className = "place-pin-emblem";
    badge.setAttribute("aria-hidden", "true");
    badge.textContent = emblem;
    node.append(badge);
  }
}
/** How much closer the follow camera sits while the explorer walks. */
const WALK_ZOOM = 0.9;
// Below this zoom the flat map would show the whole world as a thin strip of
// tiles (and its edge at the horizon when tilted); zooming out to it opens the globe.
const FLAT_MIN_ZOOM = 4;
const GLOBE_FROM_ZOOM = 4.3;
const COIN_TIER_SCALE = ["match", ["get", "tier"], "rare", 1.45, "medium", 1.2, 1];
function phoneLayout() {
  return (
    window.innerWidth < 760 ||
    (window.innerWidth <= 1000 && window.innerHeight <= 500)
  );
}
/**
 * Adds a map icon for a game object: the dropped-in art/objects/<kind> image
 * when there is one (drawn at 32 CSS px), else the authored pixel raster.
 */
function addObjectImage(m: maplibregl.Map, name: string, kind: "coin" | "discovery") {
  const url = gameObjectArtUrl(kind);
  const fallback = () => !m.hasImage(name) && m.addImage(name, rasterizeGameObject({ kind }));
  if (!url) return void fallback();
  const img = new Image();
  img.onload = () => {
    try {
      const ratio = 4,
        canvas = document.createElement("canvas");
      canvas.width = canvas.height = 32 * ratio;
      const g = canvas.getContext("2d")!;
      g.drawImage(img, 0, 0, canvas.width, canvas.height);
      if (!m.hasImage(name)) m.addImage(name, g.getImageData(0, 0, canvas.width, canvas.height), { pixelRatio: ratio });
    } catch {
      fallback();
    }
  };
  img.onerror = fallback;
  img.src = url;
}
/**
 * The zone whose altar (the 3D model at its centre) is under a tap. The altar
 * stands up from the centre, so the hit box reaches up by its drawn height.
 */
function altarAt(m: maplibregl.Map, zones: readonly Zone[], point: { x: number; y: number }) {
  if (m.getZoom() < 13) return null;
  const metresPerPixel =
    (40075016.686 * Math.cos((m.getCenter().lat * Math.PI) / 180)) / (512 * 2 ** m.getZoom());
  const lift = (Math.sin((m.getPitch() * Math.PI) / 180) / metresPerPixel) * 1.08;
  let best: Zone | null = null,
    bestD = Infinity;
  for (const z of zones) {
    const c = m.project([z.lng, z.lat]);
    const height = totemHeight(z.tier) * lift,
      halfWidth = Math.max(26, 7 / metresPerPixel, height * 0.4),
      below = Math.max(18, 7 / metresPerPixel);
    const dx = point.x - c.x,
      dy = point.y - c.y;
    if (Math.abs(dx) > halfWidth || dy > below || dy < -(height + 14)) continue;
    const d = Math.hypot(dx, dy + height / 2);
    if (d < bestD) {
      best = z;
      bestD = d;
    }
  }
  return best;
}
function skinFallback(node: HTMLElement, _color?: string) {
  const image = node.querySelector("img");
  image?.addEventListener(
    "error",
    () => {
      image.src = STARTER_SPRITE;
      image.className = "starter-player";
      image.alt = tr("Aavegotchi starter appearance");
      node.setAttribute(
        "aria-label",
        (node.getAttribute("aria-label") || "Explorer") +
          " · original appearance unavailable",
      );
    },
    { once: true },
  );
}
export function GameMap(props: GameMapProps) {
  const el = useRef<HTMLDivElement>(null),
    map = useRef<maplibregl.Map | null>(null),
    avatar = useRef<maplibregl.Marker | null>(null),
    labels = useRef<maplibregl.Marker[]>([]);
  const altars = useRef<ZoneAltarLayer | null>(null);
  const pawn = useRef<PawnScene | null>(null),
    heading = useRef(180);
  const wasOverview = useRef(props.overview);
  // Walking camera: while the explorer moves, the follow camera sits closer
  // behind them, and steps back a few seconds after they stop.
  const walkCam = useRef({ base: 16.9, until: 0, last: null as Point | null, timer: 0 as unknown as ReturnType<typeof setTimeout>, follow: false });
  const latest = useRef(props);
  latest.current = props;
  const objectContext = {
    now: props.now ?? Date.now(),
    playerTier: props.playerTier,
  };
  const zoneArtKey = JSON.stringify(
    props.world?.zones.map((z) =>
      zoneObjectPresentation(z, props.world!.quests, objectContext),
    ),
  );
  const questArtKey = JSON.stringify(
    props.world?.quests.map((q) => questObjectPresentation(q, objectContext)),
  );
  const [ready, setReady] = useState(false),
    [error, setError] = useState(false),
    // Target key of a direction guide the explorer closed with its X.
    [hiddenGuide, setHiddenGuide] = useState("");
  // Real day and night at the player's position; re-checked every minute.
  const [skyTick, setSkyTick] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setSkyTick(Date.now()), 60_000);
    return () => window.clearInterval(id);
  }, []);
  const realSky = skyFor(props.position, props.now ?? skyTick);
  // A tap on the header chip shows day or night by choice; the next tap goes
  // back to the real sun (src/map-sky.ts nextSkyOverride).
  const [skyOverride, setSkyOverride] = useState<SkyOverride>(readSkyOverride);
  const sky = { ...realSky, phase: viewPhase(realSky.phase, skyOverride) };
  const toggleSky = () => {
    const next = nextSkyOverride(skyOverride, realSky.phase);
    saveSkyOverride(next);
    setSkyOverride(next);
  };
  const skyRef = useRef(sky);
  skyRef.current = sky;
  useEffect(() => {
    if (ready && map.current) paintMapSky(map.current, sky.phase);
  }, [ready, sky.phase]);
  // The chosen city style shares this camera in demo and outdoor mode.
  // Never move a player or start GPS to enter an illustrated area.
  const lab = useRef<MapLab | null>(null);
  const localView = ready && !props.globe && !props.overview;
  useEffect(() => {
    const m = map.current;
    if (!m || !localView) return;
    if (mapLabRequested(location.search, TEST_LAYER, import.meta.env.DEV)) previewLook();
    let gone = false, loading = false;
    const sync = () => {
      const style = readLook();
      if (style === "classic") {
        lab.current?.destroy(); lab.current = null;
        return;
      }
      if (lab.current) return lab.current.select(style);
      if (loading || !nearCzechia(m.getCenter().toArray(),m.getZoom())) return;
      loading = true;
      void import("./map-lab/control").then(({ mountLab }) => {
        if (gone || m !== map.current || readLook() === "classic") return;
        lab.current = mountLab(m, skyRef.current.phase);
        lab.current.select(readLook());
      }).catch(() => { /* Keep the normal basemap if the optional chunk is unavailable. */ })
        .finally(() => { loading = false; });
    };
    const enter = () => { if (!lab.current) sync(); };
    const unsubscribe = subscribeLook(sync);
    m.on("moveend", enter);
    sync();
    return () => { gone = true; m.off("moveend", enter); unsubscribe(); lab.current?.destroy(); lab.current = null; };
  }, [localView]);
  useEffect(() => { lab.current?.paint(sky.phase); }, [sky.phase]);
  const realText = skyLabel(realSky, props.now ?? skyTick);
  const skyText = skyOverride === "day"
    ? { short: tr("Day"), long: tr("Day view, chosen by you. Tap to follow the real sun again.") }
    : skyOverride === "night"
      ? { short: tr("Night"), long: tr("Night view, chosen by you. Tap to follow the real sun again.") }
      : { short: realText.short, long: `${realText.long} ${tr("Tap to switch day and night.")}` };
  // Map rewards: the next coin wave in this world, in its local time.
  const nextWaveAt = props.world?.mapRewards?.nextWaveAt;
  const nextWaveText =
    nextWaveAt && nextWaveAt > (props.now ?? skyTick)
      ? new Intl.DateTimeFormat(undefined, {
          hour: "2-digit",
          minute: "2-digit",
          timeZone: props.world?.timezone || undefined,
        }).format(nextWaveAt)
      : null;
  const [viewportRevision, setViewportRevision] = useState(0);
  useEffect(() => {
    let frame = 0;
    const resize = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => setViewportRevision((v) => v + 1));
    };
    window.addEventListener("resize", resize);
    return () => {
      window.removeEventListener("resize", resize);
      cancelAnimationFrame(frame);
    };
  }, []);
  const equipmentKey =
    props.equipped.map((i) => `${i.id}:${i.color}:${i.slot}`).join("|") +
    "#" +
    (props.wearables || []).map((w) => w.id).join(",");
  useEffect(() => {
    const m = map.current,
      target = props.nativeTarget;
    if (!m || !ready || !target || props.globe) return;
    const node = document.createElement("div");
    node.className = "native-target-pin";
    if (props.nativeTargetKind === "coin") node.innerHTML = gameObjectMarkup({ kind: "coin", selected: true });
    else paintQuestPin(node, props.nativeTargetKind === "route" ? "trail" : "visit", { kind: props.nativeTargetKind || "discovery", selected: true });
    const targetText = document.createElement("span");
    targetText.textContent = target.label;
    node.append(targetText);
    const marker = new maplibregl.Marker({ element: node, anchor: "bottom" })
      .setLngLat([target.lng, target.lat])
      .addTo(m);
    if (!props.follow && props.active !== false)
      m.easeTo({
        center: [target.lng, target.lat],
        zoom: 17,
        pitch: 43,
        offset: cameraOffset(),
        duration: prefersReducedMotion()
          ? 0
          : 400,
      });
    return () => {
      marker.remove();
    };
    // Layout changes keep a deliberately selected stop outside the sheet. Manual
    // pan changes follow but must not itself trigger another camera movement.
  }, [
    ready,
    props.nativeTarget?.lat,
    props.nativeTarget?.lng,
    props.nativeTargetKind,
    props.globe,
  ]);
  useEffect(() => {
    if (!el.current) return;
    let gone = false;
    const m = new maplibregl.Map({
      container: el.current,
      // MapLibre labels its canvas "Map"; say it in the player's language.
      locale: { "Map.Title": tr("Map") },
      style: "https://tiles.openfreemap.org/styles/positron",
      // The poi labels end up hidden, and tiles only keep the source-layers
      // some style layer uses when they load. One invisible layer keeps the
      // landmark pois (churches, castles, monuments) in the tiles so the 3D
      // landmarks can find them (src/map-landmarks.ts).
      transformStyle: (_previous, next) => {
        const vector = Object.entries(next.sources).find(([, s]) => s.type === "vector")?.[0];
        if (!vector) return next;
        return {
          ...next,
          layers: [
            ...next.layers,
            {
              id: "landmark-pois",
              type: "circle",
              source: vector,
              "source-layer": "poi",
              minzoom: 14,
              filter: ["in", ["get", "class"], ["literal", LANDMARK_POI_CLASSES]],
              paint: { "circle-radius": 1, "circle-opacity": 0 },
            },
          ],
        };
      },
      center: [props.position.lng, props.position.lat],
      zoom: 16.9,
      pitch: 43,
      bearing: -14,
      maxPitch: 60,
      // The flat (mercator) map stops before the world shrinks to a strip;
      // the globe view lowers this floor.
      minZoom: FLAT_MIN_ZOOM,
      attributionControl: false,
    });
    map.current = m;
    // Network completion precedes vector-tile worker rendering. Expose the
    // actual map idle state for local visual review and integration journeys.
    const renderState = (state: string) => { m.getContainer().dataset.mapRenderState = state; };
    m.on("movestart", () => renderState("moving"));
    m.on("sourcedataloading", () => renderState("loading"));
    m.on("idle", () => renderState("idle"));
    m.addControl(
      new maplibregl.AttributionControl({
        compact: true,
        // Quest places come from the POI database (docs/POI-PIPELINE.md);
        // ODbL asks for this notice wherever produced content is shown.
        customAttribution:
          'Places and buildings © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap contributors</a> (ODbL), Overture Maps, Wikidata, GeoNames · Plzeň / GEOPREAL',
      }),
      "bottom-right",
    );
    // Start the notice collapsed to its (i) button so it never covers the
    // map or the sheet; one tap opens it.
    m.once("load", () =>
      m
        .getContainer()
        .querySelector(".maplibregl-ctrl-attrib")
        ?.classList.remove("maplibregl-compact-show"),
    );
    const marker = document.createElement("div");
    marker.className = "player-marker";
    marker.innerHTML = starterMarkerMarkup();
    // A button: tapping your own explorer opens your profile overview.
    marker.setAttribute("role", "button");
    marker.tabIndex = 0;
    marker.setAttribute("aria-label", tr("You · open your profile"));
    const openSelf = (event: Event) => {
      event.stopPropagation();
      latest.current.onSelf?.();
    };
    marker.addEventListener("click", openSelf);
    marker.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        openSelf(event);
      }
    });
    avatar.current = new maplibregl.Marker({
      element: marker,
      anchor: "bottom",
    })
      .setLngLat([props.position.lng, props.position.lat])
      .addTo(m);
    m.on("dragstart", () => latest.current.onPan());
    // Only moves the player made (drag, pinch, wheel), not camera follow.
    // Read the centre once a drag's inertia has settled.
    let settle: ReturnType<typeof setTimeout> | undefined;
    const ended = (e: { originalEvent?: unknown }) => {
      if (!e.originalEvent) return;
      // Zooming the flat map out to its floor turns it into the 3D globe
      // instead of leaving a thin strip of flat tiles.
      if (!latest.current.globe && m.getZoom() <= GLOBE_FROM_ZOOM && latest.current.onZoomOutToGlobe) {
        latest.current.onZoomOutToGlobe();
        return;
      }
      // The player's own zoom is the level the walking camera returns to.
      walkCam.current.base = m.getZoom() - (Date.now() < walkCam.current.until ? WALK_ZOOM : 0);
      clearTimeout(settle);
      settle = setTimeout(() => {
        if (map.current !== m) return;
        const c = m.getCenter(),
          b = m.getBounds();
        latest.current.onMoveEnd?.({ lat: c.lat, lng: c.lng }, m.getZoom(), [b.getWest(), b.getSouth(), b.getEast(), b.getNorth()]);
      }, 700);
    };
    m.on("dragend", ended);
    m.on("zoomend", ended);
    // Screen pixels per metre of height, so zone pins sit on their totems.
    const totemScale = () => {
      const metresPerPixel =
        (40075016.686 * Math.cos((m.getCenter().lat * Math.PI) / 180)) /
        (512 * 2 ** m.getZoom());
      el.current?.style.setProperty(
        "--zone-px-per-m",
        ((Math.sin((m.getPitch() * Math.PI) / 180) / metresPerPixel) * 1.08).toFixed(3) + "px",
      );
    };
    totemScale();
    m.on("move", totemScale);
    m.on("click", (e) => {
      if (
        latest.current.onCoin &&
        !latest.current.globe &&
        m.getLayer("coin-icons")
      ) {
        const coins = m.queryRenderedFeatures(
          [
            [e.point.x - 24, e.point.y - 24],
            [e.point.x + 24, e.point.y + 24],
          ],
          { layers: ["coin-icons"] },
        );
        const closest = coins
          .filter((c) => c.geometry.type === "Point")
          .sort((a, b) => {
            const pa = m.project(
                (a.geometry as { type: "Point"; coordinates: [number, number] })
                  .coordinates as [number, number],
              ),
              pb = m.project(
                (b.geometry as { type: "Point"; coordinates: [number, number] })
                  .coordinates as [number, number],
              );
            return (
              Math.hypot(pa.x - e.point.x, pa.y - e.point.y) -
              Math.hypot(pb.x - e.point.x, pb.y - e.point.y)
            );
          })[0];
        if (closest?.properties?.id) {
          latest.current.onCoin(String(closest.properties.id));
          return;
        }
      }
      const p = latest.current;
      if (p.globe || !p.world) return;
      // The altar in the middle of a zone opens the zone detail, like its pin.
      const altar = altarAt(m, p.world.zones, e.point);
      if (altar) {
        p.onZone(altar);
        return;
      }
      // An area label ("10 coins · 5,000 G") loads that area's quests.
      if (p.onPickArea && m.getLayer("map-rewards-count")) {
        const label = m.queryRenderedFeatures(
          [
            [e.point.x - 16, e.point.y - 16],
            [e.point.x + 16, e.point.y + 16],
          ],
          { layers: ["map-rewards-count"] },
        )[0];
        if (label?.geometry.type === "Point") {
          const [lng, lat] = label.geometry.coordinates as [number, number];
          p.onPickArea({ lat, lng });
          m.easeTo({ center: [lng, lat], zoom: Math.max(m.getZoom(), 13.8), duration: 700 });
          return;
        }
      }
      // No tap-to-walk: real play moves with GPS, the demo with its pad.
    });
    m.on("error", () => {
      if (!gone) setError(true);
    });
    m.once("load", () => {
      if (gone) return;
      const style = m.getStyle();
      for (const layer of style.layers as any[]) {
        try {
          if (
            layer.type === "symbol" &&
            !["transportation_name", "water_name", "place"].includes(
              layer["source-layer"],
            )
          )
            m.setLayoutProperty(layer.id, "visibility", "none");
        } catch {}
      }
      const building = style.layers.find(
        (l) => (l as any)["source-layer"] === "building",
      );
      if (building && "source" in building)
        m.addLayer({
          id: "aura-buildings",
          type: "fill-extrusion",
          source: building.source as string,
          "source-layer": "building",
          minzoom: 15,
          paint: {
            "fill-extrusion-color": "#d3c9d7",
            "fill-extrusion-height": [
              "min",
              BUILDING_HEIGHT_CAP,
              ["coalesce", ["get", "render_height"], 6],
            ],
            "fill-extrusion-opacity": 0.68,
          },
        });
      // Churches, castles and monuments rise above the capped rooftops
      // (src/map-landmarks.ts), drawn from the same tiles.
      if (building && "source" in building) {
        const tiles = building.source as string;
        m.addSource("landmark-buildings", {
          type: "geojson",
          data: { type: "FeatureCollection", features: [] },
        });
        m.addLayer({
          id: "landmark-buildings",
          type: "fill-extrusion",
          source: "landmark-buildings",
          minzoom: 15,
          paint: {
            "fill-extrusion-color": MAP_PALETTES.day.landmark,
            "fill-extrusion-height": ["get", "height"],
            "fill-extrusion-base": ["get", "base"],
            "fill-extrusion-opacity": MAP_PALETTES.day.extrusionOpacity,
          },
        });
        let lastKey = "";
        const refreshLandmarks = () => {
          if (gone || m.getZoom() < 14.5) return;
          const pois = m
            .querySourceFeatures(tiles, {
              sourceLayer: "poi",
              filter: ["in", ["get", "class"], ["literal", LANDMARK_POI_CLASSES]],
            })
            .filter((f) => f.geometry.type === "Point")
            .map((f) => {
              const [lng, lat] = (f.geometry as { type: "Point"; coordinates: [number, number] }).coordinates;
              return { class: f.properties?.class, subclass: f.properties?.subclass, lng, lat };
            });
          const key = pois
            .map((p) => `${p.lng.toFixed(5)},${p.lat.toFixed(5)}`)
            .sort()
            .join(";");
          if (key === lastKey) return;
          const shapes = m
            .querySourceFeatures(tiles, { sourceLayer: "building" })
            .map((f) => ({
              polygons: geometryPolygons(f.geometry as { type: string; coordinates?: unknown }),
              height: f.properties?.render_height,
              minHeight: f.properties?.render_min_height,
              hide3d: f.properties?.hide_3d,
            }));
          if (!shapes.length) return;
          lastKey = key;
          (m.getSource("landmark-buildings") as GeoJSONSource | undefined)?.setData({
            type: "FeatureCollection",
            features: landmarkFeatures(pois, shapes),
          } as Parameters<GeoJSONSource["setData"]>[0]);
        };
        m.on("idle", refreshLandmarks);
      }
      // Day, dusk or night from the real sun at the player (src/map-sky.ts).
      paintMapSky(m, skyRef.current.phase);
      addObjectImage(m, "gold-coin", "coin");
      addObjectImage(m, "street-find", "discovery");
      m.addSource("zones", {
        type: "geojson",
        data: { type: "FeatureCollection", features: [] },
      });
      m.addLayer({
        id: "zones-fill",
        type: "fill",
        source: "zones",
        paint: {
          "fill-color": ["get", "color"],
          "fill-opacity": ["case", ["get", "inside"], 0.08, ["get", "lit"], 0.055, 0.025],
        },
      });
      // Ground aura: a soft glow along the edge, under the dashed outline.
      m.addLayer({
        id: "zones-glow",
        type: "line",
        source: "zones",
        paint: {
          "line-color": ["get", "color"],
          "line-width": ["interpolate", ["linear"], ["zoom"], 14, 6, 18, 22],
          "line-blur": ["interpolate", ["linear"], ["zoom"], 14, 5, 18, 18],
          "line-opacity": ["case", ["get", "inside"], 0.95, ["get", "lit"], 0.55, 0.18],
        },
      });
      m.addLayer({
        id: "zones-line",
        type: "line",
        source: "zones",
        filter: ["!", ["get", "locked"]],
        paint: {
          "line-color": ["get", "color"],
          "line-width": ["case", ["get", "inside"], 4, 2],
          "line-opacity": 0.7,
        },
      });
      // A zone above the player's tier: dashed edge, shown but locked.
      m.addLayer({
        id: "zones-locked-line",
        type: "line",
        source: "zones",
        filter: ["get", "locked"],
        paint: {
          "line-color": ["get", "color"],
          "line-width": ["case", ["get", "inside"], 4, 2.5],
          "line-opacity": 0.85,
          "line-dasharray": [2, 1.5],
        },
      });
      // Ordered objective guidance, explicitly dashed and labelled as non-routed.
      // Geometry is not pedestrian connectivity (src/quest-route.ts).
      m.addSource("quest-route", {
        type: "geojson",
        data: { type: "FeatureCollection", features: [] },
      });
      m.addLayer({
        id: "quest-route-glow",
        type: "line",
        source: "quest-route",
        layout: { "line-cap": "round", "line-join": "round" },
        paint: {
          "line-color": "#441c6c",
          "line-width": ["interpolate", ["linear"], ["zoom"], 13, 6, 18, 12],
          "line-opacity": 0.32,
          "line-dasharray": [1.2, 1.6],
        },
      });
      m.addLayer({
        id: "quest-route-line",
        type: "line",
        source: "quest-route",
        layout: { "line-cap": "round", "line-join": "round" },
        paint: {
          "line-color": ["case", ["get", "next"], "#bda4ff", "#e1d5ff"],
          "line-width": ["interpolate", ["linear"], ["zoom"], 13, 3.5, 18, 8],
          "line-dasharray": [1.2, 1.6],
          "line-opacity": ["case", ["get", "next"], 1, 0.7],
        },
      });
      const chevron = new Image();
      chevron.onload = () => {
        if (gone || m.hasImage("map-kit-chevron")) return;
        m.addImage("map-kit-chevron", chevron, { pixelRatio: 4 });
        m.addLayer({
          id: "quest-route-arrows", type: "symbol", source: "quest-route", minzoom: 14,
          layout: {
            "symbol-placement": "line", "symbol-spacing": 90,
            "icon-image": "map-kit-chevron", "icon-size": 0.8,
            "icon-rotation-alignment": "map", "icon-rotate": 90, "icon-keep-upright": false,
            "icon-allow-overlap": true, "icon-ignore-placement": true,
          },
        }, m.getLayer("coin-icons") ? "coin-icons" : undefined);
      };
      chevron.src = mapKitUrl("navigation/chevron.png");
      // Zone landmarks (src/zone-landmarks.ts): wall and totem.
      for (const id of ["zone-walls", "zone-totems", "find-beams"])
        m.addSource(id, {
          type: "geojson",
          data: { type: "FeatureCollection", features: [] },
        });
      // Roofless fallback: the same authoritative boundary as a ground line.
      // The shared WebGL layer supplies the open sky curtains above it.
      m.addLayer({ id: "zone-walls", type: "line", source: "zone-walls", minzoom: 11.5,
        layout: {"line-cap":"round","line-join":"round"},
        paint: {"line-color":["get","color"],"line-width":1.5,"line-opacity":.55},
      });
      m.addLayer({
        id: "zone-totems",
        type: "fill-extrusion",
        source: "zone-totems",
        minzoom: 13,
        paint: {
          "fill-extrusion-color": ["get", "color"],
          "fill-extrusion-height": ["get", "height"],
          "fill-extrusion-base": ["get", "base"],
          "fill-extrusion-opacity": 0.92,
        },
      });
      // Street finds keep a short glint. High open boundary curtains, rather
      // than central columns, are the long-distance zone signal.
      for (const [source, minzoom] of [
        ["find-beams", 13],
      ] as const)
        for (const part of ["halo", "core"] as const)
          m.addLayer({
            id: `${source}-${part}`,
            type: "fill-extrusion",
            source,
            minzoom,
            filter: ["==", ["get", "part"], part],
            paint: {
              "fill-extrusion-color": ["get", "color"],
              "fill-extrusion-height": ["get", "height"],
              "fill-extrusion-base": ["get", "base"],
              "fill-extrusion-opacity": part === "core" ? 0.4 : 0.1,
              "fill-extrusion-vertical-gradient": false,
            },
          });
      m.addSource("coins", {
        type: "geojson",
        data: { type: "FeatureCollection", features: [] },
      });
      m.addLayer({
        id: "coin-icons",
        type: "symbol",
        source: "coins",
        minzoom: 14,
        layout: {
          "icon-image": [
            "case",
            ["==", ["get", "find"], true],
            "street-find",
            "gold-coin",
          ],
          // Medium and rare coins (map rewards) are drawn bigger. Zoom must
          // stay the top-level interpolate input.
          "icon-size": [
            "interpolate",
            ["linear"],
            ["zoom"],
            14,
            ["*", 0.45, COIN_TIER_SCALE],
            17,
            ["*", 0.8, COIN_TIER_SCALE],
            19,
            ["*", 1.05, COIN_TIER_SCALE],
          ] as any,
          "icon-allow-overlap": true,
        },
      });
      setError(false);
      setReady(true);
    });
    return () => {
      gone = true;
      labels.current.forEach((x) => x.remove());
      avatar.current?.remove();
      m.remove();
      map.current = null;
      setReady(false);
    };
  }, []);
  // Coins get their own effect: re-sending them on every zone or overview
  // change was the map's heaviest upload on a phone.
  const coins = props.world?.coins;
  useEffect(() => {
    const m = map.current;
    if (!m || !ready || !coins) return;
    (m.getSource("coins") as GeoJSONSource)?.setData({
      type: "FeatureCollection",
      features: coins.map((c) => ({
        type: "Feature",
        properties: { id: c.id, find: !!c.find, tier: c.tier || "small" },
        geometry: { type: "Point", coordinates: [c.lng, c.lat] },
      })),
    });
    (m.getSource("find-beams") as GeoJSONSource)?.setData({
      type: "FeatureCollection",
      features: beamFeatures(
        coins
          .filter((c) => c.find && !c.claimant)
          .map((c) => ({ id: c.id, lat: c.lat, lng: c.lng, color: "#ff1dff", kind: "find" as const })),
      ),
    } as Parameters<GeoJSONSource["setData"]>[0]);
  }, [coins, ready]);
  // Wearable finds: the actual Aavegotchi wearable, floating in a rarity ring.
  useEffect(() => {
    const m = map.current;
    if (!m || !ready || !coins) return;
    const finds = coins.filter((c) => c.wearable && !c.claimant).slice(0, 24);
    if (!finds.length) return;
    const markers = finds.map((c) => {
      const w = c.wearable!;
      const node = document.createElement("button");
      node.type = "button";
      node.className = `wearable-find-marker rarity-${w.rarity}`;
      node.setAttribute(
        "aria-label",
        tr("Wearable find: {0}", { 0: w.name }),
      );
      node.title = w.name;
      const img = document.createElement("img");
      img.src = wearableArtUrl(w.id);
      img.alt = "";
      img.draggable = false;
      img.loading = "lazy";
      // A failed art read leaves a sparkle in the ring, never a broken image.
      img.onerror = () => {
        img.remove();
        node.classList.add("art-missing");
      };
      node.append(img);
      node.addEventListener("click", (event) => {
        event.stopPropagation();
        latest.current.onWearableFind?.(c.id);
      });
      return new maplibregl.Marker({ element: node, anchor: "bottom", offset: [0, -14] })
        .setLngLat([c.lng, c.lat])
        .addTo(m);
    });
    // Far out the map shows cities, not single items.
    const zoomed = () => {
      const hide = m.getZoom() < 13.5;
      for (const marker of markers)
        marker.getElement().classList.toggle("is-far", hide);
    };
    zoomed();
    m.on("zoomend", zoomed);
    return () => {
      m.off("zoomend", zoomed);
      markers.forEach((marker) => marker.remove());
    };
  }, [coins, ready]);
  useEffect(() => {
    const m = map.current;
    if (!m || !ready || !props.world) return;
    const zoneNow = objectContext.now,
      zoneQuests = props.world.quests;
    (m.getSource("zones") as GeoJSONSource)?.setData({
      type: "FeatureCollection",
      features: (ZONE_OUTLINES ? props.world.zones : []).map((z) => ({
        type: "Feature",
        properties: {
          color: zoneAuraColor(z.tier),
          inside: z.id === props.insideZoneId,
          lit: zoneCountdown(z, zoneQuests, zoneNow).phase === "open",
          locked: Number.isFinite(props.playerTier) && z.tier > props.playerTier!,
        },
        geometry: z.geometry || {
          type: "Polygon",
          coordinates: [
            Array.from({ length: 49 }, (_, i) => {
              const a = (i / 48) * Math.PI * 2;
              return [
                z.lng +
                  (Math.cos(a) * z.radius) /
                    (111320 * Math.cos((z.lat * Math.PI) / 180)),
                z.lat + (Math.sin(a) * z.radius) / 111320,
              ];
            }),
          ],
        },
      })),
    });
    const collection = (features: unknown[]) =>
      ({ type: "FeatureCollection", features }) as Parameters<GeoJSONSource["setData"]>[0];
    (m.getSource("zone-walls") as GeoJSONSource)?.setData(
      collection(ZONE_OUTLINES ? zoneWallFeatures(props.world.zones, zoneQuests, zoneNow) : []),
    );
    (m.getSource("zone-totems") as GeoJSONSource)?.setData(
      collection(zoneTotemFeatures(props.world.zones, zoneQuests, objectContext)),
    );
    labels.current.forEach((x) => x.remove());
    labels.current = [];
    for (const z of props.world.zones) {
      const wrap = document.createElement("div");
      const node = document.createElement("button");
      const art = zoneObjectPresentation(z, props.world.quests, objectContext);
      const selected = props.focusZone?.id === z.id;
      const next = !selected && props.nextZoneId === z.id;
      const countdown = zoneCountdown(z, zoneQuests, zoneNow);
      const locked = Number.isFinite(props.playerTier) && z.tier > props.playerTier!;
      wrap.className = `zone-totem-marker tier-${z.tier} phase-${countdown.phase}${locked ? " is-locked" : ""}${props.overview ? " map-overview" : ""}${props.globe ? " hidden" : ""}`;
      node.className = `zone-map-pin game-object-map-pin tier-${z.tier}${next ? " zone-map-pin-next" : ""}${props.overview ? " map-overview-pin" : ""}`;
      node.dataset.zoneId = z.id;
      node.style.setProperty("--zone-aura", zoneAuraColor(z.tier));
      node.style.borderColor = zoneAuraColor(z.tier);
      node.title = `${z.name} · ${art.label}${next ? " · next quest" : ""}`;
      const detail = zoneLandmarkLabel(z, zoneQuests, zoneNow);
      node.setAttribute("aria-label", `${node.title}${detail ? ` · ${detail}` : ""}`);
      node.setAttribute("aria-pressed", String(selected));
      const zoneQuest = props.world.quests.find(q => q.id === props.selectedQuestId && q.zone_id === z.id) || representativeZoneQuest(z, props.world.quests, objectContext);
      paintQuestPin(node, questPinKind(zoneQuest), { ...art, selected });
      // A mapped place: its photo (local stories) or an emblem of its kind.
      decoratePlacePin(node, zoneQuest?.story?.photo?.url, zoneQuest?.story?.category || z.poi?.category || z.walk?.finale);
      if (next) {
        node.dataset.next = "true";
        const tag = document.createElement("i");
        tag.className = "zone-map-pin-next-label";
        tag.setAttribute("aria-hidden", "true");
        tag.textContent = tr("Next quest");
        node.append(tag);
      }
      node.addEventListener("click", (e) => {
        e.stopPropagation();
        latest.current.onZone(z);
      });
      const chip = document.createElement("span");
      chip.className = "zone-countdown";
      chip.setAttribute("aria-hidden", "true");
      chip.dataset.zoneId = z.id;
      // A locked zone says which tier opens it; its timer would only tease.
      chip.textContent = locked ? `🔒 ${tr("Tier {0}", { 0: z.tier })}` : countdown.text;
      chip.hidden = !locked && !countdown.text;
      // The nameplate sits on the altar base: a tap there opens the zone too.
      chip.addEventListener("click", (e) => {
        e.stopPropagation();
        latest.current.onZone(z);
      });
      const stem = document.createElement("span");
      stem.className = "zone-totem-stem";
      stem.setAttribute("aria-hidden", "true");
      wrap.style.setProperty("--totem-h", String(totemHeight(z.tier)));
      wrap.append(node, stem, chip);
      labels.current.push(
        new maplibregl.Marker({ element: wrap, anchor: "bottom" })
          .setLngLat([z.lng, z.lat])
          .addTo(m),
      );
    }
  }, [props.insideZoneId,
    props.world,
    ready,
    props.overview,
    props.globe,
    props.focusZone?.id,
    props.nextZoneId,
    props.selectedQuestId,
    props.playerTier,
    zoneArtKey,
  ]);
  // Lazy shared-context GLBs. Mount once; individual failures keep the extrusion.
  useEffect(() => {
    const m = map.current;
    if (!m || !ready) return;
    let gone = false;
    const sync = () => {
      const p = latest.current;
      altars.current?.update({ zones: p.world?.zones || [], quests: p.world?.quests || [], now: p.now ?? Date.now(), playerTier: p.playerTier, visible: !p.globe, walls: ZONE_OUTLINES, selectedQuestId: p.selectedQuestId });
    };
    import("./zone-altar-layer").then(({ attachZoneAltars }) => {
      if (gone) return;
      altars.current = attachZoneAltars(m); sync();
    }).catch(() => {});
    return () => { gone = true; altars.current?.destroy(); altars.current = null; };
  }, [ready]);
  useEffect(() => {
    altars.current?.update({ zones: props.world?.zones || [], quests: props.world?.quests || [], now: objectContext.now, playerTier: props.playerTier, visible: !props.globe, walls: ZONE_OUTLINES, selectedQuestId: props.selectedQuestId });
  }, [ready, props.world, zoneArtKey, props.globe, props.playerTier, props.selectedQuestId]);
  // Countdown chips tick with the app clock; only their text changes.
  useEffect(() => {
    const world = props.world;
    if (!world || !ready) return;
    const now = props.now ?? Date.now();
    for (const marker of labels.current) {
      const chip = marker
        .getElement()
        .querySelector<HTMLElement>(".zone-countdown");
      const zone = chip && world.zones.find((z) => z.id === chip.dataset.zoneId);
      if (!chip || !zone) continue;
      // The locked tier label stays put (see the zone pin loop).
      if (chip.closest(".is-locked")) continue;
      const text = zoneCountdown(zone, world.quests, now).text;
      if (chip.textContent !== text) chip.textContent = text;
      chip.hidden = !text;
    }
  }, [props.now, props.world, ready]);
  useEffect(() => {
    const m = map.current;
    if (!m || !ready) return;
    const markers = props.others.map((p) => {
      const node = document.createElement("div");
      node.className = "other-player-marker";
      const look = p.appearance;
      node.innerHTML = characterMarkerMarkup({
        color: look?.color || p.color,
        above: look?.above,
        below: look?.below,
        skinUrl: look?.skinTokenId
          ? `/api/presence/skin?playerId=${encodeURIComponent(p.id)}${look.skinVersion ? `&v=${encodeURIComponent(look.skinVersion)}` : ""}`
          : undefined,
        wearables: look?.wearables,
      });
      if (look?.wearables?.some((w) => w.verified)) {
        const check = document.createElement("i");
        check.className = "verified-check";
        check.title = tr("Verified original");
        node.append(check);
      }
      // A button: tapping an explorer opens their card.
      node.setAttribute("role", "button");
      node.tabIndex = 0;
      const open = (event: Event) => {
        event.stopPropagation();
        latest.current.onPlayer?.(p.id);
      };
      node.addEventListener("click", open);
      node.addEventListener("keydown", (event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          open(event);
        }
      });
      node.setAttribute(
        "aria-label",
        p.name +
          (p.demoBot ? " · demo-bot" : "") +
          (look?.source === "unavailable"
            ? " · appearance temporarily unavailable"
            : " · nearby explorer") +
          " · " +
          tr("Open explorer card"),
      );
      const label = document.createElement("span");
      label.textContent = p.name;
      if (p.demoBot) {
        const bot = document.createElement("small");
        bot.textContent = "bot";
        label.append(bot);
      }
      node.append(label);
      skinFallback(node, look?.color || p.color);
      applyGoldLook(node, look?.gold && (look.gold.emoteUntil ?? 0) > Date.now() ? look.gold : { frame: look?.gold?.frame });
      return new maplibregl.Marker({ element: node, anchor: "bottom" })
        .setLngLat([p.lng, p.lat])
        .addTo(m);
    });
    return () => markers.forEach((m) => m.remove());
  }, [props.others, ready]);
  // Today's coins per area (heatmap, counts, pioneer gold fog): own chunk.
  const rewardsLayer = useRef<MapRewardsLayer | null>(null);
  useEffect(() => {
    const m = map.current;
    if (!m || !ready) return;
    let gone = false;
    import("./map-rewards-layer")
      .then(({ attachMapRewardsLayer }) => {
        if (gone || rewardsLayer.current) return;
        rewardsLayer.current = attachMapRewardsLayer(m);
        rewardsLayer.current.setVisible(!latest.current.overview && !latest.current.globe);
      })
      .catch(() => {});
    return () => {
      gone = true;
      rewardsLayer.current?.destroy();
      rewardsLayer.current = null;
    };
  }, [ready]);
  // City overview is about actual zones; the coin-cell fog returns when
  // leaving it. This prevents its gold tint being mistaken for a gold zone.
  useEffect(() => {
    rewardsLayer.current?.setVisible(!props.overview && !props.globe);
  }, [ready, props.overview, props.globe]);
  // Globe clusters: player quests and playable cities worldwide. Own chunk,
  // loaded the first time the globe opens (src/globe-clusters-layer.ts).
  const globeClusters = useRef<GlobeClustersLayer | null>(null);
  useEffect(() => {
    const m = map.current;
    if (!m || !ready) return;
    if (globeClusters.current) {
      globeClusters.current.setVisible(props.globe);
      return;
    }
    if (!props.globe) return;
    let gone = false;
    import("./globe-clusters-layer")
      .then(({ attachGlobeClustersLayer }) => {
        if (gone || globeClusters.current || !m.getStyle()) return;
        globeClusters.current = attachGlobeClustersLayer(m);
        globeClusters.current.setVisible(latest.current.globe);
      })
      .catch(() => {});
    return () => {
      gone = true;
    };
  }, [ready, props.globe]);
  useEffect(
    () => () => {
      globeClusters.current?.destroy();
      globeClusters.current = null;
    },
    [ready],
  );
  useEffect(() => {
    if (props.active === false) map.current?.stop();
  }, [props.active, ready]);
  // Roaming NPCs and monsters: a separate chunk, loaded once the map is up.
  const actorsLayer = useRef<ActorsLayer | null>(null);
  const actorsEnabled = !!props.onActor && !!props.actorsWorldId && props.active !== false;
  useEffect(() => {
    const m = map.current;
    if (!m || !ready || !actorsEnabled) return;
    let gone = false;
    import("./actors-layer")
      .then(({ attachActorsLayer }) => {
        if (gone) return;
        actorsLayer.current = attachActorsLayer(m, {
          onSelect: (a) => latest.current.onActor?.(a),
          onNearby: actors => { if (!gone) latest.current.onNearbyActors?.(latest.current.actorsWorldId || null, actors); },
        });
        const p = latest.current;
        actorsLayer.current.update({
          worldId: p.actorsWorldId || null,
          position: p.position,
          visible: !p.globe,
          reports: p.actorReports,
        });
      })
      .catch(() => {});
    return () => {
      gone = true;
      actorsLayer.current?.destroy();
      actorsLayer.current = null;
    };
  }, [ready, actorsEnabled]);
  const reportsKey = (props.actorReports || []).join(",");
  useEffect(() => {
    actorsLayer.current?.update({
      worldId: props.actorsWorldId || null,
      position: props.position,
      visible: !props.globe,
      reports: props.actorReports,
    });
  }, [props.actorsWorldId, props.position.lat, props.position.lng, props.globe, reportsKey]);
  useEffect(() => {
    const request = props.actorFocus;
    if (!ready || !request) return;
    const { match } = request;
    // The layer may still be attaching or loading the cast (e.g. right after a
    // sheet closed): retry for a few seconds before saying nobody is out.
    let tries = 0, timer = 0;
    const attempt = () => {
      const m = map.current;
      if (!m) return;
      const found = actorsLayer.current?.find((a) =>
        "actorId" in match ? a.id === match.actorId : match.kinds.includes(a.archetype),
      );
      if (!found && ++tries < 12) {
        timer = window.setTimeout(attempt, 500);
        return;
      }
      latest.current.onActorFocus?.(
        found
          ? tr("{0}: {1}. Marked on the map.", { 0: found.actor.name, 1: distanceLabel(found.distanceM) })
          : "actorId" in match
            ? tr("They are not out near you right now.")
            : tr("Nobody like that is out near you right now."),
        !!found,
      );
      if (!found) return;
      latest.current.onPan();
      m.easeTo({
        center: [found.lng, found.lat],
        zoom: Math.max(m.getZoom(), 16),
        duration: prefersReducedMotion() ? 0 : 900,
      });
    };
    attempt();
    return () => window.clearTimeout(timer);
    // Only the revision triggers a new "show me".
  }, [props.actorFocus?.revision, ready]);
  useEffect(() => {
    const m = map.current, t = props.pointTarget;
    if (!ready || !m || !t) return;
    const node = document.createElement("div");
    node.className = "map-point-target";
    node.setAttribute("role", "img");
    node.setAttribute("aria-label", t.label);
    const marker = new maplibregl.Marker({ element: node, anchor: "center" }).setLngLat([t.lng, t.lat]).addTo(m);
    latest.current.onPan();
    // Frame the explorer and the target together, so the guide line shows whole.
    const from = props.position;
    if (Number.isFinite(from.lat) && Number.isFinite(from.lng) && !props.globe) {
      const box = el.current?.getBoundingClientRect();
      const phone = window.innerWidth <= 900;
      m.fitBounds(new maplibregl.LngLatBounds([t.lng, t.lat], [t.lng, t.lat]).extend([from.lng, from.lat]), {
        padding: { top: Math.min(170, (box?.height || 600) * .3), bottom: phone ? 190 : 120, left: 48, right: 48 },
        maxZoom: 17, duration: prefersReducedMotion() ? 0 : 900,
      });
    } else m.easeTo({ center: [t.lng, t.lat], zoom: Math.max(m.getZoom(), 16), duration: prefersReducedMotion() ? 0 : 900 });
    return () => { marker.remove(); };
  }, [props.pointTarget?.revision, ready]);
  // Player tasks and Secrets around the explorer (~55 m steps, like Nearby).
  const [marketPins, setMarketPins] = useState<MarketMapPin[]>([]);
  const marketLat = Math.round(props.position.lat * 2000) / 2000,
    marketLng = Math.round(props.position.lng * 2000) / 2000,
    marketOn = !!props.marketPins && !props.globe;
  useEffect(() => {
    if (!marketOn) { setMarketPins([]); return; }
    const controller = new AbortController();
    type Near = { lat: number; lng: number; id: string; title: string; state: string; radiusM: number; linkKey?: string | null };
    api<{ tasks: Near[]; forMe: Near[]; taking: Near[]; secrets: (Omit<Near, "lat" | "lng" | "radiusM"> & { fog: Point & { radiusM: number } })[] }>(
      `/market/nearby?lat=${marketLat}&lng=${marketLng}`, undefined, { signal: controller.signal },
    )
      .then((r) => {
        const tasks = new Map<string, MarketMapPin>();
        for (const t of [...r.taking, ...r.forMe, ...r.tasks])
          if (t.state === "open" && !tasks.has(t.id))
            tasks.set(t.id, { kind: "task", id: t.id, title: t.title, lat: t.lat, lng: t.lng, radiusM: t.radiusM, k: t.linkKey });
        setMarketPins([
          ...tasks.values(),
          ...r.secrets.filter((x) => x.state === "open").map((x) => ({ kind: "secret" as const, id: x.id, title: x.title, lat: x.fog.lat, lng: x.fog.lng, radiusM: x.fog.radiusM, k: x.linkKey })),
        ].slice(0, 40));
      })
      .catch(() => {});
    return () => controller.abort();
  }, [marketOn, marketLat, marketLng]);
  const marketKey = JSON.stringify(marketPins);
  useEffect(() => {
    const m = map.current;
    if (!m || !ready || props.globe || !marketPins.length) return;
    const markers = marketPins.map((pin) => {
      const node = document.createElement("button");
      const kindLabel = pin.kind === "task" ? tr("Player task") : tr("Secret");
      node.className = `quest-map-pin game-object-map-pin market-map-pin market-map-pin-${pin.kind}`;
      node.setAttribute("aria-label", `${pin.title} · ${kindLabel}`);
      node.title = `${pin.title} · ${kindLabel}`;
      paintQuestPin(node, pin.kind === "task" ? "task" : "clue", { kind: "place" });
      node.addEventListener("click", (e) => {
        e.stopPropagation();
        const hash = `${pin.kind}=${encodeURIComponent(pin.id)}${pin.k ? `&k=${encodeURIComponent(pin.k)}` : ""}`;
        // Replace, never push: a new history entry fires popstate, which
        // restored the folded sheet, so the dialog opened hidden inside it.
        history.replaceState(history.state, "", `#${hash}`);
        dispatchEvent(new HashChangeEvent("hashchange"));
        latest.current.onMarketPin?.(pin);
      });
      return new maplibregl.Marker({ element: node, anchor: "bottom" })
        .setLngLat([pin.lng, pin.lat])
        .addTo(m);
    });
    return () => markers.forEach((x) => x.remove());
  }, [ready, props.globe, marketKey]);
  function cameraOffset(): [number, number] {
    // Leave room ahead; overlay height never changes this framing.
    return props.follow && Number.isFinite(props.followBearing) ? [0, Math.min(72, (el.current?.clientHeight || 0) * 0.1)] : [0, 0];
  }
  useEffect(() => {
    if (!avatar.current) return;
    if (props.facing !== undefined && Number.isFinite(props.facing)) heading.current = props.facing;
    const m = map.current;
    if (m && !props.globe)
      pawn.current?.setMapView(m.getBearing(), m.getPitch(), heading.current);
    return moveMapMarker(avatar.current, props.position, {
      reducedMotion: props.active === false || prefersReducedMotion(),
      // Demo pad steps arrive every tick; glide one tick so they join up.
      duration: props.arena && props.facing !== undefined ? DEMO_TICK_MS + 30 : 450,
    });
  }, [props.position.lat, props.position.lng, props.active, ready]);
  useEffect(() => {
    if (props.facing === undefined || !Number.isFinite(props.facing)) return;
    heading.current = props.facing;
    const m = map.current;
    if (m && !props.globe)
      pawn.current?.setMapView(m.getBearing(), m.getPitch(), heading.current);
  }, [props.facing, ready]);
  useEffect(() => {
    if (!map.current) return;
    const leavingOverview = wasOverview.current && !props.overview;
    wasOverview.current = props.overview;
    const demoGlide = props.arena && props.facing !== undefined;
    const following = props.active !== false && props.follow && !props.globe && !props.overview;
    const cam = walkCam.current, m = map.current;
    const stepped = cam.last ? metersBetween(cam.last, props.position) : 0;
    cam.last = props.position;
    cam.follow = following;
    if (leavingOverview) cam.base = 16.9;
    let walkZoom: number | undefined;
    if (following && !leavingOverview && !prefersReducedMotion()) {
      // GPS jitter under two metres is not a step; the demo pad moves in small ticks.
      if (stepped > (props.arena ? 0.02 : 2) && stepped < 200) {
        cam.until = Date.now() + 3500;
        clearTimeout(cam.timer);
        cam.timer = setTimeout(() => {
          if (map.current === m && cam.follow && Math.abs(m.getZoom() - cam.base) > 0.02) m.easeTo({ zoom: cam.base, duration: 1400 });
        }, 3600);
      }
      if (Date.now() < cam.until) {
        const z = m.getZoom(), target = Math.min(19, cam.base + WALK_ZOOM);
        if (Math.abs(target - z) > 0.01) walkZoom = z + (target - z) * (demoGlide ? 0.08 : 0.6);
      }
    }
    if (following)
      map.current.easeTo({
        center: [props.position.lng, props.position.lat],
        ...(Number.isFinite(props.followBearing) ? { bearing: props.followBearing } : {}),
        ...(leavingOverview ? { zoom: 16.9, pitch: 43 } : walkZoom !== undefined ? { zoom: walkZoom } : {}),
        offset: cameraOffset(),
        padding: { top: 0, bottom: 0, left: 0, right: 0 },
        duration: leavingOverview || prefersReducedMotion()
          ? 0
          : demoGlide
            ? DEMO_TICK_MS + 30
            : 450,
        ...(demoGlide ? { easing: (t: number) => t } : {}),
      });
  }, [
    props.position.lat,
    props.position.lng,
    props.arena ? props.position : null,
    props.follow,
    props.followBearing,
    props.active,
    props.globe,
    props.overview,
    props.sheetExpanded,
    props.panelMode,
    viewportRevision,
    ready,
  ]);
  useEffect(() => {
    if (!avatar.current) return;
    const color = props.equipped.find((i) => i.slot === "avatar")?.color;
    const top = props.equipped.find((i) => i.slot === "above"),
      bottom = props.equipped.find((i) => i.slot === "below");
    const element = avatar.current.getElement(),
      modelHost = element.querySelector(".map-character-model");
    // Still the button that opens your profile (set where the marker is
    // made); the label adds what you look like.
    element.setAttribute("role", "button");
    element.setAttribute(
      "aria-label",
      `${tr("You · open your profile")}: ${props.skinUrl ? tr("Your linked Aavegotchi") : tr("Your Aavegotchi starter")}${top ? `; ${top.name} above` : ""}${bottom ? `; ${bottom.name} below` : ""}`,
    );
    element.innerHTML =
      characterMarkerMarkup({
        color,
        above: top?.color,
        below: bottom?.color,
        aboveEdition: top && auraEdition(top),
        belowEdition: bottom && auraEdition(bottom),
        scale: 2,
        skinUrl: props.skinUrl,
        wearables: props.wearables,
      }) + `<span class="you-label">${tr("YOU")}</span>`;
    if (modelHost) element.append(modelHost);
    skinFallback(element, color);
  }, [equipmentKey, props.skinUrl, ready]);
  useEffect(() => {
    const element = avatar.current?.getElement();
    if (element) applyGoldLook(element, { emote: props.emote, frame: props.frame });
  }, [props.emote, props.frame, equipmentKey, props.skinUrl, ready]);
  // Lures (with countdowns) and place messages near the player: own chunk.
  const goldLayer = useRef<{ update: (data: GoldMap) => void; remove: () => void } | null>(null);
  useEffect(() => {
    const m = map.current;
    if (!m || !ready || !props.goldMap) return;
    let gone = false;
    const data = props.goldMap;
    if (goldLayer.current) goldLayer.current.update(data);
    else
      import("./gold-map-layer").then(({ attachGoldLayer }) => {
        if (gone || goldLayer.current) return;
        goldLayer.current = attachGoldLayer(m, (id) => latest.current.onPlacePin?.(id));
        goldLayer.current.update(data);
      });
    return () => {
      gone = true;
    };
  }, [props.goldMap, ready]);
  useEffect(
    () => () => {
      goldLayer.current?.remove();
      goldLayer.current = null;
    },
    [],
  );
  // Free map notes: own lazy layer, so a note shows where it was left.
  const noteLayer = useRef<{ update: (notes: readonly NotePin[]) => void; remove: () => void } | null>(null);
  useEffect(() => {
    const m = map.current;
    if (!m || !ready) return;
    let gone = false;
    const notes = props.notes ?? [];
    if (noteLayer.current) noteLayer.current.update(notes);
    else if (notes.length)
      import("./gold-map-layer").then(({ attachNoteLayer }) => {
        if (gone || noteLayer.current) return;
        noteLayer.current = attachNoteLayer(m, (id) => latest.current.onNotePin?.(id));
        noteLayer.current.update(notes);
      });
    return () => {
      gone = true;
    };
  }, [props.notes, ready]);
  useEffect(
    () => () => {
      noteLayer.current?.remove();
      noteLayer.current = null;
    },
    [],
  );
  // Wearable clones on the starter: the official renderer draws the dressed
  // ghost as one 3D model; until that look exists the 2D marker shows them.
  const starterLook = props.skinUrl ? "" : (props.wearables || []).map((w) => w.id).join(",");
  useEffect(() => {
    const m = map.current,
      element = avatar.current?.getElement();
    // The 3D look stays while a sheet covers the map (a find, an NPC, a
    // zone): it renders only on map moves, so it costs nothing in between,
    // and tearing it down made every collect fall back to the 2D sprite.
    if (!m || !element || !ready || props.map3D === false) return;
    const controller = new AbortController(),
      host = document.createElement("div");
    host.className = "map-character-model";
    host.setAttribute("aria-hidden", "true");
    element.append(host);
    element.dataset.characterRenderer = props.skinUrl
      ? "original-2d"
      : "official-2d";
    let active = true,
      view: PawnScene | null = null,
      paintFrame = 0,
      retryTimer = 0,
      attempts = 0;
    const show2D = () => {
      element.classList.remove("character-model-ready");
      element.dataset.characterRenderer = props.skinUrl
        ? "original-2d"
        : "official-2d";
      view?.dispose();
      if (pawn.current === view) pawn.current = null;
      view = null;
    };
    // A lost WebGL context or a flaky download falls back to 2D, then tries
    // the 3D look again a few times instead of staying 2D until a reload.
    const fail = () => {
      if (!active) return;
      show2D();
      if (attempts >= 4 || retryTimer) return;
      retryTimer = window.setTimeout(() => {
        retryTimer = 0;
        if (active) build();
      }, 1500 * attempts);
    };
    const orient = () => {
      if (!latest.current.globe)
        view?.setMapView(m.getBearing(), m.getPitch(), heading.current);
    };
    const reveal = () => {
      if (document.visibilityState === "visible") orient();
    };
    m.on("move", orient);
    m.on("resize", orient);
    window.addEventListener("focus", reveal);
    document.addEventListener("visibilitychange", reveal);
    const build = () => void (async () => {
      attempts++;
      const original = props.skinUrl?.match(/tokenId=(\d+)/)?.[1];
      const [{ descriptor, bytes }, module] = await Promise.all([
        loadCharacterModel(original, controller.signal, { forMap: true }),
        import("./character-3d-scene"),
      ]);
      // Omit only the portrait background; unsupported character slots keep their SVG.
      if (!active || (!descriptor.complete && !descriptor.mapCompatible))
        return;
      view = module.createCharacterScene(host, bytes, {
        starter: descriptor.source === "starter",
        presentation: "map",
        onError: fail,
      });
      pawn.current = view;
      const currentView = view;
      await currentView.ready;
      if (!active || view !== currentView) return;
      element.classList.add("character-model-ready");
      element.dataset.characterRenderer = "sdk-3d";
      orient();
      paintFrame = requestAnimationFrame(() => {
        if (active) orient();
      });
    })().catch((e) => {
      // An outfit the map cannot draw in 3D stays 2D without retries.
      if (active) (/2D appearance/.test(String(e?.message)) ? show2D : fail)();
    });
    build();
    return () => {
      active = false;
      window.clearTimeout(retryTimer);
      controller.abort();
      cancelAnimationFrame(paintFrame);
      m.off("move", orient);
      m.off("resize", orient);
      window.removeEventListener("focus", reveal);
      document.removeEventListener("visibilitychange", reveal);
      show2D();
      host.remove();
    };
  }, [props.skinUrl, props.map3D, starterLook, ready]);
  useEffect(() => {
    const m = map.current;
    if (!m || !ready) return;
    m.resize();
    try {
      m.setProjection({ type: props.globe ? "globe" : "mercator" });
    } catch {}
    m.setMinZoom(props.globe ? 0 : FLAT_MIN_ZOOM);
    // Back from the globe, walking follows the normal street zoom again.
    if (!props.globe) walkCam.current.base = 16.9;
    const globeBand = Math.min(
      el.current?.clientWidth || 320,
      el.current?.clientHeight || 320,
    );
    (props.globe ? m.flyTo.bind(m) : m.easeTo.bind(m))(
      props.globe
        ? {
            center: [props.position.lng, props.position.lat],
            padding: { top: 0, bottom: 0, left: 0, right: 0 },
            zoom: Math.max(
              0,
              Math.min(0.6, Math.log2(Math.max(220, globeBand) / 238)),
            ),
            pitch: 0,
            bearing: 0,
            duration: prefersReducedMotion()
              ? 0
              : 1400,
          }
        : {
            center: [props.position.lng, props.position.lat],
            offset: cameraOffset(),
            padding: { top: 0, bottom: 0, left: 0, right: 0 },
            zoom: 16.9,
            pitch: 43,
            bearing: props.follow && Number.isFinite(props.followBearing) ? props.followBearing : -14,
            duration: prefersReducedMotion()
              ? 0
              : 1400,
          },
    );
    avatar.current?.getElement().classList.toggle("hidden", props.globe);
    labels.current.forEach((l) =>
      l.getElement().classList.toggle("hidden", props.globe),
    );
  }, [props.globe, ready]);
  useEffect(() => {
    const m = map.current;
    if (!m || !ready || !props.world) return;
    avatar.current
      ?.getElement()
      .classList.toggle("map-overview-player", props.overview);
    if (props.overview) {
      const b = new maplibregl.LngLatBounds();
      for (const z of props.world.zones)
        for (const p of z.geometry?.type === "MultiPolygon"
          ? z.geometry.coordinates.flatMap((poly) => poly[0])
          : z.geometry?.coordinates[0] || [[z.lng, z.lat]])
          b.extend(p as [number, number]);
      if (!b.isEmpty()) {
        const dx = (b.getEast() - b.getWest()) * 0.08,
          dy = (b.getNorth() - b.getSouth()) * 0.08;
        b.extend([b.getWest() - dx, b.getSouth() - dy]);
        b.extend([b.getEast() + dx, b.getNorth() + dy]);
        m.fitBounds(b, {
          padding: phoneLayout()
            ? (() => {
                const box = el.current!.getBoundingClientRect(),
                  panel = document
                    .querySelector(".main-panel")
                    ?.getBoundingClientRect();
                return window.innerWidth >= 760
                  ? {
                      top: 180,
                      bottom: 84,
                      left: 130,
                      right: panel ? box.right - panel.left + 30 : 35,
                    }
                  : {
                      top: 180,
                      bottom: panel ? box.bottom - panel.top + 35 : 100,
                      left: 30,
                      right: 30,
                    };
              })()
            : { top: 180, bottom: 100, left: 450, right: 55 },
          pitch: 35,
          bearing: 0,
          duration: prefersReducedMotion()
            ? 0
            : 650,
        });
      }
    } else if (props.focusZone && !props.follow && !props.guideRequest)
      m.easeTo({
        center: [props.focusZone.lng, props.focusZone.lat],
        offset: cameraOffset(),
        padding: { top: 0, bottom: 0, left: 0, right: 0 },
        zoom: 16.8,
        pitch: 43,
        duration: prefersReducedMotion()
          ? 0
          : 450,
      });
  }, [
    props.overview,
    props.focusZone?.id,
    props.guideRequest?.questId,
    ready,
    props.world?.id,
    props.sheetExpanded,
    props.panelMode,
    viewportRevision,
  ]);
  const allGuidePoints = props.globe ? [] : mapGuidePoints({
    position: props.position, route: props.route, target: props.nativeTarget, selectedQuestId: props.selectedQuestId,
    // Only a quest the player started is guided to; a suggestion draws no line.
    zone: props.focusZone,
    quests: props.world?.quests || [], now: objectContext.now, playerTier: props.playerTier,
  });
  // The guide's X hides the line until the guide points somewhere else.
  const guideTargetKey = JSON.stringify(allGuidePoints.slice(1));
  const guidePoints = hiddenGuide === guideTargetKey ? [] : allGuidePoints;
  const routeKey = JSON.stringify(guidePoints);
  useEffect(() => {
    const m = map.current;
    if (!m || !ready) return;
    (m.getSource("quest-route") as GeoJSONSource | undefined)?.setData({
      type: "FeatureCollection",
      features: guidePoints.slice(1).map((p, i) => ({
        type: "Feature", properties: { next: i === 0 },
        geometry: { type: "LineString", coordinates: [[guidePoints[props.route?.unordered ? 0 : i].lng, guidePoints[props.route?.unordered ? 0 : i].lat], [p.lng, p.lat]] },
      })),
    });
  }, [ready, routeKey]);
  useEffect(() => {
    const m = map.current;
    if (!m || !ready || !props.guideRequest || props.active === false || props.follow || guidePoints.length < 2) return;
    const bounds = new maplibregl.LngLatBounds();
    for (const p of guidePoints) bounds.extend([p.lng, p.lat]);
    const box = el.current!.getBoundingClientRect();
    const panel = document.querySelector(".main-panel")?.getBoundingClientRect();
    const phone = window.innerWidth <= 900;
    const landscape = phone && window.innerWidth > window.innerHeight;
    const pad = document.querySelector(".demo-pad")?.getBoundingClientRect();
    const rail = document.querySelector(".nav-rail")?.getBoundingClientRect();
    const header = document.querySelector(".topbar")?.getBoundingClientRect();
    const legend = document.querySelector(".map-guide-key")?.getBoundingClientRect();
    // The compact objective is centered at the bottom. Reserve actual occupied
    // space rather than treating its right edge as a left sidebar.
    const lower = [panel, pad, rail].filter((r): r is DOMRect => !!r && r.height > 0 && r.top > box.top + box.height * .35);
    const occupiedTop = Math.min(box.bottom, ...lower.map(r => r.top));
    const top = Math.min(box.height * (landscape ? .46 : phone ? .36 : .34), Math.max((header?.bottom || box.top + 70) - box.top + 100, (legend?.bottom || box.top + 100) - box.top + 100));
    const bottom = Math.min(landscape ? 90 : Math.max(90, box.bottom - occupiedTop + 32), box.height * .48, Math.max(40, box.height - top - 120));
    const left = 38;
    const right = landscape && panel ? Math.min(box.width * .6, box.right - panel.left + 30, box.width - left - 140) : 38;
    m.fitBounds(bounds, {
      padding: { top, bottom, left, right },
      maxZoom: 17, pitch: 35, bearing: 0,
      duration: prefersReducedMotion() ? 0 : 550,
    });
    // Reframe only for an explicit request or a changed visible layout.
    // Position updates and manual panning keep control of the camera.
  }, [ready, props.guideRequest?.revision, props.active, viewportRevision]);
  const stopsKey = JSON.stringify([props.route?.stops, guidePoints.slice(1)]);
  useEffect(() => {
    const m = map.current;
    if (!m || !ready || props.globe) return;
    if (!props.route) {
      const markers = guidePoints.slice(1).map((p, i, stops) => {
        const node = document.createElement("div");
        node.className = `map-kit-checkpoint${i === 0 ? " next" : ""}`;
        const img = document.createElement("img");
        img.src = mapKitUrl(`navigation/${i === stops.length - 1 ? "route-end" : "checkpoint"}.png`); img.alt = "";
        const number = document.createElement("b"); number.textContent = String(i + 1);
        node.append(img, number); node.setAttribute("aria-hidden", "true");
        return new maplibregl.Marker({ element: node, anchor: "bottom", offset: [-36, 0] }).setLngLat([p.lng, p.lat]).addTo(m);
      });
      return () => markers.forEach(marker => marker.remove());
    }
    const route = props.route;
    const markers = questStopMarkers(route).map(({ point: p, numbers, next }) => {
      const node = document.createElement("button");
      node.type = "button";
      node.className = `quest-route-stop${next ? " next" : ""}`;
      node.dataset.stops = numbers.join(",");
      node.dataset.questId = route.questId;
      const ordinal = numbers.join(" · ");
      const label = tr("Stop {0} of {1}", {0: ordinal, 1: route.total});
      node.setAttribute("aria-label", ordinal + (next ? " " + tr("Next stop") : "") + " · " + label);
      node.title = next ? tr("Next stop") + " · " + label : label;
      const badge = document.createElement("span");
      badge.textContent = ordinal;
      node.append(badge);
      if (next) {
        node.append(document.createTextNode(" "));
        const caption = document.createElement("small");
        caption.textContent = tr("Next stop");
        node.append(caption);
      }
      node.addEventListener("click", event => { event.stopPropagation(); latest.current.onQuest(route.questId); });
      return new maplibregl.Marker({ element: node, anchor: "center" })
        .setLngLat([p.lng, p.lat])
        .addTo(m);
    });
    return () => markers.forEach((marker) => marker.remove());
  }, [ready, stopsKey]);
  const creatorPlaceKey = JSON.stringify(props.creatorPlaces || []);
  useEffect(() => {
    const m = map.current;
    if (!m || !ready || props.globe || !props.creatorPlaces?.length) return;
    // Quests that start on (nearly) the same spot fan out side by side, so
    // every pin stays readable and tappable.
    const groups: CreatorMapPlace[][] = [];
    for (const place of props.creatorPlaces) {
      const group = groups.find((g) => metersBetween(g[0], place) < 40);
      if (group) group.push(place);
      else groups.push([place]);
    }
    const fan = new Map<string, number>();
    for (const g of groups) g.forEach((place, i) => fan.set(place.questId, (i - (g.length - 1) / 2) * 68));
    const markers = props.creatorPlaces.map((place) => {
      const node = document.createElement("button");
      const label = `${place.title} · ${CREATOR_PIN_NAME[place.template]}${place.creator ? ` · ${place.creator}` : ""}`;
      node.className = "quest-map-pin game-object-map-pin creator-map-pin";
      node.setAttribute("aria-label", label);
      node.title = label;
      // A quest made by a player: a bigger round pin with the creator's photo
      // (or the quest art), a pink rim and the title under it.
      const face = document.createElement("span");
      face.className = "creator-pin-face";
      paintQuestPin(face, place.template === "trail" ? "trail" : place.template === "chest" ? "chest" : "community", { kind: place.template === "trail" ? "route" : place.template === "chest" ? "chest" : "place" });
      if (place.photo) {
        const img = document.createElement("img");
        img.className = "creator-pin-photo";
        img.alt = "";
        img.addEventListener("error", () => img.remove());
        img.src = place.photo;
        face.append(img);
      }
      const name = document.createElement("small");
      name.textContent = place.title;
      node.append(face, name);
      node.addEventListener("click", (e) => {
        e.stopPropagation();
        latest.current.onCreatorPlace?.(place.questId);
      });
      return new maplibregl.Marker({ element: node, anchor: "bottom", offset: [fan.get(place.questId) || 0, 0] })
        .setLngLat([place.lng, place.lat])
        .addTo(m);
    });
    return () => markers.forEach((x) => x.remove());
  }, [ready, props.globe, creatorPlaceKey]);
  useEffect(() => {
    const m = map.current;
    if (!m || !ready || !props.world || !props.focusZone) return;
    const markers = props.world.quests
      .filter((q) => q.zone_id === props.focusZone?.id && !q.completed)
      .map((q) => {
        const p = q.nextPoint || q;
        const node = document.createElement("button");
        const art = questObjectPresentation(q, objectContext);
        node.className = "quest-map-pin game-object-map-pin";
        node.setAttribute("aria-label", `${q.title} · ${art.label}`);
        node.title = `${q.title} · ${art.label}`;
        paintQuestPin(node, questPinKind(q), art);
        node.addEventListener("click", (e) => {
          e.stopPropagation();
          latest.current.onQuest(q.id);
          requestAnimationFrame(() =>
            document
              .getElementById("quest-" + q.id)
              ?.scrollIntoView({ block: "start", behavior: "auto" }),
          );
        });
        return new maplibregl.Marker({ element: node, anchor: "bottom", offset: [64, 0] })
          .setLngLat([p.lng, p.lat])
          .addTo(m);
      });
    return () => markers.forEach((x) => x.remove());
  }, [props.focusZone, props.world, ready, questArtKey]);
  return (
    <>
      <div
        ref={el}
        className={`game-map maplibregl-map sky-${sky.phase}${props.globe ? " globe-view" : ""}`}
        aria-label={tr("Real OpenStreetMap world")}
      />
      {/* Day/night sits in the header next to the avatar (slot rendered by
          App), not in a row of its own over the map. */}
      {!props.globe && (() => {
        const chip = (
        <button
          type="button"
          className={`map-sky-chip sky-${sky.phase}${skyOverride ? " sky-manual" : ""}`}
          aria-label={skyText.long}
          aria-pressed={!!skyOverride}
          title={skyText.long}
          onClick={toggleSky}
        >
          {sky.phase === "day" ? (
            <Sun size={14} weight="fill" aria-hidden />
          ) : sky.phase === "night" ? (
            <MoonStars size={14} weight="fill" aria-hidden />
          ) : (
            <SunHorizon size={14} weight="fill" aria-hidden />
          )}
          <span aria-hidden>{skyText.short}</span>
          {nextWaveText && (
            <span className="map-wave-hint" title={tr("More coins appear in this area at {time}.", { time: nextWaveText })}>
              <Coins size={14} weight="fill" aria-hidden />
              {nextWaveText}
            </span>
          )}
        </button>
        );
        const slot = document.getElementById("hud-sky-slot");
        return slot ? createPortal(chip, slot) : chip;
      })()}
      {!props.globe && guidePoints.length > 1 && (
        <div className="map-guide-key" role="note" title={tr("Straight-line direction, not a walking route")}>
          <img src={mapKitUrl("navigation/arrow-forward.png")} width="24" height="24" alt="" aria-hidden />
          <span>
            <small>{tr("Guiding you to")}</small>
            <strong>{props.nativeTarget?.label || props.guideLabel || tr("Direction guide")}</strong>
          </span>
          <button
            type="button"
            className="map-guide-close"
            aria-label={tr("Stop guiding")}
            title={tr("Stop guiding")}
            onClick={() => (props.onGuideStop ? props.onGuideStop() : setHiddenGuide(guideTargetKey))}
          >
            <X size={16} weight="bold" aria-hidden />
          </button>
        </div>
      )}
      {!ready && (
        <div className="map-loading" role="status">
          {error
            ? tr("Map loading is taking longer. Your game panels are still available.")
            : tr("Preparing your corner of the world…")}
        </div>
      )}
    </>
  );
}
