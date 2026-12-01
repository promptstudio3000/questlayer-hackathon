import { useId, useState } from "react";
import {
  ArrowsClockwise,
  ArrowRight,
  Bridge,
  CheckCircle,
  Compass,
  CompassRose,
  Drop,
  Flower,
  MapPin,
  Minus,
  MusicNotes,
  Plus,
  Scales,
  Waves,
} from "@phosphor-icons/react";
import {
  researchStations,
  researchMission,
  researchMarker,
} from "../../server/layer/northern-fieldwork.mjs";
import { researchNeighbours } from "../../server/layer/northern-roads.mjs";
import type { RegionalSite, RegionalState } from "./RegionalTrials";
import type { FieldSite } from "./GotchiverseField";
import { fieldText as ft } from "./field-text";

const modes = {
  sample: Flower,
  sequence: MusicNotes,
  span: Bridge,
  channel: Waves,
  weight: Scales,
};
const instructions = {
  sample:
    "Find a specimen with pale tips. Check the beds, then bring one cutting back here.",
  sequence:
    "Find the three markers nearby. Sound them in order from one pale band to three.",
  span: "Read the notches between the sockets. Fit a spare span of the same length.",
  channel:
    "Only one inlet carries a bright, rippled flow. Line up the pointer before releasing the gate.",
  weight:
    "The old weight has pale bands. Load one slug per band before lifting.",
};
const markers = ["West marker", "Centre marker", "East marker"];
type Props = {
  state: RegionalState;
  site: RegionalSite;
  run: (cmd: string, payload?: Record<string, unknown>) => void;
  track: (site: FieldSite) => void;
};
const slugChoices = [
  "Short · one notch",
  "Medium · two notches",
  "Long · three notches",
];
export function NorthernIndex({
  state,
  open,
}: {
  state: RegionalState;
  open: (id: string) => void;
}) {
  const [id, select] = useState(researchStations[0].id),
    label = useId();
  const s = researchMission(id)!;
  const Icon = modes[s.task];
  return (
    <div className="gv-north-index">
      <label htmlFor={label}>
        <CompassRose size={20} />
        {ft("Northern field notes")}
      </label>
      <select id={label} value={id} onChange={(e) => select(e.target.value)}>
        {researchStations.map((t) => (
          <option key={t.id} value={t.id}>
            {t.region} · {ft(t.name)}
            {state.landmarks[t.id] ? " · " + ft("Recorded") : ""}
          </option>
        ))}
      </select>
      <button className="secondary-button" onClick={() => open(s.id)}>
        <Icon size={20} />
        {ft(s.name)}
        <ArrowRight size={16} />
      </button>
    </div>
  );
}
export function NorthernFieldwork({ state, site, run, track }: Props) {
  const s = researchMission(site.id)!;
  const marker = researchMarker(site.id)!;
  const Icon = modes[s.task];
  const complete = !!state.landmarks[s.id],
    progress = state.northStudies?.[s.id] ?? {
      step: 0,
      setting: 0,
      carrying: false,
    };
  const nearby = researchNeighbours(s.id);
  const move = (operation: string, extra: Record<string, unknown> = {}) =>
    run("regional-fieldwork", { site: site.id, operation, ...extra });
  const go = (id: string, label: string) => {
    const spot = state.sites.find((p) => p.id === id);
    return (
      spot && (
        <button
          key={id}
          className="secondary-button"
          onClick={() => track(spot)}
        >
          <Compass size={20} />
          {ft(label)}
        </button>
      )
    );
  };
  return (
    <article className="gv-trial-detail">
      <header>
        <Icon size={30} weight="duotone" />
        <div>
          <small>
            {s.region} · {ft("Northern field notes")}
          </small>
          <h2>{ft(marker < 0 ? s.name : site.name)}</h2>
        </div>
      </header>
      <p>{ft(s.description)}</p>
      {complete ? (
        <>
          <p className="gf-notice">
            <CheckCircle />
            {ft(s.result)}
          </p>
          {nearby.length > 0 && (
            <div className="gv-trial-directory">
              <p>{ft("The survey road continues to")}</p>
              {nearby.map((n) => go(n.id, n.name))}
            </div>
          )}
        </>
      ) : !site.near ? (
        go(site.id, "Track this place")
      ) : marker >= 0 ? (
        <>
          <p>
            {ft(
              s.task === "sequence"
                ? "Count the pale bands on this marker."
                : "Inspect the tips on this bed before collecting.",
            )}
          </p>
          <button
            className="primary-button"
            onClick={() => move(s.task === "sample" ? "collect" : "sound")}
          >
            <Icon />
            {ft(
              s.task === "sample"
                ? "Collect this specimen"
                : "Sound this marker",
            )}
          </button>
          {s.task === "sample" && progress.carrying ? (
            go(s.id, "Carry it to the workbench")
          ) : s.task === "sequence" ? (
            <div className="gv-trial-directory">
              <small>
                {ft("Signal")} {progress.step}/3
              </small>
              {markers.map(
                (name, i) => i !== marker && go(s.id + "-" + i, name),
              )}
            </div>
          ) : null}
        </>
      ) : (
        <>
          <p>{ft(instructions[s.task])}</p>
          {s.task === "sequence" || s.task === "sample" ? (
            <div className="gv-trial-directory">
              {progress.carrying && s.task === "sample" ? (
                <button
                  className="primary-button"
                  onClick={() => move("place")}
                >
                  <Flower />
                  {ft("Set the specimen in the cradle")}
                </button>
              ) : (
                markers.map((name, i) => go(s.id + "-" + i, name))
              )}
              {s.task === "sequence" && (
                <small>
                  {ft("Signal")} {progress.step}/3
                </small>
              )}
            </div>
          ) : s.task === "channel" ? (
            <>
              <p className="gf-notice">
                <MapPin />
                {ft(markers[progress.setting])}
              </p>
              <div className="gv-trial-directory">
                <button
                  className="secondary-button"
                  onClick={() => move("turn")}
                >
                  <ArrowsClockwise />
                  {ft("Turn the wheel one notch")}
                </button>
                <button
                  className="primary-button"
                  onClick={() => move("release")}
                >
                  <Drop />
                  {ft("Release the gate")}
                </button>
              </div>
            </>
          ) : s.task === "weight" ? (
            <>
              <p className="gf-notice">
                <Scales />
                {ft("Loaded weights")} {progress.setting}/3
              </p>
              <div className="gv-trial-directory">
                <button
                  className="secondary-button"
                  disabled={progress.setting >= 3}
                  onClick={() => move("add")}
                >
                  <Plus />
                  {ft("Add weight")}
                </button>
                <button
                  className="secondary-button"
                  disabled={progress.setting <= 0}
                  onClick={() => move("remove")}
                >
                  <Minus />
                  {ft("Remove weight")}
                </button>
                <button
                  className="primary-button"
                  onClick={() => move("raise")}
                >
                  <Scales />
                  {ft("Lift the rig")}
                </button>
              </div>
            </>
          ) : (
            <div className="gv-trial-directory">
              {slugChoices.map((txt, i) => (
                <button
                  className="secondary-button"
                  key={txt}
                  onClick={() => move("fit", { size: i })}
                >
                  <Bridge />
                  {ft(txt)}
                </button>
              ))}
            </div>
          )}
        </>
      )}
    </article>
  );
}
