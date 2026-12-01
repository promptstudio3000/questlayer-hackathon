// The pouch and the Portal Bank in the satchel: what the explorer carries, what is safe, the
// Portal's tenth and its war chest, and the way to the bank. Every number comes from the
// server (server/layer/gotchiverse-pouch.mjs); a deposit is the action "pouch-bank". The war
// chest raises the works of the Great Battle (server/layer/gotchiverse-battle.mjs); a gift to
// it is the action "battle-give".
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Bank as BankIcon, CastleTurret, Gift, MapPin, ShieldCheck } from "@phosphor-icons/react";
import { api } from "../api";
import { ALCHEMICA, type Alchemica } from "../../server/layer/gotchiverse-finds.mjs";
import { altarDesk } from "../../server/layer/great-altar.mjs";
import type { PouchView } from "../../server/layer/gotchiverse-pouch.mjs";
import type { BattleView, WorkId } from "../../server/layer/gotchiverse-battle.mjs";
import { AlchemicaChip, type Wallet } from "./Alchemica";
import { bonusWords, phaseAt, spanOf, tellBattle, useNow, whenOf } from "./battle-words";
import { fieldText as ft, fieldFormat as ftf } from "./field-text";
import "./battle.css";
import "./pouch.css";

const NAMES: Record<Alchemica, string> = { fud: "FUD", fomo: "FOMO", alpha: "ALPHA", kek: "KEK" };
const total = (amounts: Record<Alchemica, number>) => ALCHEMICA.reduce((n, k) => n + amounts[k], 0);
const listed = (amounts: Record<Alchemica, number>) => ALCHEMICA.filter((k) => amounts[k]).map((k) => amounts[k] + " " + NAMES[k]).join(", ");
/** What the explorer carries, from the wallet and the banked part (the HUD keeps both). */
export const carried = (wallet: Wallet, banked?: Wallet | null) => Object.fromEntries(ALCHEMICA.map((k) => [k, Math.max(0, wallet[k] - (banked?.[k] ?? 0))])) as Wallet;

function Row({ label, amounts, icon }: { label: string; amounts: Record<Alchemica, number>; icon?: ReactNode }) {
  return <div className="bank-row" role="group" aria-label={label + ": " + (listed(amounts) || ft("nothing"))}>
    <span className="bank-label">{icon}{label}</span>
    <span className="bank-chips">{ALCHEMICA.map((kind) => <AlchemicaChip key={kind} kind={kind} amount={amounts[kind]} />)}</span>
  </div>;
}

type Banked = { message: string; balance: number; alchemica: Wallet; pouch: PouchView; battle?: BattleView };
/** A gift to the war chest: this much of one Alchemica from the bank. */
const GIFT = 10;
/** The works as the satchel names them; what one level costs and how high it goes come from the server. */
const WORK_WORDS: Record<WorkId, { name: string; gives: (bonus: BattleView["works"]["bonus"]) => string }> = {
  wall: { name: "The Wall", gives: (b) => ftf(b.hearts === 1 ? "{0} more heart for the Portal" : "{0} more hearts for the Portal", b.hearts) },
  towers: { name: "The Watchtowers", gives: (b) => ftf("{0} more in the purse", listed(b.purse)) },
  shield: { name: "The Shield", gives: (b) => ftf(b.shield === 1 ? "a shield against {0} bite" : "a shield against {0} bites", b.shield) },
};

/** The war chest of the Great Portal: the works it raises for every defender, the fund of the defence and the gifts. */
function WarChest({ battle, banked, busy, onGive }: { battle: BattleView; banked: Record<Alchemica, number>; busy: boolean; onGive: (kind: Alchemica) => void }) {
  const now = useNow(30_000), phase = phaseAt(battle, now);
  const when = phase === "open"
    ? ftf("The raid is upon the Portal, {0} left.", spanOf(battle.end - now))
    : ftf("The next raid falls on {0}, in {1}.", whenOf(battle.start), spanOf(battle.start - now));
  const gave = total(battle.mine.gifts), bonus = bonusWords(battle);
  return <section className="gvb-block" data-phase={phase} aria-labelledby="gvb-chest-title">
    <h3 id="gvb-chest-title"><CastleTurret size={18} weight="fill" aria-hidden="true" />{ft("The war chest")}</h3>
    <p className="alch-meta">{when} {ftf("The fund of the defence holds {0} QGOLD for its defenders.", battle.fund)}</p>
    <Row label={ft("In the war chest")} amounts={battle.chest} />
    <ul className="gvb-works">
      {(Object.keys(WORK_WORDS) as WorkId[]).map((work) => { const w = WORK_WORDS[work], level = battle.works.levels[work], rule = battle.works.rules[work]; return <li key={work}>
        <span>{ft(w.name)}</span><b>{ftf("{0} of {1}", level, rule.max)}</b>
        <small>{level ? ftf("Gives every defender {0}. ", w.gives(battle.works.bonus)) : ""}{level < rule.max ? ftf("Each level takes {0} from the chest.", listed(rule.cost)) : ft("Raised as high as it goes.")}</small>
      </li>; })}
    </ul>
    {(battle.works.fixed || !bonus.length) && <p className="alch-meta">{battle.works.fixed ? ft("The works stand as they are until this raid is over.") : ft("The chest is too light to raise any work yet.")}</p>}
    {battle.atHall
      ? <>
          <p className="alch-meta">{gave ? ftf("Give from your bank to raise the works. Gifts count towards your share of the fund like a defence does; this week you gave {0}.", listed(battle.mine.gifts)) : ft("Give from your bank to raise the works. Gifts count towards your share of the fund like a defence does.")}</p>
          <div className="gvb-gifts">{ALCHEMICA.map((kind) => <button key={kind} className="secondary-button" disabled={busy || banked[kind] < GIFT} aria-label={ftf("Give {0} {1} from your bank to the war chest", GIFT, NAMES[kind])} onClick={() => onGive(kind)}>
            <Gift size={16} aria-hidden="true" />{GIFT} {NAMES[kind]}</button>)}</div>
        </>
      : <p className="alch-meta">{ft("Gifts for the war chest are taken in the hall of the Great Portal.")}</p>}
  </section>;
}

