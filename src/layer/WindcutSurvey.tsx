import {
  Compass,
  FlagPennant,
  Footprints,
  Notebook,
  Stamp,
  Tire,
} from "@phosphor-icons/react";
import type { RegionalSite, RegionalState } from "./RegionalTrials";
import type { FieldSite } from "./GotchiverseField";
import { fieldSites } from "../../server/layer/gotchiverse-world.mjs";
import { fieldText as ft } from "./field-text";

const ferry = fieldSites(0, false).find((s) => s.id === "dock")!;

type Props = {
  state: RegionalState;
  site: RegionalSite;
  run: (action: string, payload?: Record<string, unknown>) => void;
  track: (site: FieldSite) => void;
};
export function WindcutSurvey({ state, site, run, track }: Props) {
  const sampled = !!state.landmarks["windcut-survey"];
  const finished = !!state.landmarks["windcut-arch"];
  const camp = site.id === "windcut-survey";
  const next = state.sites.find(
    (s) => s.id === (camp ? "windcut-arch" : "windcut-survey"),
  );
  const go = (goal: FieldSite, label: string) => (
    <button className="secondary-button" onClick={() => track(goal)}>
      <Compass />
      {ft(label)}
    </button>
  );
  return (
    <article className="gv-trial-detail">
      <header>
        <Footprints size={30} weight="duotone" />
        <div>
          <small>{ft("South Beach · Windcut Reach")}</small>
          <h2>{ft(site.name)}</h2>
        </div>
      </header>
      <p>{ft(site.description)}</p>
      {finished ? (
        <>
          <p className="gf-notice">
            <Notebook />{" "}
            {ft(
              "Field note · A Dire Tire crossed Windcut Reach before the tide turned.",
            )}
          </p>
          {go(ferry, "Return to the ferry")}
        </>
      ) : !site.near ? (
        go(site, "Track this place")
      ) : camp && !sampled ? (
        <>
          <p>
            {ft(
              "Press the charcoal sheet against the track. What left this trail?",
            )}
          </p>
          <button
            className="primary-button"
            onClick={() => run("regional-windcut-sample")}
          >
            <Stamp />
            {ft("Take a tread rubbing")}
          </button>
        </>
      ) : camp && next ? (
        <>
          <p>
            {ft(
              "The notched groove follows the timber crossing. Look under the arch for its other end.",
            )}
          </p>
          {go(next, "Follow the groove")}
        </>
      ) : !sampled && next ? (
        <>
          <p>{ft("The surveyor left paper and charcoal at Saltprint Camp.")}</p>
          {go(next, "Find the field table")}
        </>
      ) : (
        <>
          <p>
            {ft(
              "Compare the rubbing with the exposed machine. Which trace continues through the arch?",
            )}
          </p>
          <div className="gv-trial-directory">
            {(
              [
                ["foot", "Paired footprints", Footprints],
                ["wheel", "One block-tread wheel", Tire],
                ["runner", "Smooth sled runners", FlagPennant],
              ] as const
            ).map(([imprint, label, Icon]) => (
              <button
                className="secondary-button"
                key={imprint}
                onClick={() => run("regional-windcut-match", { imprint })}
              >
                <Icon />
                {ft(label)}
              </button>
            ))}
          </div>
        </>
      )}
    </article>
  );
}
