// Crystal Hunt on the screen: a full-view stage over the world. The quarry is
// hidden, so this stage never plays a round by itself: every dig and every chime
// goes to the server (`game-dig`), which answers with what the spade turned up.
// The browser only draws what it has been told, and the whole quarry once the
// hunt is over (its seed is told then).
import { useCallback, useEffect, useRef, useState } from "react";
import { BellRinging, Flame, Ladder, Pause, Play, Shovel, SignOut, X } from "@phosphor-icons/react";
import { HUNT, HUNT_KINDS, VEINS, createQuarry, glintAt, glowAt, type HuntFace, type HuntPurse } from "../../../server/layer/hunt-game.mjs";
import type { GameRound, HuntGameResult } from "../../../server/layer/gotchiverse-games.mjs";
import type { Alchemica } from "../../../server/layer/gotchiverse-finds.mjs";
import { fieldText as ft, fieldFormat as ftf } from "../field-text";
import { GameStage } from "./GameStage";
import { SHARD_COLOUR } from "./hop-art";
import { cellAt, centreOf, drawHunt, huntFxAlive, layoutHunt, type HuntStageState, type HuntView } from "./hunt-art";
import "./games.css";

type Phase = "play" | "wait" | "pause" | "result" | "failed";
export type HuntFaceView = HuntFace & { seeker: string | null };
export type HuntStep =
  | { face: HuntFaceView; message: string; result?: undefined; error?: undefined }
  | { result: HuntGameResult; message: string; face?: undefined; error?: undefined }
  | { error: string; face?: undefined; result?: undefined };
const NAMES: Record<Alchemica, string> = { fud: "FUD", fomo: "FOMO", alpha: "ALPHA", kek: "KEK" };
const ENDING: Record<HuntGameResult["cause"], [string, string]> = {
  clear: ["The quarry is dug clean", "Every crystal is out of the ground. The Guild adds a KEK shard for a clean quarry."],
  dry: ["Your lantern runs dry", "You climb out by the last of its light, with everything you dug."],
  out: ["You climb out", "You leave the quarry with everything you dug."],
};
const STEPS: Record<string, [number, number]> = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };
const sum = (purse: HuntPurse) => HUNT_KINDS.reduce((n, kind) => n + purse[kind], 0);
const plural = (n: number, one: string, many: string) => n + " " + (n === 1 ? ft(one) : ft(many));
function spokenCell(face: HuntFace, cell: number) {
  const c = face.cells[cell], where = "Row " + (Math.floor(cell / HUNT.size) + 1) + ", column " + ((cell % HUNT.size) + 1) + ": ";
  if (c.rock) return where + "a boulder.";
  if (c.dug === "crystal") return where + "a " + NAMES[c.kind!] + " crystal, dug.";
  if (c.dug) return where + (c.dug === "relic" ? "the lost thing was here. " : "dug earth. ") + (c.glow ? c.glow + " crystal(s) beside it." : "Nothing sleeps beside it.");
  return where + "unturned earth" + (c.sings === true ? ", a chime heard crystal here." : c.sings === false ? ", a chime heard nothing here." : ".");
}

export function HuntStage(props: {
  round: GameRound; best: number;
  starting: boolean; notice: string;
  onStep: (act: string) => Promise<HuntStep>; onAgain: () => void; onClose: () => void;
}) {
  return <GameStage label={ft("Crystal Hunt")}><HuntRound key={props.round.id} {...props} /></GameStage>;
}

