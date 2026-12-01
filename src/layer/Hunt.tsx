// The hunt in the HUD: the gotchi's hearts while Lickquidators hunt it, the card of a fall,
// and the way back to the Lickquidator that swallowed half the pouch. The server counts
// every lick from the walk it checks (server/layer/gotchiverse-pouch.mjs); this file shows
// what the presence check answered and hands the hunters to the world view.
import { useCallback, useEffect, useRef, useState, type MutableRefObject } from "react";
import { Heart, MapPin } from "@phosphor-icons/react";
import { ALCHEMICA } from "../../server/layer/gotchiverse-finds.mjs";
import type { Fall, HuntReply, HuntView } from "../../server/layer/gotchiverse-pouch.mjs";
import { AlchemicaChip, type Wallet } from "./Alchemica";
import type { LayerEngine } from "./engine";
import { fieldText as ft, fieldFormat as ftf } from "./field-text";
import "./pouch.css";

/**
 * Keeps the hunt of the presence replies. `apply` is stable, for the presence loop: a reply
 * without a hunt means nothing hunts here. `onWallet` gets the wallet after a fall.
 */
export function useHunt(options: { engine: MutableRefObject<LayerEngine | null>; onWallet: (wallet: Wallet, banked: Wallet) => void }) {
  const [view, setView] = useState<HuntView | null>(null), [fell, setFell] = useState<Fall | null>(null), [hit, setHit] = useState(0);
  const live = useRef(options); live.current = options;
  const quiet = useRef(true);
  const apply = useCallback((reply: HuntReply | null | undefined) => {
    if (!reply) {
      if (quiet.current) return;
      quiet.current = true;
      setView((previous) => previous && { ...previous, hunters: [], risk: false });
      live.current.engine.current?.setHunt(null);
      return;
    }
    quiet.current = false;
    setView(reply);
    live.current.engine.current?.setHunt(reply);
    if (reply.licks) setHit(Date.now());
    if (reply.fell) { setFell(reply.fell); live.current.onWallet(reply.alchemica, reply.banked); }
  }, []);
  return { view, fell, hit, apply, dismiss: useCallback(() => setFell(null), []) };
}

/** Hearts in the HUD stack while Lickquidators hunt, or while a heart is still missing. */
export function HuntHud({ view, hit }: { view: HuntView | null; hit: number }) {
  const [flash, setFlash] = useState(false);
  useEffect(() => {
    if (!hit) return;
    setFlash(true);
    const timer = window.setTimeout(() => setFlash(false), 600);
    return () => window.clearTimeout(timer);
  }, [hit]);
  if (!view || (!view.risk && !view.hunters.length && view.hearts >= view.max)) return null;
  const telling = view.hunters.some((h) => h.tell !== null), hunted = view.hunters.length > 0;
  return <div className="hunt-hud" data-flash={flash || undefined} data-tell={telling || undefined} role="status"
    aria-label={ftf("{0} of {1} hearts", view.hearts, view.max) + (hunted ? ft(", a Lickquidator is hunting you") : view.risk ? ft(", Lickquidators hunt here") : "")}>
    <span className="hunt-hearts" aria-hidden="true">{Array.from({ length: view.max }, (_, i) => <Heart key={i} size={18} weight={i < view.hearts ? "fill" : "regular"} />)}</span>
    <small>{telling ? ft("Its tongue glows: run, or bonk it!") : hunted ? ft("A Lickquidator is on your heels") : view.risk ? ft("Lickquidators hunt here") : ft("Catching your breath")}</small>
  </div>;
}

/** The card after a fall: what was swallowed, where the gotchi woke, and the way back to the thief. */
export function FallCard({ fell, spill, onClose }: { fell: Fall; spill: HuntView["spill"]; onClose: () => void }) {
  const close = useRef<HTMLButtonElement | null>(null);
  useEffect(() => {
    close.current?.focus();
    const key = (event: KeyboardEvent) => { if (event.key === "Escape") onClose(); };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [onClose]);
  const lost = ALCHEMICA.some((k) => fell.loot[k]);
  const track = () => {
    if (spill) window.dispatchEvent(new CustomEvent("gotchiverse:track", { detail: { id: "realm:" + spill.lick, name: ft("The Lickquidator with your Alchemica"), x: spill.x, z: spill.z, description: ft("Banish it before the tide turns to win back what it swallowed.") } }));
    onClose();
  };
  return <div className="hunt-fall" role="alertdialog" aria-modal="false" aria-labelledby="hunt-fall-title">
    <h2 id="hunt-fall-title">{ft("Licked flat!")}</h2>
    {lost
      ? <><p>{ft("Half your pouch slid down a Lickquidator’s gullet.")}</p>
          <div className="hunt-loot">{ALCHEMICA.filter((k) => fell.loot[k]).map((k) => <AlchemicaChip key={k} kind={k} amount={fell.loot[k]} />)}</div>
          <p>{ftf("Banish it before the tide turns and it coughs up every shard. Until then it prowls {0}.", spill?.name ?? ft("where it felled you"))}</p></>
      : <p>{ft("Your pouch was empty, so the Lickquidator went hungry.")}</p>}
    <p className="alch-meta">{ftf("You wake in {0}, with every heart mended. What you banked is safe.", fell.wake.name)}</p>
    <div className="alch-actions">
      {lost && spill && <button className="primary-button" onClick={track}><MapPin size={18} />{ft("Track the Lickquidator")}</button>}
      <button ref={close} className="secondary-button" onClick={onClose}>{ft("Close")}</button>
    </div>
  </div>;
}
