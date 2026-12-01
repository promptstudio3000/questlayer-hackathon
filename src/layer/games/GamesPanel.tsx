// Guild games of the Gotchiverse layer: the sheet that lists the games and
// opens a round. Rounds, results and every number come from the server
// (server/layer/gotchiverse-games.mjs); this panel only offers them.
import { useEffect, useRef, useState } from "react";
import { BellRinging, CastleTurret, Crown, Cube, Diamond, GameController, Heart, Lightning, LockKeyOpen, Lock, PersonSimpleRun, Rabbit, Shield, ShieldCheck, Shovel, Sparkle, Sword, TreasureChest, type Icon } from "@phosphor-icons/react";
import type { GameId, GameResult, GameRound } from "../../../server/layer/gotchiverse-games.mjs";
import type { Wallet } from "../Alchemica";
import { fieldText as ft, fieldFormat as ftf } from "../field-text";
import { useGames } from "./games-action";
import { HopStage } from "./HopStage";
import { WatchStage } from "./WatchStage";
import { DuelStage } from "./DuelStage";
import { HuntStage, type HuntStep } from "./HuntStage";
import { RunStage } from "./RunStage";
import { SiegeStage, type SiegeOutcome } from "./SiegeStage";
import { BattleBlock } from "./Battle";
import { tellBattle } from "../battle-words";
import { createArt, drawBanner } from "./hop-art";
import { createWatchArt, drawWatchBanner } from "./watch-art";
import { drawDuelBanner } from "./duel-banner";
import { drawHuntBanner } from "./hunt-art";
import { drawRunBanner } from "./run-art";
import { createSiegeArt, drawSiegeBanner } from "./siege-art";
import "../alchemica.css";
import "./games.css";

/** What the sheet says about each game: its tab, blurb, three rules, stat labels, and full-satchel words. */
const ABOUT: Record<GameId, { tab: string; blurb: string; icon: Icon; rules: [Icon, string][]; far: string; plays: string; full: string }> = {
  hop: {
    tab: "Hop", icon: Rabbit, far: "Farthest row", plays: "Runs", full: "You may still hop for the score",
    blurb: "Hop up the haunted field, gather shards and keep ahead of the Lickquidator tide.",
    rules: [
      [Heart, "Thorns and Lickquidators cost a heart. You have three."],
      [ShieldCheck, "Every portal gate makes the shards you carry safe."],
      [Lock, "Caught before dawn, you lose half of what is not yet safe."],
    ],
  },
  watch: {
    tab: "Watch", icon: ShieldCheck, far: "Most waves held", plays: "Nights", full: "You may still stand the watch for the score",
    blurb: "Quick 10-wave tower defense for Alchemica shards: raise towers, hurl spirit bolts and hold the night watch.",
    rules: [
      [Heart, "The Great Portal has ten hearts. Every Lickquidator that reaches it takes its bite."],
      [TreasureChest, "Towers are paid from the watch chest. Banished Lickquidators drop more."],
      [Lock, "Every wave you hold pays shards. If the Portal falls, half of the pay is lost."],
    ],
  },
  duel: {
    tab: "Duel", icon: Sword, far: "Highest rank beaten", plays: "Duels", full: "You may still duel for the score",
    blurb: "Step into the Aarena and meet one rival, gotchi against gotchi. Every strike, guard, dodge and spell is your own.",
    rules: [
      [Sword, "You fight by hand: a strike cuts a spell short, and held longer it becomes a lunge."],
      [Shield, "A guard stops a strike. A spell or a lunge beats a guard, and a dodge slips anything."],
      [Sparkle, "Two rounds win the duel. Each rival beaten pays more shards and opens the next."],
    ],
  },
  hunt: {
    tab: "Hunt", icon: Diamond, far: "Most crystals", plays: "Hunts", full: "You may still hunt for the score",
    blurb: "Read the glow of the old Guild quarry, ring your chimes and dig out the crystals that sleep there before your lantern runs dry.",
    rules: [
      [Shovel, "Every dig spends lantern oil. Dug earth glows with the number of crystals beside it."],
      [BellRinging, "Two chimes a hunt tell which of nine cells hold crystal, and cost no oil."],
      [Diamond, "Veins run straight. Dig one whole for a shard more and a dig of oil back."],
    ],
  },
  run: {
    tab: "Run", icon: PersonSimpleRun, far: "Farthest run", plays: "Runs", full: "You may still run for the score",
    blurb: "Race the rift road with a wave of Lickquidators at your heels, then face the Warden and set a caged gotchi free.",
    rules: [
      [PersonSimpleRun, "Jump the thorns and pits, slide under the tongues. Every stumble lets the wave behind you close in."],
      [Lightning, "A dash, or a jump onto its head, banishes a Lickquidator. A dash needs a breath before the next."],
      [LockKeyOpen, "Past the third gate the Warden guards a cage. Dodge its blows, then dash in while it is dazed."],
    ],
  },
  siege: {
    tab: "Siege", icon: CastleTurret, far: "Most waves held", plays: "Gates", full: "",
    blurb: "20-wave Great Battle maze defense: lay stones to wind the path, raise towers and train for the weekly raid (practice pays nothing).",
    rules: [
      [Cube, "Lickquidators walk the shortest way left open. Lay stones into a maze and the way grows long."],
      [Sparkle, "Throwers and Burners strike hard, a Prism slows and unveils the Murklicks, a Chime quickens its neighbours."],
      [Crown, "The Portal has twenty hearts. The twentieth wave brings the Lickquidator King."],
    ],
  },
};
type Settled<G extends GameId> = { result: Extract<GameResult, { game: G }>; error?: undefined } | { result?: undefined; error: string };

