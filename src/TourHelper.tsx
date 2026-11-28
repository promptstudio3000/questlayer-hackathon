// Helper Pip (docs/GUIDED-TOUR.md): a small card in the top-right corner of the
// Test Layer map. It says what just happened, the one thing to do next and
// where that is, with an arrow and the distance. The server decides which step
// is done from the game's own records; this card only reads /api/tour.
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowSquareOut, ArrowUp, CheckCircle, CircleNotch, X } from "@phosphor-icons/react";
import { api, meters } from "./api";
import { headingTo } from "./map-motion";
import { EXPLORER_BASE } from "./near-network";
import { tr } from "./i18n";
import "./tour-helper.css";

export type TourTarget =
  | { kind: "coin" }
  | { kind: "find" }
  | { kind: "quest"; quest: string }
  | { kind: "actor"; role: string }
  | { kind: "screen"; screen: string }
  | { kind: "action"; action: string };
type TourTx = { kind: string; contract?: string; tx: string | null; state: string; at: number };
export type TourState = {
  enabled: boolean;
  started?: boolean;
  hidden?: boolean;
  finished?: boolean;
  done?: number;
  total?: number;
  current?: { id: string; chapter: string; number?: number; say: string; hint?: string; near?: string; needs?: number; next: string; target: TourTarget } | null;
  last?: { id: string; next: string } | null;
  transactions?: { count: number; kinds: number; list: TourTx[] };
};
type Point = { lat: number; lng: number };

// Step copy comes from the server (server/tour/tour.mjs), in English, the game's
// default language: one short sentence per step.
const say = (text: string) => text;

export function Pip({ mood = "talk" }: { mood?: "talk" | "point" | "cheer" }) {
  return (
    <svg className={`pip pip-${mood}`} viewBox="0 0 64 64" aria-hidden="true">
      <defs>
        <radialGradient id="pip-glow" cx="50%" cy="40%" r="60%">
          <stop offset="0" stopColor="#fff7c2" />
          <stop offset="0.55" stopColor="#ffd35c" />
          <stop offset="1" stopColor="#ff9d2e" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="pip-body" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff3c4" />
          <stop offset="1" stopColor="#ffb648" />
        </linearGradient>
      </defs>
      <circle cx="32" cy="30" r="27" fill="url(#pip-glow)" opacity="0.55" />
      {/* a little flame on top, so Pip never looks like an explorer's ghost */}
      <path d="M32 4c4 5 5 8 2 12-1 1.5-3 1.5-4 0-3-4-2-7 2-12z" fill="#ff7a3d" stroke="#3b2a6d" strokeWidth="1.6" strokeLinejoin="round" />
      <path d="M14 34c0-11 8-19 18-19s18 9 18 20v14c-3 0-4 4-6 4s-3-4-6-4-3 4-6 4-3-4-6-4-3 4-6 4-3-4-6-4z" fill="url(#pip-body)" stroke="#3b2a6d" strokeWidth="2.2" strokeLinejoin="round" />
      <ellipse cx="25.5" cy="31" rx="3.2" ry="4" fill="#2a1c55" />
      <ellipse cx="38.5" cy="31" rx="3.2" ry="4" fill="#2a1c55" />
      <circle cx="26.6" cy="29.6" r="1.1" fill="#fff" />
      <circle cx="39.6" cy="29.6" r="1.1" fill="#fff" />
      <path d={mood === "cheer" ? "M26 38c3 4 9 4 12 0" : "M28 38.5c2 1.6 6 1.6 8 0"} fill="none" stroke="#2a1c55" strokeWidth="2" strokeLinecap="round" />
      <circle cx="21" cy="36" r="2.4" fill="#ff9fb8" opacity="0.7" />
      <circle cx="43" cy="36" r="2.4" fill="#ff9fb8" opacity="0.7" />
      {/* the lantern Pip carries */}
      <g className="pip-lantern">
        <path d="M9 38 l0 -6" stroke="#3b2a6d" strokeWidth="2" strokeLinecap="round" />
        <rect x="3.5" y="38" width="11" height="13" rx="3.5" fill="#8fe3ff" stroke="#3b2a6d" strokeWidth="2" />
        <circle cx="9" cy="44.5" r="2.6" fill="#ffffff" />
      </g>
    </svg>
  );
}

