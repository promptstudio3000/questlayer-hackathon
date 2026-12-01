// Dwellers, errands and Lickquidators of the Gotchiverse layer. The server decides
// every gift, errand and bonk (server/layer/gotchiverse-wild.mjs); this file keeps
// the world view fed and shows the one conversation in front of the explorer.
import { useCallback, useEffect, useRef, useState, type MutableRefObject } from "react";
import { ChatCircleDots, MapPin, MapTrifold, Scroll, Shovel, X } from "@phosphor-icons/react";
import { api } from "../api";
import { CoinIcon } from "../app-bits";
import { STARTER_SPRITE } from "../character-art";
import type { Alchemica } from "../../server/layer/gotchiverse-finds.mjs";
import type { BonkReply, Dweller, Errand, Survey, WildView } from "../../server/layer/gotchiverse-wild.mjs";
import { AlchemicaChip, type Wallet } from "./Alchemica";
import type { LayerEngine } from "./engine";
import { fieldText as ft, fieldFormat as ftf } from "./field-text";
import "./alchemica.css";
import "./estate.css";
import "./wild.css";

export type WildFull = WildView & { scope: string; seed: number; south: boolean; tier: number; alchemica: Wallet; balance: number };
type Acted = { message?: string; balance: number; alchemica: Wallet; wild: WildView };
const KINDS = ["fud", "fomo", "alpha", "kek"] as const;
const paces = (from: { x: number; z: number }, to: { x: number; z: number }) => Math.max(1, Math.round(Math.hypot(to.x - from.x, to.z - from.z)));

/** The road card follows a cairn or a letter only while it points there: when that is done it moves on, or falls back to the story. */
const roadMovesOn = (from: string, next: { x: number; z: number; name: string } | null) => window.dispatchEvent(new CustomEvent("gotchiverse:realm-next", {
  detail: { from: "realm:" + from, next: next && { id: "realm:" + next.name, name: next.name, x: next.x, z: next.z, description: "" } },
}));

/** Feeds the world view and answers a touch: a bonk on a Lickquidator, a cairn of the survey. */
export function useWild(options: {
  enabled: boolean; scope: string; engine: MutableRefObject<LayerEngine | null>; engineReady: boolean; watch: string;
  onNotice: (text: string) => void; onPurse: (wallet: Wallet, balance?: number) => void;
}) {
  const { enabled, scope, engine, engineReady, watch } = options;
  const [view, setView] = useState<WildFull | null>(null);
  const live = useRef(options); live.current = options;
  const show = useCallback((next: WildView & { tier?: number }) => {
    engine.current?.setWild({
      day: next.day, tide: next.tide, tier: next.tier ?? view?.tier ?? 1, licks: next.licks, epic: next.epic,
      done: [...next.errands.done, ...(next.errands.active ? [next.errands.active.from] : [])],
      errandsOpen: next.errands.left > 0 && !next.errands.active, surveysOpen: next.surveys.left > 0 && !next.epic,
      letterFor: next.errands.active?.type === "letter" ? next.errands.active.to?.id ?? null : null,
      guests: next.guests ?? [],
    });
  }, [engine, view?.tier]);
  const load = useCallback(async () => {
    try {
      const next = await api<WildFull>("/layer/gotchiverse/wild");
      if (next.scope !== scope) return;
      setView(next); show(next);
    } catch { /* The next round asks again. */ }
  }, [scope, show]);
  useEffect(() => {
    if (!enabled || !engineReady) { setView(null); return; }
    void load();
    const timer = setInterval(() => { if (!document.hidden) void load(); }, 7000);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, engineReady, scope, watch]);
  /** A panel changed something: take the server's answer as the new truth. */
  const adopt = useCallback((wild: WildView) => { setView((previous) => previous && ({ ...previous, ...wild })); show(wild); }, [show]);
  const busy = useRef(false), lastRefusal = useRef(0);
  const bonk = useCallback(async (id: string) => {
    if (busy.current) return;
    busy.current = true;
    try {
      const reply = await api<BonkReply & { count: number; errand: Errand | null }>("/layer/gotchiverse/bonk", { scope, id });
      engine.current?.settleBonk(id, reply.hits, reply.gone);
      live.current.onNotice(reply.message);
      // A banished Lickquidator may also give back what it swallowed, even when the satchel is full.
      if (reply.gained || reply.gone) live.current.onPurse(reply.alchemica);
      if (reply.gone) void load();
    } catch (failure) {
      // A refusal is said once in a while, not on every brush against the creature.
      if (Date.now() - lastRefusal.current > 4000) { lastRefusal.current = Date.now(); live.current.onNotice(failure instanceof Error ? failure.message : ft("The bonk went astray.")); }
    } finally { busy.current = false; }
  }, [engine, load, scope]);
  const cairn = useCallback(async (n: number) => {
    try {
      const reply = await api<Acted>("/layer/gotchiverse/action", { scope, action: "wild-epic-mark", payload: { n }, requestId: crypto.randomUUID() });
      live.current.onNotice(reply.message ?? "");
      live.current.onPurse(reply.alchemica, reply.balance);
      const marks = view?.epic?.marks ?? [], from = marks.find((mark) => mark.n === n), next = reply.wild.epic?.marks.find((mark) => !mark.done);
      if (from) roadMovesOn(from.name, next ?? null);
      adopt(reply.wild);
    } catch { /* Still too far; the next touch tries again. */ }
  }, [adopt, scope, view?.epic]);
  return { view, bonk, cairn, reload: load, adopt };
}

