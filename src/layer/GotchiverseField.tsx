import { AuthoredScenes } from "./AuthoredScenes";
import type { Workshop } from "./workshop-types";
import { farmGate, worksAisle } from "../../server/layer/tideglass.mjs";
import { FarmOffer } from "./TideglassQuest";
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  Anchor,
  Backpack,
  Binoculars,
  Compass,
  FlagPennant,
  NavigationArrow,
  UsersThree,
  MapPin,
  Path,
  ArrowUUpLeft,
  TreasureChest,
  Tree,
  Lighthouse,
  MagnifyingGlass,
  Question,
  Package,
  ChatCircleDots,
  CheckCircle,
  GameController,
  House,
} from "@phosphor-icons/react";
import { api, ApiError } from "../api";
import { tr } from "../i18n";
import { ScreenTabs } from "../ScreenTabs";
import "./gotchiverse-field.css";
import { passageObjective, lensStage, southernLead } from "./first-passage";
import { avatarLoadout } from "./avatar-loadout";
import { cue } from "../feedback";
import { isTrial, emitTrialScene, TrialDetail, TrialsDirectory, TrialEquipment, type RegionalState } from "./RegionalTrials";
import { fieldText as ft } from "./field-text";

export type Voyage = {
  id: string;
  seed: number;
  south: boolean;
  leg: number;
  code: string | null;
  name: string;
  /** Set while the explorer stands on the Day half of the charted world (same layer as the Night half). */
  day?: boolean;
};
export type FieldSite = {
  id: string;
  name: string;
  x: number;
  z: number;
  description: string;
  kind: string;
};
type Row = {
  id: string;
  title: string;
  hint: string;
  i: number;
  total: number;
  targets: string[];
  done: boolean;
  question?: { prompt: string; choices: string[] };
};
type Job = {
  photos: { id: string; worker: string }[];
  id: string;
  title: string;
  type: string;
  mode: string;
  amount: number;
  target: string;
  done: boolean;
  mine: boolean;
  available: boolean;
  canAppeal: boolean;
  step:number;totalSteps:number;invite?:string;
  status?: string;
  review: { worker: string; text: string }[];
  appeals: { worker: string; text: string; reason: string }[];
};
type Secret = {
  id: string;
  title: string;
  kind: string;
  target?: string;
  mine: boolean;
  closed: boolean;
  reveal?: string;
  code?: string;
  prize: number;
  remaining: number;
  price: number;
  purchase?: string;
  boughtText?: string;
  disputes: { buyer: string; reason: string }[];
};
type Route = {
  id: string;
  kind: string;
  title: string;
  status: string;
  target?: string;
  done: boolean;
  review: boolean;
  stops: string[];
};
type Fight = {
  tendency?:string;commitment?:string;health?:number;foeHealth?:number;pulseAt?:number;
  kind: string;
  step: number;
  start: number;
  score: number;
  prompt?: string;
  choices?: string[];
  pattern?: number[];
  last?: string;
};
export type JourneyStep = {
  id: string;
  title: string;
  detail: string;
  action: "track" | "games";
  target: { id: string; name: string; x: number; z: number } | null;
  reward: Record<string, number>;
  done: boolean;
  claimed: boolean;
};
export type StreetSpark = {
  day: string;
  outdoorActions: number;
  ready: boolean;
  claimed: boolean;
  reward: Record<string, number>;
};
export type FieldState = {
  firstPassage:boolean;
  altar?:{lit:boolean};
  workshop?:Workshop;
  trials?:RegionalState;
  journey?: { steps: JourneyStep[]; done: number; total: number; claimed: number; allClaimed: boolean };
  bridge?: StreetSpark;
  alchemica?: Record<string, number>;
  world: Voyage;
  home: { slot: number; x0: number; z0: number } | null;
  funding: { coin: boolean; treasure: boolean; surveyed: boolean };
  sites: FieldSite[];
  crew: string[];
  balance: number;
  bag: Record<string, number>;
  receipts: { id: string; source: string; amount: number; status: string }[];
  message: string;
  quests: {
    maps: Row[];
    near: string[];
    actors: { id: string; name: string; role: string; foe: boolean }[];
    fight?: Fight;
    duelResult?:{won:boolean;picks:string[];commitment:string;salt:string};
    glint: boolean;
    formats: string[];
    types: string[];
    shards: number;
    tickets: number;
    lenses: number;
    xp: number;
    auras: string[];
    equipped?: string;
    log: string[];
    boss: number;
    daily: { talk: boolean; explore: boolean; win: boolean; paid: boolean };
    jobs: Job[];
    secrets: Secret[];
    routes: Route[];
    curator: boolean;
    explorers: { id: string; name: string }[];
  };
};
type State = FieldState;
export function fieldProgress(state: FieldState) {
  const done=state.quests.maps.filter(q=>q.done).length+Number(state.firstPassage)+
    Number(!!state.trials?.expedition.demonstrated)+Number(!!state.altar?.lit)+Number(!!state.trials?.landmarks["fud-moth"]);
  return {done,total:state.quests.maps.length+4};
}
function notifyKit(state: State) {
  if(state.workshop)window.dispatchEvent(new CustomEvent("gotchiverse:workshop-state",{detail:state.workshop}));
  emitTrialScene(state.trials);
  window.dispatchEvent(
    new CustomEvent("gotchiverse:kit", {
      detail: {
        balance: state.balance,
        alchemica: state.alchemica,
        farmDone: state.trials?.farm.done,
        farmStarted: state.trials?.farm.started,
        mothAwake: state.trials?.mothAwake,
        look: avatarLoadout(state.trials?.equipment),
        passage:passageObjective(state), lens:lensStage(state),
        parcel: state.home
          ? "parcel:" + state.home.x0 + ":" + state.home.z0
          : undefined,
        equipped: state.quests.equipped,
        ...fieldProgress(state),
      },
    }),
  );
}
type Act = (action: string, payload?: Record<string, unknown>) => void;
export type FieldTab = "workshop" | "quests" | "encounters" | "crew" | "community" | "kit";
const tabList = [
  { id: "quests", label: "Quests", icon: Compass },
  { id: "crew", label: "Voyage", icon: Anchor },
] as const;
/** Asks the layer to show one of its own sheets in place of the journal. */
const openSheet = (id: "games" | "dweller" | "estate") => window.dispatchEvent(new CustomEvent("gotchiverse:sheet", { detail: id }));
const Btn = ({
  children,
  onClick,
  disabled = false,
}: {
  children: ReactNode;
  onClick: () => void;
  disabled?: boolean;
}) => (
  <button
    type="button"
    className="secondary-button"
    disabled={disabled}
    onClick={onClick}
  >
    {children}
  </button>
);
function Form({
  cmd,
  children,
  run,
  label,
  defaults = {},
}: {
  cmd: string;
  children: ReactNode;
  run: Act;
  label: string;
  defaults?: Record<string, unknown>;
}) {
  return (
    <form
      className="gf-form"
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        const values: Record<string, unknown> = Object.fromEntries(fd);
        if(cmd==="post-job"||cmd==="add-secret")values.stops=fd.getAll("via").filter(Boolean);
        if (cmd === "post-route")
          values.ids = fd.getAll("stop").filter(Boolean);
        run(cmd, { ...defaults, ...values });
      }}
    >
      {children}
      <button className="primary-button">{ft(label)}</button>
    </form>
  );
}
function Challenge({ f, run }: { f: Fight; run: Act }) {
  const [time, setTime] = useState(Date.now()),
    points = useRef<number[][]>([]);
  useEffect(() => {
    setTime(Date.now());
    const t = setInterval(() => setTime(Date.now()), 100);
    return () => clearInterval(t);
  }, [f.start]);
  const move = (value: number) => run("move-rune", { value });
  const names = [
    "Sun",
    "Moon",
    "Wave",
    "Eye",
    "Star",
    "Leaf",
    "Key",
    "Fin",
    "Shell",
  ];
  const pos = (n: number) => [
    ((n % 3) + 0.5) / 3,
    (Math.floor(n / 3) + 0.5) / 3,
  ];
  return (
    <article className="gf-card">
      <strong>
        {f.kind === "quiz"
          ? ft(f.prompt??"")
          : f.kind === "duel"
            ? ft("Choose your stance")
            : f.kind === "trace"
              ? ft("Follow the rune path")
              : f.kind === "memory"
                ? ft("Remember the rune order")
                : ft("Tap on each beat")}
      </strong>
      {f.kind === "quiz" &&
        f.choices?.map((v, i) => (
          <Btn key={v} onClick={() => move(i)}>
            {ft(v)}
          </Btn>
        ))}
      {f.kind === "duel" && (
        <>
          <small>
            {ft(
              "Guard beats Strike. Trick beats Guard. Strike beats Trick.",
            )}{" "}
          </small>
          {f.tendency&&<small>{ft("Favors")} {ft(f.tendency)} · {ft("You")} {f.health} · {ft("Foe")} {f.foeHealth}</small>}
          {f.last&&<small>{ft(f.last)}</small>}
          {f.pulseAt?<><progress aria-label={ft("Closing ring")} max={1} value={Math.max(0,1-Math.abs(((((time-f.pulseAt+700)%1400)+1400)%1400)-700)/700)}/><Btn onClick={()=>run("duel-tap")}>{ft("Tap the ring")}</Btn></>:
          ["Strike", "Guard", "Trick"].map((v, i) => (
            <Btn key={v} onClick={() => move(i)}>
              {ft(v)}
            </Btn>
          ))}
        </>
      )}
      {f.kind === "rhythm" && (
        <>
          <progress max={700} value={(time - f.start) % 700} />
          <small>
            {f.score} {ft("hits")}
          </small>
          <Btn onClick={() => move(0)}>{ft("Tap beat")}</Btn>
        </>
      )}
      {f.kind === "memory" && time - f.start < 2400 ? (
        <p>{f.pattern?.map((n) => ft(names[n])).join(" → ")}</p>
      ) : null}
      {f.kind === "trace" && f.pattern && (
        <svg
          className="gf-runes"
          viewBox="0 0 100 100"
          aria-label={ft(
            "Draw the numbered rune path or use the buttons below",
          )}
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            points.current = [];
            const r = e.currentTarget.getBoundingClientRect();
            points.current.push([
              (e.clientX - r.left) / r.width,
              (e.clientY - r.top) / r.height,
            ]);
          }}
          onPointerMove={(e) => {
            if (
              !e.currentTarget.hasPointerCapture(e.pointerId) ||
              points.current.length > 280
            )
              return;
            const r = e.currentTarget.getBoundingClientRect();
            points.current.push([
              (e.clientX - r.left) / r.width,
              (e.clientY - r.top) / r.height,
            ]);
          }}
          onPointerUp={() => {
            if (points.current.length >= 5)
              run("draw-runes", {
                samples: points.current.map((p) =>
                  p.map((n) => Number(n.toFixed(3))),
                ),
              });
            points.current = [];
          }}
        >
          <polyline
            points={f.pattern
              .map((n) =>
                pos(n)
                  .map((v) => v * 100)
                  .join(","),
              )
              .join(" ")}
            fill="none"
            stroke="#9885c7"
            strokeWidth="4"
          />
          {f.pattern.map((n, i) => (
            <g
              key={i}
              transform={
                "translate(" +
                pos(n)
                  .map((v) => v * 100)
                  .join(" ") +
                ")"
              }
            >
              <circle r="7" fill="#edd48a" />
              <text y="2.6" textAnchor="middle" fontSize="7">
                {i + 1}
              </text>
            </g>
          ))}
        </svg>
      )}
      {(f.kind === "memory" || f.kind === "trace") && (
        <div className="gf-grid">
          {names.slice(0, f.kind === "memory" ? 4 : 9).map((v, i) => (
            <Btn key={v} onClick={() => move(i)}>
              {ft(v)}
            </Btn>
          ))}
        </div>
      )}
      {f.kind === "trace" && (
        <small>{f.pattern?.map((n) => ft(names[n])).join(" → ")}</small>
      )}
    </article>
  );
}

