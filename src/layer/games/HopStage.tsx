// Alchemica Hop on the screen: a full-view stage over the world. The browser
// plays the round from the server's seed with the shared engine
// (server/layer/hop-game.mjs), records every hop and sends them home; the
// result shown at the end is the one the server replayed and booked.
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowFatUp, ArrowLeft, ArrowRight, Heart, Lock, Pause, Play, SignOut } from "@phosphor-icons/react";
import {
  HOP, HOP_KINDS, canHop, createRun, encodeMoves, harmAt, step, type HopMove, type HopRun,
} from "../../../server/layer/hop-game.mjs";
import type { GameRound, HopGameResult as GameResult } from "../../../server/layer/gotchiverse-games.mjs";
import type { Alchemica } from "../../../server/layer/gotchiverse-finds.mjs";
import { fieldText as ft, fieldFormat as ftf } from "../field-text";
import { GameStage } from "./GameStage";
import { HOP_FLIGHT_MS, SHARD_COLOUR, createArt, draw, layout, type HopStageState } from "./hop-art";
import "./games.css";

type Phase = "ready" | "play" | "pause" | "settle" | "result" | "failed";
type Finish = (moves: string) => Promise<{ result: GameResult; error?: undefined } | { result?: undefined; error: string }>;
const NAMES: Record<Alchemica, string> = { fud: "FUD", fomo: "FOMO", alpha: "ALPHA", kek: "KEK" };
const ENDING: Record<GameResult["cause"], [string, string]> = {
  dawn: ["Dawn breaks", "You outlasted the night. Every shard you gathered is yours."],
  tide: ["The tide caught you", "The Lickquidators swept over the field before the night was out."],
  hearts: ["Out of heart", "Three scares were one too many for a small gotchi."],
};
const KEYS: Record<string, HopMove> = { ArrowUp: "f", w: "f", W: "f", " ": "f", ArrowLeft: "l", a: "l", A: "l", ArrowRight: "r", d: "r", D: "r" };
const sum = (purse: Record<Alchemica, number>) => HOP_KINDS.reduce((n, kind) => n + purse[kind], 0);
const hudOf = (run: HopRun) => ({
  hearts: run.hearts, row: run.row, safe: sum(run.safe), carried: { ...run.carried },
  toGate: HOP.gateEvery - (run.row % HOP.gateEvery),
});

export function HopStage(props: {
  round: GameRound; best: number;
  /** A new round is being asked for; `notice` carries the server's words when that failed. */
  starting: boolean; notice: string;
  onFinish: Finish; onAgain: () => void; onClose: () => void;
}) {
  return <GameStage label={ft("Alchemica Hop")}><HopRound key={props.round.id} {...props} /></GameStage>;
}

