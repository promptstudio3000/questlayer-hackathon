// Portal Run on the screen: a full-view stage over the world. The browser plays
// the run from the server's seed with the shared engine
// (server/layer/run-game.mjs), records every press and sends them home; the
// result shown at the end is the one the server replayed and booked.
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowFatDown, ArrowFatUp, Heart, Lightning, Pause, PersonSimpleRun, Play, SignOut, Sword } from "@phosphor-icons/react";
import { RUN, RUN_KINDS, canAct, createRun, encodeRun, lickAt, step, type Run, type RunAct, type RunEvent } from "../../../server/layer/run-game.mjs";
import type { GameRound, RunGameResult as GameResult } from "../../../server/layer/gotchiverse-games.mjs";
import type { Alchemica } from "../../../server/layer/gotchiverse-finds.mjs";
import { fieldText as ft, fieldFormat as ftf } from "../field-text";
import { GameStage } from "./GameStage";
import { SHARD_COLOUR } from "./hop-art";
import { CAGE_AT, CALL, HALL, WARDEN_AT, createRunArt, drawRun, layoutRun, runFxAlive, type RunStageState } from "./run-art";
import "./games.css";

type Phase = "ready" | "play" | "pause" | "settle" | "result" | "failed";
type Finish = (moves: string) => Promise<{ result: GameResult; error?: undefined } | { result?: undefined; error: string }>;
const NAMES: Record<Alchemica, string> = { fud: "FUD", fomo: "FOMO", alpha: "ALPHA", kek: "KEK" };
const KEYS: Record<string, RunAct> = { " ": "j", ArrowUp: "j", w: "j", W: "j", ArrowDown: "s", s: "s", S: "s", ArrowRight: "d", d: "d", D: "d", Shift: "d" };
const BUFFER = 8;
const CALLS = { jump: "Jump!", slide: "Slide!", low: "Slide or dash!", strike: "Dash in now!" } as const;
const ENDING: Record<GameResult["cause"], (name: string) => [string, string]> = {
  freed: (name) => [name + "!", name + " — " + ft("The Warden")],
  thrown: () => [ft("The Warden"), ft("No shards came home this time.")],
  caught: () => [ft("The tide caught you"), ft("The Lickquidators swept over the field before the night was out.")],
};
const hudOf = (run: Run) => {
  const w = run.warden, road = run.phase === "road";
  const call: keyof typeof CALLS | null = run.over || road || !w ? null : w.state === "daze" ? "strike" : w.state === "tell" && w.attack ? CALL[w.attack.type] : null;
  return {
    road, paces: Math.floor(Math.min(run.x, run.track.end) / 1000), gate: Math.min(run.gates + 1, RUN.stretches),
    toGate: Math.max(0, Math.ceil((run.track.gates[Math.min(run.stretch, RUN.stretches - 1)] - run.x) / 1000)),
    wave: Math.max(0, Math.round(run.lead / 1000)), near: run.lead / RUN.leadMax, hearts: run.hearts, strikes: run.strikes,
    carried: { ...run.carried }, rest: run.rest ? Math.ceil((run.rest / RUN.dashRest) * 8) / 8 : 0, call,
  };
};

export function RunStage(props: {
  round: GameRound; best: number;
  starting: boolean; notice: string;
  onFinish: Finish; onAgain: () => void; onClose: () => void;
}) {
  return <GameStage label={ft("Portal Run")}><RunRound key={props.round.id} {...props} /></GameStage>;
}

