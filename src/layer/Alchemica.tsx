// Alchemica in the HUD and the unified 3-tab satchel:
// 1. Satchel & Bank (pouch vs bank, war chest, explorer tier)
// 2. Gear & Auras (field kit upgrades + earned Auras & sparring gear)
// 3. Altar (Alchemica offering & daily QGOLD devotion share)
import { useCallback, useEffect, useRef, useState, type MutableRefObject } from "react";
import { ArrowUp, Bank, Fire, Lock, MapPin, Wrench } from "@phosphor-icons/react";
import { api } from "../api";
import { CoinIcon } from "../app-bits";
import { ALCHEMICA, zoneAt, type Alchemica, type Zone } from "../../server/layer/gotchiverse-finds.mjs";
import type { FindsState, FindTouch, FindRefusal } from "./finds-layer";
import type { LayerEngine } from "./engine";
import { zoneLore } from "./zone-lore";
import { BankTab, carried } from "./Bank";
import { fieldText as ft, fieldFormat as ftf } from "./field-text";
import { TrialEquipment, type RegionalState } from "./RegionalTrials";
import "./alchemica.css";

export type Wallet = Record<Alchemica, number>;
export type FindsView = FindsState & { scope: string; seed: number; south: boolean; nextTideAt: number; simulated: boolean; alchemica: Wallet; balance: number; /** The part of the wallet safe in the Portal Bank. */ banked?: Wallet };
type Cost = Partial<Record<Alchemica | "qgold", number>>;
export type EconomyView = {
  tier: number; simulated: boolean; source: string; cap: number; found: number; treasury: number;
  offering: { pot: number; mine: number; share: number; atAltar: boolean; last: { day: string; pot: number; paid: number } | null };
  rain: { total: number; left: number };
  kit: { id: string; name: string; effect: string; level: number; max: number; next: Cost | null }[];
};
type BridgeView = {
  day: string;
  outdoorActions: number;
  ready: boolean;
  claimed: boolean;
  reward: Record<Alchemica, number>;
};
type SatchelState = {
  economy: EconomyView;
  quests?: { auras?: string[]; equipped?: string };
  trials?: RegionalState;
  bridge?: BridgeView;
  bag?: Record<string, number>;
};
type ActionResult = { message: string; balance: number; alchemica: Wallet; economy: EconomyView; quests?: { auras?: string[]; equipped?: string }; trials?: RegionalState; bridge?: BridgeView };
const NAMES: Record<Alchemica, string> = { fud: "FUD", fomo: "FOMO", alpha: "ALPHA", kek: "KEK" };

const REFUSALS: Record<FindRefusal, (tier: number) => string> = {
  tier: (tier) => ftf("This land answers to Tier {0} explorers. Its shards stay sealed until your stake grows.", tier),
  full: () => ft("Your satchel hums with today’s Alchemica. The tide returns tomorrow."),
};

/** Keeps the finds of the open world in step with the server and books every pick-up. */
export function useAlchemica(options: { enabled: boolean; scope: string; engine: MutableRefObject<LayerEngine | null>; engineReady: boolean; onNotice: (text: string) => void; onBalance: (balance: number) => void }) {
  const { enabled, scope, engine, engineReady } = options;
  const [view, setView] = useState<FindsView | null>(null);
  const live = useRef(options);
  live.current = options;
  const load = useCallback(async () => {
    if (!enabled) return;
    try {
      const next = await api<FindsView>("/layer/gotchiverse/finds");
      if (next.scope === scope) setView(next);
    } catch { /* the next tick tries again */ }
  }, [enabled, scope]);
  useEffect(() => {
    if (!enabled) return;
    setView(null);
    void load();
    const timer = window.setInterval(() => void load(), 25_000);
    const sync = () => void load();
    window.addEventListener("gotchiverse:kit", sync);
    return () => { window.clearInterval(timer); window.removeEventListener("gotchiverse:kit", sync); };
  }, [enabled, load]);
  useEffect(() => { if (view && engineReady) engine.current?.setFinds(view); }, [view, engineReady, engine]);
  const touch = useCallback(async (find: FindTouch) => {
    try {
      const result = await api<{ id: string; gained: Record<string, number> | null; message: string; alchemica: Wallet; balance: number; count: number }>("/layer/gotchiverse/collect", { scope, id: find.id });
      engine.current?.settleFind(find.id, result.gained ?? {});
      setView((previous) => previous && ({
        ...previous, alchemica: result.alchemica, balance: result.balance, count: result.count,
        taken: find.coin ? previous.taken : [...previous.taken, find.id],
        coins: find.coin ? previous.coins.map((coin) => coin.id === find.id ? { ...coin, claimed: true } : coin) : previous.coins,
      }));
      if (find.coin) { live.current.onBalance(result.balance); live.current.onNotice(result.message); }
    } catch (failure) {
      engine.current?.settleFind(find.id, null);
      live.current.onNotice(failure instanceof Error ? failure.message : ft("The find slipped away."));
      void load();
    }
  }, [scope, engine, load]);
  const refused = useCallback((reason: FindRefusal, tier: number) => live.current.onNotice(REFUSALS[reason](tier)), []);
  return { view, setView, touch, refused, reload: load };
}

