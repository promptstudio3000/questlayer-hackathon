export interface PumpLine {id:string;name:string;kind:string;x:number;y:number;z:number;description:string;marks:number;color:number;broken:boolean;pumpX:number;tankX:number}
export const farmGate: Readonly<Omit<PumpLine,"marks"|"color"|"broken"|"pumpX"|"tankX">>;
export const pumpLines: readonly PumpLine[];
export const farmSites: readonly (typeof farmGate)[];
export function inWorksFrontage(x: number, z: number): boolean;
export const worksAisle: Readonly<{id:string;name:string;x:number;z:number}>;
