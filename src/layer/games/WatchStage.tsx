// Portal Watch on the screen: a full-view stage over the world. The browser
// plays the round from the server's seed with the shared engine
// (server/layer/watch-game.mjs), records every order and sends them home; the
// result shown at the end is the one the server replayed and booked.
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowFatLinesUp, FastForward, Heart, Lightning, Lock, Megaphone, Pause, Play, SignOut, Trash, X } from "@phosphor-icons/react";
import {
  TOWERS, WATCH, WATCH_KINDS, canOrder, costOf, createRun, encodeOrders, order, refundOf, spotAt, step,
  type TowerType, type WatchCost, type WatchEvent, type WatchField, type WatchOrder, type WatchPurse, type WatchRecord, type WatchRun, type WatchSpot,
} from "../../../server/layer/watch-game.mjs";
import type { GameRound, WatchGameResult } from "../../../server/layer/gotchiverse-games.mjs";
import type { Alchemica } from "../../../server/layer/gotchiverse-finds.mjs";
import { fieldText as ft, fieldFormat as ftf } from "../field-text";
import { GameStage } from "./GameStage";
import { SHARD_COLOUR } from "./hop-art";
import { TOWER_COLOUR, boardAt, createWatchArt, drawWatch, fxAlive, layoutWatch, pointOf, type WatchStageState, type WatchView } from "./watch-art";
import "./games.css";

type Phase = "ready" | "play" | "pause" | "settle" | "result" | "failed";
type Finish = (orders: string) => Promise<{ result: WatchGameResult; error?: undefined } | { result?: undefined; error: string }>;
const NAMES: Record<Alchemica, string> = { fud: "FUD", fomo: "FOMO", alpha: "ALPHA", kek: "KEK" };
const ENDING: Record<WatchGameResult["cause"], [string, string]> = {
  dawn: ["The Portal stands", "Dawn finds the Great Portal whole. The Guild pays the night’s shards in full."],
  fallen: ["The Portal fell", "The Lickquidators broke through before the night was out."],
};
const STEPS: Record<string, [number, number]> = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };
const sum = (purse: WatchPurse) => WATCH_KINDS.reduce((n, kind) => n + purse[kind], 0);
const words = (cost: WatchCost) => WATCH_KINDS.filter((kind) => cost[kind]).map((kind) => cost[kind] + " " + NAMES[kind]).join(", ");
const cellSpot = (cell: number): WatchSpot => [(cell % WATCH.cols) * 1000, Math.floor(cell / WATCH.cols) * 1000];
const hudOf = (run: WatchRun) => ({
  hearts: run.hearts, wave: run.wave, held: run.held, resting: run.resting, bolt: run.tick >= run.boltAt,
  wait: run.resting ? Math.max(0, Math.ceil(((run.nextAt - run.tick) * WATCH.tickMs) / 1000)) : 0,
  foes: run.foes.length + run.queue.length, chest: { ...run.chest }, pay: sum(run.pay),
});
/** The point of the lane nearest a board point, counted in quarter cells: where a spirit bolt lands. */
function nearestQuarter(field: WatchField, col: number, row: number) {
  let best = 0, least = Infinity;
  for (let q = 0; q <= (field.lane.length - 1) * 4; q++) {
    const spot = spotAt(field, q * 250), d = (spot[0] / 1000 + 0.5 - col) ** 2 + (spot[1] / 1000 + 0.5 - row) ** 2;
    if (d < least) { least = d; best = q; }
  }
  return best;
}

function Cost({ cost, chest, gain }: { cost: WatchCost; chest: WatchPurse; gain?: boolean }) {
  return <span className="gvw-cost">
    {WATCH_KINDS.filter((kind) => cost[kind]).map((kind) => <span key={kind} data-short={(!gain && chest[kind] < (cost[kind] ?? 0)) || undefined}>
      <i style={{ background: SHARD_COLOUR[kind] }} aria-hidden="true" />{gain ? "+" : ""}{cost[kind]} {NAMES[kind]}
    </span>)}
  </span>;
}

export function WatchStage(props: {
  round: GameRound; best: number;
  /** A new round is being asked for; `notice` carries the server's words when that failed. */
  starting: boolean; notice: string;
  onFinish: Finish; onAgain: () => void; onClose: () => void;
}) {
  return <GameStage label={ft("Portal Watch")}><WatchRound key={props.round.id} {...props} /></GameStage>;
}

