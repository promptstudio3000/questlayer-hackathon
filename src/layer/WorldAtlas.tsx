import {forestTrailhead} from "../../server/layer/daark-trail.mjs";
import { useId, useState } from "react";
import {
  Compass,
  FlagPennant,
  MapTrifold,
  NavigationArrow,
} from "@phosphor-icons/react";
import {
  atlasRegions,
  regionAt,
  EQUATOR_Z,
} from "../../server/layer/gotchiverse-world.mjs";
import { mirrorZ } from "../../server/layer/realm-estate.mjs";
import {researchStations} from "../../server/layer/northern-fieldwork.mjs";
import { northPercent } from "./chart-projection";
import { fieldText as ft } from "./field-text";
import { tr } from "../i18n";
import "./world-atlas.css";
export type Waypoint = {
  id: string;
  name: string;
  x: number;
  z: number;
  description?: string;
};
export function trackPlace(place: Waypoint) {
  window.dispatchEvent(new CustomEvent("gotchiverse:track", { detail: place }));
}
const trialByRegion: Record<string,string> = { "the-aarena":"arena-spar", "tree-of-fud":"fud-chimes", "daark-forest":"fud-chimes", "south-beach":"tide-spar", "broken-line":"line-relay","defi-desert":"line-relay","poly-lakes":"lake-sluice" };
function u(x: number) {
  return northPercent(x,0).x;
}
function v(z: number) {
  return northPercent(0,z).y;
}
export function WorldAtlas({ x, z, trials, dayHalf = false }: { x: number; z: number; trials: readonly Waypoint[]; dayHalf?: boolean }) {
  const selectId = useId();
  const labels = [
    "defi-desert",
    "laughing-peaks",
    "daark-forest",
    "poly-lakes",
    "the-citaadel",
    "mount-oomf",
    "south-beach",
  ];
  const onDay = dayHalf || z >= EQUATOR_Z;
  const chartZ = onDay ? mirrorZ(z) : z;
  const showSelf = z < EQUATOR_Z || dayHalf;
  const [chosen, choose] = useState(
    () => regionAt(x, chartZ)?.id ?? atlasRegions[0].id,
  );
  const site = atlasRegions.find((r) => r.id === chosen) ?? atlasRegions[0];
  const trackSite = () => {
    if (onDay) {
      trackPlace({ id: "realm:" + site.name, name: site.name, x: site.x, z: mirrorZ(site.z), description: "" });
      return;
    }
    trackPlace(["daark-forest", "tree-of-fud"].includes(site.id) ? forestTrailhead : site);
  };
  return (
    <section className="gv-atlas">
      <div
        className="gv-chart"
        aria-label={tr("Northern Gotchiverse atlas")}
        onClick={(e) => {
          const rect = e.currentTarget.getBoundingClientRect(),
            px = ((e.clientX - rect.left) / rect.width) * 100,
            pz = ((e.clientY - rect.top) / rect.height) * 100;
          const score = (r: typeof site) =>
            (u(r.x) - px) ** 2 + (v(r.z) - pz) ** 2;
          choose(
            atlasRegions.reduce((a, b) => (score(a) < score(b) ? a : b)).id,
          );
        }}
      >
        <img
          src="/art/gotchiverse/northern-atlas.webp"
          alt={tr("Northern Gotchiverse atlas")}
        />
        {atlasRegions
          .filter((place) => labels.includes(place.id))
          .map((place) => (
            <span
              className="gv-map-label"
              key={place.id}
              style={{ left: u(place.x) + "%", top: v(place.z) + "%" }}
            >
              {place.name}
            </span>
          ))}
        <span
          className="gv-map-pin"
          style={{ left: u(site.x) + "%", top: v(site.z) + "%" }}
        >
          <FlagPennant weight="fill" />
        </span>
        {showSelf && (
          <span
            className="gv-map-self"
            title={onDay ? ft("Day half") + " · " + tr("My location") : tr("My location")}
            style={{ left: u(x) + "%", top: v(chartZ) + "%" }}
          >
            <NavigationArrow weight="fill" />
          </span>
        )}
        <span className="gv-chart-name">
          <MapTrifold weight="fill" /> {onDay ? ft("Day half") + " · " : ""}{site.name}
        </span>
      </div>
      <div className="gv-chart-controls">
        <label htmlFor={selectId}>{tr("Region")}</label>
        <select
          id={selectId}
          value={chosen}
          onChange={(e) => choose(e.target.value)}
        >
          {atlasRegions.map((r) => (
            <option key={r.id} value={r.id}>
              {r.name}
            </option>
          ))}
        </select>
        {!onDay && z < EQUATOR_Z && ["great-portal","the-citaadel"].includes(site.id) && <button className="secondary-button" onClick={()=>window.dispatchEvent(new CustomEvent("gotchiverse:open",{detail:{id:"great-altar"}}))}><FlagPennant/>{ft("Great Altar")}</button>}
        {!onDay && trials.filter(p=>p.id===researchStations.find(s=>s.regionId===site.id)?.id || p.id===trialByRegion[site.id] || (site.id==="south-beach" && p.id==="windcut-survey")).map(p=><button className="secondary-button" key={p.id} onClick={()=>window.dispatchEvent(new CustomEvent("gotchiverse:open",{detail:{id:p.id}}))}><FlagPennant/>{ft(p.name)}</button>)}
        {showSelf && (
          <button className="button" onClick={trackSite}>
            <Compass size={20} /> {tr("Track region")}
          </button>
        )}
      </div>
    </section>
  );
}
