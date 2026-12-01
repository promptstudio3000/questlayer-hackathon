// Land of the Gotchiverse layer: the parcel underfoot, the explorer's own
// parcels and the Guild Row community sites nearby. A keeper hangs one link on a parcel; the
// link opens a community site or game outside the Gotchiverse, always after one clear
// question. Rules and prices come from the server (server/layer/gotchiverse-estate.mjs).
import { useEffect, useState } from "react";
import { ArrowSquareOut, GameController, MapPin, Scroll } from "@phosphor-icons/react";
import { CoinIcon } from "../app-bits";
import type { DeedPrice, HouseLink, ParcelView } from "../../server/layer/gotchiverse-estate.mjs";
import { AlchemicaChip, type Wallet } from "./Alchemica";
import { paces, useRealm } from "./realm-action";
import { fieldText as ft, fieldFormat as ftf } from "./field-text";
import "./alchemica.css";
import "./estate.css";

const KINDS = ["fud", "fomo", "alpha", "kek"] as const;
const hostOf = (url: string) => { try { return new URL(url).hostname.replace(/^www\./, ""); } catch { return url; } };
const middle = (parcel: ParcelView) => ({ x: parcel.x + parcel.width / 2, z: parcel.z + parcel.depth / 2 });
const HALF = { night: "Night half", day: "Day half" } as const;
const where = (parcel: ParcelView) => [parcel.zoneName, parcel.districtName, ft(HALF[parcel.half])].filter(Boolean).join(" · ");

function Price({ price }: { price: DeedPrice }) {
  return <div className="estate-price" aria-label={ftf("Deed price: {0} and {1} QGOLD", KINDS.map((kind) => price[kind] + " " + kind.toUpperCase()).join(", "), price.qgold)}>
    {KINDS.map((kind) => <AlchemicaChip key={kind} kind={kind} amount={price[kind]} />)}
    <span className="alch-chip alch-qgold"><CoinIcon /><b>{price.qgold}</b><small>{"QGOLD"}</small></span>
  </div>;
}

/** One question before a door leads outside: where it goes, and that it opens apart from the game. */
function Door({ link, onClose }: { link: HouseLink; onClose: () => void }) {
  return <div className="estate-door" role="group" aria-label={ftf("Enter {0}", link.title)}>
    <p>{ftf("This door leads out of the Gotchiverse to {0}. It opens in a new tab, and your explorer waits here.", hostOf(link.url))}</p>
    <div className="alch-actions">
      <a className="primary-button" href={link.url} target="_blank" rel="noopener noreferrer" onClick={onClose}><ArrowSquareOut size={18} />{ftf("Enter {0}", link.title)}</a>
      <button className="secondary-button" onClick={onClose}>{ft("Stay here")}</button>
    </div>
  </div>;
}

/** The sign of a kept parcel: one name and one address. */
function Sign({ parcel, busy, onHang, onRemove }: { parcel: ParcelView; busy: boolean; onHang: (link: HouseLink) => void; onRemove: () => void }) {
  const [title, setTitle] = useState(parcel.link?.title ?? ""), [url, setUrl] = useState(parcel.link?.url ?? "");
  useEffect(() => { setTitle(parcel.link?.title ?? ""); setUrl(parcel.link?.url ?? ""); }, [parcel.id, parcel.link?.title, parcel.link?.url]);
  const ready = title.trim().length >= 2 && /^https:\/\/\S+\.\S+/.test(url.trim());
  return <form className="estate-sign" onSubmit={(event) => { event.preventDefault(); if (ready) onHang({ title, url }); }}>
    <label>{ft("Name of your house")}<input value={title} maxLength={40} onChange={(event) => setTitle(event.target.value)} placeholder={ft("Moonlit Arcade")} /></label>
    <label>{ft("Where its door leads")}<input value={url} maxLength={200} inputMode="url" autoCapitalize="none" autoCorrect="off" spellCheck={false} onChange={(event) => setUrl(event.target.value)} placeholder={"https://"} /></label>
    <div className="alch-actions">
      <button className="primary-button" type="submit" disabled={busy || !ready}>{parcel.link ? ft("Change the sign") : ft("Hang the sign")}</button>
      {parcel.link && <button className="secondary-button" type="button" disabled={busy} onClick={onRemove}>{ft("Take it down")}</button>}
    </div>
  </form>;
}

