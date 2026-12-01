import type { Half, Parcel } from "./realm-estate.mjs";
export type Portal = {
  /** "n:<beacon>" and "d:<beacon>" for the wild portals of each half, "h:<parcel>" for a home portal, "c:n" and "c:d" for the two courts. */
  id: string; kind: "wild" | "home" | "court"; half: Half; x: number; y: number; z: number; parcel?: string;
};
export const PORTAL_REACH: number;
export const COURT_PORTAL: Readonly<{ x: number; z: number }>;
export function courtPortal(seed: number, side: Half): Portal;
export function homePortal(seed: number, parcel: Parcel): Portal;
export function portalsNear(seed: number, x: number, z: number, radius: number, owned?: readonly string[]): Portal[];
export function portalById(seed: number, id: string): Portal | null;
export function portalTwin(seed: number, portal: Portal): Portal | null;
