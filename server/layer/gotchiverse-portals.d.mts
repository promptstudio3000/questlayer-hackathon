import type { Half } from "./realm-estate.mjs";
import type { Portal } from "./realm-portals.mjs";
export type NamedPortal = Portal & { name: string; note: string };
/** One way a portal offers. A closed way carries its reason in `note` and no landing. */
export type PortalWay =
  | { to: string; label: string; note: string; open: true; half: Half; x: number; y: number; z: number }
  | { to: string; label: string; note: string; open: false };
export type PortalView = { reach: number; here: NamedPortal | null; ways: PortalWay[]; near: NamedPortal[]; discovered?: number };
type Spot = { x: number; y: number; z: number } | null | undefined;
type Realm = { seed: number; code?: string | null; half?: Half };
export const PORTAL_SIGHT: number;
export function portalView(w: Record<string, any>, p: Record<string, any>, h: Realm, r: Spot): PortalView;
export function portalAction(
  w: Record<string, any>, p: Record<string, any>, h: Realm, r: Spot, cmd: string, a: Record<string, unknown>,
  move: (spot: { x: number; y: number; z: number }, half: Half) => void,
): string;
