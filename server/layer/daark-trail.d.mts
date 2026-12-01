export type ForestStop=Readonly<{id:string;name:string;x:number;z:number}>;
export const forestTrailhead:ForestStop;
export const forestFork:ForestStop;
export const forestWalk:readonly ForestStop[];
export function forestGoal(id:string|undefined):boolean;
export function inFudGlade(x:number,z:number):boolean;