export function AlchemicaChip({ kind, amount, pulse }: { kind: Alchemica; amount: number; pulse?: boolean }) {
  return <span className="alch-chip" data-kind={kind} data-pulse={pulse || undefined}><i aria-hidden="true" /><b>{amount}</b><small>{NAMES[kind]}</small></span>;
}

/** Coin compass (field kit): distance and direction of the nearest QGOLD coin still lying out there. */
export function coinBearing(view: FindsView | null, at: { x: number; z: number; heading: number }) {
  if (!view?.compass) return null;
  let best: { distance: number; direction: number } | null = null;
  for (const coin of view.coins) {
    if (coin.claimed) continue;
    const distance = Math.hypot(coin.x - at.x, coin.z - at.z);
    if (!best || distance < best.distance) best = { distance, direction: ((at.heading - Math.atan2(at.x - coin.x, at.z - coin.z)) * 180) / Math.PI };
  }
  return best;
}

/** Four pouch chips under the location line (what is carried, not yet banked); a tap opens the satchel. */
export function AlchemicaHud({ wallet: owned, banked, coin, onOpen }: { wallet: Wallet; banked?: Wallet | null; coin?: { distance: number; direction: number } | null; onOpen: () => void }) {
  const wallet = carried(owned, banked);
  const before = useRef(wallet), [pulse, setPulse] = useState<Alchemica | null>(null);
  useEffect(() => {
    const grew = ALCHEMICA.find((kind) => wallet[kind] > before.current[kind]);
    before.current = wallet;
    if (!grew) return;
    setPulse(grew);
    const timer = window.setTimeout(() => setPulse(null), 520);
    return () => window.clearTimeout(timer);
  }, [ALCHEMICA.map((kind) => wallet[kind]).join()]);
  return <button className="alch-hud" onClick={onOpen} aria-label={ftf("Alchemica in your pouch: {0}", ALCHEMICA.map((kind) => wallet[kind] + " " + NAMES[kind]).join(", "))}>
    {ALCHEMICA.map((kind) => <AlchemicaChip key={kind} kind={kind} amount={wallet[kind]} pulse={pulse === kind} />)}
    {coin && <span className="alch-compass" title={ft("Nearest QGOLD coin")}><ArrowUp size={14} weight="bold" style={{ rotate: coin.direction + "deg" }} /><CoinIcon /><b>{Math.round(coin.distance)}</b></span>}
  </button>;
}

/** Zone under the explorer, with a short welcome whenever a border is crossed. */
export function useZone(seed: number, x: number, z: number, enabled: boolean, realm = false) {
  const cell = Math.floor(x / 8) + ":" + Math.floor(z / 8);
  const [zone, setZone] = useState<Zone | null>(null), [welcome, setWelcome] = useState<Zone | null>(null);
  useEffect(() => {
    if (!enabled) return;
    const next = zoneAt(seed, x, z, realm);
    setZone((previous) => {
      if (previous?.id !== next.id) setWelcome(next);
      return previous?.id === next.id ? previous : next;
    });
  }, [cell, seed, enabled]);
  useEffect(() => {
    if (!welcome) return;
    const timer = window.setTimeout(() => setWelcome(null), 6500);
    return () => window.clearTimeout(timer);
  }, [welcome]);
  return { zone, welcome };
}
export function ZoneBanner({ zone, tier }: { zone: Zone; tier: number }) {
  const open = tier >= zone.tier;
  return <div className="zone-welcome" data-tier={zone.tier} role="status">
    <small>{open ? ftf("Tier {0}", zone.tier) : <><Lock size={12} weight="bold" /> {ftf("Tier {0} · shards sealed", zone.tier)}</>}</small>
    <b>{zone.name}</b>
    <p>{zoneLore(zone.id, zone.style)}</p>
  </div>;
}

const costLine = (cost: Cost) => Object.entries(cost).map(([kind, amount]) => amount + " " + (kind === "qgold" ? "QGOLD" : NAMES[kind as Alchemica])).join(" · ");
const affordable = (cost: Cost, wallet: Wallet, balance: number) => Object.entries(cost).every(([kind, amount]) => (kind === "qgold" ? balance : wallet[kind as Alchemica]) >= (amount ?? 0));
const timeLeft = (until: number) => { const minutes = Math.max(1, Math.ceil((until - Date.now()) / 60000)); return minutes >= 60 ? Math.floor(minutes / 60) + " h " + (minutes % 60) + " min" : minutes + " min"; };

