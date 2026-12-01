// The Great Battle in the games sheet: when the weekly raid falls on the Great Portal, what
// the fund and the war chest hold, and the gate an explorer defends. The defence is played on
// the Gate Siege stage from the server's seed and setup; the server replays it, takes what the
// towers cost from the bank and counts the gates when the window closes
// (server/layer/gotchiverse-battle.mjs).
import { useState } from "react";
import { CastleTurret, MapPin, Megaphone, Sword } from "@phosphor-icons/react";
import type { BattleView } from "../../../server/layer/gotchiverse-battle.mjs";
import { altarDesk } from "../../../server/layer/great-altar.mjs";
import type { Wallet } from "../Alchemica";
import { bonusWords, phaseAt, spanOf, tellBattle, useNow, whenOf } from "../battle-words";
import { fieldText as ft, fieldFormat as ftf } from "../field-text";
import type { GamesReply } from "./games-action";
import { SiegeStage, type SiegeOutcome } from "./SiegeStage";
import "../battle.css";

type Act = (action: string, payload: Record<string, unknown>) => Promise<GamesReply>;

export function BattleBlock({ battle, busy, note, act, onWallet }: { battle: BattleView; busy: boolean; note: string; act: Act; onWallet: (wallet: Wallet, balance: number) => void }) {
  const now = useNow(15_000), phase = phaseAt(battle, now);
  const [playing, setPlaying] = useState<BattleView["round"]>(null);
  const round = battle.round && now < battle.round.endsAt ? battle.round : null, mine = battle.mine;
  const defend = async () => {
    const reply = await act("battle-start", {});
    tellBattle(reply.state?.battle);
    if (reply.state?.battle?.round) setPlaying(reply.state.battle.round);
  };
  const summon = async () => { const reply = await act("battle-summon", {}); tellBattle(reply.state?.battle); };
  const finish = async (orders: string): Promise<{ result: SiegeOutcome; error?: undefined } | { result?: undefined; error: string }> => {
    if (!playing) return { error: ft("This gate is no longer yours to hold.") };
    const reply = await act("battle-finish", { round: playing.id, orders });
    if (reply.error !== undefined) return { error: reply.error };
    onWallet(reply.state.alchemica, reply.state.balance);
    tellBattle(reply.state.battle);
    // A raid called before its hour is counted at once, so the view may already show the next week; the gate is kept apart.
    const gate = reply.state.battle?.gate;
    if (!gate || gate.id !== playing.id) return { error: ft("The heralds lost the record of this gate.") };
    return { result: { cause: gate.held ? "dawn" : "fallen", waves: gate.waves, hearts: gate.hearts, score: gate.score, message: reply.state.message } };
  };
  const track = () => window.dispatchEvent(new CustomEvent("gotchiverse:track", { detail: { ...altarDesk, name: ft("Hall of the Great Portal"), description: ft("Gates of the Great Battle are held from the hall, beyond the Lantern Arch.") } }));
  const bonus = bonusWords(battle), last = battle.last;
  const when = phase === "open"
    ? ftf(battle.early ? "Called before its hour, the raid is upon the Great Portal! {0} left to take a gate." : "The raid is upon the Great Portal! {0} left to take a gate.", spanOf(battle.end - now))
    : phase === "warning"
      ? ftf("The raid falls on the Great Portal on {0}, in {1}. Bank your Alchemica now: towers are paid from the purse of the defence first, then from your bank.", whenOf(battle.start), spanOf(battle.start - now))
      : ftf("Every week a raid of Lickquidators falls on the Great Portal. The next comes on {0}, in {1}.", whenOf(battle.start), spanOf(battle.start - now));
  return <section className="gvb-block" data-phase={phase} aria-labelledby="gvb-title">
    <h3 id="gvb-title"><CastleTurret size={18} weight="fill" aria-hidden="true" />{ft("The Great Battle")}</h3>
    <p>{when}</p>
    <p className="alch-meta">{ftf("Its fund holds {0} QGOLD. If at least half of the gates hold, all of it goes to the defenders; if the Portal falls, half of it does and the wild beacons go dark for a day.", battle.fund)}{bonus.length ? ftf(" The war chest gives every defender {0}.", bonus.join(", ")) : ""}</p>
    {mine.finished && <p className="alch-note">{mine.held ? ftf("Your gate held with {0} hearts to spare.", mine.hearts) : ftf(mine.waves === 1 ? "Your gate broke after {0} wave." : "Your gate broke after {0} waves.", mine.waves)} {ftf("Your part in this raid: {0} points.", mine.points)}</p>}
    {!mine.finished && mine.points > 0 && <p className="alch-meta">{ftf("Your gifts to the war chest count {0} points in this raid.", mine.points)}</p>}
    {round && !playing && <p className="alch-meta">{ftf("Your gate waits for you until {0}. It begins again from the first wave; a gate left unfinished counts as broken.", whenOf(round.endsAt))}</p>}
    <div className="alch-actions">
      {round
        ? <button className="primary-button" disabled={busy} onClick={() => setPlaying(round)}><Sword size={18} weight="fill" />{ft("Back to your gate")}</button>
        : phase === "open" && !mine.defended && (battle.atHall
          ? <button className="primary-button" disabled={busy} onClick={() => void defend()}><Sword size={18} weight="fill" />{ft("Defend your gate")}</button>
          : <button className="secondary-button" onClick={track}><MapPin size={18} />{ft("Show the way to the hall")}</button>)}
      {battle.canSummon && <button className="secondary-button" disabled={busy} onClick={() => void summon()} aria-label={ft("Summon the raid now. Only a local world can call it before its hour.")}><Megaphone size={18} />{ft("Summon the raid now")}</button>}
    </div>
    {phase === "open" && !mine.defended && !battle.atHall && <p className="alch-meta">{ft("Gates are held from the hall of the Great Portal, beyond the Lantern Arch.")}</p>}
    {last && <p className="alch-meta">{ftf(last.holds ? "Last raid: the Portal held, {0} of {1} gates stood" : "Last raid: the Portal fell, {0} of {1} gates stood", last.held, last.gates)}{last.mine?.qgold ? ftf(", and you earned {0} QGOLD", last.mine.qgold) : ""}.</p>}
    {playing && <SiegeStage mode="battle" round={playing} starting={busy} notice={note} onFinish={finish} onClose={() => setPlaying(null)} />}
  </section>;
}