function WatchRound({ round, best, starting, notice, onFinish, onAgain, onClose }: Parameters<typeof WatchStage>[0]) {
  const canvas = useRef<HTMLCanvasElement>(null), board = useRef<HTMLDivElement>(null), view = useRef<WatchView>(layoutWatch(1, 1));
  const game = useRef<{ run: WatchRun; orders: WatchRecord[]; acc: number; phase: Phase; fast: boolean; sel: number | null; stage: WatchStageState }>(null!);
  game.current ??= { run: createRun(round.seed), orders: [], acc: 0, phase: "ready", fast: false, sel: null, stage: { fx: [], shake: 0 } };
  const [phase, setPhaseState] = useState<Phase>("ready"), [hud, setHud] = useState(() => hudOf(game.current.run));
  const [sel, setSelState] = useState<number | null>(null), [fast, setFastState] = useState(false), [said, setSaid] = useState("");
  const [result, setResult] = useState<WatchGameResult | null>(null), [note, setNote] = useState("");
  const setPhase = useCallback((next: Phase) => { game.current.phase = next; setPhaseState(next); }, []);
  const cursor = useRef<number | null>(null);
  const setSel = useCallback((next: number | null) => { game.current.sel = next; if (next !== null) cursor.current = next; setSelState(next); }, []);
  const finish = useRef(onFinish), leave = useRef(onClose);
  finish.current = onFinish; leave.current = onClose;

  const settle = useCallback(async () => {
    setPhase("settle"); setNote(""); setSel(null);
    const reply = await finish.current(encodeOrders(game.current.orders));
    if (reply.error !== undefined) { setNote(reply.error); setPhase("failed"); }
    else { setResult(reply.result); setPhase("result"); }
  }, [setPhase, setSel]);

  const show = useCallback((events: WatchEvent[], now: number) => {
    const g = game.current, fx = g.stage.fx, portal = g.run.field.lane[g.run.field.lane.length - 1];
    const banner = (label: string, at: number) => {
      for (let i = fx.length - 1; i >= 0; i--) if (fx[i].kind === "banner") fx.splice(i, 1);
      fx.push({ kind: "banner", text: label, at }); setSaid(label);
    };
    for (const event of events) {
      if (event.type === "shot") fx.push({ kind: "shot", from: cellSpot(event.cell), to: event.at, tower: event.tower, blast: event.blast, at: now });
      else if (event.type === "bolt") fx.push({ kind: "bolt", to: event.at, at: now });
      else if (event.type === "kill") fx.push({ kind: "poof", where: event.at, spoil: event.spoil, at: now });
      else if (event.type === "raise" || event.type === "sharpen") fx.push({ kind: "ring", where: cellSpot(event.cell), colour: TOWER_COLOUR[event.tower], at: now });
      else if (event.type === "dismiss") fx.push({ kind: "ring", where: cellSpot(event.cell), colour: "#f4eaff", at: now });
      else if (event.type === "leak") {
        fx.push({ kind: "text", where: [portal[0] * 1000, portal[1] * 1000], text: "−" + (event.foe === "king" ? "10" : event.foe === "brute" ? "2" : "1"), colour: "#ff4f7b", at: now });
        g.stage.shake = now + 240;
        navigator.vibrate?.(40);
      } else if (event.type === "wave") {
        const label = event.wave === WATCH.waves ? "The Lickquidator King comes" : ftf("Wave {0} of {1}", event.wave, WATCH.waves);
        banner(label, now);
      } else if (event.type === "held") {
        const label = ftf("Wave {0} of {1}", event.wave, WATCH.waves) + "  +" + words(event.pay).replaceAll(", ", "  +");
        banner(label, now);
      }
    }
  }, []);
  const give = useCallback((command: WatchOrder) => {
    const g = game.current;
    if (g.phase === "ready") setPhase("play");
    if (g.phase !== "play") return false;
    const events = order(g.run, command);
    if (!events) return false;
    g.orders.push([g.run.tick, ...command] as WatchRecord);
    show(events, performance.now());
    setHud(hudOf(g.run));
    return true;
  }, [setPhase, show]);
  const bolt = useCallback((quarter: number) => {
    const g = game.current;
    if (give(["z", quarter]) || g.phase !== "play") return;
    g.stage.fx.push({ kind: "text", where: spotAt(g.run.field, quarter * 250), text: ft("Recharging"), colour: "#9fdfff", at: performance.now() });
  }, [give]);
  const pause = useCallback(() => {
    const g = game.current;
    if (g.phase === "play") setPhase("pause");
    else if (g.phase === "ready" || g.phase === "result" || g.phase === "failed") leave.current();
  }, [setPhase]);

  useEffect(() => {
    board.current?.focus({ preventScroll: true });
    const host = board.current?.closest("dialog"), hide = () => { if (document.hidden && game.current.phase === "play") setPhase("pause"); };
    host?.addEventListener("gvg:pause", pause);
    document.addEventListener("visibilitychange", hide);
    return () => { host?.removeEventListener("gvg:pause", pause); document.removeEventListener("visibilitychange", hide); };
  }, [pause, setPhase]);

  useEffect(() => {
    const g = game.current, el = canvas.current!, ctx = el.getContext("2d")!, art = createWatchArt();
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let raf = 0, last = performance.now(), shown = "";
    const fit = () => {
      const box = el.getBoundingClientRect(), ratio = Math.min(2, devicePixelRatio || 1);
      el.width = Math.max(1, Math.round(box.width * ratio)); el.height = Math.max(1, Math.round(box.height * ratio));
      view.current = layoutWatch(el.width, el.height);
    };
    const watch = new ResizeObserver(fit);
    watch.observe(el);
    fit();
    const frame = (now: number) => {
      const dt = Math.min(200, now - last), run = g.run;
      last = now;
      if (g.phase === "play") {
        g.acc += dt * (g.fast ? 2 : 1);
        while (g.acc >= WATCH.tickMs && !run.over) { g.acc -= WATCH.tickMs; show(step(run), now); }
        if (run.over) void settle();
        const next = JSON.stringify(hudOf(run));
        if (next !== shown) { shown = next; setHud(hudOf(run)); }
      }
      while (g.stage.fx.length && !fxAlive(g.stage.fx[0], now)) g.stage.fx.shift();
      drawWatch(ctx, view.current, art, run, g.stage, now, g.phase === "play" ? g.acc / WATCH.tickMs : 0, g.sel, calm);
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    const qa = window as unknown as { __watch?: unknown };
    const where = (col: number, row: number) => {
      const box = el.getBoundingClientRect(), [x, y] = pointOf(view.current, col, row), scale = box.width / el.width;
      return { x: box.left + x * scale, y: box.top + y * scale };
    };
    try { if (localStorage.getItem("gotchiverse-qa")) qa.__watch = { run: g.run, give, canOrder, where, WATCH, phase: () => g.phase, orders: g.orders }; } catch { /* storage may be closed */ }
    return () => { cancelAnimationFrame(raf); watch.disconnect(); delete qa.__watch; };
  }, [settle, show, give]);

  const run = game.current.run, field = run.field, live = phase === "ready" || phase === "play";
  const tower = sel !== null ? run.towers.get(sel) : undefined, onLane = sel !== null && field.index[sel] >= 0;
  const next = tower && tower.level < WATCH.topLevel ? TOWERS[tower.type].levels[tower.level] : null;
  const build = (type: TowerType) => { if (sel !== null && give([type === "thrower" ? "t" : "b", sel])) setSel(null); };
  const can = (command: WatchOrder) => live && canOrder(run, command);
  const actions: (() => void)[] = sel === null ? [() => void give(["n"])]
    : onLane ? [() => bolt(field.index[sel] * 4)]
    : tower ? [() => void give(["u", sel]), () => { if (give(["s", sel])) setSel(null); }]
    : [() => build("thrower"), () => build("burner")];
  const lost = result ? sum(result.lost) : 0, won = result ? WATCH_KINDS.filter((kind) => result.gained[kind] > 0) : [];

  return <div className="gvg-frame gvw-frame" data-phase={phase}
    onKeyDown={(event) => {
      if (event.metaKey || event.ctrlKey || event.altKey || !live) return;
      const onButton = event.target instanceof Element && !!event.target.closest("button"), move = STEPS[event.key];
      if (move) {
        const [dx, dy] = view.current.flip ? [move[1], move[0]] : move, at = sel ?? cursor.current ?? Math.floor(WATCH.rows / 2) * WATCH.cols + Math.floor(WATCH.cols / 2) - dx - dy * WATCH.cols;
        const col = Math.max(0, Math.min(WATCH.cols - 1, (at % WATCH.cols) + dx)), row = Math.max(0, Math.min(WATCH.rows - 1, Math.floor(at / WATCH.cols) + dy));
        event.preventDefault(); setSel(row * WATCH.cols + col);
      } else if ((event.key === "Enter" || event.key === " ") && !onButton) { event.preventDefault(); if (onLane) actions[0](); }
      else if (event.key === "1" || event.key === "2") { event.preventDefault(); actions[Number(event.key) - 1]?.(); }
      else if (event.key === "n" || event.key === "N") { event.preventDefault(); give(["n"]); }
    }}>
    <header className="gvg-hud">
      <button className="gvg-icon" onClick={pause} aria-label={phase === "play" ? ft("Pause") : ft("Leave the game")}>{phase === "play" ? <Pause size={22} weight="fill" /> : <SignOut size={22} />}</button>
      <div className="gvg-hearts gvw-hearts" role="img" aria-label={ftf("The Portal has {0} of {1} hearts", hud.hearts, WATCH.hearts)}><Heart size={20} weight="fill" /><b>{hud.hearts}</b></div>
      <div className="gvg-purse" aria-label={ft("The watch chest")}>
        {WATCH_KINDS.map((kind) => <span key={kind} title={NAMES[kind]}><i style={{ background: SHARD_COLOUR[kind] }} aria-hidden="true" /><b>{hud.chest[kind]}</b><small>{NAMES[kind]}</small></span>)}
      </div>
      <div className="gvg-safe" aria-label={ftf("{0} shards earned to take home", hud.pay)}><Lock size={16} weight="fill" /><b>{hud.pay}</b></div>
      <div className="gvg-row"><b>{hud.wave ? ftf("Wave {0} of {1}", hud.wave, WATCH.waves) : ft("The night begins")}</b>
        <small>{hud.resting ? ftf("Next wave in {0} s", hud.wait) : hud.foes ? ftf(hud.foes === 1 ? "{0} Lickquidator left" : "{0} Lickquidators left", hud.foes) : ft("The lane is clear")}</small></div>
    </header>
    <p className="sr-only" role="status">{said}</p>
    <div className="gvg-board" ref={board} tabIndex={-1}
      onPointerUp={(event) => {
        if (!live || !(event.target instanceof HTMLCanvasElement)) return;
        const box = event.target.getBoundingClientRect(), scale = event.target.width / box.width;
        const at = boardAt(view.current, (event.clientX - box.left) * scale, (event.clientY - box.top) * scale);
        if (!at) { setSel(null); return; }
        const cell = Math.floor(at[1]) * WATCH.cols + Math.floor(at[0]);
        if (field.index[cell] >= 0) { setSel(null); bolt(nearestQuarter(field, at[0], at[1])); }
        else { if (phase === "ready") setPhase("play"); setSel(sel === cell ? null : cell); }
      }}>
      <canvas ref={canvas} aria-label={ft("The lane to the Great Portal")} />
      {phase === "ready" && <div className="gvg-card gvg-ready">
        <b>{ft("Stand the watch")}</b>
        <p>{ft("Tap the ground to raise a tower. Tap the lane to hurl a spirit bolt. Ten waves stand between the Portal and the dawn.")}</p>
        <small>{ft("Towers are paid from the watch chest. Every Lickquidator you banish drops more.")}</small>
        <small className="gvw-keys">{ft("Keys: the arrows move a cursor, 1 and 2 choose, Enter hurls a bolt, N calls the wave.")}</small>
      </div>}
      {phase === "pause" && <div className="gvg-card" role="alertdialog" aria-label={ft("Paused")}>
        <b>{ft("The night holds its breath")}</b>
        <p>{ft("Leave now and this watch earns nothing.")}</p>
        <div className="gvg-actions">
          <button className="primary-button" autoFocus onClick={() => { setPhase("play"); board.current?.focus({ preventScroll: true }); }}><Play size={18} weight="fill" />{ft("Keep watch")}</button>
          <button className="secondary-button" onClick={onClose}><SignOut size={18} />{ft("Leave the watch")}</button>
        </div>
      </div>}
      {phase === "settle" && <div className="gvg-card" role="status"><b>{ft("Counting the night’s pay…")}</b></div>}
      {phase === "failed" && <div className="gvg-card" role="alert">
        <b>{ft("The Guild could not book this watch")}</b>
        <p>{note}</p>
        <div className="gvg-actions">
          <button className="primary-button" autoFocus onClick={() => void settle()}>{ft("Try again")}</button>
          <button className="secondary-button" onClick={onClose}>{ft("Leave the watch")}</button>
        </div>
      </div>}
      {phase === "result" && result && <div className="gvg-card gvg-result" role="status">
        <small>{result.record ? ft("A new best") : ftf("Best {0}", Math.max(best, result.score))}</small>
        <b>{ft(ENDING[result.cause][0])}</b>
        <p>{ft(ENDING[result.cause][1])}</p>
        <dl><div><dt>{ft("Waves held")}</dt><dd>{result.waves}</dd></div><div><dt>{ft("Hearts")}</dt><dd>{result.hearts}</dd></div><div><dt>{ft("Score")}</dt><dd>{result.score}</dd></div></dl>
        {won.length > 0 && <div className="gvg-won" aria-label={ft("Alchemica won")}>{won.map((kind) => <span key={kind}><i style={{ background: SHARD_COLOUR[kind] }} aria-hidden="true" />+{result.gained[kind]} {NAMES[kind]}</span>)}</div>}
        {won.length === 0 && result.unpaid === 0 && <p className="gvg-fine">{ft("No shards came home this time.")}</p>}
        {lost > 0 && <p className="gvg-fine">{ftf(lost === 1 ? "The Lickquidators took {0} shard, half of the night’s pay." : "The Lickquidators took {0} shards, half of the night’s pay.", lost)}</p>}
        {result.unpaid > 0 && <p className="gvg-fine">{ftf(result.unpaid === 1 ? "Your satchel is full for today, so {0} shard stayed at the Portal." : "Your satchel is full for today, so {0} shards stayed at the Portal.", result.unpaid)}</p>}
        <div className="gvg-actions">
          <button className="primary-button" autoFocus disabled={starting} onClick={onAgain}><Play size={18} weight="fill" />{ft("Watch again")}</button>
          <button className="secondary-button" onClick={onClose}>{ft("Back to the world")}</button>
        </div>
        {notice && !starting && <p className="gvg-fine" role="alert">{notice}</p>}
      </div>}
    </div>
    <div className="gvw-bar" data-kind={sel === null ? "watch" : "cell"} aria-hidden={!live}>
      {sel === null ? <>
        {hud.resting && hud.wave < WATCH.waves
          ? <button className="gvw-call" disabled={!live} onClick={actions[0]}><Megaphone size={22} weight="fill" /><span><b>{ftf("Call wave {0}", hud.wave + 1)}</b><small>{ftf("It comes by itself in {0} s", hud.wait)}</small></span></button>
          : <p className="gvw-tip"><Lightning size={20} weight="fill" data-ready={hud.bolt || undefined} /><span><b>{hud.bolt ? ft("Your bolt is ready") : ft("Your bolt recharges")}</b><small>{ft("Tap the lane to hurl it")}</small></span></p>}
        <button className="gvw-side" aria-pressed={fast} aria-label={ft("Double pace")} disabled={!live} onClick={() => { game.current.fast = !fast; setFastState(!fast); }}><FastForward size={22} weight={fast ? "fill" : "regular"} /><small>{fast ? "2×" : "1×"}</small></button>
      </> : <>
        {onLane ? <button disabled={!can(["z", field.index[sel] * 4])} onClick={actions[0]}><Lightning size={20} weight="fill" /><span><b>{ft("Hurl a bolt here")}</b><small>{hud.bolt ? ft("Slows and harms") : ft("Recharging")}</small></span></button>
          : tower ? <>
            <button disabled={!can(["u", sel])} onClick={actions[0]} aria-label={next ? ftf("Upgrade to level {0}", tower.level + 1) + " · " + words(next.cost) : ft("Fully upgraded")}>
              <ArrowFatLinesUp size={20} weight="fill" /><span><b>{next ? ftf("Upgrade to level {0}", tower.level + 1) : ft("Fully upgraded")}</b>{next && <Cost cost={next.cost} chest={hud.chest} />}</span></button>
            <button disabled={!live} onClick={actions[1]} aria-label={ft("Dismiss") + " · " + (words(refundOf(tower)) || ft("nothing"))}>
              <Trash size={20} /><span><b>{ft("Dismiss")}</b><Cost cost={refundOf(tower)} chest={hud.chest} gain /></span></button>
          </> : (["thrower", "burner"] as const).map((type, i) => <button key={type} disabled={!can([type === "thrower" ? "t" : "b", sel])} onClick={actions[i]}
            aria-label={TOWERS[type].name + " · " + words(TOWERS[type].levels[0].cost)}>
            <i className="gvw-swatch" style={{ background: TOWER_COLOUR[type] }} aria-hidden="true" /><span><b>{TOWERS[type].name}</b><Cost cost={costOf(run, [type === "thrower" ? "t" : "b", sel]) ?? {}} chest={hud.chest} /></span></button>)}
        <button className="gvw-side" aria-label={ft("Let go of this cell")} onClick={() => setSel(null)}><X size={22} /></button>
      </>}
    </div>
  </div>;
}