/** Unified 3-tab satchel panel: Satchel & Bank (+ Tier), Gear & Auras, and Altar. */
export function AlchemicaPanel(props: {
  scope: string; view: FindsView; onWallet: (wallet: Wallet, balance: number) => void;
  onTrackAltar: (() => void) | null; onStake: () => void; onReload: () => void;
}) {
  const { scope, view } = props;
  const [tab, setTab] = useState<"bank" | "kit" | "altar">("bank");
  const [state, setState] = useState<SatchelState | null>(null), [busy, setBusy] = useState(false), [note, setNote] = useState("");
  const ticket = useRef<{ intent: string; id: string } | null>(null);
  useEffect(() => {
    let current = true;
    void api<SatchelState>("/layer/gotchiverse/state").then((next) => { if (current) setState(next); }).catch(() => {});
    return () => { current = false; };
  }, [scope]);
  const act = async (action: string, payload: Record<string, unknown>) => {
    if (busy) return null;
    const intent = JSON.stringify([action, payload]);
    // The same request id is reused when a failed request is tried again, so nothing is booked twice.
    ticket.current = ticket.current?.intent === intent ? ticket.current : { intent, id: crypto.randomUUID() };
    setBusy(true); setNote("");
    try {
      const result = await api<ActionResult>("/layer/gotchiverse/action", { scope, action, payload, requestId: ticket.current.id });
      ticket.current = null;
      setState((previous) => ({
        economy: result.economy ?? previous?.economy!,
        quests: result.quests ?? previous?.quests,
        trials: result.trials ?? previous?.trials,
        bridge: result.bridge ?? previous?.bridge,
        bag: previous?.bag,
      }));
      setNote(ft(result.message));
      props.onWallet(result.alchemica, result.balance);
      return result;
    } catch (failure) {
      setNote(failure instanceof Error ? ft(failure.message) : ft("The action failed. Try again."));
      return null;
    } finally { setBusy(false); }
  };
  const economy = state?.economy ?? null;
  const auras = state?.quests?.auras ?? [], equipped = state?.quests?.equipped;
  const wallet = view.alchemica, total = ALCHEMICA.reduce((sum, kind) => sum + wallet[kind], 0);
  const half = Object.fromEntries(ALCHEMICA.map((kind) => [kind, Math.floor(wallet[kind] / 2)]));
  const metaLine = ftf("{0} / {1} shards today · new tide in {2}", view.count, view.cap, timeLeft(view.nextTideAt))
    + (economy ? ftf(" · {0} of {1} QGOLD coins still out there", economy.rain.left, economy.rain.total) : "");
  return <section className="alch-panel" aria-label={ft("Alchemica")}>
    <div className="alch-wallet">
      {ALCHEMICA.map((kind) => <AlchemicaChip key={kind} kind={kind} amount={wallet[kind]} />)}
      <span className="alch-chip alch-qgold"><CoinIcon /><b>{view.balance}</b><small>{"QGOLD"}</small></span>
    </div>
    <div className="alch-meter" role="img" aria-label={ftf("{0} of {1} shards gathered today", view.count, view.cap)}><i style={{ width: Math.min(100, (view.count / view.cap) * 100) + "%" }} /></div>
    <p className="alch-meta">{metaLine}</p>
    <div className="alch-tabs" role="tablist">
      {([["bank", "Satchel & Bank", Bank], ["kit", "Gear & Auras", Wrench], ["altar", "Altar", Fire]] as const).map(([id, label, Icon]) =>
        <button key={id} role="tab" aria-selected={tab === id} onClick={() => { setTab(id); setNote(""); }}><Icon size={18} />{ft(label)}</button>)}
    </div>
    {tab === "bank" ? <>
      <BankTab scope={scope} onBanked={(nextWallet, balance) => { props.onWallet(nextWallet, balance); props.onReload(); }} />
      {state?.bridge && <div className="alch-tier-card">
        <p><b>{ft("Street Spark (GotchiGO bridge)")}</b></p>
        {state.bridge.claimed ? (
          <p className="alch-meta">{ft("Today’s Street Spark is safely in your Portal Bank. Walk outdoors in GotchiGO tomorrow for a fresh spark.")}</p>
        ) : state.bridge.ready ? (
          <>
            <p className="alch-meta">{ftf("Your GotchiGO walk today ({0} outdoor actions) charged a daily Alchemica bonus directly for your Portal Bank.", state.bridge.outdoorActions)}</p>
            <div className="alch-actions">
              <button className="primary-button" disabled={busy} onClick={() => void act("bridge-claim-spark", {}).then((result) => { if (result) props.onReload(); })}>
                {ft("Claim Street Spark (+25 FUD · +12 FOMO · +6 ALPHA · +2 KEK)")}
              </button>
            </div>
          </>
        ) : (
          <p className="alch-meta">{ft("Collect a coin or finish an activity outdoors in GotchiGO today to charge a free daily Alchemica bonus for your Portal Bank.")}</p>
        )}
      </div>}
      {economy && <div className="alch-tier-card">
        <p><b>{ft("Explorer tier")}</b></p>
        <p className="alch-meta">{ftf("Your tier is Tier {0}. Tier 2 and Tier 3 lands on the Night half carry double and triple shards, and a larger satchel. A tier follows your stake; it never changes odds.", economy.tier)}</p>
        {economy.simulated
          ? <><p className="alch-meta">{ft("Local simulation: no real stake is taken on this computer. Pick a tier to try its lands.")}</p>
              <div className="alch-actions">{[1, 2, 3].map((tier) => <button key={tier} className={tier === economy.tier ? "primary-button" : "secondary-button"} disabled={busy} onClick={() => void act("economy-sim-tier", { tier }).then((result) => { if (result) props.onReload(); })}>{ftf("Tier {0}", tier)}</button>)}</div></>
          : <div className="alch-actions"><button className="primary-button" onClick={props.onStake}>{ft("Open staking")}</button></div>}
      </div>}
    </> : !economy ? <p className="alch-meta">{ft("Opening your satchel…")}</p> : tab === "altar" ? <div className="alch-body">
      <p>{ftf("Burn Alchemica at an altar and it becomes devotion. At the turn of the day the altar shares {0} QGOLD between everyone who offered. Larger gifts earn more, with gently diminishing returns, so every offering counts.", economy.offering.pot)}</p>
      <p className="alch-meta">{ftf("Your devotion today: {0}", economy.offering.mine)}{economy.offering.mine ? ftf(" · about {0}% of the pot", Math.round(economy.offering.share * 100)) : ""}{economy.offering.last?.paid ? ftf(" · last payout {0} QGOLD", economy.offering.last.paid) : ""}</p>
      {economy.offering.atAltar
        ? <div className="alch-actions">
            <button className="primary-button" disabled={busy || !total} onClick={() => void act("economy-offer", wallet).then((result) => { if (result) props.onReload(); })}>{ft("Offer everything")}</button>
            <button className="secondary-button" disabled={busy || total < 2} onClick={() => void act("economy-offer", half).then((result) => { if (result) props.onReload(); })}>{ft("Offer half")}</button>
          </div>
        : props.onTrackAltar
          ? <div className="alch-actions"><button className="secondary-button" onClick={props.onTrackAltar}><MapPin size={18} />{ft("Show the way to the Shard Foundry")}</button></div>
          : <p className="alch-meta">{ft("Altars stand north of the equator. Carry your Alchemica home to offer it.")}</p>}
    </div> : <div className="alch-body">
      <h3 className="alch-section-title">{ft("Field kit")}</h3>
      <ul className="alch-list">
        {economy.kit.map((item) => <li key={item.id}>
          <div><b>{ft(item.name)}</b><small>{item.max > 1 ? ftf("Level {0} of {1}", item.level, item.max) : item.level ? ft("Forged") : ft("Not forged")} · {ft(item.effect)}</small>{item.next && <small className="alch-cost">{costLine(item.next)}</small>}</div>
          {item.next ? <button className="secondary-button" disabled={busy || !affordable(item.next, wallet, view.balance)} onClick={() => void act("economy-craft", { item: item.id }).then((result) => { if (result) props.onReload(); })}>{ft("Forge")}</button> : <span className="alch-done">{ft("Complete")}</span>}
        </li>)}
      </ul>
      {state?.trials && <TrialEquipment state={state.trials} run={(action, payload) => void act(action, payload ?? {})} />}
      <h3 className="alch-section-title">{ft("Auras & keepsakes")}</h3>
      {auras.length > 0 ? <div className="alch-auras">
        {auras.map((item) => <button key={item} className={item === equipped ? "primary-button" : "secondary-button"} disabled={busy || item === equipped} onClick={() => void act("wear", { item })}>
          {item === equipped ? ft("Equipped") : ft("Equip")} · {item}
        </button>)}
      </div> : <p className="alch-meta">{ft("No Auras collected yet. Complete field quests or regional trials to earn your first Aura.")}</p>}
    </div>}
    {note && <p className="alch-note" role="status">{note}</p>}
  </section>;
}
