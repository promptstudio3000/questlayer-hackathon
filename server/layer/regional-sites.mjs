import {researchSites} from "./northern-fieldwork.mjs";
import { windcutSites } from "./windcut-reach.mjs";
import { farmSites } from "./tideglass.mjs";
// Model anchors and authoritative interaction ground in the permanent northern atlas.
import { frontierBiome, soundingRoute } from "./gotchiverse-world.mjs";
import { column } from "./world.mjs";
import { expeditionBlock } from "./expedition-world.mjs";
const data = [
  ["fud-moth","Pitch Moth","moth",-104.5,-1926.5,"Lantern-light has gone missing from the canopy."],
  ["fud-pod-west","Western cocoon","pod",-114.5,-1930.5,"A silk husk hangs from a low branch."],
  ["fud-pod-north","Northern cocoon","pod",-103.5,-1936.5,"A silk husk hangs from a low branch."],
  ["fud-pod-east","Eastern cocoon","pod",-94.5,-1928.5,"A silk husk hangs from a low branch."],
  ["line-relay","Copper Relay","landmark",-794.5,-3124.5,"A silent dish overlooks the Broken Line."],
  ["lake-sluice","Mirror Weir","landmark",1211.5,-1675.5,"A jammed wheel stands over the lakes."],
  [
    "tide-spar",
    "Tide Cadet",
    "spar",
    19.5,
    72.5,
    "A harbour cadet offers a practice bout.",
  ],
  [
    "arena-spar",
    "Echo Jack",
    "spar",
    287.5,
    -1688.5,
    "A clockwork challenger waits at the central ring.",
  ],
  [
    "fud-chimes",
    "Chime Cairn",
    "puzzle",
    -131.5,
    -1947.5,
    "Three root chimes grow around this cairn.",
  ],
  [
    "fud-one",
    "Eastern root",
    "root",
    -122.5,
    -1949.5,
    "A root carries pale rings.",
  ],
  [
    "fud-two",
    "Southern root",
    "root",
    -136.5,
    -1938.5,
    "A root carries pale rings.",
  ],
  [
    "fud-three",
    "Western root",
    "root",
    -139.5,
    -1955.5,
    "A root carries pale rings.",
  ],
];
const southernCache=new Map();
const guards=["Reedback Skipper","Cinder Crab","Tuning Scarab","Bellwood Moth"];
export function southernSites(seed){
  if(southernCache.has(seed))return southernCache.get(seed);
  const [,wreck,guard]=soundingRoute(seed);
  const sites=Object.freeze([
    Object.freeze({...wreck,y:15,id:"echo-wreck",kind:"wreck",name:"Sounding Skiff",description:"A sounding bell hangs beneath the broken bow."}),
    Object.freeze({...guard,y:15,id:"wake-guard",kind:"spar",name:guards[frontierBiome(seed).id],description:"Something stirs beyond the old skiff."}),
  ]);
  if(southernCache.size>=48)southernCache.clear();
  southernCache.set(seed,sites);
  return sites;
}
const cache = new Map();
export function regionalSites(seed, south = false) {
  if (south) return southernSites(seed);
  if (!cache.has(seed)) {
    const sites = data.map(([id, name, kind, x, z, description]) => {
      const xx = Math.floor(x),
        zz = Math.floor(z);
      const y =
        expeditionBlock(seed, xx, 14, zz) == null
          ? column(seed, xx, zz, id.startsWith("fud-")).height + 1
          : 15;
      return Object.freeze({ id, name, kind, x, y, z, description });
    });
    if (cache.size >= 8) cache.clear();
    cache.set(seed, Object.freeze([...sites,...farmSites,...windcutSites,...researchSites]));
  }
  return cache.get(seed);
}