// What each recorded transaction was, in the explorer's words.
const TX_LABELS: Record<string, () => string> = {
  coin: () => tr("Coin collected"),
  find: () => tr("Street find opened"),
  quest: () => tr("Place visited"),
  chest: () => tr("Chest opened"),
  clue: () => tr("Clue solved"),
  errand: () => tr("Errand done"),
  monster: () => tr("Monster beaten"),
  boss: () => tr("Boss beaten"),
  board: () => tr("Daily goal done"),
  roll: () => tr("Wisp roll"),
  start_roll: () => tr("Wisp roll"),
  resolve_roll: () => tr("Wisp roll drawn"),
  create_account: () => tr("Explorer account created"),
  mint_avatar: () => tr("Explorer registered"),
  redeem_aura: () => tr("Aura secured"),
  equip_aura: () => tr("Aura put on"),
  unequip_aura: () => tr("Aura taken off"),
  set: () => tr("Profile or note saved"),
  nft_transfer_call: () => tr("Aura offered for sale"),
  nft_transfer: () => tr("Aura handed over"),
  ft_transfer_call: () => tr("QGOLD paid"),
  ft_transfer: () => tr("QGOLD sent"),
  add_public_key: () => tr("Trading unlocked"),
  create_position: () => tr("Stake placed"),
  deposit_and_stake: () => tr("Stake placed"),
  act_proposal: () => tr("Vote cast"),
  burn: () => tr("QGOLD spent"),
};
const txLabel = (kind: string) => TX_LABELS[kind]?.() ?? kind.replace(/_/g, " ");
const txTime = (at: number) => new Date(at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

let restartedThisLoad = false;

export default function TourHelper({
  position,
  heading,
  resolve,
  onGo,
  onRunning,
  onMap = true,
  balance = null,
  onStep,
}: {
  position: Point;
  /** Where the explorer faces (demo walk or GPS course), for the arrow. */
  heading?: number;
  /** The map point of a step target in the current world, if there is one. */
  resolve: (target: TourTarget) => (Point & { label?: string }) | null;
  /** Open the target: navigation on the map, a screen or a create dialog. */
  onGo: (target: TourTarget, stepId: string) => void;
  /** Started and not finished or hidden, or the offer is open: the first-steps coach steps aside. */
  onRunning?: (running: boolean) => void;
  /** False while Inventory, Shop or Community covers the map: Pip stays as one line. */
  onMap?: boolean;
  /** QGOLD the explorer can spend, to say how much a step still needs. */
  balance?: number | null;
  /** The step changed: the map drops the last step's route. */
  onStep?: (id: string | null) => void;
}) {
  const [state, setState] = useState<TourState | null>(null);
  const [foldChoice, setFolded] = useState<boolean | null>(null);
  // A new player can see their first objective before opting into the tour.
  const folded = foldChoice ?? !state?.started;
  const offerAvatar = useRef<HTMLButtonElement>(null);
  const [busy, setBusy] = useState(false);
  const lastDone = useRef<number | null>(null);
  const [fresh, setFresh] = useState(false);
  const load = useCallback(async () => {
    try {
      let s = await api<TourState>("/tour");
      // Every page load begins the running tour at step one again (once per load).
      if (!restartedThisLoad && s.enabled) {
        restartedThisLoad = true;
        if (s.started && !s.hidden && !s.finished) {
          await api("/tour", { action: "restart" });
          s = await api<TourState>("/tour");
        }
      }
      setState(s);
      if (lastDone.current !== null && (s.done ?? 0) > lastDone.current) {
        setFresh(true);
        setFolded(false);
      }
      lastDone.current = s.done ?? 0;
    } catch {
      /* offline or signed out: keep the last card */
    }
  }, []);
  useEffect(() => {
    void load();
    const t = window.setInterval(() => {
      if (document.visibilityState === "visible") void load();
    }, 5000);
    // Settings switches Pip on and off (src/SettingsScreen.tsx); the game
    // announces a reward the same way, so a finished step shows at once.
    let soon = 0;
    const refresh = () => {
      void load();
      window.clearTimeout(soon);
      soon = window.setTimeout(() => void load(), 1500);
    };
    window.addEventListener("questlayer:tour-refresh", refresh);
    return () => {
      window.clearInterval(t);
      window.clearTimeout(soon);
      window.removeEventListener("questlayer:tour-refresh", refresh);
    };
  }, [load]);
  useEffect(() => {
    if (!fresh) return;
    const t = window.setTimeout(() => setFresh(false), 6000);
    return () => window.clearTimeout(t);
  }, [fresh]);
  async function act(action: string, step?: string) {
    setBusy(true);
    try {
      setState(await api<TourState>("/tour", { action, step }));
    } catch {
      /* the next poll shows the real state */
    } finally {
      setBusy(false);
    }
  }
  const running = !!state?.enabled && !!state.started && !state.finished && !state.hidden;
  // While Pip's open offer is the one question on screen, the first-steps coach waits too.
  const offering = !!state?.enabled && !state.started && !state.hidden && !folded && onMap;
  useEffect(() => onRunning?.(running || offering), [running, offering, onRunning]);
  const stepId = running ? state?.current?.id ?? null : null;
  const onStepRef = useRef(onStep);
  onStepRef.current = onStep;
  const firstStep = useRef(true);
  useEffect(() => {
    // Not on the first read: a reload keeps the route the explorer already follows.
    if (firstStep.current) {
      firstStep.current = stepId === null;
      return;
    }
    onStepRef.current?.(stepId);
  }, [stepId]);
  if (!state?.enabled || state.hidden === true) return null;

  function foldOffer() {
    setFolded(true);
    offerAvatar.current?.focus();
  }

  // An unstarted tour waits behind Pip in the corner until the player opens it.
  if (!state.started)
    return onMap ? (
      <aside className={`tour-helper${folded ? " is-folded" : ""}`} aria-label={tr("Tour")}>
        <button type="button" className="tour-avatar" ref={offerAvatar} aria-expanded={!folded} onClick={() => setFolded(!folded)} aria-label={folded ? tr("Open the tour") : tr("Fold the tour")}>
          <Pip />
        </button>
        {!folded && (
          <div className="tour-body">
            <p className="tour-line">{tr("Hi, I'm Pip. Want the tour?")}</p>
            <p className="tour-sub">{tr("Every quest, encounter and trade, step by step.")}</p>
            <div className="tour-buttons">
              <button type="button" className="tour-go" disabled={busy} onClick={() => void act("start")}>{tr("Start the tour")}</button>
              <button type="button" className="tour-quiet" onClick={foldOffer}>{tr("Not now")}</button>
            </div>
          </div>
        )}
        {!folded && (
          <button type="button" className="tour-fold" onClick={foldOffer} aria-label={tr("Close")}>
            <X size={16} aria-hidden="true" />
          </button>
        )}
      </aside>
    ) : null;

  if (state.finished) {
    if (!onMap) return null;
    const list = state.transactions?.list || [];
    return (
      <aside className={`tour-helper tour-finished${folded ? " is-folded" : ""}`} aria-label={tr("Tour")}>
        <button type="button" className="tour-avatar" aria-expanded={!folded} onClick={() => setFolded(!folded)} aria-label={folded ? tr("Open the tour") : tr("Fold the tour")}><Pip mood="cheer" /></button>
        {!folded && (
          <div className="tour-body">
            <p className="tour-line">{tr("Tour done!")}</p>
            <p className="tour-score">
              <span><b>{state.done}</b>/{state.total} {tr("steps")}</span>
              <span><b>{list.length}</b> {tr("recorded")}</span>
            </p>
            {list.length > 0 && (
              <>
                <p className="tour-sub">{tr("Tap a line to see its proof.")}</p>
                <ol className="tour-txs">
                  {list.map((t, i) => (
                    <li key={i}>
                      {t.tx ? (
                        <a href={`${EXPLORER_BASE}/txns/${t.tx}`} target="_blank" rel="noreferrer">
                          <CheckCircle size={16} weight="fill" aria-hidden="true" />
                          <span>{txLabel(t.kind)}</span>
                          <time>{txTime(t.at)}</time>
                          <ArrowSquareOut size={14} aria-hidden="true" />
                        </a>
                      ) : (
                        <span className="tour-tx-wait">
                          <CircleNotch size={16} aria-hidden="true" />
                          <span>{txLabel(t.kind)}</span>
                          <time>{tr("confirming")}</time>
                        </span>
                      )}
                    </li>
                  ))}
                </ol>
              </>
            )}
            <div className="tour-buttons">
              <button type="button" className="tour-go" onClick={() => void act("hide")}>{tr("Keep playing")}</button>
              <button type="button" className="tour-quiet" onClick={() => void act("restart")}>{tr("Again")}</button>
            </div>
          </div>
        )}
      </aside>
    );
  }

  const step = state.current!;
  const spot = resolve(step.target);
  const distance = spot ? Math.round(meters(position, spot)) : null;
  const bearing = spot ? headingTo(position, spot) : null;
  const turn = bearing === null || bearing === undefined ? null : bearing - (heading ?? 0);
  const here = distance !== null && distance <= 15;
  const short = step.needs && balance !== null && balance < step.needs ? step.needs - balance : 0;
  const hint = short
    ? tr("You need {0} more QGOLD. Grab coins, or skip this one.", { 0: short.toLocaleString() })
    : here && step.near
      ? step.near
      : step.hint;
  const count = <span className="tour-count">{step.number ?? (state.done ?? 0) + 1}/{state.total}</span>;
  // Inventory, Shop or Community is open: one line at the bottom keeps the instruction in sight.
  // Only for a step that happens on a screen; a walking step has nothing to say inside a panel.
  if (!onMap && step.target.kind !== "screen") return null;
  if (!onMap)
    return (
      <aside className="tour-helper tour-strip" aria-label={tr("Tour")} aria-live="polite">
        <span className="tour-avatar"><Pip mood="talk" />{count}</span>
        <div className="tour-body">
          <p className="tour-line">{say(step.say)}</p>
          {hint && <p className="tour-sub">{say(hint)}</p>}
        </div>
      </aside>
    );
  // On a phone the card sits over the map: after Show me it folds to Pip's head so the target shows.
  const go = () => {
    onGo(step.target, step.id);
    void load();
    const onMapTarget = step.target.kind !== "screen" && step.target.kind !== "action" && !(step.target.kind === "actor" && step.target.role === "companion");
    if (onMapTarget && window.matchMedia("(max-width: 520px)").matches) setFolded(true);
  };
  return (
    <aside className={`tour-helper${folded ? " is-folded" : ""}${fresh ? " is-fresh" : ""}`} aria-label={tr("Tour")} aria-live="polite">
      <button type="button" className="tour-avatar" aria-expanded={!folded} onClick={() => setFolded(!folded)} aria-label={folded ? tr("Open the tour") : tr("Fold the tour")}>
        <Pip mood={fresh ? "cheer" : spot ? "point" : "talk"} />
        {count}
      </button>
      {folded && spot && distance !== null && distance > 15 && (
        <button type="button" className="tour-where tour-where-folded" onClick={() => setFolded(false)} aria-label={tr("Open the tour")}>
          <ArrowUp size={16} weight="bold" style={{ transform: `rotate(${turn ?? 0}deg)` }} aria-hidden="true" />
          <span>{tr("{0} m", { 0: distance })}</span>
        </button>
      )}
      {!folded && (
        <div className="tour-body">
          {fresh && state.last && <p className="tour-sub tour-happened">{say(state.last.next)}</p>}
          <p className="tour-line">{say(step.say)}</p>
          {hint && <p className="tour-sub">{say(hint)}</p>}
          {spot && distance !== null && distance > 15 && (
            <p className="tour-where">
              <ArrowUp size={16} weight="bold" style={{ transform: `rotate(${turn ?? 0}deg)` }} aria-hidden="true" />
              <span>{tr("{0} m", { 0: distance })}{spot.label ? ` · ${spot.label}` : ""}</span>
            </p>
          )}
          <div className="tour-buttons">
            <button type="button" className="tour-go" onClick={go}>{tr("Show me")}</button>
            <button type="button" className="tour-quiet" disabled={busy} onClick={() => void act("skip", step.id)}>{tr("Skip")}</button>
          </div>
        </div>
      )}
      {!folded && (
        <button type="button" className="tour-fold" onClick={() => setFolded(true)} aria-label={tr("Close")}>
          <X size={16} aria-hidden="true" />
        </button>
      )}
      {folded && (
        <button type="button" className="tour-close" onClick={() => void act("hide")} aria-label={tr("End the tour")}>
          <X size={12} aria-hidden="true" />
        </button>
      )}
    </aside>
  );
}
