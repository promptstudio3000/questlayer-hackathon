import type { Parcel } from "./realm-estate.mjs";
export type AlchemicaKind = "fud" | "fomo" | "alpha" | "kek";
export type DeedPrice = Record<AlchemicaKind | "qgold", number>;
export type HouseLink = { title: string; url: string };
/** A parcel as the estate panel and the world see it. */
export type ParcelView = Parcel & {
  label: string; sizeName: string; zoneName: string;
  /** "District 1b" inside the Citaadel, null elsewhere. */
  districtName: string | null;
  /** Display name of the keeper, or null for open land. */
  owner: string | null; mine: boolean; guild: boolean;
  link: HouseLink | null; note: string | null;
  /** Null once the land has a keeper. */
  price: DeedPrice | null;
};
export type EstateView = {
  limit: number; open: number;
  /** The lot underfoot; `refusal` says why the deed cannot be signed now, null when it can. */
  here: (ParcelView & { refusal: string | null }) | null;
  mine: ParcelView[]; near: ParcelView[];
};
type Spot = { x: number; y: number; z: number } | null | undefined;
type World = Record<string, any>;
type Explorer = Record<string, any>;
export const ALCHEMICA_KINDS: readonly AlchemicaKind[];
export const ESTATE_LIMIT: number;
export const DEED_REACH: number;
export const GUILD: Readonly<{ id: "guild"; name: string }>;
export const GUILD_GAMES: readonly Readonly<{ title: string; url: string; note: string }>[];
export const SPAWN: Readonly<Record<"night" | "day", Readonly<{ x: number; z: number }>>>;
export function parcelPrice(parcel: Parcel): DeedPrice;
export function guildParcels(): Map<string, Readonly<{ parcel: Parcel; link: HouseLink; note: string }>>;
export function cleanLink(input: unknown): HouseLink;
export function keeperOf(w: World, parcel: string): string | null;
export function keptParcels(w: World): string[];
export function parcelsOf(w: World, p: Explorer): string[];
export function estateOwnerAt(w: World, x: number, z: number): string | null;
/** True or false on a surveyed lot, null on land the estate does not rule. */
export function mayBuildAt(w: World, p: Explorer, x: number, z: number): boolean | null;
export function estateView(w: World, p: Explorer, h: unknown, r: Spot): EstateView;
export function estateAction(w: World, p: Explorer, h: unknown, r: Spot, cmd: string, a: Record<string, unknown>, today: string): string;
