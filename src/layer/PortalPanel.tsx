// Portals of the Gotchiverse layer. A portal is a lift that always works: no
// price and no lighting. It crosses between the Night and the Day, and leads to
// the court, to Guild Row and home. Ways come from the server
// (server/layer/gotchiverse-portals.mjs); this panel only offers them.
import { Elevator, Lock, MapPin } from "@phosphor-icons/react";
import type { Half } from "../../server/layer/realm-estate.mjs";
import { paces, useRealm } from "./realm-action";
import { fieldText as ft, fieldFormat as ftf } from "./field-text";
import "./alchemica.css";
import "./estate.css";

export function PortalPanel(props: {
  scope: string; position: { x: number; z: number };
  /** Called after the server has moved the explorer: the host plays the lift and sets the camera down. */
  onTravel: (spot: { x: number; y: number; z: number }, half: Half) => void;
  onTrack: ((spot: { x: number; z: number; name: string }) => void) | null;
}) {
  const { scope, position } = props;
  const { state, busy, note, act } = useRealm(scope, Math.floor(position.x / 4) + ":" + Math.floor(position.z / 4));
  const portals = state?.portals ?? null, here = portals?.here ?? null;
  const visibleWays = (portals?.ways ?? []).filter((way) => way.to !== "town" || way.open);
  return <section className="alch-panel estate-panel" aria-label={ft("Portal")}>
    {!portals ? <p className="alch-meta">{note || ft("Listening for the hum of a portal…")}</p> : here ? <>
      <div className="estate-here">
        <small>{ft(here.note)}</small>
        <b>{ft(here.name)}</b>
        <p className="alch-meta">{ft("The lift is always ready and asks nothing of you. Choose where it should set you down.")}</p>
        <p className="alch-meta">{ft("Step onto any Wayside Portal in the northern regions to add it to your fast-travel list.")}</p>
      </div>
      <ul className="alch-list">{visibleWays.map((way) => <li key={way.to} data-closed={!way.open || undefined}>
        <div><b>{ft(way.label)}</b><small>{ft(way.note)}</small></div>
        {way.open
          ? <button className="secondary-button" disabled={busy} onClick={() => void act("portal-travel", { from: here.id, to: way.to }).then((result) => { if (result) props.onTravel({ x: way.x, y: way.y, z: way.z }, way.half); })}><Elevator size={18} />{ft("Ride")}</button>
          : <span className="estate-closed"><Lock size={14} weight="bold" />{ft("Closed")}</span>}
      </li>)}</ul>
    </> : <>
      <div className="estate-here">
        <b>{ft("No portal within reach")}</b>
        <p className="alch-meta">{ft("Step onto a portal to ride it. Small portals stand all across the land, one waits in the court, and every parcel you keep gains its own.")}</p>
      </div>
      <ul className="alch-list">{portals.near.slice(0, 4).map((portal) => <li key={portal.id}>
        <div><b>{ft(portal.name)}</b><small>{ftf("{0} paces away", paces(position, portal))}</small></div>
        {props.onTrack && <button className="secondary-button" onClick={() => props.onTrack?.({ x: portal.x, z: portal.z, name: portal.name })}><MapPin size={18} />{ft("Show the way")}</button>}
      </li>)}</ul>
    </>}
    {note && portals && <p className="alch-note" role="status">{ft(note)}</p>}
  </section>;
}
