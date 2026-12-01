import {altarCentre} from "../../server/layer/great-altar.mjs";
// The HUD and open atlas consume the same low-frequency image of the current scene.
export type SurveyFrame = { cx: number; cz: number; width: number };
export const SURVEY_WIDTH = 576,
  SURVEY_HEIGHT = 360,
  SURVEY_TILT = Math.PI * 0.285,
  SURVEY_YAW = -Math.PI * 0.095;
export function surveyFrame(x: number, z: number, south: boolean): SurveyFrame {
  if(!south && Math.abs(x-altarCentre.x)<65 && Math.abs(z-altarCentre.z)<76)
    return {cx:altarCentre.x,cz:altarCentre.z-15,width:190};
  if (south && Math.abs(x - 14) < 80 && Math.abs(z - 215) < 78)
    return { cx: 15, cz: 216, width: 176 };
  if (!south && x >= -99 && x <= 49 && z >= -41 && z <= 48)
    return { cx: -24, cz: 3, width: 162 };
  if (!south && x >= -55 && x <= 53 && z > 48 && z <= 139)
    return { cx: 2, cz: 85, width: 165 };
  if (!south && x > 52 && x < 139 && z > 46 && z < 151)
    return { cx: 73, cz: 95, width: 170 };
  return {
    cx: Math.round(x / 48) * 48,
    cz: Math.round(z / 48) * 48,
    width: 230,
  };
}
export function surveyPoint(f: SurveyFrame, x: number, z: number, y = 15) {
  const dx = x - f.cx,
    dz = z - f.cz,
    c = Math.cos(SURVEY_YAW),
    s = Math.sin(SURVEY_YAW);
  return {
    x: 0.5 + (dx * c - dz * s) / f.width,
    y:
      0.5 +
      ((dx * s + dz * c) * Math.sin(SURVEY_TILT) -
        (y - 15) * Math.cos(SURVEY_TILT)) /
        ((f.width * SURVEY_HEIGHT) / SURVEY_WIDTH),
  };
}
export function surveyBounds(f: SurveyFrame, chunk: number) {
  const w = f.width / 2,
    d = (w * SURVEY_HEIGHT) / SURVEY_WIDTH / Math.sin(SURVEY_TILT);
  const c = Math.abs(Math.cos(SURVEY_YAW)),
    s = Math.abs(Math.sin(SURVEY_YAW));
  const dx = w * c + d * s + 4,
    dz = w * s + d * c + 10;
  return {
    x0: Math.floor((f.cx - dx) / chunk),
    x1: Math.floor((f.cx + dx) / chunk),
    z0: Math.floor((f.cz - dz) / chunk),
    z1: Math.floor((f.cz + dz) / chunk),
  };
}
type Shot = { key: string; image: HTMLCanvasElement; frame: SurveyFrame };
const subscribers = new Set<(shot: Shot) => void>();
let latest: Shot | undefined;
export const hasSurveyReader = () => subscribers.size > 0;
export function receiveSurvey(read: (shot: Shot) => void) {
  subscribers.add(read);
  if (latest) read(latest);
  return () => {
    subscribers.delete(read);
  };
}
export function publishSurvey(shot: Shot) {
  latest = shot;
  for (const read of subscribers) read(shot);
}
export function clearSurvey(image: HTMLCanvasElement) {
  if (latest?.image === image) latest = undefined;
}
