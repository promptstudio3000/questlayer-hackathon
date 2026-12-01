// The Great Battle on the world: a countdown chip in the HUD stack while a raid draws near or
// is upon the Great Portal, and a card once a raid has been counted. The chip opens Gate Siege
// in the games sheet; every number comes from the server (server/layer/gotchiverse-battle.mjs).
import { useCallback, useEffect, useRef, useState } from "react";
import { CastleTurret, HourglassMedium, Sword } from "@phosphor-icons/react";
import { api } from "../api";
import type { BattleView } from "../../server/layer/gotchiverse-battle.mjs";
import { BATTLE_EVENT, phaseAt, spanOf, tellBattle, useNow, whenOf } from "./battle-words";
import { fieldText as ft, fieldFormat as ftf } from "./field-text";
import "./battle.css";

const POLL_MS = 60_000;
/** A settled raid is told once to those who took part, and for a day to everyone else. */
const NEWS_MS = 24 * 3600_000;

export function BattleHud({ scope }: { scope: string }) {
  const [view, setView] = useState<BattleView | null>(null);
  const now = useNow(1000), asked = useRef(0), sending = useRef(false);
  const load = useCallback(async () => {
    asked.current = Date.now();
    try { const state = await api<{ battle?: BattleView }>("/layer/gotchiverse/state"); setView(state.battle ?? null); } catch { /* the next poll tries again */ }
  }, []);
  useEffect(() => {
    void load();
    const hear = (event: Event) => setView((event as CustomEvent<BattleView>).detail);
    window.addEventListener(BATTLE_EVENT, hear);
    return () => window.removeEventListener(BATTLE_EVENT, hear);
  }, [load, scope]);
  // Ask again every minute, and as soon as the raid opens, closes or is counted.
  useEffect(() => {
    if (!view || document.hidden) return;
    const marks = [view.warn, view.start, view.end, view.round ? view.round.endsAt : 0, view.end + 21 * 60_000].filter((t) => t > asked.current);
    if (now - asked.current >= POLL_MS || marks.some((t) => now >= t)) void load();
  }, [now, view, load]);
  const seen = async () => {
    if (!view?.last || sending.current) return;
    sending.current = true;
    const key = view.last.key;
    setView({ ...view, last: { ...view.last, seen: true } });
    try { const state = await api<{ battle?: BattleView }>("/layer/gotchiverse/action", { scope, action: "battle-seen", payload: { key }, requestId: crypto.randomUUID() }); tellBattle(state.battle); }
    catch { /* told again next time */ } finally { sending.current = false; }
  };
  if (!view) return null;
  const phase = phaseAt(view, now), round = view.round && now < view.round.endsAt ? view.round : null;
  const last = view.last && !view.last.seen && (view.last.mine || now - view.last.at < NEWS_MS) ? view.last : null;
  const open = () => window.dispatchEvent(new CustomEvent("gotchiverse:sheet", { detail: "games:siege" }));
  let chip: { icon: typeof Sword; text: string; label: string } | null = null;
  if (phase === "open") {
    const left = spanOf(view.end - now);
    chip = view.mine.finished
      ? { icon: CastleTurret, text: ftf("{0} · {1} left", view.mine.held ? ft("Your gate held") : ft("Your gate broke"), left), label: ftf("{0} · {1} left", view.mine.held ? ft("Your gate held") : ft("Your gate broke"), left) }
      : round
        ? { icon: Sword, text: ftf("Hold your gate · {0} left", left), label: ftf("Hold your gate · {0} left", left) }
        : { icon: Sword, text: ftf("The raid is on · {0} left", left), label: ftf("The raid is on · {0} left", left) };
  } else if (round) {
    const left = spanOf(round.endsAt - now);
    chip = { icon: Sword, text: ftf("Finish your gate · {0}", left), label: ftf("Finish your gate · {0}", left) };
  } else if (phase === "warning") {
    const left = spanOf(view.start - now);
    chip = { icon: HourglassMedium, text: ftf("Great Battle in {0}", left), label: ftf("Great Battle in {0}", left) };
  }
  const Icon = chip?.icon ?? Sword;
  return <>
    {chip && <button className="gvb-hud" data-phase={phase} aria-label={chip.label} onClick={open}><span className="gvb-chip"><Icon size={16} weight="fill" aria-hidden="true" />{chip.text}</span></button>}
    {last && <section className="gvb-card" role="status" data-holds={last.holds} aria-labelledby="gvb-card-title">
      <h2 id="gvb-card-title">{last.holds ? ft("The Portal holds!") : ft("The Great Portal has fallen")}</h2>
      <p>{last.gates ? ftf(last.gates === 1 ? "{0} of {1} gate stood against the raid." : "{0} of {1} gates stood against the raid.", last.held, last.gates) : ft("Nobody stood at the gates, and the Lickquidators walked in unopposed.")}</p>
      {last.mine && <p>{last.mine.qgold ? ftf("The defence pays you {0} QGOLD.", last.mine.qgold) : ft("Your part is written in the Guild’s book, but the pot ran dry before your share.")}</p>}
      <p className="alch-meta">{last.paid ? ftf("The defenders shared {0} QGOLD. ", last.paid) : ""}{last.rolled ? ftf("{0} QGOLD wait in the fund for the next raid.", last.rolled) : ""}</p>
      {view.dark > now && <p className="alch-meta">{ftf("The wild beacons lie dark until {0}.", whenOf(view.dark))}</p>}
      <button className="primary-button" onClick={() => void seen()}>{ft("Onward")}</button>
    </section>}
  </>;
}
