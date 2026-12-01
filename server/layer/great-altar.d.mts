export interface AltarStop {id:string;name:string;description?:string;x:number;y:number;z:number}
export const altarCentre:Readonly<{x:number;z:number}>;
export const altarDesk:Readonly<AltarStop>;
export const altarGate:Readonly<AltarStop>;
export const courtGate:Readonly<AltarStop>;
export const courtLanding:Readonly<{x:number;y:number;z:number}>;
export const altarLanding:Readonly<{x:number;y:number;z:number}>;
export const altarStops:readonly AltarStop[];
export function atAltarStop(p:{x:number;y:number;z:number}|null,site:AltarStop):boolean;
