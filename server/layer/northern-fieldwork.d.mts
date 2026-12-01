import type { RegionalSite } from "./regional-sites.mjs";
export type StudyKind = "sample" | "sequence" | "weight" | "channel" | "span";
export interface Study extends RegionalSite {
  regionId: string;
  region: string;
  task: StudyKind;
  form: string;
  stone: number;
  accent: number;
  answer: number;
  result: string;
}
export const researchTranslations: Record<string, string>;
export const researchStations: readonly Study[];
export const researchSites: readonly RegionalSite[];
export function researchMission(id: string): Study | undefined;
export function researchMarker(id: string): number | undefined;
export function northStop(id: string): RegionalSite | undefined;
export function readOrder(station: Study, marker: number): number;

export function spanSite(station: Study): {
  dx: number;
  dz: number;
  length: number;
};
