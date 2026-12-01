// Gate Siege on the screen: the defence of one gate of the Great Portal, played over the
// world on the Guild's stage. The browser plays from the server's seed and setup with the
// shared engine (server/layer/siege-game.mjs), records every order and sends them home; the
// result shown at the end is the one the server replayed. The same stage serves the practice
// gate of the Guild games and a real gate in the Great Battle.
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowFatLinesUp, Bank as BankIcon, Cube, FastForward, Heart, Lightning, Megaphone, Pause, Play, ShieldStar, SignOut, Trash, X } from "@phosphor-icons/react";
import {
  FOES, PORTAL, RIFT, SIEGE, SIEGE_KINDS, TOWERS, canOrder, centreOf, costOf, createRun, encodeOrders, fundsOf, order, pathOf, refundOf, refusal, step,
  type SiegeCost, type SiegeEvent, type SiegeOrder, type SiegePurse, type SiegeRecord, type SiegeRun, type SiegeSetup, type SiegeTowerType,
} from "../../../server/layer/siege-game.mjs";
import type { Alchemica } from "../../../server/layer/gotchiverse-finds.mjs";
import { fieldText as ft, fieldFormat as ftf } from "../field-text";
import { GameStage } from "./GameStage";
import { SHARD_COLOUR } from "./hop-art";
import { TOWER_COLOUR, createSiegeArt, drawSiege, fieldAt, fxAlive, layoutSiege, pointOf, type SiegeStageState, type SiegeView } from "./siege-art";
import "./games.css";
import "./siege.css";

type Phase = "ready" | "play" | "pause" | "settle" | "result" | "failed";
export type SiegeOutcome = { cause: "dawn" | "fallen"; waves: number; hearts: number; score: number; record?: boolean; message?: string };
type Finish = (orders: string) => Promise<{ result: SiegeOutcome; error?: undefined } | { result?: undefined; error: string }>;
const NAMES: Record<Alchemica, string> = { fud: "FUD", fomo: "FOMO", alpha: "ALPHA", kek: "KEK" };
const SHORT: Record<SiegeTowerType, string> = { thrower: "Thrower", burner: "Burner", prism: "Prism", chime: "Chime" };
const LETTER: Record<SiegeTowerType, "t" | "b" | "p" | "c"> = { thrower: "t", burner: "b", prism: "p", chime: "c" };
const FAMILIES: SiegeTowerType[] = ["thrower", "burner", "prism", "chime"];
const STEPS: Record<string, [number, number]> = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };
const sum = (purse: SiegePurse) => SIEGE_KINDS.reduce((n, kind) => n + purse[kind], 0);
const words = (cost: SiegeCost) => SIEGE_KINDS.filter((kind) => cost[kind]).map((kind) => cost[kind] + " " + NAMES[kind]).join(", ");
const WHY: Record<string, string> = { closes: "It would close the way", trodden: "A Lickquidator walks here", funds: "Not enough Alchemica", taken: "Something stands there", cell: "Nothing can be built there" };
const hudOf = (run: SiegeRun) => ({
  hearts: run.hearts, shield: run.shield, wave: run.wave, held: run.held, resting: run.resting, bolt: run.tick >= run.boltAt,
  wait: run.wave < SIEGE.waves ? Math.max(0, Math.ceil(((run.nextAt - run.tick) * SIEGE.tickMs) / 1000)) : 0,
  foes: run.foes.length + run.queue.length, purse: { ...run.purse }, bank: sum(run.bank), funds: fundsOf(run), path: pathOf(run).length - 1,
});
function foeNear(run: SiegeRun, col: number, row: number) {
  const x = (col - 0.5) * 1000, z = (row - 0.5) * 1000;
  return run.foes.some((f) => (f.x - x) ** 2 + (f.z - z) ** 2 <= 800 * 800);
}