type PendingAction = {
  action: string;
  payload: Record<string, unknown>;
  scope: string;
  requestId: string;
};
export function GotchiverseField({
  capturePhoto,
  playerId,
  scope,
  onTrack,
  onVoyage,
  sceneFocus,
  initialTab = "quests",
  trialId,
}: {
  capturePhoto: () => string | undefined;
  playerId: string;
  scope: string;
  onTrack: (site: FieldSite) => void;
  onVoyage: (w: Voyage) => void;
  initialTab?: FieldTab;
  sceneFocus?:string;
  trialId?: string;
}) {
  const [jobType,setJobType]=useState("go"),[visibility,setVisibility]=useState("public");
  const [stopKeys,setStopKeys]=useState(1),[viaKeys,setViaKeys]=useState(1);
  const [s, set] = useState<State>(),
    [tab, setTab] = useState<FieldTab>(initialTab === "crew" ? "crew" : "quests"),
    [notice, note] = useState(""),
    [busy, setBusy] = useState(false);
  useEffect(()=>{setTab(initialTab === "crew" ? "crew" : "quests")},[initialTab,sceneFocus]);
  const pendingKey = "gotchiverse:pending:" + playerId;
  const [pending, setPending] = useState<PendingAction | null>(() => {
    try {
      return JSON.parse(sessionStorage.getItem(pendingKey) ?? "null");
    } catch {
      return null;
    }
  });
  const lock = useRef(false);
  function remember(req: PendingAction | null) {
    setPending(req);
    try {
      if (req) sessionStorage.setItem(pendingKey, JSON.stringify(req));
      else sessionStorage.removeItem(pendingKey);
    } catch {
      /* A blocked session store still retains the in-memory request. */
    }
  }
  const rev = useRef(0),
    live = useRef(true);
  useEffect(() => {
    live.current = true;
    let active = true;
    async function read() {
      const v = rev.current;
      try {
        const data = await api<State>("/layer/gotchiverse/state");
        if (active && v === rev.current) {
          set(data);
          notifyKit(data);
          if (data.world.id !== scope) onVoyage(data.world);
        }
      } catch (e) {
        if (active) note(e instanceof Error ? e.message : "Connection lost");
      }
    }
    void read();
    const t = setInterval(() => void read(), 2200);
    return () => {
      active = false;
      live.current = false;
      clearInterval(t);
    };
  }, [scope, onVoyage]);
  const run: Act = async (action, payload = {}) => {
    if (pending) return;
    return send({ action, payload, scope, requestId: crypto.randomUUID() });
  };
  async function send(req: PendingAction) {
    if (lock.current) return;
    lock.current = true;
    const { action, payload } = req;
    remember(req);
    setBusy(true);
    rev.current++;
    try {
      let data: State;
      try {
        data = await api<State>(
          action === "submit-field-photo"
            ? "/layer/gotchiverse/photo"
            : "/layer/gotchiverse/action",
          req,
        );
      } catch (e) {
        if (!(e instanceof TypeError)) throw e;
        data = await api<State>(
          action === "submit-field-photo"
            ? "/layer/gotchiverse/photo"
            : "/layer/gotchiverse/action",
          req,
        );
      }
      remember(null);
      if (live.current) {
        rev.current++;
        set(data);
        notifyKit(data);
        note(action==="survey-signal" && data.message==="Survey recorded. Return to camp." ? "Signal bearing recorded." : data.message);
        if(action==="regional-tideglass-repair" && data.trials?.farm.done && !s?.trials?.farm.done && data.message==="The collar locks. Watch the pink float rise."){
          window.dispatchEvent(new CustomEvent("gotchiverse:objective",{detail:farmGate}));
          window.dispatchEvent(new CustomEvent("gotchiverse:reservoir-filled",{detail:{id:payload.site}}));
        }
        if(action==="regional-tideglass-start"){
          window.dispatchEvent(new CustomEvent("gotchiverse:track",{detail:worksAisle}));
        }
        if (action === "survey-signal" || action === "field-step" || action==="regional-discover-wreck" || (action==="regional-move" && (data.trials?.fight?.site==="wake-guard" || data.trials?.expedition.demonstrated))) {
          const row = data.quests.maps.find((r) => r.id === payload.id);
          const nextId=action!=="field-step" || payload.id==="errand" ? passageObjective(data).id : row?.targets[0];
          const next=data.sites.find(t=>t.id===nextId) ?? data.trials?.sites.find(t=>t.id===nextId);
          if (next)
            window.dispatchEvent(
              new CustomEvent("gotchiverse:objective", { detail: next }),
            );
        }
        if(action==="field-step" && payload.id==="errand" && !data.world.south && !data.quests.maps.find(r=>r.id==="errand")?.done){
          cue("step");
          window.dispatchEvent(new CustomEvent("gotchiverse:lens-handoff",{detail:{fitted:payload.target==="dock"}}));
        }
        if(action==="regional-chime")cue(data.trials?.chimes.complete?"reward":data.trials?.chimes.step?"step":"error");
        if(action==="regional-move" && data.trials?.fight?.phase==="won")cue("reward");
        if (data.world.id !== scope) onVoyage(data.world);
      }
    } catch (e) {
      if (e instanceof ApiError && e.status >= 400 && e.status < 500)
        remember(null);
      if (live.current)
        note(
          e instanceof ApiError
            ? e.message
            : ft("Connection lost. Retry the saved action."),
        );
    } finally {
      lock.current = false;
      if (live.current) setBusy(false);
    }
  }
  if (!s) return <p role="status">{ft(notice || "Opening field journal…")}</p>;
  const q = s.quests,
    site = (id?: string) => s.sites.find((t) => t.id === id) ?? s.trials?.sites.find(t=>t.id===id),
    near = (id?: string) => !!id && (q.near.includes(id) || !!s.trials?.sites.find(t=>t.id===id)?.near);
  const track = (id?: string) => {
    const t = site(id);
    return (
      t && (
        <Btn onClick={() => onTrack(t)}>
          <NavigationArrow size={16} /> {t.name}
        </Btn>
      )
    );
  };
  const sites = (key: string, optional = false) => (
    <select aria-label={key} name={key} required={!optional}>
      {optional && <option value="">{ft("None")}</option>}
      {s.sites
        .filter((t) => t.id !== "glint")
        .map((t) => (
          <option key={t.id} value={t.id}>
            {t.name}
          </option>
        ))}
    </select>
  );
  const info = (t: string) => <small>{ft(t)}</small>;
  const route = q.maps.find((r) => r.id === "errand")!;
  const iconFor = (id: string) =>
    ({
      visit: MapPin,
      trail: Path,
      return: ArrowUUpLeft,
      chest: TreasureChest,
      poi: Lighthouse,
      hunt: MagnifyingGlass,
      clue: Question,
      errand: Package,
    })[id] ?? FlagPennant;
  const port = near("dock"),
    camp = near("camp"),
    signal = near("signal");
  const target = route.targets[0];
  const nearbyScene=s.workshop?.scenes.find(scene=>!scene.preview && !scene.done && (scene.started?scene.nearEnd:scene.nearStart));
  
  const urgent = passageObjective(s);
  const FeaturedIcon = urgent.id==="dock" ? Anchor : s.world.south ? Compass : Package;
  const actionable=near(urgent.id);
  const primary=()=>{
    if (!actionable) {const t=site(urgent.id); if(t)onTrack(t);return;}
    if(isTrial(urgent.id)){window.dispatchEvent(new CustomEvent("gotchiverse:open",{detail:{id:urgent.id}}));return;}
    if(urgent.action==="Sail home"){run("return");return;}
    if (urgent.action==="Sail with Skiff") {run("depart");return;}
    if (s.world.south) {if (s.funding.surveyed)setTab("crew");else run("survey-signal");return;}
    run("field-step",{id:route.id,target});
  };
  const primaryLabel = actionable ? urgent.action : ft("Track")+" "+ft(site(urgent.id)?.name??"");
  if (trialId && s.trials) return <section className="gv-field">
    <fieldset disabled={busy || !!pending}><legend className="sr-only">{ft("Regional adventures")}</legend>
      <TrialDetail state={s.trials} focus={trialId} run={run} track={onTrack}/>
    </fieldset>
    {notice && notice !== s.trials.fight?.last && notice !== "The bout begins." && <p role="status" className="gf-notice">{ft(notice)}</p>}
    {pending && !busy && <button className="primary-button" onClick={()=>void send(pending)}>{ft("Retry saved action")}</button>}
  </section>;
  return (
    <section className="gv-field">
      <ScreenTabs
        value={tab}
        tabs={tabList.map((t) => ({ ...t, label: ft(t.label) }))}
        onChange={setTab}
        label={ft("Field journal")}
        sticky={false}
        withPanel={false}
        variant="sub"
      />
      {notice && (
        <p role="status" className="gf-notice">
          {ft(notice)}
        </p>
      )}
      {pending && !busy && (
        <button className="primary-button" onClick={() => void send(pending)}>
          {ft("Retry saved action")}
        </button>
      )}
      <fieldset disabled={busy || !!pending}>
        <legend className="sr-only">{ft("Field actions")}</legend>
        {q.glint && (
          <Btn onClick={() => run("investigate-glint")}>
            {ft("Inspect nearby glint")}
          </Btn>
        )}
        {tab === "quests" && !s.world.south && s.bridge?.ready && (
          <article className="gf-feature gf-spark">
            <Compass size={26} weight="duotone" />
            <div>
              <strong>{ft("Street Spark ready")}</strong>
              <small>{ft("Your outdoor GotchiGO walk charged today’s bonus for the Portal Bank.")}</small>
            </div>
            <button className="primary-button" onClick={() => run("bridge-claim-spark")}>
              {ft("Claim spark")}
            </button>
          </article>
        )}
        {tab === "quests" && !s.world.south && s.journey && (
          <details className="gf-card" open={!s.journey.allClaimed}>
            <summary>
              <FlagPennant size={20} weight="duotone" />
              {ft("Citaadel journey")}
              <small>{s.journey.done}/{s.journey.total}</small>
            </summary>
            {s.journey.steps.map((step) => {
              const rewardText = Object.entries(step.reward)
                .map(([k, v]) => `+${v} ${k.toUpperCase()}`)
                .join(" · ");
              return (
                <div className="gf-card gf-row" key={step.id}>
                  <CheckCircle size={20} weight={step.claimed ? "fill" : step.done ? "duotone" : "regular"} />
                  <div>
                    <b>{ft(step.title)}</b>
                    <small>{ft(step.detail)}</small>
                    <small>{rewardText}</small>
                  </div>
                  {step.claimed ? (
                    <small>{ft("Claimed")}</small>
                  ) : step.done ? (
                    <button className="primary-button" onClick={() => run("journey-claim", { id: step.id })}>
                      {ft("Claim reward")}
                    </button>
                  ) : step.action === "games" ? (
                    <Btn onClick={() => openSheet("games")}>
                      <GameController size={16} /> {ft("Guild games")}
                    </Btn>
                  ) : step.target ? (
                    <Btn
                      onClick={() =>
                        onTrack({
                          id: step.target!.id,
                          name: ft(step.target!.name),
                          kind: "journey",
                          x: step.target!.x,
                          z: step.target!.z,
                          description: ft(step.detail),
                        })
                      }
                    >
                      <NavigationArrow size={16} /> {ft("Show the way")}
                    </Btn>
                  ) : null}
                </div>
              );
            })}
          </details>
        )}
        {(tab === "quests" ||
          (tab === "crew" &&
            ((!s.world.south && port && !s.firstPassage && urgent.id === "dock") || (s.world.south && urgent.action==="Sail home")))) && (
          <article className="gf-feature">
            <FeaturedIcon size={28} weight="duotone" />
            <div>
              <strong>{ft(urgent.title)}</strong>
              <small>{ft(site(urgent.id)?.name??"")}</small>
              {urgent.id==="echo-wreck" && <p>{ft("The lamp only reflects the light. Follow its beam to the broken mast.")}</p>}
              {urgent.id==="wake-guard" && <p>{ft("Follow the answering call beyond the broken bow.")}</p>}
              {urgent.action==="Sail home" && <p>{ft("The Tide Cadet knows these clasps. Bring yours back through Tide Gate.")}</p>}
              {s.world.south && !s.funding.surveyed && <p>{ft(southernLead(s.world.name))}</p>}
              {!s.world.south && !s.firstPassage && <p>{ft(urgent.action==="Take the lens"?"Copper keeps a sea-glass lens under the striped awning.":urgent.action==="Fit the lens"?"Skiff needs the blue lens to read the reef at low tide.":"The lantern is lit. Skiff has room for you on the crossing.")}</p>}
            </div>
            <button className="primary-button" onClick={primary}>
              {ft(primaryLabel)}
            </button>
          </article>
        )}
        {tab==="quests" && !s.world.south && s.trials?.farm && <FarmOffer progress={s.trials.farm} open={()=>window.dispatchEvent(new CustomEvent("gotchiverse:open",{detail:{id:"tideglass-works"}}))}/>}
        {tab==="quests" && nearbyScene && <button className="secondary-button" onClick={()=>{setTab("workshop");window.dispatchEvent(new CustomEvent("gotchiverse:open",{detail:{id:nearbyScene.id}}))}}><FlagPennant/>{nearbyScene.title} · {nearbyScene.authorName}</button>}
        {(tab==="quests" || tab==="encounters") && !s.world.south && s.trials && <TrialsDirectory state={s.trials} onOpen={id=>window.dispatchEvent(new CustomEvent("gotchiverse:open",{detail:{id}}))}/>}
        {tab === "quests" && !s.world.south && (
          // The newer pastimes of the realm have sheets of their own; the journal points to them.
          <div className="gf-around" role="group" aria-label={ft("Around the Citaadel")}>
            <Btn onClick={() => openSheet("games")}><GameController size={18} />{ft("Guild games")}</Btn>
            <Btn onClick={() => openSheet("dweller")}><ChatCircleDots size={18} />{ft("Errands")}</Btn>
            <Btn onClick={() => openSheet("estate")}><House size={18} />{ft("Land register")}</Btn>
          </div>
        )}
        {tab === "quests" && !s.world.south && port && (
          <Btn onClick={() => setTab("crew")}>
            <Anchor size={18} /> {ft("South Beach crossing")}
          </Btn>
        )}
        {tab === "quests" && (
          <details className="gf-card">
            <summary>
              <Compass size={20} />
              {ft("All field quests")}
              <small>
                {fieldProgress(s).done}/{fieldProgress(s).total}
              </small>
            </summary>
            <div className="gf-card gf-row"><Lighthouse size={20}/><b>{ft("Great Altar")}</b><small>{ft(s.altar?.lit?"Your lantern shines in the crown.":"Visit the offering stone")}</small>
              {!s.world.south&&!s.altar?.lit&&<Btn onClick={()=>window.dispatchEvent(new CustomEvent("gotchiverse:open",{detail:{id:"great-altar"}}))}><Compass/>{ft("Find the offering stone")}</Btn>}
            </div>
            <div className="gf-card gf-row"><Tree size={20}/><b>{ft("Daark Forest")}</b>
              <small>{ft(s.trials?.landmarks["fud-moth"]?"Discovery recorded: canopy in bloom.":"Foresters’ fork")}</small>
              {!s.world.south && <Btn onClick={()=>window.dispatchEvent(new CustomEvent("gotchiverse:open",{detail:{id:s.trials?.landmarks["fud-moth"]?"fud-moth":"daark-trail"}}))}><Compass/>{ft(s.trials?.landmarks["fud-moth"]?"Regional adventures":"Walk to Daark Forest")}</Btn>}
            </div>
            <div className="gf-card gf-row"><Anchor size={20}/><b>{ft("Across the equator")}</b><small>{ft(s.firstPassage?"Complete":"Board at South Beach")}</small></div>
            {s.trials && <div className="gf-card gf-row"><Lighthouse size={20}/><b>{ft("The answering bell")}</b><small>{s.trials.expedition.demonstrated?ft("Complete"):s.trials.expedition.recovered?ft("Echo Clasp recovered"):s.trials.expedition.discovered?ft("Sounding Skiff"):tr("Southern frontier")}</small></div>}
            {Object.keys(s.trials?.expedition.fieldNotes??{}).length>0 && <details className="gf-card"><summary><Compass size={20}/>{ft("Guardians encountered")}</summary>{Object.entries(s.trials?.expedition.fieldNotes??{}).map(([biome,guardian])=><p key={biome}><b>{ft(biome)}</b> · {ft(guardian)}</p>)}</details>}
            {q.maps.map((r) => {
              const Icon = iconFor(r.id);
              return (
                <details key={r.id} className="gf-card">
                  <summary>
                    <Icon size={18} />
                    {ft(r.title)}
                    <small>
                      {r.done ? ft("Complete") : r.i + "/" + r.total}
                    </small>
                  </summary>
                  <p>{ft(r.hint)}</p>
                  {r.id === "chest" && !r.done && (
                    <>
                      {q.fight && <Challenge f={q.fight} run={run} />}
                      {!q.fight && (
                        <div className="gf-row">
                          {track("guardian")}
                          {near("guardian") && (
                            <>
                              <Btn onClick={() => run("encounter", { id: "guardian", kind: "duel" })}>
                                {ft("Challenge guardian (duel)")}
                              </Btn>
                              <Btn onClick={() => run("encounter", { id: "guardian", kind: "quiz" })}>
                                {ft("Challenge guardian (quiz)")}
                              </Btn>
                            </>
                          )}
                        </div>
                      )}
                      <small>{ft("Tip: defeating any Night Lickquidator or regional trial also breaks this ward.")}</small>
                    </>
                  )}
                  {r.targets.map((id) => (
                    <div className="gf-row" key={id}>
                      {track(id)}
                      {near(id) && !r.question && (
                        <Btn
                          onClick={() =>
                            run("field-step", { id: r.id, target: id })
                          }
                        >
                          <CheckCircle size={16} /> {ft("Confirm stop")}
                        </Btn>
                      )}
                    </div>
                  ))}
                  {r.question && (
                    <>
                      <p>{ft(r.question.prompt)}</p>
                      {r.question.choices.map((answer) => (
                        <Btn
                          key={answer}
                          onClick={() =>
                            run("field-step", { id: r.id, answer })
                          }
                        >
                          {answer}
                        </Btn>
                      ))}
                    </>
                  )}
                </details>
              );
            })}
          </details>
        )}
        {tab === "encounters" && (
          <>
            {!q.fight&&q.duelResult&&<details><summary>{ft("Previous duel")}</summary><small>{q.duelResult.picks.map(ft).join(" · ")}</small><small>{ft("Committed before round one")} {q.duelResult.commitment}</small><small>{ft("Reveal salt")} {q.duelResult.salt}</small></details>}
            {q.fight && <Challenge f={q.fight} run={run} />}
            {q.actors
              .slice()
              .sort((a, b) => Number(near(b.id)) - Number(near(a.id)))
              .map((n) => (
                <details
                  className="gf-card"
                  key={n.id}
                  open={near(n.id) || undefined}
                >
                  <summary>
                    {n.name}
                    <small>{n.role}</small>
                  </summary>
                  {track(n.id)}
                  {near(n.id) && (
                    <>
                      <Btn onClick={() => run("speak", { id: n.id })}>
                        <ChatCircleDots size={16} /> {ft("Talk")}{" "}
                      </Btn>
                      {n.id==="market"&&<Btn disabled={q.shards<2} onClick={()=>run("trade")}>{ft("Trade two shards")}</Btn>}
                      {n.id==="dock"&&<Btn onClick={()=>setTab("quests")}>{ft("Field journal")}</Btn>}
                      {n.id==="keeper"&&<Btn onClick={()=>setTab("kit")}>{ft("Daily board")}</Btn>}
                      {n.foe &&
                        q.formats.map((kind) => (
                          <Btn
                            key={ft(kind)}
                            onClick={() => run("encounter", { id: n.id, kind })}
                          >
                            {ft(kind)}
                          </Btn>
                        ))}
                    </>
                  )}
                </details>
              ))}
          </>
        )}
        {tab === "crew" && (
          <>
            <p>
              <b>{s.world.name}</b>{" "}
              {s.world.south
                ? "· " + ft("Leg") + " " + s.world.leg
                : "· " + ft("South Beach crossing")}
            </p>
            {!s.world.south ? (
              <>
                {track("dock")}
                {near("dock") && (
                  <>
                    {(s.firstPassage || urgent.action !== "Sail with Skiff") && <Btn onClick={() => run("depart")}>{ft("Sail south")}</Btn>}
                    <Form cmd="join" run={run} label={ft("Join crew")}>
                      <label>
                        {ft("Crew code")}
                        <input name="code" required maxLength={10} />
                      </label>
                    </Form>
                  </>
                )}
              </>
            ) : (
              <>
                <p>
                  {ft("Crew")} {s.world.code} · {s.crew.join(", ")}
                </p>
                {track("signal")}
                {near("signal") && (
                  <Btn onClick={() => run("survey-signal")}>
                    {ft("Record survey")}
                  </Btn>
                )}
                {track("camp")}
                {near("camp") && (
                  <>
                    <Btn
                      disabled={!s.funding.treasure || !s.funding.surveyed}
                      onClick={() => run("share-treasure")}
                    >
                      {ft(
                        s.funding.treasure
                          ? "Share surveyed treasure"
                          : "Treasure already shared",
                      )}
                    </Btn>
                    <Btn onClick={() => run("continue")}>
                      {ft("Explore farther")}
                    </Btn>
                    {urgent.action!=="Sail home" && <Btn onClick={() => run("return")}>{ft("Sail home")}</Btn>}
                  </>
                )}
              </>
            )}
            {near("signal") && (
              <Btn disabled={!s.funding.coin} onClick={() => run("coin")}>
                {ft(
                  s.funding.coin ? "Inspect signal cache" : "Cache collected",
                )}
              </Btn>
            )}
          </>
        )}
        {tab === "kit" && (
          <>
            {s.trials && <TrialEquipment state={s.trials} run={run}/>}
            <p>
              <b>
                {s.balance} {ft("local QGOLD")}
              </b>{" "}
              · {q.xp} {ft("field XP")} · {q.shards} {ft("shards")}
            </p>
            {!s.world.south && (
              <details className="gf-card">
                <summary>{ft("Your homestead")}</summary>
                {!s.home ? (
                  <>
                    {track("home")}
                    {near("home") && (
                      <Btn onClick={() => run("claim-home")}>
                        {ft("Claim your homestead")}
                      </Btn>
                    )}
                  </>
                ) : (
                  <>
                    <Btn
                      onClick={() =>
                        onTrack({
                          id: "homestead",
                          name: ft("Your homestead"),
                          kind: "home",
                          x: s.home!.x0 + 7.5,
                          z: s.home!.z0 + 5.5,
                          description: ft("Build on your 16 × 16 plot."),
                        })
                      }
                    >
                      {ft("Track plot")}
                    </Btn>
                    {s.bag["Signal lamp plan"] &&
                      !s.bag["Mounted signal lamp"] && (
                        <Btn onClick={() => run("place-signal-lamp")}>
                          {ft("Mount expedition lamp")}
                        </Btn>
                      )}
                  </>
                )}
              </details>
            )}
            {Object.keys(s.bag).map((t) => (
              <span className="gf-tag" key={t}>
                {t}
              </span>
            ))}
            {q.auras.map((item) => (
              <Btn
                key={item}
                disabled={item === q.equipped}
                onClick={() => run("wear", { item })}
              >
                {q.equipped === item ? "Equipped" : "Equip"} {item}
              </Btn>
            ))}
            {q.tickets > 0 && (
              <Btn onClick={() => run("roll")}>{ft("Use Wisp ticket")}</Btn>
            )}
            <details className="gf-card">
              <summary>{ft("Materials & recipes")}</summary>
              {track("camp")}
              {near("camp") && (
                <Btn onClick={() => run("discover")}>
                  {ft("Find sea glass")}
                </Btn>
              )}
              {track("market")}
              {near("market") && (
                <Btn onClick={() => run("trade")}>{ft("Trade two shards")}</Btn>
              )}
              {track("altar")}
              {near("altar") && (
                <Btn onClick={() => run("craft")}>
                  {ft("Forge Beacon Crown")}
                </Btn>
              )}
              {info("Two shards and a Harbour Halo at the foundry.")}
            </details>
            <details className="gf-card">
              <summary>{ft("Daily board")}</summary>
              <p>
                {["explore", "talk", "win"]
                  .map(
                    (k) =>
                      k +
                      " " +
                      (q.daily[k as keyof typeof q.daily] ? "✓" : "○"),
                  )
                  .join(" · ")}
              </p>
              <Btn
                disabled={
                  q.daily.paid ||
                  !q.daily.talk ||
                  !q.daily.explore ||
                  !q.daily.win
                }
                onClick={() => run("daily")}
              >
                {ft("Claim daily bonus")}{" "}
              </Btn>
            </details>
            <details className="gf-card">
              <summary>{ft("Field notes & local receipts")}</summary>
              {q.log.map((t, i) => (
                <p key={i}>{t}</p>
              ))}
              {s.receipts.map((r) => (
                <p key={r.id}>
                  {r.amount} · {r.source} · {r.status}
                </p>
              ))}
            </details>
          </>
        )}
        {tab==="workshop" && (s.world.south ? <p>{ft("Open the workshop in the northern world.")}</p> : s.workshop && <AuthoredScenes data={s.workshop} focus={sceneFocus} run={run} track={onTrack}/>)}
        {tab === "community" && (
          <>
            <details className="gf-card">
              <summary>{ft("Creator routes")}</summary>
              {!s.world.south && <Btn onClick={()=>setTab("workshop")}><FlagPennant/>{ft("3D workshop")}</Btn>}
              {q.routes.map((r) => (
                <div key={r.id}>
                  <b>{ft(r.title)}</b> {r.status} {track(r.target)}
                  {near(r.target) && !r.done && r.status === "published" && (
                    <Btn onClick={() => run("walk-route", { id: r.id })}>
                      {ft("Record stop")}{" "}
                    </Btn>
                  )}
                  {r.review &&
                    ["approve", "reject"].map((decision) => (
                      <Btn
                        key={ft(decision)}
                        onClick={() =>
                          run("review-route", { id: r.id, decision })
                        }
                      >
                        {ft(decision)}
                      </Btn>
                    ))}
                </div>
              ))}
              <Form run={run} cmd="post-route" label={ft("Submit route")}>
                <label>
                  {ft("Title")} <input name="title" required maxLength={100} />
                </label>
                <select name="kind" aria-label={ft("Route kind")}>
                  <option value="visit">{ft("visit")}</option>
                  <option value="trail">{ft("trail")}</option>
                  <option value="chest">{ft("chest")}</option>
                </select>
                {sites("stop")}
                {sites("stop", true)}
                {sites("stop", true)}
              </Form>
              {q.curator && q.explorers.length > 0 && (
                <Form
                  run={run}
                  cmd="invite-curator"
                  label={ft("Grant local review role")}
                >
                  <select name="explorer" aria-label={ft("Local explorer")}>
                    {q.explorers.map((e) => (
                      <option key={e.id} value={e.id}>
                        {e.name}
                      </option>
                    ))}
                  </select>
                </Form>
              )}
            </details>
            <details className="gf-card">
              <summary>{ft("Post a commission")}</summary>
              <Form run={run} cmd="post-job" label={ft("Post")}>
                <input
                  name="title"
                  aria-label={ft("Title")}
                  required
                  placeholder={ft("Title")}
                />
                <select name="type" value={jobType} onChange={e=>setJobType(e.target.value)} aria-label={ft("Task type")}>
                  {q.types.map((t) => (
                    <option key={t}>{t}</option>
                  ))}
                </select>
                {["chain","deliver"].includes(jobType)&&<div>{Array.from({length:stopKeys},(_,i)=><label key={i}>{ft("Earlier stop")} {i+1}{sites("via",true)}</label>)}<Btn disabled={stopKeys>=11} onClick={()=>setStopKeys(n=>n+1)}>{ft("Add stop")}</Btn></div>}
                {jobType==="recurring"&&<label>{ft("Rounds")}<input name="rounds" type="number" min={2} max={12} defaultValue={2} required/></label>}
                {sites("target")}
                <label>{ft("Audience")}<select name="visibility" value={visibility} onChange={e=>setVisibility(e.target.value)}>{["public","link","private","user","group"].map(value=><option key={value} value={value}>{ft(value)}</option>)}</select></label>
                {(visibility==="user"||visibility==="group")&&<label>{ft("Explorer names or IDs, separated by commas")}<input required name="audience"/></label>}
                <select name="mode" aria-label={ft("Award mode")}>
                  <option value="standard">{ft("standard")}</option>
                  <option value="review">{ft("review")}</option>
                  <option value="best">{ft("best")}</option>
                </select>
                <input
                  name="answer"
                  aria-label={ft("Answer key")}
                  placeholder={ft("Answer key")}
                />
                <label>
                  {ft("Simulated QGOLD")}{" "}
                  <input name="amount" type="number" min="0" defaultValue="0" />
                </label>
              </Form>
            </details>
            <details className="gf-card"><summary>{ft("Invited commissions")}</summary><Form run={run} cmd="open-job" label={ft("Open invitation")}><input name="code" required aria-label={ft("Commission link or code")} defaultValue={location.hash.startsWith("#job=")?location.hash.slice(5):""}/></Form></details>
            {q.jobs.map((j) => (
              <details className="gf-card" key={j.id}>
                <summary>
                  {j.title}
                  <small>{j.done ? "Complete" : j.type}</small>
                </summary>
                {j.invite&&<label>{ft("Share commission link")}<input readOnly value={location.origin+location.pathname+"#job="+j.invite} onFocus={e=>e.target.select()}/></label>}
                {track(j.target)}
                <p>
                  {j.amount} {ft("local QGOLD ·")} {j.status || j.mode}
                </p>
                {j.type === "meet" && (
                  <Btn onClick={() => run("check-in")}>
                    {ft("Check in for meeting")}{" "}
                  </Btn>
                )}
                {j.totalSteps>1&&<small>{Math.min(j.step+1,j.totalSteps)}/{j.totalSteps} · {ft("Follow the next stop shown above.")}</small>}
                {!j.mine && !j.done && !j.status && j.available && (
                  <Form
                    cmd="do-job"
                    run={run}
                    defaults={{ job: j.id }}
                    label={ft("Confirm step")}
                  >
                    {j.type === "answer" && (
                      <input
                        name="answer"
                        placeholder={ft("Answer")}
                        aria-label={ft("Answer")}
                      />
                    )}
                    {(["photo", "create"].includes(j.type) ||
                      j.mode !== "standard") && (
                      <input
                        name="proof"
                        aria-label={ft("Evidence")}
                        placeholder={ft("Your evidence")}
                      />
                    )}
                  </Form>
                )}
                {j.type === "photo" &&
                  !j.mine &&
                  !j.done &&
                  !j.status &&
                  j.available &&
                  near(j.target) && (
                    <Btn
                      onClick={() => {
                        try {
                          const image = capturePhoto();
                          if (!image) throw Error("Camera unavailable.");
                          run("submit-field-photo", { job: j.id, image });
                        } catch (e) {
                          note(
                            e instanceof Error
                              ? e.message
                              : "Camera unavailable.",
                          );
                        }
                      }}
                    >
                      {ft("Take field photo")}
                    </Btn>
                  )}
                {j.photos?.map((photo) => (
                  <details key={photo.id}>
                    <summary>
                      {ft("View field photo")} · {photo.worker}
                    </summary>
                    <img
                      loading="lazy"
                      alt={ft("Field photo submitted for review")}
                      src={
                        "/api/layer/gotchiverse/photo?id=" +
                        encodeURIComponent(photo.id)
                      }
                      style={{ width: "100%", height: "auto", maxWidth: 400 }}
                    />
                  </details>
                ))}
                {j.review.map((r) => (
                  <div key={r.worker}>
                    <p>{r.text}</p>
                    {["approve", "reject"].map((decision) => (
                      <Btn
                        key={ft(decision)}
                        onClick={() =>
                          run("do-job", {
                            job: j.id,
                            worker: r.worker,
                            decision,
                          })
                        }
                      >
                        {ft(decision)}
                      </Btn>
                    ))}
                  </div>
                ))}
                {j.canAppeal && (
                  <Form
                    cmd="do-job"
                    run={run}
                    defaults={{ job: j.id }}
                    label={ft("Appeal")}
                  >
                    <input name="appeal" aria-label={ft("Reason")} required />
                  </Form>
                )}
                {j.appeals.map((a) => (
                  <div key={a.worker}>
                    <p>{a.reason}</p>
                    {["uphold", "overturn"].map((ruling) => (
                      <Btn
                        key={ft(ruling)}
                        onClick={() =>
                          run("do-job", { job: j.id, worker: a.worker, ruling })
                        }
                      >
                        {ft(ruling)}
                      </Btn>
                    ))}
                  </div>
                ))}
                {j.mine && (
                  <Btn onClick={() => run("cancel-job", { job: j.id })}>
                    {ft("Close & refund")}{" "}
                  </Btn>
                )}
              </details>
            ))}
            <details className="gf-card">
              <summary>{ft("Secret charts")}</summary>
              <Form run={run} cmd="unlock-secret" label={ft("Open invitation")}>
                <input name="code" aria-label={ft("Private invitation code")} />
              </Form>
              {q.secrets.map((t) => (
                <div key={t.id}>
                  <strong>{t.title}</strong> {t.kind}
                  {t.code && (
                    <p>
                      {ft("Private invitation:")} {t.code}
                    </p>
                  )}
                  {t.boughtText && <p>{t.boughtText}</p>}
                  {t.reveal && <p>{t.reveal}</p>}
                  {track(t.target)}
                  {t.kind === "paid" && !t.mine && !t.purchase && (
                    <Btn onClick={() => run("buy-secret", { id: t.id })}>
                      {ft("Reveal ·")} {t.price} {ft("local QGOLD")}{" "}
                    </Btn>
                  )}
                  {t.prize > 0 &&
                    info(
                      t.remaining +
                        " local QGOLD reserved · " +
                        t.prize +
                        " per visit",
                    )}
                  {near(t.target) && !t.closed && !t.reveal && (
                    <Btn onClick={() => run("seek-secret", { id: t.id })}>
                      {ft("Inspect chart site")}{" "}
                    </Btn>
                  )}
                  {t.purchase === "held" && (
                    <Form
                      run={run}
                      cmd="dispute-secret"
                      label={ft("Request refund")}
                      defaults={{ id: t.id }}
                    >
                      <input
                        name="reason"
                        required
                        aria-label={ft("Refund reason")}
                      />
                    </Form>
                  )}
                  {t.disputes?.map((d) => (
                    <div key={d.buyer}>
                      {d.reason}
                      {["refund", "restore"].map((ruling) => (
                        <Btn
                          key={ft(ruling)}
                          onClick={() =>
                            run("resolve-secret", {
                              id: t.id,
                              buyer: d.buyer,
                              ruling,
                            })
                          }
                        >
                          {ft(ruling)}
                        </Btn>
                      ))}
                    </div>
                  ))}
                  {t.mine && !t.closed && (
                    <Btn onClick={() => run("close-secret", { id: t.id })}>
                      {ft("Close chart")}{" "}
                    </Btn>
                  )}
                </div>
              ))}
              <Form run={run} cmd="add-secret" label={ft("Seal chart")}>
                <input
                  name="title"
                  required
                  placeholder={ft("Chart name")}
                  aria-label={ft("Chart name")}
                />
                <input
                  name="text"
                  required
                  placeholder={ft("Hidden discovery")}
                  aria-label={ft("Hidden discovery")}
                />
                {sites("target")}
                <div>{Array.from({length:viaKeys},(_,i)=><label key={i}>{ft("Earlier stop")} {i+1}{sites("via",true)}</label>)}<Btn disabled={viaKeys>=29} onClick={()=>setViaKeys(n=>n+1)}>{ft("Add stop")}</Btn></div>
                <select name="kind" aria-label={ft("Chart kind")}>
                  {["place", "route", "private", "sponsored", "paid"].map(
                    (t) => (
                      <option key={t}>{t}</option>
                    ),
                  )}
                </select>
                <label>
                  {ft("Reveal price")}{" "}
                  <input name="price" type="number" min="0" defaultValue="0" />
                </label>
                <label>
                  {ft("Sponsored prize")}{" "}
                  <input name="prize" type="number" min="0" defaultValue="0" />
                </label>
                <label>
                  {ft("Slots")}{" "}
                  <input
                    name="slots"
                    type="number"
                    min="1"
                    max="50"
                    defaultValue="1"
                  />
                </label>
              </Form>
            </details>
          </>
        )}
      </fieldset>
    </section>
  );
}
