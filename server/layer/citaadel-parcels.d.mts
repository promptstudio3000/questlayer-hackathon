export const parcelDistrict:string;
export const wardParcels:ReadonlyArray<{id:string;name:string;size:string;x:number;z:number;use:string;width:number;depth:number}>;
export const wardStreets:ReadonlyArray<{name:string;x0:number;z0:number;x1:number;z1:number}>;
export function wardSurface(x:number,z:number):"path"|"grass"|"brick"|"harvest"|null;