function Cost({ cost, funds, gain }: { cost: SiegeCost; funds: SiegePurse; gain?: boolean }) {
  return <span className="gvw-cost">
    {SIEGE_KINDS.filter((kind) => cost[kind]).map((kind) => <span key={kind} data-short={(!gain && funds[kind] < (cost[kind] ?? 0)) || undefined}>
      <i style={{ background: SHARD_COLOUR[kind] }} aria-hidden="true" />{gain ? "+" : ""}{cost[kind]} {NAMES[kind]}
    </span>)}
    {!SIEGE_KINDS.some((kind) => cost[kind]) && <span>{ft("nothing")}</span>}
  </span>;
}

export function SiegeStage(props: {
  mode: "practice" | "battle";
  round: { id: string; seed: number; setup?: SiegeSetup };
  best?: number;
  starting: boolean; notice: string;
  onFinish: Finish; onAgain?: () => void; onClose: () => void;
}) {
  return <GameStage label={props.mode === "battle" ? ft("The Great Battle") : ft("Gate Siege")}><SiegeRound key={props.round.id} {...props} /></GameStage>;
}

function SiegeRound({ mode, round, best = 0, starting, notice, onFinish, onAgain, onClose }: Parameters<typeof SiegeStage>[0]) {
  const battle = mode === "battle";
  const canvas = useRef<HTMLCanvasElement>(null), board = useRef<HTMLDivElement>(null), view = useRef<SiegeView>(layoutSiege(1, 1));
  const game = useRef<{ run: SiegeRun; orders: SiegeRecord[]; acc: number; phase: Phase; fast: boolean; sel: number | null; stage: SiegeStageState }>(null!);
  if (!game.current) {
    const run = createRun(round.seed, battle ? round.setup : { practice: true });
    game.current = { run, orders: [], acc: 0, phase: "ready", fast: false, sel: null, stage: { fx: [], shake: 0, path: pathOf(run), prev: new Map() } };
  }
  const [phase, setPhaseState] = useState<Phase>("ready"), [hud, setHud] = useState(() => hudOf(game.current.run));
  const [sel, setSelState] = useState<number | null>(null), [fast, setFastState] = useState(false), [said, setSaid] = useState("");
  const [result, setResult] = useState<SiegeOutcome | null>(null), [note, setNote] = useState(""), [why, setWhy] = useState("");
  const setPhase = useCallback((next: Phase) => { game.current.phase = next; setPhaseState(next); }, []);
  const cursor = useRef<number | null>(null);
  const setSel = useCallback((next: number | null) => { game.current.sel = next; if (next !== null) cursor.current = next; setSelState(next); setWhy(""); }, []);
  const finish = useRef(onFinish), leave = useRef(onClose);
  finish.current = onFinish; leave.current = onClose;

  const settle = useCallback(async () => {
    setPhase("settle"); setNote(""); setSel(null);
    const reply = await finish.current(encodeOrders(game.current.orders));
    if (reply.error !== undefined) { setNote(reply.error); setPhase("failed"); }
    else { setResult(reply.result); setPhase("result"); }
  }, [setPhase, setSel]);

  const show = useCallback((events: SiegeEvent[], now: number) => {
    const g = game.current, fx = g.stage.fx;
    const banner = (label: string, at: number) => {
      for (let i = fx.length - 1; i >= 0; i--) if (fx[i].kind === "banner") fx.splice(i, 1);
      fx.push({ kind: "banner", text: label, at }); setSaid(label);
    };
    for (const event of events) {
      if (event.type === "shot") fx.push({ kind: "shot", from: centreOf(event.cell), to: event.at, tower: event.tower, blast: event.blast, at: now });
      else if (event.type === "bolt") fx.push({ kind: "bolt", to: event.at, at: now });
      else if (event.type === "kill") fx.push({ kind: "poof", where: event.at, spoil: event.spoil, at: now });
      else if (event.type === "raise" || event.type === "sharpen") fx.push({ kind: "ring", where: centreOf(event.cell), colour: TOWER_COLOUR[event.tower], at: now });
      else if (event.type === "stone" || event.type === "unstone" || event.type === "dismiss") {
        fx.push({ kind: "ring", where: centreOf(event.cell), colour: "#f4eaff", at: now });
        g.stage.path = pathOf(g.run);
      } else if (event.type === "leak") {
        fx.push({ kind: "text", where: centreOf(PORTAL), text: "−" + FOES[event.foe].bite, colour: "#ff4f7b", at: now });
        g.stage.shake = now + 240;
        navigator.vibrate?.(40);
      } else if (event.type === "shield") fx.push({ kind: "text", where: centreOf(PORTAL), text: ft("The Shield"), colour: "#ecd4ff", at: now });
      else if (event.type === "wave") banner(ftf("Wave {0} of {1}", event.wave, SIEGE.waves), now);
      else if (event.type === "held" && event.wave % 5 === 0) banner(ftf("Wave {0} of {1}", event.wave, SIEGE.waves), now);
    }
  }, []);
  const give = useCallback((command: SiegeOrder) => {
    const g = game.current;
    if (g.phase === "ready") setPhase("play");
    if (g.phase !== "play") return false;
    const events = order(g.run, command);
    if (!events) { setWhy(ft(WHY[refusal(g.run, command)] ?? "")); return false; }
    g.orders.push([g.run.tick, ...command] as SiegeRecord);
    show(events, performance.now());
    setHud(hudOf(g.run));
    return true;
  }, [setPhase, show]);
  const bolt = useCallback((cell: number) => {
    const g = game.current;
    if (give(["z", cell]) || g.phase !== "play") return;
    g.stage.fx.push({ kind: "text", where: centreOf(cell), text: ft("Recharging"), colour: "#9fdfff", at: performance.now() });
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
    const g = game.current, el = canvas.current!, ctx = el.getContext("2d")!, art = createSiegeArt();
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let raf = 0, last = performance.now(), shown = "";
    const fit = () => {
      const box = el.getBoundingClientRect(), ratio = Math.min(2, devicePixelRatio || 1);
      el.width = Math.max(1, Math.round(box.width * ratio)); el.height = Math.max(1, Math.round(box.height * ratio));
      view.current = layoutSiege(el.width, el.height);
    };
    const watch = new ResizeObserver(fit);
    watch.observe(el);
    fit();
    const frame = (now: number) => {
      const dt = Math.min(200, now - last), run = g.run;
      last = now;
      if (g.phase === "play") {
        g.acc += dt * (g.fast ? 2 : 1);
        while (g.acc >= SIEGE.tickMs && !run.over) {
          g.acc -= SIEGE.tickMs;
          g.stage.prev = new Map(run.foes.map((f) => [f.id, [f.x, f.z]]));
          show(step(run), now);
        }
        if (run.over) void settle();
        const next = JSON.stringify(hudOf(run));
        if (next !== shown) { shown = next; setHud(hudOf(run)); }
      }
      while (g.stage.fx.length && !fxAlive(g.stage.fx[0], now)) g.stage.fx.shift();
      drawSiege(ctx, view.current, art, run, g.stage, now, g.phase === "play" ? g.acc / SIEGE.tickMs : 1, g.sel, calm);
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    const qa = window as unknown as { __siege?: unknown };
    const where = (col: number, row: number) => {
      const box = el.getBoundingClientRect(), [x, y] = pointOf(view.current, col, row), scale = box.width / el.width;
      return { x: box.left + x * scale, y: box.top + y * scale };
    };
    try { if (localStorage.getItem("gotchiverse-qa")) qa.__siege = { run: g.run, give, canOrder, where, SIEGE, phase: () => g.phase, orders: g.orders, fast: (on: boolean) => { g.fast = on; setFastState(on); } }; } catch { /* storage may be closed */ }
    return () => { cancelAnimationFrame(raf); watch.disconnect(); delete qa.__siege; };
  }, [settle, show, give]);

  const run = game.current.run, live = phase === "ready" || phase === "play";
  const tower = sel !== null ? run.towers.get(sel) : undefined, stone = sel !== null && run.stones.has(sel), ends = sel === RIFT || sel === PORTAL;
  const next = tower && tower.level < SIEGE.topLevel ? TOWERS[tower.type].levels[tower.level] : null;
  const refused = sel !== null && !tower && !stone && !ends ? refusal(run, ["k", sel]) : "", stoneWhy = refused === "closes" ? ft("It would close the way") : refused === "trodden" ? ft("A Lickquidator walks here") : "";
  const can = (command: SiegeOrder) => live && canOrder(run, command);
  const build = (type: SiegeTowerType) => { if (sel !== null && give([LETTER[type], sel])) setSel(null); };
  const lay = () => { if (sel !== null && give(["k", sel])) setSel(null); };
  const primary = () => {
    if (sel === null) { if (hud.resting) give(["n"]); return; }
    if (ends) bolt(sel); else if (tower) give(["u", sel]); else if (stone) build("thrower"); else lay();
  };

  return <div className="gvg-frame gvw-frame gvs-frame" data-phase={phase}
    onKeyDown={(event) => {
      if (event.metaKey || event.ctrlKey || event.altKey || !live) return;
      const onButton = event.target instanceof Element && !!event.target.closest("button"), move = STEPS[event.key], key = event.key.toLowerCase();
      if (move) {
        const [dx, dy] = view.current.flip ? [move[1], move[0]] : move, at = sel ?? cursor.current ?? 6 * SIEGE.cols + 4 - dx - dy * SIEGE.cols;
        const col = Math.max(0, Math.min(SIEGE.cols - 1, (at % SIEGE.cols) + dx)), row = Math.max(0, Math.min(SIEGE.rows - 1, Math.floor(at / SIEGE.cols) + dy));
        event.preventDefault(); if (phase === "ready") setPhase("play"); setSel(row * SIEGE.cols + col);
      } else if (event.key === "Enter" && !onButton) { event.preventDefault(); primary(); }
      else if (event.key === " " && !onButton) { event.preventDefault(); const at = sel ?? cursor.current; if (at !== null) bolt(at); }
      else if (key === "b" && sel !== null) { event.preventDefault(); lay(); }
      else if (["1", "2", "3", "4"].includes(key) && sel !== null) { event.preventDefault(); build(FAMILIES[Number(key) - 1]); }
      else if (key === "u" && sel !== null) { event.preventDefault(); give(["u", sel]); }
      else if (key === "s" && sel !== null) { event.preventDefault(); if (give(["s", sel])) setSel(null); }
      else if (key === "n") { event.preventDefault(); give(["n"]); }
    }}>
    <header className="gvg-hud">
      <button className="gvg-icon" onClick={pause} aria-label={phase === "play" ? ft("Pause") : ft("Leave the game")}>{phase === "play" ? <Pause size={22} weight="fill" /> : <SignOut size={22} />}</button>
      <div className="gvg-hearts gvw-hearts" role="img" aria-label={ft("Hearts") + ": " + hud.hearts}>
        <Heart size={20} weight="fill" /><b>{hud.hearts}</b>{hud.shield > 0 && <span className="gvs-shield"><ShieldStar size={16} weight="fill" />{hud.shield}</span>}
      </div>
      <div className="gvg-purse" aria-label={ft("The purse of the defence")}>
        {SIEGE_KINDS.map((kind) => <span key={kind} title={NAMES[kind]}><i style={{ background: SHARD_COLOUR[kind] }} aria-hidden="true" /><b>{hud.purse[kind]}</b><small>{NAMES[kind]}</small></span>)}
      </div>
      {battle ? <div className="gvg-safe gvs-bank" aria-label={ft("Safe in the bank") + ": " + hud.bank}><BankIcon size={16} weight="fill" /><b>{hud.bank}</b></div>
        : <div className="gvg-safe gvs-bank" aria-label={ft("A practice gate: the Guild's purse only")}>{ft("Practice")}</div>}
      <div className="gvg-row"><b>{hud.wave ? ftf("Wave {0} of {1}", hud.wave, SIEGE.waves) : ft("Lay your stones")}</b>
        <small>{hud.wave < SIEGE.waves ? (hud.wave ? ftf("Next wave in {0} s", hud.wait) : ftf("The first wave in {0} s", hud.wait)) : hud.foes ? ftf("{0} left", hud.foes) : ft("The field is clear")} · {ftf("way {0} steps", hud.path)}</small></div>
    </header>
    <p className="sr-only" role="status">{said}</p>
    <div className="gvg-board" ref={board} tabIndex={-1}
      onPointerUp={(event) => {
        if (!live || !(event.target instanceof HTMLCanvasElement)) return;
        const box = event.target.getBoundingClientRect(), scale = event.target.width / box.width;
        const at = fieldAt(view.current, (event.clientX - box.left) * scale, (event.clientY - box.top) * scale);
        if (!at) { setSel(null); return; }
        const cell = Math.floor(at[1]) * SIEGE.cols + Math.floor(at[0]);
        if (phase === "play" && foeNear(run, at[0], at[1])) { setSel(null); bolt(cell); }
        else { if (phase === "ready") setPhase("play"); setSel(sel === cell ? null : cell); }
      }}>
      <canvas ref={canvas} aria-label={ft("The field before your gate of the Great Portal")} />
      {phase === "ready" && <div className="gvg-card gvg-ready">
        <b>{battle ? ft("Hold your gate") : ft("Practice at the gate")}</b>
        <p>{ft("Tap the ground to lay a stone or raise a tower. The Lickquidators walk the shortest way left open, so a maze of stones makes their walk long. Tap a Lickquidator to hurl a spirit bolt.")}</p>
        <small>{battle ? ft("Towers are paid from the purse of the defence first, then from your bank.") : ft("A practice gate has the Guild’s purse only and pays nothing.")}</small>
        <small className="gvw-keys">{ft("Keys: arrows move, B a stone, 1 to 4 a tower, U upgrades, S dismisses, Space a bolt, N calls the wave.")}</small>
      </div>}
      {phase === "pause" && <div className="gvg-card" role="alertdialog" aria-label={ft("Paused")}>
        <b>{ft("The Lickquidators wait")}</b>
        <p>{battle ? ft("Leave now and this gate must begin again from the first wave. A gate left unfinished when the raid ends counts as broken.") : ft("Leave now and this practice is forgotten.")}</p>
        <div className="gvg-actions">
          <button className="primary-button" autoFocus onClick={() => { setPhase("play"); board.current?.focus({ preventScroll: true }); }}><Play size={18} weight="fill" />{ft("Back to the gate")}</button>
          <button className="secondary-button" onClick={onClose}><SignOut size={18} />{ft("Leave the gate")}</button>
        </div>
      </div>}
      {phase === "settle" && <div className="gvg-card" role="status"><b>{battle ? ft("The heralds count the gates…") : ft("The Guild reads your defence…")}</b></div>}
      {phase === "failed" && <div className="gvg-card" role="alert">
        <b>{ft("The Guild could not read this defence")}</b>
        <p>{note}</p>
        <div className="gvg-actions">
          <button className="primary-button" autoFocus onClick={() => void settle()}>{ft("Try again")}</button>
          <button className="secondary-button" onClick={onClose}>{ft("Leave the gate")}</button>
        </div>
      </div>}
      {phase === "result" && result && <div className="gvg-card gvg-result" role="status">
        {!battle && <small>{result.record ? ft("A new best") : ftf("Best {0}", Math.max(best, result.score))}</small>}
        <b>{result.cause === "dawn" ? ft("Your gate holds") : ft("Your gate is broken")}</b>
        <p>{battle ? result.message : result.cause === "dawn" ? ft("Twenty waves broke on your maze. The Great Battle will find you ready.") : ft("The Lickquidators broke through. Lay a longer maze and try again.")}</p>
        <dl><div><dt>{ft("Waves")}</dt><dd>{result.waves}</dd></div><div><dt>{ft("Hearts")}</dt><dd>{result.hearts}</dd></div><div><dt>{ft("Score")}</dt><dd>{result.score}</dd></div></dl>
        {!battle && <p className="gvg-fine">{ft("A practice gate pays nothing.")}</p>}
        <div className="gvg-actions">
          {!battle && onAgain && <button className="primary-button" autoFocus disabled={starting} onClick={onAgain}><Play size={18} weight="fill" />{ft("Practice again")}</button>}
          <button className={battle ? "primary-button" : "secondary-button"} autoFocus={battle} onClick={onClose}>{battle ? ft("Back to the hall") : ft("Back to the world")}</button>
        </div>
        {notice && !starting && <p className="gvg-fine" role="alert">{notice}</p>}
      </div>}
    </div>
    <div className="gvw-bar gvs-bar" data-kind={sel === null ? "watch" : tower ? "tower" : ends ? "end" : "cell"} aria-hidden={!live}>
      {sel === null ? <>
        {hud.resting && hud.wave < SIEGE.waves
          ? <button className="gvw-call" disabled={!live} onClick={primary}><Megaphone size={22} weight="fill" /><span><b>{ftf("Call wave {0}", hud.wave + 1)}</b><small>{ftf("It comes by itself in {0} s", hud.wait)}</small></span></button>
          : <p className="gvw-tip"><Lightning size={20} weight="fill" data-ready={hud.bolt || undefined} /><span><b>{hud.bolt ? ft("Your bolt is ready") : ft("Your bolt recharges")}</b><small>{ft("Tap a Lickquidator to hurl it")}</small></span></p>}
        <button className="gvw-side" aria-pressed={fast} aria-label={ft("Double pace")} disabled={!live} onClick={() => { game.current.fast = !fast; setFastState(!fast); }}><FastForward size={22} weight={fast ? "fill" : "regular"} /><small>{fast ? "2×" : "1×"}</small></button>
      </> : ends ? <>
        <button disabled={!can(["z", sel])} onClick={() => bolt(sel)}><Lightning size={20} weight="fill" /><span><b>{ft("Hurl a bolt here")}</b><small>{hud.bolt ? ft("Slows and harms") : ft("Recharging")}</small></span></button>
        <button className="gvw-side" aria-label={ft("Let go of this cell")} onClick={() => setSel(null)}><X size={22} /></button>
      </> : tower ? <>
        <button disabled={!can(["u", sel])} onClick={() => give(["u", sel])} aria-label={next ? ftf("Level {0}", tower.level + 1) + " · " + words(next.cost) : ft("Top level")}>
          <ArrowFatLinesUp size={20} weight="fill" /><span><b>{next ? ftf("Level {0}", tower.level + 1) : ft("Top level")}</b>{next && <Cost cost={next.cost} funds={hud.funds} />}</span></button>
        <button disabled={!live} onClick={() => { if (give(["s", sel])) setSel(null); }} aria-label={ft("Dismiss") + " · " + (words(refundOf(tower)) || ft("nothing"))}>
          <Trash size={20} /><span><b>{ft("Dismiss")}</b><Cost cost={refundOf(tower)} funds={hud.funds} gain /></span></button>
        <button className="gvw-side" aria-label={ft("Let go of this cell")} onClick={() => setSel(null)}><X size={22} /></button>
      </> : <>
        {stone
          ? <button disabled={!live} onClick={() => { if (give(["s", sel])) setSel(null); }} aria-label={ft("Take the stone away")}><Trash size={20} /><span><b>{ft("Take away")}</b><small>{ft("The way opens")}</small></span></button>
          : <button disabled={!can(["k", sel])} onClick={lay} aria-label={ft("Stone") + " · " + words(SIEGE.stone) + (stoneWhy ? ". " + stoneWhy : "")}><Cube size={20} weight="fill" /><span><b>{ft("Stone")}</b>{stoneWhy ? <small data-why>{stoneWhy}</small> : <Cost cost={SIEGE.stone} funds={hud.funds} />}</span></button>}
        {FAMILIES.map((type) => <button key={type} disabled={!can([LETTER[type], sel])} onClick={() => build(type)} aria-label={ft(SHORT[type]) + " · " + words(costOf(run, [LETTER[type], sel]) ?? {})}>
          <i className="gvw-swatch" style={{ background: TOWER_COLOUR[type] }} aria-hidden="true" /><span><b>{ft(SHORT[type])}</b><Cost cost={costOf(run, [LETTER[type], sel]) ?? {}} funds={hud.funds} /></span></button>)}
        <button className="gvw-side" aria-label={ft("Let go of this cell")} onClick={() => setSel(null)}><X size={22} /></button>
      </>}
      {why && sel !== null && <p className="gvs-why" role="status">{why}</p>}
    </div>
  </div>;
}
