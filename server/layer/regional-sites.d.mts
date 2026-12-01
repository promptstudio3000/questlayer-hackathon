export interface RegionalSite {
  id: string;
  name: string;
  kind: string;
  x: number;
  y: number;
  z: number;
  description: string;
}
export function regionalSites(
  seed: number,
  south?: boolean,
): ReadonlyArray<RegionalSite>;
export function southernSites(seed:number):ReadonlyArray<RegionalSite>;