export function GamesPanel(props: {
  scope: string;
  /** The game whose tab is open first (a dweller's keepsake errand opens the Crystal Hunt). */
  start?: GameId;
  /** Called after a round is booked, so the wallet in the HUD follows at once. */
  onWallet: (wallet: Wallet, balance: number) => void;
}) {
  const { state, busy, note, act } = useGames(props.scope);
  const [pick, setPick] = useState<GameId>(props.start ?? "hop"), [playing, setPlaying] = useState<GameRound | null>(null);
  const banner = useRef<HTMLCanvasElement>(null);
  const games = state?.games ?? null, game = games?.list.find((entry) => entry.id === pick) ?? null, satchel = games?.satchel ?? null, about = ABOUT[pick];
  useEffect(() => {
    if (!game || !banner.current) return;
    if (pick === "watch") drawWatchBanner(banner.current, createWatchArt());
    else if (pick === "duel") drawDuelBanner(banner.current);
    else if (pick === "hunt") drawHuntBanner(banner.current);
    else if (pick === "run") drawRunBanner(banner.current);
    else if (pick === "siege") drawSiegeBanner(banner.current, createSiegeArt());
    else drawBanner(banner.current, createArt());
  }, [!!game, pick]);
  const start = async (id: GameId) => {
    const reply = await act("game-start", { game: id });
    if (reply.state?.games?.round) setPlaying(reply.state.games.round);
  };
  const finish = async <G extends GameId>(id: G, moves: string): Promise<Settled<G>> => {
    if (!playing) return { error: ft("This round is no longer open.") };
    const reply = await act("game-finish", { round: playing.id, moves });
    if (reply.error !== undefined) return { error: reply.error };
    props.onWallet(reply.state.alchemica, reply.state.balance);
    const last = reply.state.games?.last;
    return last && last.round === playing.id && last.game === id ? { result: last as Extract<GameResult, { game: G }> } : { error: ft("The Guild lost the record of this round.") };
  };
  /** One dig, chime or climb out of a hunt; the quarry answers each one itself. */
  const dig = async (text: string): Promise<HuntStep> => {
    if (!playing) return { error: ft("This hunt is no longer open.") };
    const reply = await act("game-dig", { round: playing.id, act: text });
    if (reply.error !== undefined) return { error: reply.error };
    const now = reply.state.games, message = reply.state.message ?? "";
    if (now?.round?.id === playing.id && now.round.face) return { face: now.round.face, message };
    props.onWallet(reply.state.alchemica, reply.state.balance);
    const last = now?.last;
    return last && last.round === playing.id && last.game === "hunt" ? { result: last, message } : { error: ft("The Guild lost the record of this hunt.") };
  };
  const best = (id: GameId) => games?.list.find((entry) => entry.id === id)?.best ?? 0;
  /** A practice gate: the server replays it and pays nothing. */
  const practise = async (orders: string): Promise<{ result: SiegeOutcome; error?: undefined } | { result?: undefined; error: string }> => {
    const reply = await finish("siege", orders);
    return reply.error !== undefined ? reply : { result: { cause: reply.result.cause, waves: reply.result.waves, hearts: reply.result.hearts, score: reply.result.score, record: reply.result.record } };
  };
  // The countdown chip on the world follows whatever this sheet learns of the Great Battle.
  useEffect(() => { tellBattle(state?.battle); }, [state?.battle]);
  // The gotchis set free from the Warden's cage, newest first, each named once.
  const freed = [...new Set((games?.freed ?? []).map((one) => one.name).reverse())];
  // Out where Lickquidators hunt, no game begins (the server refuses it too).
  const safe = games?.safe !== false;
  const waiting = pick === "hunt" && games?.round?.game === "hunt" && (games.round.face?.actions ?? 0) > 0 ? games.round : null;
  return <section className="alch-panel gvg-panel" aria-label={ft("Guild games")}>
    {!state ? <p className="alch-meta">{note || ft("Setting out the game boards…")}</p>
      : !games || !game || !satchel ? <p className="alch-meta">{ft("The Guild has not set out its game boards here yet.")}</p>
      : <>
        <div className="alch-tabs gvg-tabs" role="tablist" aria-label={ft("Games")}>
          {games.list.map((entry) => { const TabIcon = ABOUT[entry.id].icon; return <button key={entry.id} role="tab" aria-selected={pick === entry.id} aria-label={ft(entry.name)} onClick={() => setPick(entry.id)}><TabIcon size={18} weight="fill" />{ft(ABOUT[entry.id].tab)}</button>; })}
        </div>
        <article className="gvg-game" role="tabpanel" aria-label={ft(game.name)}>
          <canvas ref={banner} className="gvg-banner" aria-hidden="true" />
          <h2>{ft(game.name)}</h2>
          <p>{ft(about.blurb)}</p>
          {pick === "siege" && state.battle && <BattleBlock battle={state.battle} busy={busy} note={note} act={act} onWallet={props.onWallet} />}
          <ul className="gvg-rules">
            {about.rules.map(([RuleIcon, text]) => <li key={text}><RuleIcon size={18} weight="fill" /><span>{ft(text)}</span></li>)}
          </ul>
          <dl className="gvg-stats">
            <div><dt>{ft("Best score")}</dt><dd>{game.best}</dd></div>
            <div><dt>{ft(about.far)}</dt><dd>{game.far}</dd></div>
            <div><dt>{ft(about.plays)}</dt><dd>{game.plays}</dd></div>
          </dl>
          {pick !== "siege" && <>
            <div className="alch-meter" role="img" aria-label={ftf("Satchel: {0} of {1} shards today", satchel.used, satchel.cap)}><i style={{ width: (satchel.cap ? (100 * satchel.used) / satchel.cap : 100) + "%" }} /></div>
            <p className="alch-meta">{satchel.left > 0
              ? ftf(satchel.left === 1
                ? "Your satchel has room for {0} more shard today. Shards from the land and from the games fill the same satchel, and ride in your pouch until you bank them at the Great Portal."
                : "Your satchel has room for {0} more shards today. Shards from the land and from the games fill the same satchel, and ride in your pouch until you bank them at the Great Portal.", satchel.left)
              : ftf("Your satchel is full for today. {0}; the tide returns tomorrow.", ft(about.full))}</p>
          </>}
          {!safe && !waiting && <p className="alch-note gvg-unsafe" role="status">{ft("Lickquidators hunt here, so the Guild will not set out a board. Step back into Tier 1 land, Lantern Court or the hall of the Great Portal, then begin.")}</p>}
          <div className="alch-actions">{waiting
            ? <button className="primary-button" disabled={busy} onClick={() => setPlaying(waiting)}><Shovel size={18} weight="fill" />{ft("Back to the quarry")}</button>
            : <button className={pick === "siege" && (state.battle?.phase === "open" || state.battle?.round) ? "secondary-button" : "primary-button"} disabled={busy || !safe} onClick={() => void start(pick)}><GameController size={18} weight="fill" />{pick === "siege" ? ft("Practise at a gate") : ft("Play")}</button>}</div>
          {pick === "siege" && <p className="alch-meta">{ft("A practice gate has only the Guild’s purse, spends nothing from your bank and pays nothing.")}</p>}
          {pick === "run" && freed.length > 0 && <p className="alch-meta gvg-freed">{ftf("Waiting for you in the Guild yard: {0}.", freed.join(", "))}</p>}
          {games.round?.game === "hunt" && (games.round.face?.actions ?? 0) > 0 && pick !== "hunt" && <p className="alch-meta">{ft("A hunt is still open in the quarry. Another game climbs out of it first, with everything dug.")}</p>}
          {note && <p className="alch-note" role="status">{note}</p>}
        </article>
      </>}
    {playing?.game === "hop" && <HopStage round={playing} best={best("hop")} starting={busy} notice={note} onFinish={(moves) => finish("hop", moves)} onAgain={() => void start("hop")} onClose={() => setPlaying(null)} />}
    {playing?.game === "watch" && <WatchStage round={playing} best={best("watch")} starting={busy} notice={note} onFinish={(moves) => finish("watch", moves)} onAgain={() => void start("watch")} onClose={() => setPlaying(null)} />}
    {playing?.game === "hunt" && <HuntStage round={playing} best={best("hunt")} starting={busy} notice={note} onStep={dig} onAgain={() => void start("hunt")} onClose={() => setPlaying(null)} />}
    {playing?.game === "run" && <RunStage round={playing} best={best("run")} starting={busy} notice={note} onFinish={(moves) => finish("run", moves)} onAgain={() => void start("run")} onClose={() => setPlaying(null)} />}
    {playing?.game === "siege" && <SiegeStage mode="practice" round={playing} best={best("siege")} starting={busy} notice={note} onFinish={practise} onAgain={() => void start("siege")} onClose={() => setPlaying(null)} />}
    {playing?.game === "duel" && <DuelStage round={playing} best={best("duel")} top={games?.list.find((entry) => entry.id === "duel")?.far ?? 0} starting={busy} notice={note} onFinish={(moves) => finish("duel", moves)} onAgain={() => void start("duel")} onClose={() => setPlaying(null)} />}
  </section>;
}
