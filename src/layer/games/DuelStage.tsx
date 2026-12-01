// Aarena Duel on the screen: a full-view stage over the world. The browser
// fights the duel from the server's seed with the shared engine
// (server/layer/duel-game.mjs), writes down every change of the keys and sends
// them home; the result shown at the end is the one the server replayed and booked.
import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { ArrowLeft, CaretRight, Crown, Drop, Lock, Pause, Play, Shield, SignOut, Snowflake, Sparkle, Sword, TrendDown, Wind } from "@phosphor-icons/react";
import {
  BOONS, CLASSES, CLASS_IDS, DUEL, DUEL_KINDS, KEY, MOVE, RIVALS, SPELLS, ULTS, botKeys, createRun, dodgeReady, encodeDuel, pick, rivalOf, spellReady, step,
  type DuelClass, type DuelEntry, type DuelEvent, type DuelFighter, type DuelRun, type DuelSetup, type DuelSpell,
} from "../../../server/layer/duel-game.mjs";
import type { DuelGameResult, GameRound } from "../../../server/layer/gotchiverse-games.mjs";
import type { Alchemica } from "../../../server/layer/gotchiverse-finds.mjs";
import { fieldText as ft, fieldFormat as ftf } from "../field-text";
import { GameStage } from "./GameStage";
import { SHARD_COLOUR } from "./hop-art";
import { SIDE_COLOUR, createDuelScene, pastOf, type DuelPast, type DuelScene } from "./duel-scene";
import "./games.css";

type Phase = "setup" | "play" | "fallen" | "break" | "pause" | "settle" | "result" | "failed";
type Card = "ready" | "path" | "spell" | "rival";
type Act = "strike" | "block" | "dodge" | "spell" | "ult";
type Finish = (moves: string) => Promise<{ result: DuelGameResult; error?: undefined } | { result?: undefined; error: string }>;
const ACTS: Act[] = ["strike", "block", "dodge", "spell", "ult"];
const NAMES: Record<Alchemica, string> = { fud: "FUD", fomo: "FOMO", alpha: "ALPHA", kek: "KEK" };
const WALK: Record<string, [number, number]> = { d: [1, 0], arrowright: [1, 0], a: [-1, 0], arrowleft: [-1, 0], w: [0, 1], arrowup: [0, 1], s: [0, -1], arrowdown: [0, -1] };
const PRESS: Record<string, Act> = { j: "strike", k: "block", l: "dodge", " ": "dodge", i: "spell", o: "ult" };
const STORE = "gotchiverse-duel-kit";
const MARKS = { bleed: ["Bleeding", Drop, "#ff5d73"], slow: ["Slowed", Snowflake, "#8fd3ff"], weak: ["Hexed", TrendDown, "#c06bff"] } as const;
const SAID: Partial<Record<DuelEvent["type"], [string, string]>> = {
  blocked: ["Blocked", "#9fdfff"], counter: ["Counter!", "#ffd35a"], broken: ["Guard broken", "#ff7a9a"], dodged: ["Dodged", "#f4eaff"], cut: ["Spell cut", "#ffb36b"],
};

function storedKit(top: number): { setup: DuelSetup; known: boolean } {
  const open = Math.min(RIVALS.length, top + 1);
  try {
    const raw = JSON.parse(localStorage.getItem(STORE) ?? "null") as Partial<DuelSetup> | null, cls = raw?.cls && CLASSES[raw.cls] ? raw.cls : null;
    if (cls && raw?.spell && CLASSES[cls].spells.includes(raw.spell) && Number.isInteger(raw.rival) && raw.rival! >= 1 && raw.rival! <= open) return { setup: { cls, spell: raw.spell, rival: raw.rival! }, known: true };
  } catch { /* storage may be closed */ }
  return { setup: { cls: "ninja", spell: "shuriken", rival: open }, known: false };
}
const marksOf = (run: DuelRun, me: DuelFighter) => (["bleed", "slow", "weak"] as const).filter((mark) => run.tick < me[(mark + "Until") as "bleedUntil"]);
const hudOf = (run: DuelRun) => {
  const [a, b] = run.fighters;
  return {
    hp: [Math.max(0, a.hp), Math.max(0, b.hp)], max: [a.stats.hp, b.stats.hp], ap: [Math.floor(a.ap / 20) * 2, Math.floor(b.ap / 20) * 2],
    wins: [...run.wins], round: run.round, left: Math.max(0, Math.ceil(((DUEL.roundTicks - run.clock) * DUEL.tickMs) / 1000)),
    marks: [marksOf(run, a), marksOf(run, b)], dodge: dodgeReady(run, a), spell: spellReady(run, a),
    ult: a.ultUsed ? "used" : run.clock >= DUEL.ultAfter ? "ready" : "soon", charge: a.state === "charge" ? (a.t >= MOVE.chargeReady ? 2 : 1) : 0,
  };
};

