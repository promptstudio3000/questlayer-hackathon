export type Half = "night" | "day";
export type ZoneId = "citaadel" | "grid" | "beyond";
export type ParcelSize = "humble" | "reasonable" | "spacious" | "paartner";
export type Parcel = {
  /** "n" or "d" and the serial: n1 is the Night parcel nearest the Great Portal. */
  id: string; serial: number; half: Half; zone: ZoneId; ring: 0 | 1 | 2; size: ParcelSize;
  x: number; z: number; width: number; depth: number;
  /** Id of the street block the parcel stands in, such as "N0042". */
  district: string;
  /** Number of its Citaadel district on the original map, such as "1b" or "27"; null in the Grid and the Beyond. */
  citaadel: string | null;
  open: boolean;
};
export type QuarterPlan = "spacious" | "mixed" | "reasonable" | "paartner";
/** A street block: four quarters around a street cross. */
export type District = {
  id: string; half: Half; rank: number; x0: number; z0: number; size: number; zone: ZoneId; ring: 0 | 1 | 2;
  citaadel: string | null; first: number; count: number; open: boolean;
  /** `type` names the plan of the quarter; a "mixed" quarter holds one Spacious, four Reasonable and sixteen Humble parcels. */
  quarters: { type: QuarterPlan; x0: number; z0: number }[];
};
/** A district of the Citaadel as the original map numbers it. The Night half holds map rows 0 to 2, the Day half rows 3 to 5. */
export type CitaadelDistrict = {
  id: string; name: string; half: Half;
  /** Column (0 to 8, west to east) and row (0 to 5, north to south) on the original map. */
  column: number; row: number; x0: number; z0: number; width: number; depth: number;
};
export type EstateCount = { total: number; humble: number; reasonable: number; spacious: number; paartner: number };
export const REALM_TOTAL: number;
export const REALM_ACT_ONE: number;
export const HALVES: readonly Half[];
export const HALF_TOTAL: Readonly<Record<Half, number>>;
export const ZONES: readonly { id: ZoneId; name: string; ring: 0 | 1 | 2; last: Readonly<Record<Half, number>> }[];
export const PARCEL_SIZES: Readonly<Record<ParcelSize, { name: string; width: number; depth: number }>>;
export const QUARTER: number;
export const STREET: number;
export const DISTRICT_SIZE: number;
export const DISTRICT_PITCH: number;
export const SIZE_SHARE: Readonly<Record<"humble" | "reasonable" | "spacious", number>>;
export const QUARTER_PLANS: readonly Readonly<{ id: QuarterPlan; weight: number; count: number; lots: Readonly<Partial<Record<ParcelSize, number>>> }>[];
export const CITAADEL_ROWS: readonly (readonly string[])[];
/** The walls of the Citaadel on the Night half; the Day half mirrors them. */
export const CITAADEL_WALLS: Readonly<{ x0: number; z0: number; x1: number; z1: number }>;
export const GREAT_PORTAL: Readonly<{ x: number; z: number }>;
export const DAY_PORTAL: Readonly<{ x: number; z: number }>;
/** Parcels of each half on sale: the whole Citaadel. */
export function estateOpen(): number;
export function citaadelDistrictAt(x: number, z: number): CitaadelDistrict | null;
export function citaadelDistricts(side: Half): CitaadelDistrict[];
export function halfAt(z: number): Half;
export function mirrorBlock(z: number): number;
export function mirrorZ(z: number): number;
export function parcelAt(x: number, z: number): Parcel | null;
export function estateSurface(x: number, z: number): "street" | "lot" | null;
export function parcelById(id: string): Parcel | null;
export function districtsNear(x: number, z: number, radius: number): District[];
export function districtParcels(id: string): Parcel[];
export function parcelsNear(x: number, z: number, radius: number): Parcel[];
export function estateSummary(): {
  total: number; open: number; districts: Record<Half, number>;
  halves: Record<Half, Record<ZoneId, EstateCount>>;
  /** Parcels per Citaadel district, by its number on the original map. */
  citaadel: Record<string, number>;
  reach: Record<ZoneId, number>;
};