/** The Bank tab of the satchel. `onBanked` hands the new wallet back to the HUD. */
export function BankTab({ scope, onBanked }: { scope: string; onBanked: (wallet: Wallet, balance: number) => void }) {
  const [pouch, setPouch] = useState<PouchView | null>(null), [battle, setBattle] = useState<BattleView | null>(null), [busy, setBusy] = useState(false), [note, setNote] = useState("");
  const ticket = useRef<{ intent: string; id: string } | null>(null);
  useEffect(() => {
    let current = true;
    void api<{ pouch: PouchView; battle?: BattleView }>("/layer/gotchiverse/state").then((state) => { if (current) { setPouch(state.pouch); setBattle(state.battle ?? null); } })
      .catch(() => { if (current) setNote(ft("The bank did not answer. Close the satchel and open it again.")); });
    return () => { current = false; };
  }, [scope]);
  const send = async (action: string, payload: Record<string, unknown>, failed: string) => {
    if (busy) return;
    // The same request id is reused when a failed request is tried again, so nothing is banked or given twice.
    const intent = JSON.stringify([action, payload]);
    ticket.current = ticket.current?.intent === intent ? ticket.current : { intent, id: crypto.randomUUID() };
    setBusy(true); setNote("");
    try {
      const result = await api<Banked>("/layer/gotchiverse/action", { scope, action, payload, requestId: ticket.current.id });
      ticket.current = null;
      setPouch(result.pouch); setNote(ft(result.message));
      if (result.battle) { setBattle(result.battle); tellBattle(result.battle); }
      onBanked(result.alchemica, result.balance);
    } catch (failure) {
      setNote(failure instanceof Error ? ft(failure.message) : failed);
    } finally { setBusy(false); }
  };
  const deposit = () => send("pouch-bank", {}, ft("The deposit failed. Try again."));
  const give = (kind: Alchemica) => send("battle-give", { kind, amount: GIFT }, ft("The war chest did not take the gift. Try again."));
  // The world marks the way and closes the satchel, so the route card takes over from here.
  const track = () => window.dispatchEvent(new CustomEvent("gotchiverse:track", { detail: { ...altarDesk, name: ft("Portal Bank"), description: ft("The hall of the Great Portal, beyond the Lantern Arch.") } }));
  if (!pouch) return <div className="alch-body bank"><p className="alch-meta">{note || ft("Opening your pouch…")}</p></div>;
  const toll = total(pouch.toll), carriedNow = total(pouch.carried), chest = total(pouch.chest);
  return <div className="alch-body bank">
    <Row label={ft("In your pouch")} amounts={pouch.carried} />
    <Row label={ft("Safe in the bank")} amounts={pouch.banked} icon={<ShieldCheck size={14} weight="bold" aria-hidden="true" />} />
    {pouch.atBank
      ? <>
          <p className="alch-meta">{carriedNow ? toll ? ftf("The Portal keeps a tenth of every deposit for its war chest: {0}.", listed(pouch.toll)) : ft("So light a pouch pays no tenth.") : ft("Your pouch is empty.")}</p>
          <div className="alch-actions"><button className="primary-button" disabled={busy || !carriedNow} onClick={() => void deposit()}><BankIcon size={18} />{ft("Bank it all")}</button></div>
        </>
      : <div className="alch-actions"><button className="secondary-button" onClick={track}><MapPin size={18} />{ft("Show the way to the Portal Bank")}</button></div>}
    {note && <p className="alch-note" role="status">{note}</p>}
    <p>{ft("Out in Tier 2 and 3 land on the Night half the Lickquidators hunt. Fall to them and half of your pouch goes down a gullet. Only the Portal Bank, in the hall of the Great Portal, keeps your Alchemica safe for good.")}</p>
    {battle ? <WarChest battle={battle} banked={pouch.banked} busy={busy} onGive={(kind) => void give(kind)} />
      : <p className="alch-meta">{ftf("The Portal’s war chest: {0}. It will raise the towers when the Great Battle comes.", chest ? listed(pouch.chest) : ft("still empty"))}</p>}
  </div>;
}