function Side({ who, name, title, hud }: { who: number; name: string; title: string; hud: ReturnType<typeof hudOf> }) {
  return <div className="gvd-side" data-side={who}>
    <span className="gvd-name"><b>{name}</b><small>{title}</small></span>
    <div className="gvd-bar" role="meter" aria-label={ftf("{0}: health", name)} aria-valuemin={0} aria-valuemax={hud.max[who]} aria-valuenow={hud.hp[who]}><i style={{ width: (100 * hud.hp[who]) / hud.max[who] + "%" }} /><b>{hud.hp[who]}</b></div>
    <div className="gvd-bar gvd-spirit" role="meter" aria-label={ftf("{0}: spirit", name)} aria-valuemin={0} aria-valuemax={100} aria-valuenow={hud.ap[who]}><i style={{ width: hud.ap[who] + "%" }} /></div>
    <span className="gvd-marks">{hud.marks[who].map((mark) => { const [label, MarkIcon, colour] = MARKS[mark]; return <MarkIcon key={mark} size={15} weight="fill" color={colour} aria-label={ft(label)} />; })}</span>
  </div>;
}

export function DuelStage(props: {
  round: GameRound; best: number;
  top: number;
  starting: boolean; notice: string;
  onFinish: Finish; onAgain: () => void; onClose: () => void;
}) {
  return <GameStage label={ft("Aarena Duel")}><DuelRound key={props.round.id} {...props} /></GameStage>;
}