function Reward({ reward }: { reward: Partial<Record<Alchemica, number>> }) {
  return <span className="wild-reward">{KINDS.filter((kind) => reward[kind]).map((kind) => <AlchemicaChip key={kind} kind={kind} amount={reward[kind]!} />)}</span>;
}
/** The chip keeps to a few words; the sheet says the whole task. */
const errandLine = (errand: Errand) => errand.type === "letter" ? ftf("Letter for {0}", errand.to?.name ?? "")
  : errand.type === "relic" ? ftf("Keepsake for {0}", errand.name)
  : errand.type === "shoo" ? ftf("Lickquidators: {0} of {1}", errand.have, errand.need) : ftf("Shards: {0} of {1}", errand.have, errand.need);
const errandTask = (errand: Errand) => errand.type === "letter" ? ftf("Carry the letter to {0}", errand.to?.name ?? "")
  : errand.type === "relic" ? ft("Dig up the lost keepsake in a Crystal Hunt (Guild games)")
  : errand.type === "shoo" ? ftf("Banish Lickquidators: {0} of {1}", errand.have, errand.need) : ftf("Gather shards: {0} of {1}", errand.have, errand.need);

/** The small reminder in the HUD stack: the errand or survey in hand. */
export function ErrandChip({ view, onOpen }: { view: WildFull | null; onOpen: () => void }) {
  const errand = view?.errands.active ?? null, epic = view?.epic ?? null;
  if (!errand && !epic) return null;
  const left = epic?.marks.filter((mark) => !mark.done).length ?? 0;
  return <button className="wild-chip" onClick={onOpen} aria-label={ft("Open your errands")}>
    {errand ? <><Scroll size={16} weight="bold" /><span>{errandLine(errand)}</span></> : <><MapTrifold size={16} weight="bold" /><span>{ftf("Long Survey: {0} of 3", 3 - left)}</span></>}
  </button>;
}

/** What the explorer carries: shown in every conversation, and alone when no dweller is near. */
function InHand({ errand, epic, position, onTrack, onDrop, busy }: {
  errand: Errand | null; epic: Survey | null; position: { x: number; z: number }; busy: boolean;
  onTrack: ((spot: { x: number; z: number; name: string }) => void) | null; onDrop: () => void;
}) {
  if (!errand && !epic) return null;
  const next = epic?.marks.find((mark) => !mark.done);
  return <>
    <h3 className="estate-heading">{ft("In hand")}</h3>
    <ul className="alch-list">
      {errand && <li>
        <div><b>{errandTask(errand)}</b><small>{ftf("For {0}", errand.name)}{errand.to ? ftf(" · {0} paces away", paces(position, errand.to)) : ""}</small><Reward reward={{ [errand.reward.kind]: errand.reward.amount }} /></div>
        <span className="estate-buttons">
          {errand.to && onTrack && <button className="secondary-button" aria-label={ftf("Show the way to {0}", errand.to.name)} title={ft("Show the way")} onClick={() => onTrack({ x: errand.to!.x, z: errand.to!.z, name: errand.to!.name })}><MapPin size={18} /></button>}
          {errand.type === "relic" && <button className="secondary-button" aria-label={ft("Open the Crystal Hunt")} title={ft("Open the Crystal Hunt")} onClick={() => window.dispatchEvent(new CustomEvent("gotchiverse:sheet", { detail: "games:hunt" }))}><Shovel size={18} /></button>}
          <button className="secondary-button" disabled={busy} aria-label={ft("Set the errand down")} title={ft("Set the errand down")} onClick={onDrop}><X size={18} /></button>
        </span>
      </li>}
      {epic && <li>
        <div><b>{ft("The Long Survey")}</b><small>{ftf("For {0}", epic.name)} · {epic.marks.map((mark) => mark.name + (mark.done ? " ✓" : "")).join(" · ")}</small><Reward reward={epic.reward} /></div>
        {next && onTrack && <button className="secondary-button" aria-label={ftf("Show the way to {0}", next.name)} title={ft("Show the way")} onClick={() => onTrack({ x: next.x, z: next.z, name: next.name })}><MapPin size={18} /></button>}
      </li>}
    </ul>
  </>;
}