export function EstatePanel(props: {
  scope: string; position: { x: number; z: number };
  onWallet: (wallet: Wallet, balance: number) => void;
  /** Sets a waypoint in the world; null where the host has no compass. */
  onTrack: ((spot: { x: number; z: number; name: string }) => void) | null;
}) {
  const { scope, position } = props;
  const { state, busy, note, act } = useRealm(scope, Math.floor(position.x / 8) + ":" + Math.floor(position.z / 8));
  const [door, setDoor] = useState<string | null>(null);
  const estate = state?.estate ?? null, here = estate?.here ?? null;
  const send = (action: string, payload: Record<string, unknown>) => void act(action, payload).then((result) => { if (result) props.onWallet(result.alchemica, result.balance); });
  const houses = (estate?.near ?? []).filter((parcel) => parcel.link && parcel.id !== here?.id)
    .sort((a, b) => paces(position, middle(a)) - paces(position, middle(b))).slice(0, 8);
  const statusOf = (p: ParcelView) => p.guild ? ftf("kept by the {0}", p.owner ?? "") : p.mine ? ft("yours") : p.owner ? ftf("kept by {0}", p.owner) : p.open ? ft("open land") : ft("not yet for sale");
  return <section className="alch-panel estate-panel" aria-label={ft("Land")}>
    {!estate ? <p className="alch-meta">{note || ft("Unrolling the land register…")}</p> : <>
      <div className="estate-here">
        {!here ? <>
          <b>{ft("Open country")}</b>
          <p className="alch-meta">{ft("No parcel lies under your feet. Parcels line the paved streets of every district, and the Citaadel is the first land surveyed for sale.")}</p>
        </> : <>
          <small>{where(here)}</small>
          <b>{here.label}</b>
          <p className="alch-meta">{ftf("{0} × {1} blocks · {2}", here.width, here.depth, statusOf(here))}</p>
          {here.note && <p>{here.note}</p>}
          {here.price && <Price price={here.price} />}
          {here.price && <div className="alch-actions"><button className="primary-button" disabled={busy || !!here.refusal} onClick={() => send("estate-buy", { parcel: here.id })}><Scroll size={18} />{ft("Sign the deed")}</button></div>}
          {here.refusal && !here.guild && <p className="alch-meta estate-refusal">{here.refusal}</p>}
          {here.link && (door === here.id
            ? <Door link={here.link} onClose={() => setDoor(null)} />
            : <div className="alch-actions"><button className={here.mine ? "secondary-button" : "primary-button"} onClick={() => setDoor(here.id)}><GameController size={18} />{ftf("Enter {0}", here.link.title)}</button></div>)}
          {here.mine && <>
            <p className="alch-meta">{ft("Build here with your blocks; what you raise stays and all explorers see it. A small portal in the corner brings you home from any other portal.")}</p>
            <Sign parcel={here} busy={busy} onHang={(link) => send("estate-link", { parcel: here.id, ...link })} onRemove={() => send("estate-unlink", { parcel: here.id })} />
          </>}
        </>}
      </div>
      {note && <p className="alch-note" role="status">{note}</p>}
      <h3 className="estate-heading">{ft("Your land")} <small>{ftf("{0} of {1}", estate.mine.length, estate.limit)}</small></h3>
      {estate.mine.length === 0
        ? <p className="alch-meta">{ft("You keep no land yet. Walk onto an open parcel and sign its deed with the Alchemica you have gathered.")}</p>
        : <ul className="alch-list">{estate.mine.map((parcel) => <li key={parcel.id}>
            <div><b>{parcel.label}</b><small>{where(parcel)}{parcel.link ? " · " + parcel.link.title : ""}</small></div>
            {props.onTrack && parcel.id !== here?.id && <button className="secondary-button" onClick={() => props.onTrack?.({ ...middle(parcel), name: parcel.label })}><MapPin size={18} />{ft("Show the way")}</button>}
          </li>)}</ul>}
      {houses.length > 0 && <>
        <h3 className="estate-heading">{ft("Community sites nearby")}</h3>
        <ul className="alch-list">{houses.map((parcel) => <li key={parcel.id} className={door === parcel.id ? "estate-open" : undefined}>
          <div><b>{parcel.link!.title}</b><small>{ftf("{0} · {1} paces away", parcel.owner ?? "", paces(position, middle(parcel)))}</small>{parcel.note && <small>{parcel.note}</small>}</div>
          {door === parcel.id ? <Door link={parcel.link!} onClose={() => setDoor(null)} /> : <span className="estate-buttons">
            {props.onTrack && <button className="secondary-button" aria-label={ftf("Show the way to {0}", parcel.link!.title)} onClick={() => props.onTrack?.({ ...middle(parcel), name: parcel.link!.title })}><MapPin size={18} /></button>}
            <button className="secondary-button" onClick={() => setDoor(parcel.id)}>{ft("Open")}</button>
          </span>}
        </li>)}</ul>
      </>}
    </>}
  </section>;
}
