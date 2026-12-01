// Shared local atlas. Coordinates are block positions in the existing voxel world.
// North is -z; the coastal strip narrows where the harbour meets the expedition sea.
export const EQUATOR_Z=160;
export const SOUTH_DOCK=Object.freeze({x:12.5,y:15,z:112.5});
export const SOUTH_CAMP=Object.freeze({x:12.5,y:15,z:192.5});
const toX=n=>Math.round((n-32)*40.96);
const toZ=n=>Math.round(n<=89?-3936+n*4000/89:64+(n-89)*96/11);
const regions=[
 ['ROFL Reefs',13,3,24,5,'reef'],['North Beach',24,8,29,8,'beach'],
 ['DeFi Desert',23,22,36,30,'dune'],['Broken Line',12,18,10,9,'antenna'],['Genesis Blocks',34,29,10,10,'pyramid'],
 ['Alpha River Valley',49,27,13,34,'river'],['Laughing Peaks',78,20,42,29,'peak'],['Shelnot Pass',80,12,10,8,'pass'],
 ['The Beyond',79,3,39,8,'beyond'],['The Ranging Range',96,56,7,61,'peak'],
 ['Caaverns',6,38,8,16,'cave'],['Daark Forest',21,46,28,16,'forest'],['Tree of FUD',28,44,6,8,'tree'],
 ['The Aarena',39,50,9,8,'arena'],['Yield Fields',49,44,13,13,'fields'],['Poly Lakes',62,50,16,18,'lake'],
 ['Phaantastic Grounds',75,44,19,17,'glade'],['Open Steppe',89,37,14,14,'steppe'],
 ['The Citaadel',31,72,54,36,'city'],['Great Portal',32,72,7,7,'portal'],['South Beach',29,94,42,7,'beach'],
 ['Aalpha Lake',62,68,9,25,'lake'],['Liquidator Ruins',69,78,15,14,'ruins'],['Maagma Springs',79,61,14,11,'springs'],
 ['Mount Oomf',89,73,12,16,'volcano'],['The Infinity Cliffs',81,89,28,13,'cliff'],['Impassable Sea',65,98,65,4,'sea']
];
export const atlasRegions=Object.freeze(regions.map(([name,p,q,w,h,biome])=>Object.freeze({
 id:name.toLowerCase().replaceAll(' ','-'),name,x:toX(p),z:toZ(q),width:Math.round(w*40.96),depth:toZ(q+h/2)-toZ(q-h/2),biome
})));
const byArea=[...atlasRegions].sort((a,b)=>a.width*a.depth-b.width*b.depth);
export function regionAt(x,z){
 if(z>=EQUATOR_Z)return null;
 for(const region of byArea)if(Math.abs(x-region.x)*2<=region.width&&Math.abs(z-region.z)*2<=region.depth)return region;
 return null;
}
const stops=[
 ['home','Lantern Court','home',12,1,'A row of amber lamps leads into the Citaadel.'],
 ['market','Copper Market','market',-14,5,'Copper awnings shelter the stalls.'],
 ['altar','Shard Foundry','altar',-30,-7,'Three crystal braziers surround a stone altar.'],
 ['keeper','Keeper’s Steps','keeper',4,12,'A violet standard hangs beside the keeper.'],
 ['gate','Tide Gate','gate',12,65,'A double arch guards the road to the coast.'],
 ['dock','South Beach Ferry','dock',12,112,'Two mooring posts frame the landing.'],
 ['camp','Harbour Camp','camp',-6,84,'A small campfire burns under a canvas shelter.'],
 ['chest','Lockbox Court','chest',33,7,'Three brass bands cross the lockbox lid.'],
 ['guardian','Brass Warden','guardian',34,15,'The brass sentry carries a square shield.'],
 ['wisp','Garden Wisp','wisp',-39,8,'A point of blue light flickers beneath the tree.'],
 ['boss','Watchtower Sentinel','boss',-30,64,'The old sentinel watches the tide.'],
 ['signal','Pilot Beacon','signal',27,93,'Three fins surround the harbour lamp.'],
 ['vent1','West workshop','vent',-28,45,'A cyan vane marks the inlet.'],
 ['vent2','Salt workshop','vent',-13,58,'A rose vane marks the inlet.'],
 ['vent3','East workshop','vent',32,62,'An amber vane marks the inlet.']
];
const north=Object.freeze(stops.map(([id,name,kind,x,z,description])=>Object.freeze({id,name,kind,x:x+.5,z:z+.5,description})));
const names=['Glasswater Fen','Ember Shelf','Signal Dunes','Fathom Wood'];
const targets=['siphon','fumarole','wind harp','root resonator'];
const signals=['Reed pilot station','Heat observatory','Sandglass relay','Listening spindle'];
const words=['Two mint fins surround the lamp.','Four copper fins surround the lamp.','Three violet fins surround the lamp.','Five golden fins surround the lamp.'];
export function frontierBiome(seed){const i=(seed>>>0)%4;return {id:i,name:names[i],fins:[2,4,3,5][i]};}
const southernNames=['Survey lodge','Tinker caravan','Field forge','Trail keeper','Broken arch','Return mooring','Survey camp','Buried lockbox','Shield crawler','Marsh wisp','Ridge sentinel'];
const southernOffsets=[[0,-13],[-18,-11],[-30,9],[-10,5],[17,-8],[0,-22],[0,0],[29,6],[18,11],[-27,21],[33,28],[10,37],[-28,33],[-8,47],[21,50],[41,44],[-35,55]];
const southernCache=new Map();
export function fieldSites(seed,south=false){
 if(!south)return north;
 if(southernCache.has(seed))return southernCache.get(seed);
 let h=seed>>>0;const rnd=()=>{h=(Math.imul(h,1664525)+1013904223)>>>0;return Math.floor(h/4294967296*7)-3;};
 const biome=frontierBiome(seed);
 const sites=southernOffsets.map(([dx,dz],i)=>{
  const source=north[i]??{id:'vent'+(i-11),kind:'vent',description:'A pale vane marks the inlet.'};
  const name=i<11?southernNames[i]:i===11?signals[biome.id]:['West','Salt','East','High','Low'][i-12]+' '+targets[biome.id];
  const x=SOUTH_CAMP.x+(i===6?0:dx+rnd()),z=SOUTH_CAMP.z+(i===6?0:dz+rnd());
  return Object.freeze({...source,x,z,name,description:i===11?words[biome.id]:source.description});
 });
 if(southernCache.size>48)southernCache.delete(southernCache.keys().next().value);
 const result=Object.freeze(sites);southernCache.set(seed,result);return result;
}

// The sounding route branches off the surveyed signal and closes a loop at camp.
const soundingPaths=new Map();
export function soundingRoute(seed){
 if(soundingPaths.has(seed))return soundingPaths.get(seed);
 const sites=fieldSites(seed,true),signal=sites.find(s=>s.id==="signal"),camp=sites.find(s=>s.id==="camp");
 const route=Object.freeze([signal,Object.freeze({x:signal.x+38,z:signal.z-5}),Object.freeze({x:signal.x+24,z:signal.z+22}),camp]);
 if(soundingPaths.size>=48)soundingPaths.clear();
 soundingPaths.set(seed,route);
 return route;
}
