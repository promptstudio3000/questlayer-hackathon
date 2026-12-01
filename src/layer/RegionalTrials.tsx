import {NorthernFieldwork,NorthernIndex} from "./NorthernFieldwork";
import {researchMission} from "../../server/layer/northern-fieldwork.mjs";
import { WindcutSurvey } from "./WindcutSurvey";
import { FarmDetail, type FarmProgress } from "./TideglassQuest";
import {
  Butterfly,
  Bell,
  Radio,
  Anchor,
  CheckCircle,
  Compass,
  Footprints,
  Heart,
  Leaf,
  Lightning,
  Shield,
  ShieldChevron,
  Sparkle,
  Sword,
  Tree,
  Trophy,
  Waves,
  Wind,
} from "@phosphor-icons/react";
import type { ExpeditionProgress } from "./first-passage";
import type { FieldSite } from "./GotchiverseField";
import { fieldLocation, fieldText as ft } from "./field-text";
import "./regional-trials.css";

export type RegionalSite = FieldSite & { near: boolean; y: number };
type Move = { id: string; label: string; detail: string };
export type RegionalState = {
  mothAwake?: boolean;
  farm: FarmProgress;
  sites: RegionalSite[];
  expedition: ExpeditionProgress;
  landmarks: Record<string,boolean>;
  northStudies?: Record<string,{step:number;setting:number;carrying:boolean}>;
  fight: null | {
    site: string;
    phase: "active" | "won" | "lost";
    token: string;
    round: number;
    hp: number;
    maxHp: number;
    enemyHp: number;
    enemyMaxHp: number;
    intent: string;
    cue: string;
    choices: Move[];
    last: string;
    claspActivated?: boolean;
  };
  chimes: {
    step: number;
    token: string;
    complete: boolean;
    started: boolean;
    clue?: string;
  };
  wins: Record<string, number>;
  equipment: {
    items: {
      id: number;
      name: string;
      source: string;
      verified: boolean;
      equipped: boolean;
      slot: string;
      modifiers: Record<string, number> | null;
    }[];
    aura: string | null;
    fieldItem: string | null;
    fieldItems: string[];
  };
};
type Act = (cmd: string, payload?: Record<string, unknown>) => void;
export const isTrial = (id?: string) =>
  !!id && (researchMission(id)!==undefined || id==="windcut-arch" || id==="windcut-survey" || ["tide-spar","arena-spar","echo-wreck","wake-guard","line-relay","lake-sluice"].includes(id) || id.startsWith("tideglass-") || id.startsWith("fud-"));
const isBell = (id: string) => ["fud-chimes","fud-one","fud-two","fud-three"].includes(id);
const regions = ["windcut-survey", "tide-spar", "fud-chimes", "fud-moth", "arena-spar", "line-relay", "lake-sluice"];
const areaName=(id:string)=>id.startsWith("windcut-")?"Windcut Reach":({"tide-spar":"Tide Gate","arena-spar":"Aarena Sparring (turn-based)","echo-wreck":"Southern frontier","wake-guard":"Southern frontier","line-relay":"Broken Line","lake-sluice":"Poly Lakes"}[id] ?? "Tree of FUD");
const moveHints: Record<string, string> = {
  brace: "Block the sweep",
  sidestep: "Dodge the charge",
  counter: "Interrupt the lunge",
};
const moveIcons: Record<string, typeof Shield> = {
  brace: Shield,
  sidestep: Footprints,
  counter: Sword,
};
const regionIcon = (id: string) =>
  id==="fud-moth" ? Butterfly : id.startsWith("fud-pod-") ? Leaf : id.startsWith("windcut-") ? Footprints : isBell(id) ? Tree : id === "echo-wreck" ? Anchor : id === "line-relay" ? Radio : id === "lake-sluice" ? Waves : id === "arena-spar" ? Trophy : ShieldChevron;
