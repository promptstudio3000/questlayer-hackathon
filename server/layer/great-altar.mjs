// Coordinates are physical places in the permanent north. The atlas pin is the monument centre.
import { atlasRegions } from "./gotchiverse-world.mjs";
const centre = atlasRegions.find(place => place.id === "great-portal");
export const altarCentre = Object.freeze({x:centre.x, z:centre.z});
export const courtGate = Object.freeze({id:"lantern-arch",name:"Lantern Arch",x:4.5,y:15,z:1.5});
export const altarGate = Object.freeze({id:"altar-arch",name:"Pilgrims’ Gate",x:centre.x+.5,y:15,z:centre.z+53.5});
export const altarDesk = Object.freeze({id:"great-altar",name:"Great Altar",x:centre.x+.5,y:15,z:centre.z+28.5});
export const courtLanding=Object.freeze({x:12.5,y:15,z:6.5});
export const altarLanding = Object.freeze({x:altarGate.x,y:altarGate.y,z:altarGate.z-12});
export const altarStops = Object.freeze([courtGate,altarGate,altarDesk]);
export function atAltarStop(p,site) {
  return !!p && Math.hypot(p.x-site.x,p.z-site.z)<=5 && Math.abs(p.y-site.y)<=2.5;
}
