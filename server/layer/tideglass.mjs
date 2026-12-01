// The service aisle, model pivots, material colours and inspection points are
// shared by the renderer and the server. The lines run west to east.
import { wardParcels } from "./citaadel-parcels.mjs";

const lot = wardParcels.find(p => p.use === "works");
// Include the short public approach so Talk still addresses the foreman from the gate.
export const inWorksFrontage=(x,z)=>x>=lot.x-1 && x<=lot.x+lot.width+4 && z>=lot.z-1 && z<=lot.z+lot.depth+1;
const materials = [
  ["fud", "FUD", 0x75c57f],
  ["fomo", "FOMO", 0xda89b7],
  ["alpha", "ALPHA", 0x7ddbd9],
  ["kek", "KEK", 0x9572c6],
];
export const farmGate = Object.freeze({id:"tideglass-works",name:"Tideglass Works",kind:"farm",x:lot.x+32.5,y:15,z:lot.z+31,description:"One reservoir came up dry on the last shift."});
export const worksAisle = Object.freeze({id:"worksAisle",name:"Compare the four pump lines",x:lot.x+16.5,z:farmGate.z});
export const pumpLines = materials.map(([key,label,color],i) => Object.freeze({
  id:"tideglass-"+key,name:label+" line",kind:"pipe",x:lot.x+18.5,y:15,z:lot.z+8+i*14.5,
  pumpX:lot.x+7,tankX:lot.x+22.7,color,broken:key==="fomo",marks:i+1,
  description:"A service joint between a pump and its reservoir.",
}));
export const farmSites = Object.freeze([farmGate,...pumpLines.map(({id,name,kind,x,y,z,description})=>Object.freeze({id,name,kind,x,y,z,description}))]);