export function emitTrialScene(state?: RegionalState) {
  if (!state) return;
  const sound = state.chimes;
  const rows = state.sites.map((site) => {
    const f = state.fight?.site === site.id ? state.fight : null;
    return {
      id: site.id,
      intent: f?.intent,
      phase: f?.phase,
      round: f?.round ?? 0,
      chimes: sound.step,
      ...state.northStudies?.[researchMission(site.id)?.id??""],
      complete: (site.kind==="moth" || site.kind==="pod") ? !!state.landmarks["fud-moth"] : site.kind==="fieldwork" ? !!state.landmarks[researchMission(site.id)!.id] : site.id.startsWith("tideglass-") ? !!state.farm?.done : site.id==="echo-wreck" ? state.expedition.discovered : site.id==="wake-guard" ? state.expedition.stage==="return" : (site.kind==="landmark" || site.kind==="windcut") ? !!state.landmarks[site.id] : isBell(site.id) ? sound.complete : !!state.wins[site.id],
      awake: (site.kind==="moth" || site.kind==="pod") ? !!state.mothAwake : site.id==="wake-guard" && state.expedition.discovered,
    };
  });
  window.dispatchEvent(
    new CustomEvent("gotchiverse:regional-state", { detail: { sites: rows } }),
  );
}
export function TrialsDirectory({
  state,
  onOpen,
}: {
  state: RegionalState;
  onOpen: (id: string) => void;
}) {
  return (
    <details className="gf-card">
      <summary>
        <Compass size={20} />
        {ft("Regional adventures")}
      </summary>
      <div className="gv-trial-directory">
        {regions.map((id) => {
          const p = state.sites.find((s) => s.id === id);
          if (!p) return null;
          const Icon = regionIcon(id);
          return (
            <button
              key={id}
              className="secondary-button"
              onClick={() => onOpen(id)}
            >
              <Icon size={22} weight="duotone" />
              <span>
                <b>{ft(p.name)}</b>{id==="fud-moth" && state.landmarks[id] && <small><CheckCircle/>{ft("Discovery recorded: canopy in bloom.")}</small>}
                <small>
                  {fieldLocation(areaName(id))}
                </small>
              </span>
            </button>
          );
        })}
      </div>
      {state.sites.some(s=>s.kind==="fieldwork") && <NorthernIndex state={state} open={onOpen}/>}
    </details>
  );
}
const benefits: Record<string, string> = {
  NRG: "Vigor +1",
  AGG: "Counter +1",
  SPK: "Sidestep +1",
  BRN: "Brace +1",
};
export function TrialEquipment({
  state,
  run,
}: {
  state: RegionalState;
  run: Act;
}) {
  const gear = state.equipment;
  return (
    <details
      className="gf-card"
      open={gear.items.length + gear.fieldItems.length > 0}
    >
      <summary>
        <ShieldChevron size={20} />
        {ft("Sparring equipment")}
      </summary>
      <p>
        {ft(
          "Your equipped gear sets your bonuses at the start of each bout. Each trait counts once.",
        )}
      </p>
      {gear.aura && (
        <p>
          <Sparkle size={16} /> {ft(gear.aura)} · {ft("Vigor +1")}
        </p>
      )}
      {gear.items.length === 0 && (
        <p>{ft("Beat the Tide Cadet to earn your first practice wearable.")}</p>
      )}
      {gear.items.map((i) => (
        <div key={i.id} className="gv-trial-gear">
          <Sparkle size={22} />
          <div>
            <b>{i.name}</b>
            <small>
              {ft(
                i.verified
                  ? "Verified original"
                  : i.source === "original"
                    ? "Saved wardrobe item"
                    : "Map copy",
              )}
            </small>
            <small>
              {(i.modifiers &&
                Object.entries(i.modifiers)
                  .filter(([, v]) => v !== 0)
                  .map(([trait, v]) => trait + " " + (v > 0 ? "+" : "") + v)
                  .join(" · ")) ||
                ft("No catalogued combat modifier")}
            </small>
            <small>
              {Object.entries(i.modifiers ?? {})
                .filter(([, v]) => v !== 0)
                .map(([key]) => ft(benefits[key]))
                .join(" · ")}
            </small>
          </div>
          <button
            className="secondary-button"
            onClick={() =>
              run("regional-equip", { id: i.id, equipped: !i.equipped })
            }
          >
            {ft(i.equipped ? "Unequip" : "Equip")}
          </button>
        </div>
      ))}
      {gear.fieldItems.map((item) => (
        <div key={item} className="gv-trial-gear">
          <Leaf size={22} />
          <div>
            <b>{ft(item)}</b>
            <small>
              {ft(
                item === "Echo Clasp" ? "First successful sidestep: two extra damage." : item === "Tide Buckle"
                  ? "Soften the first incoming hit by one."
                  : "Brace +1",
              )}
            </small>
          </div>
          <button
            className="secondary-button"
            onClick={() =>
              run("regional-kit", {
                item: gear.fieldItem === item ? null : item,
              })
            }
          >
            {ft(gear.fieldItem === item ? "Unequip" : "Equip")}
          </button>
        </div>
      ))}
    </details>
  );
}
function Vitality({
  name,
  hp,
  max,
}: {
  name: string;
  hp: number;
  max: number;
}) {
  return (
    <div className="gv-trial-hp">
      <span>
        {name}{" "}
        <b>
          {hp}/{max}
        </b>
      </span>
      <progress value={Math.max(0, hp)} max={max} aria-label={name} />
    </div>
  );
}
export function TrialDetail({
  state,
  focus,
  run,
  track,
}: {
  state: RegionalState;
  focus: string;
  run: Act;
  track: (site: FieldSite) => void;
}) {
  const site = state.sites.find((s) => s.id === focus);
  if (!site) return null;
  if(site.kind==="fieldwork")return <NorthernFieldwork state={state} site={site} run={run} track={track}/>;
  if(site.kind==="windcut")return <WindcutSurvey state={state} site={site} run={run} track={track}/>;
  if(focus.startsWith("tideglass-") && state.farm) return <FarmDetail state={state} site={site} run={run} track={track}/>;
  const fight = state.fight?.site === focus ? state.fight : null,
    chime = state.chimes;
  const otherBout =
    !fight && state.fight?.phase === "active" ? state.fight : null;
  const otherSite =
    otherBout && state.sites.find((s) => s.id === otherBout.site);
  const Icon = regionIcon(focus);
  const expedition=state.expedition;
  const claspOn=state.equipment.fieldItem==="Echo Clasp";
  const wreck=focus==="echo-wreck", guard=focus==="wake-guard", landmark=site.kind==="landmark";
  const destination=(id:string)=>state.sites.find(s=>s.id===id);
  const go=(id:string)=>{const t=destination(id);if(t)track(t)};
  const equipClasp=<button className="secondary-button" onClick={()=>run("regional-kit",{item:"Echo Clasp"})}><Sparkle/>{ft("Pin on the Echo Clasp")}</button>;

  return (
    <article className="gv-trial-detail">
      <header>
        <Icon size={30} weight="duotone" />
        <div>
          <small>
            {fieldLocation(areaName(focus))}
          </small>
          <h2>{ft(site.name)}</h2>
        </div>
      </header>
      {(!fight || fight.phase !== "active") && <p>{ft(focus==="fud-moth" && state.landmarks[focus]
        ? "Golden seeds glow beside the clearing. The lanterns have returned to the Tree of FUD."
        : focus==="fud-moth" && state.mothAwake ? "The silken shell is open. A pair of dusted wings beats above the roost." : site.description)}</p>}
      {site.kind==="pod" ? <>
        {!site.near ? <button className="primary-button" onClick={()=>track(site)}><Compass/>{ft("Track this place")}</button> : state.mothAwake ? <button className="secondary-button" onClick={()=>go("fud-moth")}><Butterfly/>{ft("Follow the light")}</button> : <>
          <p>{ft(focus==="fud-pod-west"?"A long tear runs through the empty shell.":focus==="fud-pod-east"?"The husk lies flat against its twig.":"Three raised bands encircle a heavy, sealed shell.")}</p>
          <button className="primary-button" onClick={()=>run("regional-ring-pod",{site:focus})}><Bell/>{ft("Ring the root beneath it")}</button>
        </>}
      </> : focus==="fud-moth" && !!state.landmarks[focus] ? <p role="status"><CheckCircle/>{ft("Discovery recorded: canopy in bloom.")}</p> : focus==="fud-moth" && !state.mothAwake ? <>
        {!site.near ? <button className="primary-button" onClick={()=>track(site)}><Compass/>{ft("Track this place")}</button> : <>
        <p>{ft("Silk catches on the empty roost. Follow it to the low branches and look for a shell with something still inside.")}</p>
        {state.sites.filter(s=>s.kind==="pod").map(p=><button className="secondary-button" key={p.id} onClick={()=>track(p)}><Footprints/>{ft(p.name)}</button>)}</>}
      </> : landmark ? <>
        <p>{ft(state.landmarks[focus] ? focus==="line-relay"?"Copper Relay is transmitting.":"The wheel is turning again." : focus==="line-relay"?"The dish has dropped below the other masts. Raise it until its copper signal clears the dunes.":"Driftwood has jammed the lake wheel. Lift the sluice to send water through the paddles.")}</p>
        {!site.near ? <button className="primary-button" onClick={()=>track(site)}><Compass/>{ft("Track this place")}</button> : !state.landmarks[focus] && <button className="primary-button" onClick={()=>run("regional-landmark",{site:focus})}><Icon/>{ft(focus==="line-relay"?"Raise the dish":"Lift the sluice")}</button>}
      </> : wreck ? <>
        {!site.near ? <button className="primary-button" onClick={()=>track(site)}><Compass/>{ft("Track this place")}</button> :
         expedition.stage==="signal" ? <p>{ft("Take a bearing at the signal lamp first.")}</p> :
         !expedition.discovered ? <><p>{ft("The pilot’s boat lies on its side. Something inside answers each flash from the mast.")}</p><button className="primary-button" onClick={()=>run("regional-discover-wreck")}><Bell/>{ft("Lift the sounding bell")}</button></> :
         <><p>{ft(expedition.stage==="guard"?"The bell still works. Its clasp is caught on the creature that has been answering the pilot.":"The sounding bell is quiet now.")}</p>{expedition.stage==="guard"&&<button className="primary-button" onClick={()=>go("wake-guard")}><Footprints/>{ft("Follow the guardian")}</button>}</>}
      </> : guard && !expedition.discovered ? <p>{ft("Follow the answering bell to the skiff first.")}</p> : isBell(focus) ? (
        <>
          {chime.complete ? (
            <p>
              <CheckCircle size={20} /> {ft("The roots are singing again.")}
            </p>
          ) : (
            <>
              {chime.started && (
                <p>
                  <Bell size={18} />{" "}
                  {ft(chime.clue || "Read the notches on the cairn.")}{" "}
                  <b>{chime.step}/3</b>
                </p>
              )}
              {!site.near ? (
                <button className="primary-button" onClick={() => track(site)}>
                  <Compass />
                  {ft("Track this place")}
                </button>
              ) : focus === "fud-chimes" ? (
                !chime.started ? (
                  <button
                    className="primary-button"
                    onClick={() => run("regional-chime-start")}
                  >
                    <Leaf />
                    {ft("Listen to the roots")}
                  </button>
                ) : (
                  <p>{ft("Close the journal and touch a chime.")}</p>
                )
              ) : chime.started ? (
                <button
                  className="primary-button"
                  onClick={() =>
                    run("regional-chime", { site: focus, token: chime.token })
                  }
                >
                  <Bell />
                  {ft("Ring this chime")}
                </button>
              ) : (
                <button
                  className="secondary-button"
                  onClick={() => {
                    const cairn = state.sites.find(
                      (s) => s.id === "fud-chimes",
                    );
                    if (cairn) track(cairn);
                  }}
                >
                  {ft("Find the cairn")}
                </button>
              )}
            </>
          )}
        </>
      ) : (
        <>
          {focus==="tide-spar" && expedition.stage==="practice" && fight?.phase!=="active" && <div className="gv-clasp-tip"><Sparkle/><span>{ft("Skiff wants to see the clasp ring. Wear it, then sidestep the cadet’s charge.")}</span>{!claspOn&&equipClasp}</div>}
          {fight && (
            <div className="gv-trial-vitals">
              <Vitality name={ft("You")} hp={fight.hp} max={fight.maxHp} />
              <Vitality
                name={ft(site.name)}
                hp={fight.enemyHp}
                max={fight.enemyMaxHp}
              />
            </div>
          )}
          {!site.near ? (
            <button className="primary-button" onClick={() => track(site)}>
              <Compass />
              {ft("Track this place")}
            </button>
          ) : otherBout && otherSite ? (
            <>
              <p>
                {ft("Current opponent")} · {ft(otherSite.name)}
              </p>
              <button
                className="primary-button"
                onClick={() => track(otherSite)}
              >
                <Compass />
                {ft("Resume this bout")}
              </button>
              <button
                className="text-button"
                onClick={() =>
                  run("regional-forfeit", { token: otherBout.token })
                }
              >
                {ft("Leave bout")}
              </button>
            </>
          ) : fight?.phase === "active" ? (
            <>
              <p className="gv-trial-cue" aria-live="polite">
                {fight.intent === "sweep" ? (
                  <Waves />
                ) : fight.intent === "charge" ? (
                  <Lightning />
                ) : (
                  <Wind />
                )}
                <strong>{ft(fight.cue)}</strong>
              </p>
              <div className="gv-trial-moves">
                {fight.choices.map((move) => {
                  const MoveIcon = moveIcons[move.id] ?? Sword;
                  return (
                    <button
                      className="secondary-button"
                      key={move.id}
                      onClick={() =>
                        run("regional-move", {
                          token: fight.token,
                          choice: move.id,
                        })
                      }
                    >
                      <MoveIcon size={22} />
                      <b>{ft(move.label)}</b>
                      <small>{ft(moveHints[move.id] ?? move.detail)}</small>
                    </button>
                  );
                })}
              </div>
            </>
          ) : (
            <button
              className="primary-button"
              onClick={() => run("regional-start", { site: focus })}
            >
              <Sword />
              {ft(
                fight?.phase === "lost"
                  ? "Try again"
                  : fight?.phase === "won"
                    ? "Spar again"
                    : focus==="fud-moth" ? "Drive off the moth" : guard ? "Challenge the guardian" : "Begin sparring",
              )}
            </button>
          )}
          {fight?.phase === "active" && (
            <details className="gv-move-help">
              <summary>{ft("Guarded exchange")}</summary>
              <p>
                {ft(fight.choices.find((m) => m.id === "brace")?.detail ?? "")}
              </p>
            </details>
          )}
          {fight?.phase === "active" && (
            <button
              className="text-button"
              onClick={() => run("regional-forfeit", { token: fight.token })}
            >
              {ft("Leave bout")}
            </button>
          )}
          {guard && fight?.phase==="won" && <div className="gv-clasp-tip"><Sparkle/><span>{ft(expedition.demonstrated?"Guardian recorded in your field notes.":claspOn?"Echo Clasp equipped. Take it home to the Tide Cadet.":"The Echo Clasp is yours. Pin it on before your next bout.")}</span>{!claspOn&&equipClasp}<button className="primary-button" onClick={()=>window.dispatchEvent(new CustomEvent("gotchiverse:track-camp"))}><Anchor/>{ft("Find the boat home")}</button></div>}
          {fight?.claspActivated && <p className="gv-clasp-proof" role="status"><Sparkle/>{ft("Echo Clasp rang · +2 damage on the sidestep")}</p>}
          {fight?.phase === "won" && !guard && (
            <button
              className="secondary-button"
              onClick={() =>
                window.dispatchEvent(
                  new CustomEvent("gotchiverse:open", {
                    detail: { id: "trial-kit" },
                  }),
                )
              }
            >
              <ShieldChevron />
              {ft("Open sparring equipment")}
            </button>
          )}
          {fight?.last && fight.last !== "Read the first tell." && (
            <p className="gv-round-result" role="status">
              {fight.phase === "won" ? <Trophy /> : <Heart />}
              {ft(fight.last)}
            </p>
          )}
        </>
      )}
    </article>
  );
}