export function DwellerPanel(props: {
  scope: string; dweller: Dweller | null; position: { x: number; z: number };
  onPurse: (wallet: Wallet, balance: number) => void; onWild: (wild: WildView) => void;
  onTrack: ((spot: { x: number; z: number; name: string }) => void) | null;
}) {
  const { scope, dweller, position } = props;
  const [wild, setWild] = useState<WildView | null>(null), [said, setSaid] = useState(""), [note, setNote] = useState(""), [busy, setBusy] = useState(false);
  const ticket = useRef<{ intent: string; id: string } | null>(null), live = useRef(props); live.current = props;
  const act = useCallback(async (action: string, payload: Record<string, unknown>) => {
    const intent = JSON.stringify([action, payload]);
    // The same request id is reused when a failed request is tried again, so nothing is paid twice.
    ticket.current = ticket.current?.intent === intent ? ticket.current : { intent, id: crypto.randomUUID() };
    setBusy(true); setNote("");
    try {
      const result = await api<Acted>("/layer/gotchiverse/action", { scope, action, payload, requestId: ticket.current.id });
      ticket.current = null;
      setWild(result.wild); live.current.onWild(result.wild); live.current.onPurse(result.alchemica, result.balance);
      return result;
    } catch (failure) {
      setNote(failure instanceof Error ? ft(failure.message) : ft("The land did not answer. Try again."));
      return null;
    } finally { setBusy(false); }
  }, [scope]);
  // Walking up and opening the sheet is the greeting: the gift, or a letter delivered, comes with it.
  useEffect(() => {
    let current = true;
    setSaid(""); setNote("");
    if (dweller) void act("wild-talk", { id: dweller.id }).then((result) => {
      // A greeting may have delivered the letter: the road card stops pointing at its reader.
      if (result && !result.wild.errands.active) roadMovesOn(dweller.name, null);
      if (current && result) setSaid(result.message ?? "");
    });
    else void api<WildView>("/layer/gotchiverse/wild").then((next) => { if (current) setWild(next); }).catch(() => { if (current) setNote(ft("The land did not answer. Close this sheet and open it again.")); });
    return () => { current = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dweller?.id, scope]);
  const here = wild?.here && dweller && wild.here.id === dweller.id ? wild.here : null;
  const drop = () => void act("wild-errand-drop", {}).then((result) => { if (result) setNote(ft(result.message ?? "")); });
  const tell = (action: string) => void act(action, { id: dweller!.id }).then((result) => { if (result) setNote(ft(result.message ?? "")); });
  return <section className="alch-panel estate-panel wild-panel" aria-label={dweller ? dweller.name : ft("Errands")}>
    {dweller ? <div className="estate-here wild-speaker">
      <img src={STARTER_SPRITE} alt="" width="56" height="56" />
      <div>
        <small>{here?.roleName ?? ft("Dweller")} · {dweller.zoneName}</small>
        <b>{dweller.name}</b>
        <p className="wild-said" role="status">{said || (note ? "" : "…")}</p>
      </div>
    </div> : <div className="estate-here">
      <b>{ft("Errands and surveys")}</b>
      <p className="alch-meta">{ft("Dwellers with a golden spark over their heads have something to ask.")}{wild ? " " + ftf("{0} of 3 errands and {1} of 6 gifts are left today.", wild.errands.left, wild.gifts.left) : ""}</p>
    </div>}
    {note && <p className="alch-note" role="status">{note}</p>}
    {here?.errand && here.errand.state !== "active" && <div className="estate-here">
      <small>{ft("An errand")}</small>
      <p><ChatCircleDots size={16} weight="bold" /> {here.errand.ask}</p>
      <Reward reward={{ [here.errand.reward.kind]: here.errand.reward.amount }} />
      {here.errand.state === "open"
        ? <div className="alch-actions"><button className="primary-button" disabled={busy} onClick={() => tell("wild-errand")}><Scroll size={18} />{ft("Take the errand")}</button></div>
        : <p className="alch-meta estate-refusal">{here.errand.state === "done" ? ftf("Done for today. {0} will have another tomorrow.", dweller!.name) : here.errand.state === "busy" ? ft("Finish the errand you carry first.") : ft("Three errands make a day. Come back tomorrow.")}</p>}
    </div>}
    {here?.survey && here.survey.state !== "active" && <div className="estate-here">
      <small>{ft("An epic task")}</small>
      <b>{ft("The Long Survey")}</b>
      <p className="alch-meta">{ft("Three cairns wait out in the land, a fair walk from here. Touch each one and the map is made.")}</p>
      {here.survey.reward && <Reward reward={here.survey.reward} />}
      {here.survey.state === "open"
        ? <div className="alch-actions"><button className="primary-button" disabled={busy} onClick={() => tell("wild-epic-buy")}><MapTrifold size={18} />{ft("Buy the survey")}<span className="wild-fee"><CoinIcon />{here.survey.fee}</span></button></div>
        : <p className="alch-meta estate-refusal">{here.survey.state === "rested" ? ft("One survey a day keeps the maps honest. Come back tomorrow.") : here.survey.state === "busy" ? ft("Finish the survey you carry first.") : ftf("This survey crosses Tier {0} land.", dweller!.tier)}</p>}
    </div>}
    {wild && <InHand errand={wild.errands.active} epic={wild.epic} position={position} onTrack={props.onTrack} onDrop={drop} busy={busy} />}
  </section>;
}