function HopRound({ round, best, starting, notice, onFinish, onAgain, onClose }: Parameters<typeof HopStage>[0]) {
  const canvas = useRef<HTMLCanvasElement>(null), board = useRef<HTMLDivElement>(null);
  const game = useRef<{ run: HopRun; moves: [number, HopMove][]; queued: HopMove | null; acc: number; phase: Phase; stage: HopStageState }>(null!);
  game.current ??= { run: createRun(round.seed), moves: [], queued: null, acc: 0, phase: "ready", stage: { camera: 0, hop: null, sparks: [], shake: 0 } };
  const [phase, setPhaseState] = useState<Phase>("ready"), [hud, setHud] = useState(() => hudOf(game.current.run));
  const [result, setResult] = useState<GameResult | null>(null), [note, setNote] = useState("");
  const setPhase = useCallback((next: Phase) => { game.current.phase = next; setPhaseState(next); }, []);
  const finish = useRef(onFinish), leave = useRef(onClose);
  finish.current = onFinish; leave.current = onClose;

  const settle = useCallback(async () => {
    setPhase("settle"); setNote("");
    const reply = await finish.current(encodeMoves(game.current.moves));
    if (reply.error !== undefined) { setNote(reply.error); setPhase("failed"); }
    else { setResult(reply.result); setPhase("result"); }
  }, [setPhase]);
  const press = useCallback((move: HopMove) => {
    const g = game.current;
    if (g.phase === "ready") setPhase("play");
    if (g.phase === "play") g.queued = move;
  }, [setPhase]);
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
    const g = game.current, el = canvas.current!, ctx = el.getContext("2d")!, art = createArt();
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let view = layout(1, 1), raf = 0, last = performance.now(), shown = "";
    const fit = () => {
      const box = el.getBoundingClientRect(), ratio = Math.min(2, devicePixelRatio || 1);
      el.width = Math.max(1, Math.round(box.width * ratio)); el.height = Math.max(1, Math.round(box.height * ratio));
      view = layout(el.width, el.height);
    };
    const watch = new ResizeObserver(fit);
    watch.observe(el);
    fit();
    const frame = (now: number) => {
      const dt = Math.min(200, now - last), run = g.run;
      last = now;
      if (g.phase === "play") {
        g.acc += dt;
        while (g.acc >= HOP.tickMs && !run.over) {
          g.acc -= HOP.tickMs;
          let move: HopMove | null = null;
          if (g.queued && canHop(run, g.queued)) {
            move = g.queued; g.queued = null;
            g.moves.push([run.tick, move]);
            g.stage.hop = { fromRow: run.row, fromCol: run.col, at: now };
          } else if (g.queued && run.tick - run.lastMove >= HOP.moveTicks) g.queued = null; // a wall
          for (const event of step(run, move)) {
            if (event.type === "shard") g.stage.sparks.push({ row: event.row, col: event.col, kind: event.kind, at: now });
            else if (event.type === "gate") g.stage.sparks.push({ row: run.row, col: run.col, kind: "gate", at: now });
            else if (event.type === "hit") {
              g.stage.sparks.push({ row: run.row, col: run.col, kind: "hit", at: now });
              g.stage.shake = now + 220;
              navigator.vibrate?.(40);
            }
          }
        }
        if (run.over) void settle();
        const next = JSON.stringify(hudOf(run));
        if (next !== shown) { shown = next; setHud(hudOf(run)); }
      }
      if (g.stage.sparks.length && now - g.stage.sparks[0].at > 700) g.stage.sparks.shift();
      if (g.stage.hop && now - g.stage.hop.at > HOP_FLIGHT_MS) g.stage.hop = null;
      g.stage.camera += (run.row - g.stage.camera) * (calm ? 1 : Math.min(1, dt / 110));
      draw(ctx, view, art, run, g.stage, now, run.tick + (g.phase === "play" ? g.acc / HOP.tickMs : 0), calm);
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    // The same switch as the world's QA handle: lets a test read the run and press hops.
    const qa = window as unknown as { __hop?: unknown };
    try { if (localStorage.getItem("gotchiverse-qa")) qa.__hop = { run: g.run, press, harmAt, HOP, phase: () => g.phase }; } catch { /* storage may be closed */ }
    return () => { cancelAnimationFrame(raf); watch.disconnect(); delete qa.__hop; };
  }, [settle, press]);

  // A tap on the field hops forward; a sideways swipe steps aside.
  const touch = useRef<{ x: number; y: number } | null>(null);
  const lost = result ? sum(result.lost) : 0, won = result ? HOP_KINDS.filter((kind) => result.gained[kind] > 0) : [];
  return <div className="gvg-frame" data-phase={phase}
    onKeyDown={(event) => {
      const move = KEYS[event.key];
      if (!move || event.metaKey || event.ctrlKey || event.altKey || (phase !== "ready" && phase !== "play")) return;
      // Space on a focused button presses that button, not the gotchi.
      if (event.key === " " && event.target instanceof Element && event.target.closest("button")) return;
      event.preventDefault();
      if (!event.repeat || move === "f") press(move);
    }}>
    <header className="gvg-hud">
      <button className="gvg-icon" onClick={pause} aria-label={phase === "play" ? ft("Pause") : ft("Leave the game")}>{phase === "play" ? <Pause size={22} weight="fill" /> : <SignOut size={22} />}</button>
      <div className="gvg-hearts" role="img" aria-label={ftf("{0} of {1} hearts", hud.hearts, HOP.hearts)}>
        {Array.from({ length: HOP.hearts }, (_, i) => <Heart key={i} size={20} weight={i < hud.hearts ? "fill" : "regular"} data-lost={i >= hud.hearts || undefined} />)}
      </div>
      <div className="gvg-purse" aria-label={ft("Shards you carry")}>
        {HOP_KINDS.map((kind) => <span key={kind} title={NAMES[kind]}><i style={{ background: SHARD_COLOUR[kind] }} aria-hidden="true" /><b>{hud.carried[kind]}</b><small>{NAMES[kind]}</small></span>)}
      </div>
      <div className="gvg-safe" aria-label={ftf("{0} shards safe behind a gate", hud.safe)}><Lock size={16} weight="fill" /><b>{hud.safe}</b></div>
      <div className="gvg-row"><b>{ftf("Row {0}", hud.row)}</b><small>{ftf("Gate in {0}", hud.toGate)}</small></div>
    </header>
    <div className="gvg-board" ref={board} tabIndex={-1}
      onPointerDown={(event) => { touch.current = { x: event.clientX, y: event.clientY }; }}
      onPointerUp={(event) => {
        const from = touch.current;
        touch.current = null;
        if (!from || (phase !== "ready" && phase !== "play")) return;
        const dx = event.clientX - from.x, dy = event.clientY - from.y;
        press(Math.abs(dx) > 28 && Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? "l" : "r") : "f");
      }}>
      <canvas ref={canvas} aria-label={ft("The haunted field")} />
      {phase === "ready" && <div className="gvg-card gvg-ready">
        <b>{ft("Hop to begin")}</b>
        <p>{ft("The night lasts ninety seconds. Reach a portal gate and the shards you carry are safe.")}</p>
        <small>{ft("Tap the field, use the buttons, or press the arrow keys.")}</small>
      </div>}
      {phase === "pause" && <div className="gvg-card" role="alertdialog" aria-label={ft("Paused")}>
        <b>{ft("The field holds its breath")}</b>
        <p>{ft("Leave now and the shards of this round stay behind.")}</p>
        <div className="gvg-actions">
          <button className="primary-button" autoFocus onClick={() => { setPhase("play"); board.current?.focus({ preventScroll: true }); }}><Play size={18} weight="fill" />{ft("Keep hopping")}</button>
          <button className="secondary-button" onClick={onClose}><SignOut size={18} />{ft("Leave the field")}</button>
        </div>
      </div>}
      {phase === "settle" && <div className="gvg-card" role="status"><b>{ft("Counting your shards…")}</b></div>}
      {phase === "failed" && <div className="gvg-card" role="alert">
        <b>{ft("The Guild could not book this round")}</b>
        <p>{note}</p>
        <div className="gvg-actions">
          <button className="primary-button" autoFocus onClick={() => void settle()}>{ft("Try again")}</button>
          <button className="secondary-button" onClick={onClose}>{ft("Leave the field")}</button>
        </div>
      </div>}
      {phase === "result" && result && <div className="gvg-card gvg-result" role="status">
        <small>{result.record ? ft("A new best") : ftf("Best {0}", Math.max(best, result.score))}</small>
        <b>{ft(ENDING[result.cause][0])}</b>
        <p>{ft(ENDING[result.cause][1])}</p>
        <dl><div><dt>{ft("Rows")}</dt><dd>{result.rows}</dd></div><div><dt>{ft("Gates")}</dt><dd>{result.gates}</dd></div><div><dt>{ft("Score")}</dt><dd>{result.score}</dd></div></dl>
        {won.length > 0 && <div className="gvg-won" aria-label={ft("Alchemica won")}>{won.map((kind) => <span key={kind}><i style={{ background: SHARD_COLOUR[kind] }} aria-hidden="true" />+{result.gained[kind]} {NAMES[kind]}</span>)}</div>}
        {won.length === 0 && result.unpaid === 0 && <p className="gvg-fine">{ft("No shards came home this time.")}</p>}
        {lost > 0 && <p className="gvg-fine">{ftf(lost === 1 ? "The Lickquidators took {0} shard you had not yet carried through a gate." : "The Lickquidators took {0} shards you had not yet carried through a gate.", lost)}</p>}
        {result.unpaid > 0 && <p className="gvg-fine">{ftf(result.unpaid === 1 ? "Your satchel is full for today, so {0} shard stayed on the field." : "Your satchel is full for today, so {0} shards stayed on the field.", result.unpaid)}</p>}
        <div className="gvg-actions">
          <button className="primary-button" autoFocus disabled={starting} onClick={onAgain}><ArrowFatUp size={18} weight="fill" />{ft("Hop again")}</button>
          <button className="secondary-button" onClick={onClose}>{ft("Back to the world")}</button>
        </div>
        {notice && !starting && <p className="gvg-fine" role="alert">{notice}</p>}
      </div>}
    </div>
    <div className="gvg-pad" aria-hidden={phase !== "ready" && phase !== "play"}>
      <button tabIndex={-1} aria-label={ft("Step left")} onPointerDown={(event) => { event.preventDefault(); press("l"); }}><ArrowLeft size={28} weight="bold" /></button>
      <button tabIndex={-1} className="gvg-hop" aria-label={ft("Hop forward")} onPointerDown={(event) => { event.preventDefault(); press("f"); }}><ArrowFatUp size={30} weight="fill" /><span>{ft("Hop")}</span></button>
      <button tabIndex={-1} aria-label={ft("Step right")} onPointerDown={(event) => { event.preventDefault(); press("r"); }}><ArrowRight size={28} weight="bold" /></button>
    </div>
  </div>;
}
