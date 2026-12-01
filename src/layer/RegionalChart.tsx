import { useEffect, useRef, useState } from "react";
import {
  Compass,
  FlagPennant,
  NavigationArrow,
  Anchor,
  ArrowUp,
} from "@phosphor-icons/react";
import { chartRegion, northPercent } from "./chart-projection";
import { fieldLocation, fieldText as ft } from "./field-text";
import {
  receiveSurvey,
  surveyFrame,
  surveyPoint,
  SURVEY_WIDTH,
  SURVEY_HEIGHT,
  type SurveyFrame,
} from "./survey-stream";
import type { Waypoint } from "./WorldAtlas";
import "./regional-chart.css";

type Props = {
  x: number;
  z: number;
  y?: number;
  heading: number;
  seed: number;
  south: boolean;
  target?: Waypoint;
  large?: boolean;
};
const bound = (n: number, l: number, h: number) => Math.min(h, Math.max(l, n));
const atlas = import.meta.env.BASE_URL + "art/gotchiverse/northern-atlas.webp";
export function RegionalChart({
  x,
  z,
  y = 15,
  heading,
  seed,
  south,
  target,
  large = false,
}: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [captured, setFrame] = useState<SurveyFrame | null>(null);
  useEffect(() => {
    setFrame(null);
    return receiveSurvey((shot) => {
      if (shot.key !== seed + "/" + south) return;
      const ctx = canvas.current?.getContext("2d");
      if (!ctx) return;
      ctx.drawImage(shot.image, 0, 0);
      setFrame((old) =>
        old?.cx === shot.frame.cx &&
        old?.cz === shot.frame.cz &&
        old.width === shot.frame.width
          ? old
          : shot.frame,
      );
    });
  }, [seed, south]);
  const desired = surveyFrame(x, z, south);
  const live =
    !!captured &&
    captured.cx === desired.cx &&
    captured.cz === desired.cz &&
    captured.width === desired.width;
  const ward = !south && desired.cx === -24 && desired.cz === 3;
  const frame = live ? captured : ward ? desired : null;
  const pos = frame && surveyPoint(frame, x, z, y);
  const to = frame && target && surveyPoint(frame, target.x, target.z);
  const ahead =
    frame &&
    surveyPoint(frame, x - Math.sin(heading), z - Math.cos(heading), y);
  const angle =
    pos && ahead
      ? (Math.atan2(
          (ahead.x - pos.x) * SURVEY_WIDTH,
          (pos.y - ahead.y) * SURVEY_HEIGHT,
        ) *
          180) /
        Math.PI
      : 0;
  const region = chartRegion(x, z, south, seed);
  const worldPos = northPercent(x, z);
  const continentMarker = south
    ? { x: 32, y: 98 }
    : { x: bound(worldPos.x, 2, 98), y: bound(worldPos.y, 2, 98) };
  return (
    <div
      className={"gv-region-chart" + (large ? " is-large" : "")}
      aria-label={ft("Gotchiverse regional chart")}
    >
      <div className="gv-survey-image">
        {ward ? (
          <img
            src={
              import.meta.env.BASE_URL +
              "art/gotchiverse/lantern-ward-survey.webp"
            }
            className="gv-survey-fallback"
            alt=""
          />
        ) : (
          !live && (
            <span className="gv-survey-wait">
              <Compass aria-hidden="true" />
              {ft("Surveying terrain…")}
            </span>
          )
        )}
        <canvas
          ref={canvas}
          width={SURVEY_WIDTH}
          height={SURVEY_HEIGHT}
          className={live ? "is-ready" : ""}
          role="img"
          aria-label={ft("Aerial view of the 3D world")}
        />
        <span className="gv-survey-north" aria-hidden="true">
          <ArrowUp weight="bold" />N
        </span>
        {to &&
          pos &&
          Math.hypot(
            (to.x - pos.x) * SURVEY_WIDTH,
            (to.y - pos.y) * SURVEY_HEIGHT,
          ) > 9 && (
            <span
              className="gv-survey-flag"
              style={{
                left: bound(to.x * 100, 5, 95) + "%",
                top: bound(to.y * 100, 10, 94) + "%",
              }}
              title={ft(target!.name)}
            >
              <FlagPennant weight="fill" />
            </span>
          )}
        {pos && (
          <span
            className="gv-survey-player"
            style={{
              left: bound(pos.x * 100, 3, 97) + "%",
              top: bound(pos.y * 100, 5, 95) + "%",
              transform: "translate(-50%,-50%) rotate(" + angle + "deg)",
            }}
            title={ft("My location")}
          >
            <svg viewBox="0 0 20 20" aria-hidden="true">
              <path
                d="M10 2 17 17 10 14 3 17Z"
                fill="white"
                stroke="#322045"
                strokeWidth="2.3"
                strokeLinejoin="round"
              />
            </svg>
          </span>
        )}
        <span className="gv-survey-continent" aria-hidden="true">
          <img src={atlas} alt="" />
          <i
            style={{
              left: continentMarker.x + "%",
              top: continentMarker.y + "%",
            }}
          />
        </span>
      </div>
      <div className="gv-survey-caption">
        {south ? <Anchor weight="fill" /> : <Compass weight="duotone" />}
        <b title={fieldLocation(region)}>{large ? fieldLocation(region) : ft(region === "Tree of FUD" ? "Daark Forest" : region)}</b>
      </div>
      {large && (
        <div className="gv-chart-key">
          <span>
            <NavigationArrow />
            {ft("My location")}
          </span>
          {target && (
            <span>
              <FlagPennant />
              {ft(target.name)}
            </span>
          )}
          <span>
            <Compass />
            {ft("World north")}
          </span>
          {south && (
            <span>
              <Anchor />
              {ft("Below the equator")}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