function RunRound({ round, best, starting, notice, onFinish, onAgain, onClose }: Parameters<typeof RunStage>[0]) {
  const canvas = useRef<HTMLCanvasElement>(null), board = useRef<HTMLDivElement>(null);
  type Game = { run: Run; presses: [number, RunAct][]; queued: { act: RunAct; at: number } | null; acc: number; phase: Phase; ending: boolean; stage: RunStageState };
  const game = useRef<Game>(null!);
  if (!game.current) {
    const run = createRun(round.seed);
    game.current = { run, presses: [], queued: null, acc: 0, phase: "ready", ending: false, stage: { fx: [], shake: 0, prev: { x: run.x, y: run.y, lead: run.lead }, freedAt: 0 } };
  }
  const [phase, setPhaseState] = useState<Phase>("ready"), [hud, setHud] = useState(() => hudOf(game.current.run));
  const [result, setResult] = useState<GameResult | null>(null), [note, setNote] = useState("");
  const setPhase = useCallback((next: Phase) => { game.current.phase = next; setPhaseState(next); }, []);
  const finish = useRef(onFinish), leave = useRef(onClose);
  finish.current = onFinish; leave.current = onClose;

  const settle = useCallback(async () => {
    setPhase("settle"); setNote("");
    const reply = await finish.current(encodeRun(game.current.presses));
    if (reply.error !== undefined) { setNote(reply.error); setPhase("failed"); }
    else { setResult(reply.result); setPhase("result"); }
  }, [setPhase]);
  const press = useCallback((act: RunAct) => {
    const g = game.current;
    if (g.phase === "ready") setPhase("play");
    if (g.phase === "play" && !g.run.over) g.queued = { act, at: g.run.tick };
  }, [setPhase]);
  const pause = useCallback(() => {
    const g = game.current;
    if (g.phase === "play" && !g.run.over) setPhase("pause");
    else if (g.phase === "ready" || g.phase === "result" || g.phase === "failed") leave.current();
  }, [setPhase]);

  useEffect(() => {
    board.current?.focus({ preventScroll: true });
    const host = board.current?.closest("dialog"), hide = () => { if (document.hidden && game.current.phase === "play" && !game.current.run.over) setPhase("pause"); };
    host?.addEventListener("gvg:pause", pause);
    document.addEventListener("visibilitychange", hide);
    return () => { host?.removeEventListener("gvg:pause", pause); document.removeEventListener("visibilitychange", hide); };
  }, [pause, setPhase]);

  useEffect(() => {
    const g = game.current, el = canvas.current!, ctx = el.getContext("2d")!, art = createRunArt();
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let view = layoutRun(1, 1), raf = 0, last = performance.now(), shown = "", wait = 0;
    const fit = () => {
      const box = el.getBoundingClientRect(), ratio = Math.min(2, devicePixelRatio || 1);
      el.width = Math.max(1, Math.round(box.width * ratio)); el.height = Math.max(1, Math.round(box.height * ratio));
      view = layoutRun(el.width, el.height, ratio);
    };
    const watch = new ResizeObserver(fit);
    watch.observe(el);
    fit();
    const show = (event: RunEvent, now: number) => {
      const run = g.run, fx = g.stage.fx;
      if (event.type === "shard") {
        const item = run.track.items.find((it) => it.id === event.id);
        fx.push({ kind: "shard", x: item?.x0 ?? run.x, y: item?.y ?? 500, at: now, text: "+1 " + NAMES[event.kind], tint: SHARD_COLOUR[event.kind] });
      } else if (event.type === "hit") {
        fx.push({ kind: "hit", x: run.phase === "warden" ? run.x + HALL : run.x, y: 800, at: now });
        g.stage.shake = now + 220;
        navigator.vibrate?.(40);
      } else if (event.type === "banish") fx.push({ kind: "banish", x: event.x, y: 700, at: now, ...(event.kind && { text: "+1 " + NAMES[event.kind], tint: SHARD_COLOUR[event.kind] }) });
      else if (event.type === "gate") fx.push({ kind: "gate", x: run.track.gates[event.gate - 1], y: 1150, at: now, ...(event.gate === RUN.stretches && { text: ft("The Warden’s hall"), tint: "#35e6ff" }) });
      else if (event.type === "strike") { fx.push({ kind: "strike", x: run.track.end + WARDEN_AT, y: 1900, at: now, text: ftf("Strikes {0} of {1}", event.strikes, RUN.strikes), tint: "#ffd35a" }); g.stage.shake = now + 260; }
      else if (event.type === "freed") { fx.push({ kind: "freed", x: run.track.end + CAGE_AT, y: 2300, at: now, text: event.name + "!", tint: "#9dffb8" }); g.stage.freedAt = now; }
    };
    const frame = (now: number) => {
      const dt = Math.min(200, now - last), run = g.run;
      last = now;
      if (g.phase === "play" && !run.over) {
        g.acc += dt;
        while (g.acc >= RUN.tickMs && !run.over) {
          g.acc -= RUN.tickMs;
          let act: RunAct | null = null;
          if (g.queued && run.tick - g.queued.at > BUFFER) g.queued = null;
          if (g.queued && canAct(run, g.queued.act)) { act = g.queued.act; g.queued = null; g.presses.push([run.tick, act]); }
          g.stage.prev = { x: run.x, y: run.y, lead: run.lead };
          for (const event of step(run, act)) show(event, now);
        }
        if (run.over && !g.ending) {
          g.ending = true;
          wait = window.setTimeout(() => void settle(), run.over === "freed" ? 1500 : 600);
        }
      }
      if (run.over) g.stage.prev = { x: run.x, y: run.y, lead: run.lead };
      const next = JSON.stringify(hudOf(run));
      if (next !== shown) { shown = next; setHud(hudOf(run)); }
      g.stage.fx = g.stage.fx.filter((fx) => runFxAlive(fx, now));
      drawRun(ctx, view, art, run, g.stage, now, g.phase === "play" && !run.over ? g.acc / RUN.tickMs : 1, calm);
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    const qa = window as unknown as { __run?: unknown };
    try { if (localStorage.getItem("gotchiverse-qa")) qa.__run = { run: g.run, press, lickAt, canAct, RUN, WARDEN_AT, phase: () => g.phase }; } catch { /* storage may be closed */ }
    return () => { cancelAnimationFrame(raf); clearTimeout(wait); watch.disconnect(); delete qa.__run; };
  }, [settle, press]);

  const won = result ? RUN_KINDS.filter((kind) => result.gained[kind] > 0) : [], playing = phase === "ready" || phase === "play";
  const ending = result ? ENDING[result.cause](result.freed ?? "") : null;
  return <div className="gvg-frame gvr-frame" data-phase={phase}
    onKeyDown={(event) => {
      const act = KEYS[event.key];
      if (!act || event.metaKey || event.ctrlKey || event.altKey || !playing) return;
      if (event.key === " " && event.target instanceof Element && event.target.closest("button")) return;
      event.preventDefault();
      if (!event.repeat) press(act);
    }}>
    <header className="gvg-hud">
      <button className="gvg-icon" onClick={pause} aria-label={phase === "play" ? ft("Pause") : ft("Leave the game")}>{phase === "play" ? <Pause size={22} weight="fill" /> : <SignOut size={22} />}</button>
      {hud.road
        ? <div className="gvr-wave" data-near={hud.near < 0.4 || undefined} role="img" aria-label={ft("Wave") + " · " + hud.wave}>
          <small>{ft("Wave")}</small><i aria-hidden="true"><b style={{ width: Math.round(Math.min(1, hud.near) * 100) + "%" }} /></i><span>{hud.wave}</span>
        </div>
        : <div className="gvg-hearts gvr-hearts" role="img" aria-label={ftf("{0} of {1} hearts", hud.hearts, RUN.hearts)}>
          {Array.from({ length: RUN.hearts }, (_, i) => <Heart key={i} size={20} weight={i < hud.hearts ? "fill" : "regular"} data-lost={i >= hud.hearts || undefined} />)}
        </div>}
      <div className="gvg-purse" aria-label={ft("Shards you carry")}>
        {RUN_KINDS.map((kind) => <span key={kind} title={NAMES[kind]}><i style={{ background: SHARD_COLOUR[kind] }} aria-hidden="true" /><b>{hud.carried[kind]}</b><small>{NAMES[kind]}</small></span>)}
      </div>
      <div className="gvg-row">{hud.road
        ? <><b>{ftf("Pace {0}", hud.paces)}</b><small>{ftf("Gate {0} in {1}", hud.gate, hud.toGate)}</small></>
        : <><b>{ft("The Warden")}</b><small>{ftf("Strikes {0} of {1}", hud.strikes, RUN.strikes)}</small></>}</div>
    </header>
    <div className="gvg-board" ref={board} tabIndex={-1}
      onPointerDown={(event) => { if (playing) { event.preventDefault(); press("j"); } }}>
      <canvas ref={canvas} aria-label={hud.road ? ft("The rift road") : ft("The Warden’s hall")} />
      {hud.call && phase === "play" && <div className="gvr-call" data-call={hud.call} aria-hidden="true">
        {hud.call === "jump" ? <ArrowFatUp size={18} weight="fill" /> : hud.call === "strike" ? <Sword size={18} weight="fill" /> : <ArrowFatDown size={18} weight="fill" />}{ft(CALLS[hud.call])}
      </div>}
      {phase === "ready" && <div className="gvg-card gvg-ready">
        <b>{ft("Run to begin")}</b>
        <p>{ft("The wave is at your heels. Jump the thorns and pits, slide under the hanging tongues and dash through Lickquidators. Past the third gate the Warden guards a cage.")}</p>
        <small>{ft("Tap the road or press a button. Keys: Space or Up to jump, Down to slide, D or Right to dash.")}</small>
      </div>}
      {phase === "pause" && <div className="gvg-card" role="alertdialog" aria-label={ft("Paused")}>
        <b>{ft("The rift holds its breath")}</b>
        <p>{ft("Leave now and the shards of this run stay on the road.")}</p>
        <div className="gvg-actions">
          <button className="primary-button" autoFocus onClick={() => { setPhase("play"); board.current?.focus({ preventScroll: true }); }}><Play size={18} weight="fill" />{ft("Keep running")}</button>
          <button className="secondary-button" onClick={onClose}><SignOut size={18} />{ft("Leave the road")}</button>
        </div>
      </div>}
      {phase === "settle" && <div className="gvg-card" role="status"><b>{ft("Counting your shards…")}</b></div>}
      {phase === "failed" && <div className="gvg-card" role="alert">
        <b>{ft("The Guild could not book this run")}</b>
        <p>{note}</p>
        <div className="gvg-actions">
          <button className="primary-button" autoFocus onClick={() => void settle()}>{ft("Try again")}</button>
          <button className="secondary-button" onClick={onClose}>{ft("Leave the road")}</button>
        </div>
      </div>}
      {phase === "result" && result && ending && <div className="gvg-card gvg-result" role="status" data-freed={result.freed ? true : undefined}>
        <small>{result.record ? ft("A new best") : ftf("Best {0}", Math.max(best, result.score))}</small>
        <b>{ending[0]}</b>
        <p>{ending[1]}</p>
        <dl><div><dt>{ft("Paces")}</dt><dd>{result.paces}</dd></div><div><dt>{ft("Gates")}</dt><dd>{result.gates}</dd></div><div><dt>{ft("Score")}</dt><dd>{result.score}</dd></div></dl>
        {won.length > 0 && <div className="gvg-won" aria-label={ft("Alchemica won")}>{won.map((kind) => <span key={kind}><i style={{ background: SHARD_COLOUR[kind] }} aria-hidden="true" />+{result.gained[kind]} {NAMES[kind]}</span>)}</div>}
        {won.length === 0 && result.unpaid === 0 && <p className="gvg-fine">{ft("No shards came home this time.")}</p>}
        {result.unpaid > 0 && <p className="gvg-fine">{ftf(result.unpaid === 1 ? "Your satchel is full for today, so {0} shard stayed on the road." : "Your satchel is full for today, so {0} shards stayed on the road.", result.unpaid)}</p>}
        <div className="gvg-actions">
          <button className="primary-button" autoFocus disabled={starting} onClick={onAgain}><PersonSimpleRun size={18} weight="fill" />{ft("Run again")}</button>
          <button className="secondary-button" onClick={onClose}>{ft("Back to the world")}</button>
        </div>
        {notice && !starting && <p className="gvg-fine" role="alert">{notice}</p>}
      </div>}
    </div>
    <div className="gvg-pad gvr-pad" aria-hidden={!playing}>
      <button tabIndex={-1} aria-label={ft("Slide")} onPointerDown={(event) => { event.preventDefault(); press("s"); }}><ArrowFatDown size={26} weight="fill" /><span>{ft("Slide")}</span></button>
      <button tabIndex={-1} className="gvr-dash" aria-label={ft("Dash")} data-resting={hud.rest > 0 || undefined} style={{ ["--rest" as string]: hud.rest }} onPointerDown={(event) => { event.preventDefault(); press("d"); }}><i aria-hidden="true" /><Lightning size={26} weight="fill" /><span>{ft("Dash")}</span></button>
      <button tabIndex={-1} className="gvg-hop" aria-label={ft("Jump")} onPointerDown={(event) => { event.preventDefault(); press("j"); }}><ArrowFatUp size={30} weight="fill" /><span>{ft("Jump")}</span></button>
    </div>
  </div>;
}