function DuelRound({ round, best, top, starting, notice, onFinish, onAgain, onClose }: Parameters<typeof DuelStage>[0]) {
  const canvas = useRef<HTMLCanvasElement>(null), board = useRef<HTMLDivElement>(null), floats = useRef<HTMLDivElement>(null), knob = useRef<HTMLElement>(null), pad = useRef<HTMLDivElement>(null);
  const first = useRef(storedKit(top)).current;
  const [setup, setSetupState] = useState<DuelSetup>(first.setup), [card, setCard] = useState<Card>(first.known ? "ready" : "path");
  const game = useRef<{
    run: DuelRun; setup: DuelSetup; entries: DuelEntry[]; last: number; acc: number; phase: Phase; past: DuelPast; until: number;
    keys: Set<string>; held: Record<Act, boolean>; latch: Record<Act, boolean>;
    stick: [number, number]; way: number; forced: number; pilot: number; scene: DuelScene | null;
  }>(null!);
  if (!game.current) {
    const run = createRun(round.seed, first.setup)!, none = { strike: false, block: false, dodge: false, spell: false, ult: false };
    game.current = { run, setup: first.setup, entries: [], last: 0, acc: 0, phase: "setup", past: pastOf(run), until: 0, keys: new Set(), held: { ...none }, latch: { ...none }, stick: [0, 0], way: 0, forced: 0, pilot: 0, scene: null };
  }
  const [phase, setPhaseState] = useState<Phase>("setup"), [hud, setHud] = useState(() => hudOf(game.current.run));
  const [banner, setBanner] = useState<{ text: string; id: number } | null>(null), [offers, setOffers] = useState<string[] | null>(null);
  const [result, setResult] = useState<DuelGameResult | null>(null), [note, setNote] = useState("");
  const setPhase = useCallback((next: Phase) => { game.current.phase = next; setPhaseState(next); }, []);
  const finish = useRef(onFinish), leave = useRef(onClose);
  finish.current = onFinish; leave.current = onClose;
  const beaten = useRef(top).current, open = Math.min(RIVALS.length, beaten + 1);
  const rival = rivalOf(round.seed, setup.rival)!, cls = CLASSES[setup.cls];

  const choose = useCallback((next: DuelSetup) => {
    const g = game.current;
    if (g.phase !== "setup") return;
    g.setup = next; g.run = createRun(round.seed, next)!; g.past = pastOf(g.run);
    setSetupState(next); setHud(hudOf(g.run));
  }, [round.seed]);
  const letGo = useCallback(() => {
    const g = game.current;
    g.keys.clear(); g.stick = [0, 0]; g.way = 0;
    for (const act of ACTS) g.held[act] = g.latch[act] = false;
    if (knob.current) knob.current.style.translate = "";
  }, []);
  const say = useCallback((text: string) => setBanner((old) => ({ text, id: (old?.id ?? 0) + 1 })), []);
  const settle = useCallback(async () => {
    const g = game.current;
    setPhase("settle"); setNote("");
    const reply = await finish.current(encodeDuel(g.setup, g.entries));
    if (reply.error !== undefined) { setNote(reply.error); setPhase("failed"); return; }
    const next = reply.result.cause === "won" && g.setup.rival === open && open < RIVALS.length ? g.setup.rival + 1 : g.setup.rival;
    try { localStorage.setItem(STORE, JSON.stringify({ ...g.setup, rival: next })); } catch { /* storage may be closed */ }
    setResult(reply.result); setPhase("result");
  }, [open, setPhase]);
  const begin = useCallback(() => {
    const g = game.current;
    if (g.phase !== "setup") return;
    try { localStorage.setItem(STORE, JSON.stringify(g.setup)); } catch { /* storage may be closed */ }
    letGo(); setPhase("play"); say("Round 1");
    board.current?.focus({ preventScroll: true });
  }, [letGo, say, setPhase]);
  const take = useCallback((place: number) => {
    const g = game.current;
    if (g.phase !== "break") return;
    g.entries.push([g.run.tick, "u", place]);
    if (!pick(g.run, place)) { g.entries.pop(); return; }
    g.past = pastOf(g.run); g.scene?.decide(null, performance.now());
    letGo(); setOffers(null); setHud(hudOf(g.run)); setPhase("play"); say("Round " + g.run.round);
    board.current?.focus({ preventScroll: true });
  }, [letGo, say, setPhase]);
  const pause = useCallback(() => {
    const g = game.current;
    if (g.phase === "play") { letGo(); setPhase("pause"); }
    else if (g.phase === "setup" || g.phase === "result" || g.phase === "failed") leave.current();
  }, [letGo, setPhase]);

  const show = useCallback((events: DuelEvent[], now: number) => {
    const g = game.current, scene = g.scene, foe = rivalOf(g.run.seed, g.run.rival)!.name;
    for (const event of events) {
      if (event.type === "hit") {
        scene?.struck(event.who, event.harm, now);
        scene?.say(event.who, "−" + event.harm, event.by === "burn" ? "#ffb36b" : event.by === "bleed" ? "#ff5d73" : event.who ? "#ffffff" : "#ff9db5", event.harm >= 5);
        if (event.who === 0 && event.harm >= 5) navigator.vibrate?.(event.harm >= 12 ? 60 : 25);
      } else if (event.type === "mark") scene?.say(event.who, ft(MARKS[event.mark][0]), MARKS[event.mark][2]);
      else if (event.type === "burst") scene?.ring(event.at[0], event.at[1], "#8b86a8", SPELLS.smoke.radius, now);
      else if (event.type === "ult") say(ULTS[event.ult].name);
      else if (event.type === "fight") say(ft("Fight") + "!");
      else if (event.type === "round") {
        scene?.decide(event.winner, now);
        say(event.by === "time" ? (event.winner ? "Time. " + foe + " stands taller" : "Time. You stand taller") : event.winner ? "You fall" : foe + " falls");
      } else {
        const word = SAID[event.type];
        if (word && "who" in event) {
          scene?.say(event.who, ft(word[0]), word[1]);
          if (event.type === "blocked" || event.type === "counter") { const me = g.run.fighters[event.who]; scene?.ring(me.x, me.z, SIDE_COLOUR[event.who], event.type === "counter" ? 1500 : 1000, now); }
        }
      }
    }
  }, [say]);

  useEffect(() => {
    board.current?.focus({ preventScroll: true });
    const host = board.current?.closest("dialog"), hide = () => { if (document.hidden) pause(); }, quit = () => { if (game.current.phase === "play") pause(); };
    host?.addEventListener("gvg:pause", pause);
    document.addEventListener("visibilitychange", hide);
    window.addEventListener("blur", quit);
    return () => { host?.removeEventListener("gvg:pause", pause); document.removeEventListener("visibilitychange", hide); window.removeEventListener("blur", quit); };
  }, [pause]);

  useEffect(() => {
    const g = game.current, el = canvas.current!, scene = createDuelScene(el, floats.current!, matchMedia("(prefers-reduced-motion: reduce)").matches);
    g.scene = scene;
    const corners = matchMedia("(max-height: 500px) and (min-width: 600px)"), fit = () => scene.resize(corners.matches ? 0 : pad.current?.offsetHeight ?? 0);
    const watch = new ResizeObserver(fit);
    watch.observe(el);
    fit();
    let raf = 0, last = performance.now(), shown = "";
    const keysNow = () => {
      if (g.pilot) return botKeys(g.run, 0, RIVALS[g.pilot - 1].skill);
      let right = 0, up = 0, mask = 0;
      for (const key of g.keys) { const way = WALK[key]; if (way) { right += way[0]; up += way[1]; } }
      for (const act of ACTS) { if (g.held[act] || g.latch[act]) mask |= KEY[act]; g.latch[act] = false; }
      if (!right && !up) [right, up] = g.stick;
      g.way = g.forced || scene.steer(g.run, right, up, g.way);
      return mask | g.way;
    };
    const frame = (now: number) => {
      const dt = Math.min(200, now - last);
      last = now;
      if (g.phase === "play") {
        g.acc += dt;
        while (g.acc >= DUEL.tickMs && g.phase === "play") {
          g.acc -= DUEL.tickMs;
          const keys = keysNow();
          if (keys !== g.last) { g.entries.push([g.run.tick, "i", keys]); g.last = keys; }
          g.past = pastOf(g.run);
          show(step(g.run, keys), now);
          if (g.run.phase !== "fight") { g.phase = "fallen"; g.until = now + 1500; setPhaseState("fallen"); }
        }
        const next = JSON.stringify(hudOf(g.run));
        if (next !== shown) { shown = next; setHud(hudOf(g.run)); }
      } else if (g.phase === "fallen" && now >= g.until) {
        if (g.run.over) void settle();
        else { setOffers(g.run.offers![0]); setPhase("break"); }
      }
      scene.draw(g.run, g.past, g.phase === "play" ? g.acc / DUEL.tickMs : 1, now, g.phase === "play");
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    const qa = window as unknown as { __duel?: unknown };
    try { if (localStorage.getItem("gotchiverse-qa")) qa.__duel = { run: () => g.run, phase: () => g.phase, entries: g.entries, pilot: (rank: number) => { g.pilot = rank; }, hold: (act: Act, on: boolean) => { g.held[act] = on; if (on) g.latch[act] = true; }, walk: (dir: number) => { g.forced = dir; }, push: (right: number, up: number) => { g.stick = [right, up]; } }; } catch { /* storage may be closed */ }
    return () => { cancelAnimationFrame(raf); watch.disconnect(); scene.dispose(); g.scene = null; delete qa.__duel; };
  }, [settle, setPhase, show]);

  const live = phase === "play";
  const press = (act: Act) => { const g = game.current; if (g.phase === "play") { g.held[act] = true; g.latch[act] = true; } };
  const release = (act: Act) => { game.current.held[act] = false; };
  const hand = (act: Act) => ({
    tabIndex: -1, disabled: !live,
    onPointerDown: (event: ReactPointerEvent<HTMLButtonElement>) => { event.preventDefault(); event.currentTarget.setPointerCapture(event.pointerId); press(act); },
    onPointerUp: () => release(act), onPointerCancel: () => release(act), onLostPointerCapture: () => release(act),
    onContextMenu: (event: { preventDefault: () => void }) => event.preventDefault(),
  });
  const lean = (event: ReactPointerEvent<HTMLDivElement>) => {
    const g = game.current, box = event.currentTarget.getBoundingClientRect(), limit = box.width / 2 - 22;
    let dx = event.clientX - (box.left + box.width / 2), dy = event.clientY - (box.top + box.height / 2);
    const far = Math.hypot(dx, dy);
    if (far > limit) { dx *= limit / far; dy *= limit / far; }
    if (knob.current) knob.current.style.translate = dx + "px " + dy + "px";
    g.stick = far < 14 || g.phase !== "play" ? [0, 0] : [dx / far, -dy / far];
  };
  const rest = () => { game.current.stick = [0, 0]; if (knob.current) knob.current.style.translate = ""; };
  const won = result ? DUEL_KINDS.filter((kind) => result.gained[kind] > 0) : [], lastRound = game.current.run.rounds[game.current.run.rounds.length - 1];
  const opened = result?.cause === "won" && result.rival === open && open < RIVALS.length ? RIVALS[open] : null;

  return <div className="gvg-frame gvd-frame" data-phase={phase}
    onKeyDown={(event) => {
      if (event.metaKey || event.ctrlKey || event.altKey || event.target instanceof HTMLButtonElement && phase !== "play") return;
      const key = event.key.toLowerCase(), act = PRESS[key];
      if (!WALK[key] && !act) return;
      event.preventDefault();
      if (event.repeat || !live) return;
      if (act) press(act); else game.current.keys.add(key);
    }}
    onKeyUp={(event) => { const key = event.key.toLowerCase(), act = PRESS[key]; if (act) release(act); else game.current.keys.delete(key); }}>
    <header className="gvd-hud">
      <button className="gvg-icon" onClick={pause} aria-label={live ? ft("Pause") : ft("Leave the game")}>{live ? <Pause size={22} weight="fill" /> : <SignOut size={22} />}</button>
      <Side who={0} name={ft("You")} title={cls.name} hud={hud} />
      <div className="gvd-clock" aria-label={ftf("{0} seconds left in round {1}", hud.left, hud.round)}>
        <b>{hud.left}</b>
        <span aria-hidden="true">{[0, 1].map((n) => <i key={"a" + n} data-won={hud.wins[0] > n || undefined} data-side="0" />)}{[1, 0].map((n) => <i key={"b" + n} data-won={hud.wins[1] > n || undefined} data-side="1" />)}</span>
      </div>
      <Side who={1} name={rival.name} title={rival.title} hud={hud} />
    </header>
    <p className="sr-only" role="status">{banner?.text ?? ""}</p>
    <div className="gvg-board gvd-board" ref={board} tabIndex={-1}>
      <canvas ref={canvas} aria-label={ft("The Aarena: your gotchi stands in the blue ring, your rival in the pink")} />
      <div className="gvd-floats" ref={floats} aria-hidden="true" />
      {banner && (phase === "play" || phase === "fallen") && <div className="gvd-banner" key={banner.id} aria-hidden="true">{banner.text}</div>}
      {phase === "setup" && card === "ready" && <div className="gvg-card gvd-card">
        <b>{ft("Step into the Aarena")}</b>
        <div className="gvd-kit">
          <button onClick={() => setCard("path")}><small>{ft("Your path")}</small><b>{cls.name}</b><CaretRight size={16} /></button>
          <button onClick={() => setCard("spell")}><small>{ft("Your spell")}</small><b>{SPELLS[setup.spell].name}</b><CaretRight size={16} /></button>
          <button onClick={() => setCard("rival")}><small>{ft("Your rival")}</small><b>{rival.name}, {rival.title}</b><CaretRight size={16} /></button>
        </div>
        <p className="gvg-fine">{ft("A strike cuts a spell short. A guard stops a strike. A spell or a lunge beats a guard. Two rounds win the duel.")}</p>
        <div className="gvg-actions"><button className="primary-button" autoFocus onClick={begin}><Sword size={18} weight="fill" />{ft("Fight")}</button></div>
        <small className="gvd-legend">{ft("Keys: W, A, S, D or the arrows walk. J strikes (hold it for a lunge), K guards, L dodges, I casts, O is the great spell.")}</small>
      </div>}
      {phase === "setup" && card === "path" && <div className="gvg-card gvd-card">
        <b>{ft("Choose your path")}</b>
        <div className="gvd-choice">{CLASS_IDS.map((id: DuelClass) => <button key={id} aria-pressed={setup.cls === id} autoFocus={setup.cls === id}
          onClick={() => { choose({ cls: id, spell: setup.cls === id ? setup.spell : CLASSES[id].spells[0], rival: setup.rival }); setCard("spell"); }}>
          <b>{CLASSES[id].name}</b><small>{CLASSES[id].gift}</small></button>)}</div>
      </div>}
      {phase === "setup" && card === "spell" && <div className="gvg-card gvd-card">
        <b>{ft("Choose your spell")}</b>
        <div className="gvd-choice">{cls.spells.map((id: DuelSpell) => <button key={id} aria-pressed={setup.spell === id} autoFocus={setup.spell === id}
          onClick={() => { choose({ ...setup, spell: id }); setCard(first.known ? "ready" : "rival"); }}>
          <b>{SPELLS[id].name}</b><small>{SPELLS[id].blurb}</small></button>)}</div>
        <p className="gvg-fine"><Crown size={15} weight="fill" /> {ftf("Once a round a {0} may call {1}: {2}", cls.name, ULTS[cls.ult].name, ULTS[cls.ult].blurb.charAt(0).toLowerCase() + ULTS[cls.ult].blurb.slice(1))}</p>
        <button className="gvd-back" onClick={() => setCard("path")}><ArrowLeft size={16} />{ft("Another path")}</button>
      </div>}
      {phase === "setup" && card === "rival" && <div className="gvg-card gvd-card">
        <b>{ft("Choose your rival")}</b>
        <div className="gvd-choice">{RIVALS.map((entry) => { const locked = entry.rank > open; return <button key={entry.rank} aria-pressed={setup.rival === entry.rank} autoFocus={setup.rival === entry.rank} disabled={locked}
          onClick={() => { choose({ ...setup, rival: entry.rank }); first.known = true; setCard("ready"); }}>
          <b>{locked && <Lock size={15} weight="fill" />}{entry.name}, {entry.title}</b>
          <small>{locked ? ftf("Answers once {0} is beaten.", RIVALS[entry.rank - 2].name) : entry.rank <= beaten ? ft("Beaten before. Ready for another round.") : entry.rank === 1 ? ft("Slow to guard and easy to read: a first sparring partner.") : entry.rank === 2 ? ft("Guards, punishes a careless blow and knows its great spell.") : ft("Reads you, turns blows and feints. The yard’s best.")}</small></button>; })}</div>
      </div>}
      {phase === "break" && offers && lastRound && <div className="gvg-card gvd-card" role="alertdialog" aria-label={ft("Choose a boon")}>
        <small>{lastRound.winner === 0 ? ft("The round is yours") : ftf("{0} takes the round", rival.name)} · {hud.wins[0]} : {hud.wins[1]}</small>
        <b>{ft("Choose a boon")}</b>
        <div className="gvd-choice">{offers.map((id, place) => <button key={id} autoFocus={place === 0} onClick={() => take(place)}><b>{BOONS[id as keyof typeof BOONS].name}</b><small>{BOONS[id as keyof typeof BOONS].blurb}</small></button>)}</div>
      </div>}
      {phase === "pause" && <div className="gvg-card" role="alertdialog" aria-label={ft("Paused")}>
        <b>{ft("The Aarena holds its breath")}</b>
        <p>{ft("Leave now and this duel earns nothing.")}</p>
        <div className="gvg-actions">
          <button className="primary-button" autoFocus onClick={() => { setPhase("play"); board.current?.focus({ preventScroll: true }); }}><Play size={18} weight="fill" />{ft("Fight on")}</button>
          <button className="secondary-button" onClick={onClose}><SignOut size={18} />{ft("Leave the duel")}</button>
        </div>
      </div>}
      {phase === "settle" && <div className="gvg-card" role="status"><b>{ft("The Guild reads the duel…")}</b></div>}
      {phase === "failed" && <div className="gvg-card" role="alert">
        <b>{ft("The Guild could not book this duel")}</b>
        <p>{note}</p>
        <div className="gvg-actions">
          <button className="primary-button" autoFocus onClick={() => void settle()}>{ft("Try again")}</button>
          <button className="secondary-button" onClick={onClose}>{ft("Leave the duel")}</button>
        </div>
      </div>}
      {phase === "result" && result && <div className="gvg-card gvg-result" role="status">
        <small>{result.record ? ft("A new best") : ftf("Best {0}", Math.max(best, result.score))}</small>
        <b>{result.cause === "won" ? ft("The Aarena is yours") : ft("Bested, this time")}</b>
        <p>{result.cause === "won" ? ftf("{0} bows out. The Guild pays the victor’s shards.", rival.name) : ftf("{0} stands over you. The Aarena remembers those who come back.", rival.name)}</p>
        <dl><div><dt>{ft("Rounds")}</dt><dd>{result.wins} : {result.losses}</dd></div><div><dt>{ft("Rival")}</dt><dd>{rival.name}</dd></div><div><dt>{ft("Score")}</dt><dd>{result.score}</dd></div></dl>
        {won.length > 0 && <div className="gvg-won" aria-label={ft("Alchemica won")}>{won.map((kind) => <span key={kind}><i style={{ background: SHARD_COLOUR[kind] }} aria-hidden="true" />+{result.gained[kind]} {NAMES[kind]}</span>)}</div>}
        {won.length === 0 && result.unpaid === 0 && <p className="gvg-fine">{ft("No shards came home this time. A round taken pays a few, a duel won pays in full.")}</p>}
        {result.unpaid > 0 && <p className="gvg-fine">{ftf(result.unpaid === 1 ? "Your satchel is full for today, so {0} shard stayed with the Guild." : "Your satchel is full for today, so {0} shards stayed with the Guild.", result.unpaid)}</p>}
        {opened && <p className="gvg-fine">{ftf("{0}, {1}, now answers your challenge.", opened.name, opened.title)}</p>}
        <div className="gvg-actions">
          <button className="primary-button" autoFocus disabled={starting} onClick={onAgain}><Sword size={18} weight="fill" />{ft("Duel again")}</button>
          <button className="secondary-button" onClick={onClose}>{ft("Back to the world")}</button>
        </div>
        {notice && !starting && <p className="gvg-fine" role="alert">{notice}</p>}
      </div>}
    </div>
    <div className="gvd-pad" ref={pad} aria-hidden={!live}>
      <div className="gvd-stick" role="presentation" onPointerDown={(event) => { event.preventDefault(); event.currentTarget.setPointerCapture(event.pointerId); lean(event); }}
        onPointerMove={(event) => { if (event.currentTarget.hasPointerCapture(event.pointerId)) lean(event); }} onPointerUp={rest} onPointerCancel={rest} onLostPointerCapture={rest}><i ref={knob} /></div>
      <div className="gvd-keys">
        <button className="gvd-ult" data-state={hud.ult} aria-label={ULTS[cls.ult].name} {...hand("ult")}><Crown size={18} weight="fill" /><small>{ULTS[cls.ult].name}</small></button>
        <button data-act="spell" data-ready={hud.spell || undefined} aria-label={SPELLS[setup.spell].name} {...hand("spell")}><Sparkle size={24} weight="fill" /><small>{ft("Spell")}</small></button>
        <button data-act="dodge" data-ready={hud.dodge || undefined} aria-label={ft("Dodge")} {...hand("dodge")}><Wind size={24} weight="fill" /><small>{ft("Dodge")}</small></button>
        <button data-act="block" data-ready aria-label={ft("Guard")} {...hand("block")}><Shield size={24} weight="fill" /><small>{ft("Guard")}</small></button>
        <button data-act="strike" data-ready data-charge={hud.charge || undefined} aria-label={ft("Strike. Hold to charge a lunge")} {...hand("strike")}><Sword size={30} weight="fill" /><small>{hud.charge === 2 ? ft("Let go!") : ft("Strike")}</small></button>
      </div>
    </div>
  </div>;
}