function HuntRound({ round, best, starting, notice, onStep, onAgain, onClose }: Parameters<typeof HuntStage>[0]) {
  const canvas = useRef<HTMLCanvasElement>(null), board = useRef<HTMLDivElement>(null), view = useRef<HuntView>(layoutHunt(1, 1));
  const [face, setFaceState] = useState<HuntFaceView>(() => round.face!);
  const [phase, setPhaseState] = useState<Phase>("play"), [sel, setSelState] = useState<number | null>(null);
  const [said, setSaid] = useState(""), [words, setWords] = useState(""), [result, setResult] = useState<HuntGameResult | null>(null);
  const live = useRef({ face: round.face!, phase: "play" as Phase, sel: null as number | null, stage: { fx: [], digging: null, since: 0, last: null } as HuntStageState, reveal: null as ReturnType<typeof createQuarry> | null, pending: "" });
  const setFace = useCallback((next: HuntFaceView) => { live.current.face = next; setFaceState(next); }, []);
  const setPhase = useCallback((next: Phase) => { live.current.phase = next; setPhaseState(next); }, []);
  const setSel = useCallback((next: number | null) => { live.current.sel = next; setSelState(next); if (next !== null) setSaid(spokenCell(live.current.face, next)); }, []);
  const step = useRef(onStep), leave = useRef(onClose);
  step.current = onStep; leave.current = onClose;

  const show = useCallback((before: HuntFace, after: HuntFace, cell: number | null, verb: string) => {
    const now = performance.now(), fx = live.current.stage.fx;
    if (verb === "c" && cell !== null) { fx.push({ kind: "chime", cell, at: now }); return; }
    if (cell === null) return;
    const c = after.cells[cell];
    fx.push({ kind: "dust", cell, at: now });
    if (c.dug === "crystal" && c.kind) {
      fx.push({ kind: "gem", cell, colour: SHARD_COLOUR[c.kind], at: now });
      const whole = c.vein !== undefined && after.whole[c.vein] && !before.whole[c.vein];
      fx.push({ kind: "text", cell, text: whole && VEINS[c.vein!].length > 1 ? "+2 " + NAMES[c.kind] : "+1 " + NAMES[c.kind], colour: SHARD_COLOUR[c.kind], at: now });
      navigator.vibrate?.(whole ? [30, 40, 30] : 30);
    } else if (c.dug === "relic") {
      fx.push({ kind: "gem", cell, colour: "#ffd35a", at: now });
      fx.push({ kind: "text", cell, text: "+1 ALPHA", colour: "#ffd35a", at: now });
    }
  }, []);
  const send = useCallback(async (text: string) => {
    const g = live.current;
    if (g.phase !== "play" || g.pending) return false;
    const verb = text[0], cell = verb === "x" ? null : Number(text.slice(1)), before = g.face;
    g.pending = text; setPhase("wait");
    g.stage.digging = verb === "d" ? cell : null; g.stage.since = performance.now();
    const reply = await step.current(text);
    g.pending = ""; g.stage.digging = null;
    if (cell !== null) g.stage.last = cell;
    if (reply.error !== undefined) {
      setWords(reply.error); setSaid(reply.error);
      setPhase(/already over|faded/.test(reply.error) ? "failed" : "play");
      return false;
    }
    setWords(reply.message); setSaid(reply.message);
    if (reply.face) { setFace(reply.face); show(before, reply.face, cell, verb); setPhase("play"); return true; }
    const done = reply.result, quarry = createQuarry(done.seed), cells = before.cells.slice();
    let whole = before.whole;
    if (cell !== null && verb === "d") {
      const v = quarry.vein[cell];
      cells[cell] = v >= 0 ? { dug: "crystal", kind: VEINS[v].kind, vein: v } : { dug: cell === quarry.relic ? "relic" : "earth", glow: glowAt(quarry, cell), glint: glintAt(quarry, cell) };
      whole = before.whole.map((w, i) => w || (i === v && cells.filter((c) => c.vein === v).length === VEINS[v].length));
    }
    const after: HuntFaceView = { ...before, cells, whole, oil: done.oil, crystals: done.crystals, left: quarry.crystals - done.crystals, kept: done.kept, relic: done.relic, actions: done.ticks };
    setFace(after);
    if (cell !== null && verb === "d") show(before, after, cell, verb);
    g.reveal = quarry; setSel(null); setResult(done); setPhase("result");
    return true;
  }, [setFace, setPhase, setSel, show]);
  const dig = useCallback(() => { const at = live.current.sel; if (at !== null) void send("d" + at); }, [send]);
  const chime = useCallback(() => { const at = live.current.sel; if (at !== null) void send("c" + at); }, [send]);
  const pause = useCallback(() => {
    const g = live.current;
    if (g.phase === "play" && g.face.actions > 0) setPhase("pause");
    else if (g.phase === "play" || g.phase === "result" || g.phase === "failed") leave.current();
  }, [setPhase]);

  useEffect(() => {
    board.current?.focus({ preventScroll: true });
    const host = board.current?.closest("dialog");
    host?.addEventListener("gvg:pause", pause);
    return () => host?.removeEventListener("gvg:pause", pause);
  }, [pause]);

  useEffect(() => {
    const g = live.current, el = canvas.current!, ctx = el.getContext("2d")!;
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let raf = 0;
    const fit = () => {
      const box = el.getBoundingClientRect(), ratio = Math.min(2, devicePixelRatio || 1);
      el.width = Math.max(1, Math.round(box.width * ratio)); el.height = Math.max(1, Math.round(box.height * ratio));
      view.current = layoutHunt(el.width, el.height);
    };
    const watch = new ResizeObserver(fit);
    watch.observe(el);
    fit();
    const frame = (now: number) => {
      while (g.stage.fx.length && !huntFxAlive(g.stage.fx[0], now)) g.stage.fx.shift();
      drawHunt(ctx, view.current, g.face, g.stage, now, g.phase === "result" ? null : g.sel, calm, g.reveal);
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    const qa = window as unknown as { __hunt?: unknown };
    const where = (cell: number) => {
      const box = el.getBoundingClientRect(), [x, y] = centreOf(view.current, cell), scale = box.width / el.width;
      return { x: box.left + x * scale, y: box.top + y * scale };
    };
    try { if (localStorage.getItem("gotchiverse-qa")) qa.__hunt = { face: () => g.face, phase: () => g.phase, send, where, HUNT, VEINS }; } catch { /* storage may be closed */ }
    return () => { cancelAnimationFrame(raf); watch.disconnect(); delete qa.__hunt; };
  }, [send]);

  const playing = phase === "play" || phase === "wait", c = sel !== null ? face.cells[sel] : null, open = !!c && !c.rock && !c.dug;
  const carried = sum(face.kept), won = result ? HUNT_KINDS.filter((kind) => result.gained[kind] > 0) : [];

  return <div className="gvg-frame gvh-frame" data-phase={phase}
    onKeyDown={(event) => {
      if (event.metaKey || event.ctrlKey || event.altKey || phase !== "play") return;
      const onButton = event.target instanceof Element && !!event.target.closest("button"), move = STEPS[event.key], key = event.key.toLowerCase();
      if (move) {
        const at = sel ?? Math.floor(HUNT.size / 2) * HUNT.size + Math.floor(HUNT.size / 2) - move[0] - move[1] * HUNT.size;
        const col = Math.max(0, Math.min(HUNT.size - 1, (at % HUNT.size) + move[0])), row = Math.max(0, Math.min(HUNT.size - 1, Math.floor(at / HUNT.size) + move[1]));
        event.preventDefault(); setSel(row * HUNT.size + col);
      } else if ((event.key === "Enter" || event.key === " " || key === "d") && !onButton) { event.preventDefault(); if (open) dig(); }
      else if (key === "c") { event.preventDefault(); if (sel !== null && face.chimes > 0) chime(); }
      else if (key === "x") { event.preventDefault(); pause(); }
    }}>
    <header className="gvg-hud gvh-hud">
      <button className="gvg-icon" onClick={pause} aria-label={playing && face.actions > 0 ? ft("Pause") : ft("Leave the game")}>{playing && face.actions > 0 ? <Pause size={22} weight="fill" /> : <SignOut size={22} />}</button>
      <div className="gvh-oil" role="img" aria-label={plural(face.oil, "dig", "digs")} data-low={face.oil <= 2 || undefined}><Flame size={20} weight="fill" /><b>{face.oil}</b><small>{face.oil === 1 ? ft("dig") : ft("digs")}</small></div>
      <div className="gvh-chimes" role="img" aria-label={ftf("{0} left", face.chimes)}>
        {Array.from({ length: HUNT.chimes }, (_, n) => <BellRinging key={n} size={20} weight="fill" data-rung={n >= face.chimes || undefined} />)}
      </div>
      <div className="gvg-row"><b>{ftf("{0} of {1} crystals", face.crystals, face.crystals + face.left)}</b>
        <small title={face.relic ? ftf("Found: {0}", face.relic) : face.seeker ? ftf("Keepsake for {0}", face.seeker) : ft("And one lost thing")}>
          {face.relic ? ftf("Found: {0}", face.relic) : face.seeker ? ftf("Keepsake for {0}", face.seeker.split(" ")[0]) : ft("And one lost thing")}</small></div>
      <div className="gvg-purse" aria-label={ft("Shards you carry")}>
        {HUNT_KINDS.map((kind) => <span key={kind} title={NAMES[kind]}><i style={{ background: SHARD_COLOUR[kind] }} aria-hidden="true" /><b>{face.kept[kind]}</b><small>{NAMES[kind]}</small></span>)}
      </div>
    </header>
    <p className="sr-only" role="status">{said}</p>
    <div className="gvg-board" ref={board} tabIndex={-1}
      onPointerUp={(event) => {
        if (phase !== "play" || !(event.target instanceof HTMLCanvasElement)) return;
        const box = event.target.getBoundingClientRect(), scale = event.target.width / box.width;
        const at = cellAt(view.current, (event.clientX - box.left) * scale, (event.clientY - box.top) * scale);
        if (at === null) { setSel(null); return; }
        if (face.cells[at].rock) { setSel(null); setWords(ft("A boulder")); return; }
        if (at === sel && !face.cells[at].dug) dig();
        else setSel(at);
      }}>
      <canvas ref={canvas} aria-label={ft("The quarry: six rows of six cells")} />
      {phase === "play" && face.actions === 0 && sel === null && <div className="gvg-card gvg-ready">
        <b>{ft("Read the quarry")}</b>
        <p>{ft("Tap a cell, then dig it or ring a chime over it. Dug earth glows with the number of crystals in the eight cells around it.")}</p>
        <small>{ft("Veins run straight and never touch along a side. Nothing you dig is ever lost.")}</small>
        <small className="gvw-keys">{ft("Keys: the arrows move, Enter or D digs, C rings a chime, X climbs out.")}</small>
      </div>}
      {phase === "pause" && <div className="gvg-card" role="alertdialog" aria-label={ft("Paused")}>
        <b>{ft("A breath of cool air")}</b>
        <p>{plural(face.oil, "dig", "digs")} · {carried}</p>
        <div className="gvg-actions">
          <button className="primary-button" autoFocus onClick={() => { setPhase("play"); board.current?.focus({ preventScroll: true }); }}><Play size={18} weight="fill" />{ft("Keep digging")}</button>
          <button className="secondary-button" onClick={() => { setPhase("play"); void send("x"); }}><Ladder size={18} />{ft("Climb out")}</button>
        </div>
      </div>}
      {phase === "failed" && <div className="gvg-card" role="alert">
        <b>{ft("The quarry is closed")}</b>
        <p>{words}</p>
        <div className="gvg-actions"><button className="secondary-button" autoFocus onClick={onClose}>{ft("Back to the world")}</button></div>
      </div>}
    </div>
    {phase === "result" && result && <div className="gvg-card gvg-result gvh-result" role="status">
      <small>{result.record ? ft("A new best") : ftf("Best {0}", Math.max(best, result.score))}</small>
      <b>{ft(ENDING[result.cause][0])}</b>
      <p>{ft(ENDING[result.cause][1])}</p>
      <dl><div><dt>{ft("Crystals")}</dt><dd>{result.crystals}</dd></div><div><dt>{ft("Veins whole")}</dt><dd>{result.veins}</dd></div><div><dt>{ft("Score")}</dt><dd>{result.score}</dd></div></dl>
      {won.length > 0 && <div className="gvg-won" aria-label={ft("Alchemica won")}>{won.map((kind) => <span key={kind}><i style={{ background: SHARD_COLOUR[kind] }} aria-hidden="true" />+{result.gained[kind]} {NAMES[kind]}</span>)}</div>}
      {won.length === 0 && result.unpaid === 0 && <p className="gvg-fine">{ft("No shards came home this time.")}</p>}
      {result.relic && <p className="gvg-fine">{ftf("You also brought up {0}.", result.relic)}</p>}
      {result.errand && <p className="gvg-fine gvh-errand">{result.errand}</p>}
      {result.unpaid > 0 && <p className="gvg-fine">{ftf("Your satchel is full for today, so {0} stayed in the quarry.", result.unpaid)}</p>}
      <div className="gvg-actions">
        <button className="primary-button" autoFocus disabled={starting} onClick={onAgain}><Play size={18} weight="fill" />{ft("Hunt again")}</button>
        <button className="secondary-button" onClick={onClose}>{ft("Back to the world")}</button>
      </div>
      {notice && !starting && <p className="gvg-fine" role="alert">{notice}</p>}
    </div>}
    {phase !== "result" && <div className="gvh-under">
      <p className="gvh-words" aria-hidden="true">{phase === "wait" ? (live.current.pending[0] === "c" ? ft("The chime rings…") : ft("Digging…")) : words || ft("Five veins sleep in this quarry.")}</p>
      <ul className="gvh-veins" aria-label={ft("The five veins")}>
        {VEINS.map((vein, v) => <li key={v} data-whole={face.whole[v] || undefined} aria-label={NAMES[vein.kind] + " · " + vein.length}>
          {Array.from({ length: vein.length }, (_, n) => <i key={n} style={{ background: SHARD_COLOUR[vein.kind] }} />)}<small>{NAMES[vein.kind]}</small>
        </li>)}
      </ul>
    </div>}
    {phase !== "result" && <div className="gvh-bar" data-kind={sel === null ? "quarry" : "cell"} aria-hidden={phase === "pause" || phase === "failed" || undefined}>
      {sel === null ? <>
        <p className="gvh-tip"><Shovel size={20} weight="fill" /><span><b>{ft("Choose a cell")}</b><small>{ft("Tap it once to take it in hand, twice to dig")}</small></span></p>
        <button className="gvh-out" disabled={phase !== "play" || face.actions === 0} onClick={pause}><Ladder size={22} /><span><b>{ft("Climb out")}</b><small>{carried ? String(carried) : ft("With nothing yet")}</small></span></button>
      </> : <>
        <button className="gvh-dig" disabled={phase !== "play" || !open} onClick={dig}><Shovel size={22} weight="fill" /><span><b>{open ? ft("Dig here") : c?.dug ? ft("Already dug") : ft("A boulder")}</b><small>{open ? plural(face.oil, "dig", "digs") : ft("Try another cell")}</small></span></button>
        <button disabled={phase !== "play" || face.chimes === 0} onClick={chime}><BellRinging size={22} weight="fill" /><span><b>{ft("Ring a chime")}</b><small>{face.chimes ? ftf("{0} left, free", face.chimes) : ft("None left")}</small></span></button>
        <button className="gvh-side" aria-label={ft("Let go of this cell")} onClick={() => setSel(null)}><X size={22} /></button>
      </>}
    </div>}
  </div>;
}
