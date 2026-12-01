import { farmGate,pumpLines } from "../../server/layer/tideglass.mjs";
import { wardParcels } from "../../server/layer/citaadel-parcels.mjs";
type Box=(x:number,y:number,z:number,w:number,h:number,d:number,color:number,solid?:boolean)=>void;
type Site=(x:number,z:number,rotation?:number,floor?:number)=>void;
const ink=0x413346, wall=0x887a95, cap=0xe3d5c7, brass=0xe0ae64;
const timber=0x765740, jade=0x53967e, violet=0x8552a1, water=0x63cecf;

// All positions go through the existing district renderer's spatial buckets
// and collision index. A single renderer and material serve the whole ward.
export function dressParcelWard(site:Site, box:Box, tag:(id:string|null)=>void=()=>{}, mountAltar?:(x:number,z:number)=>void) {
  function pillar(x:number,z:number,h:number){
    box(x,h/2,z,.64,h,.64,wall,true);box(x,h+.06,z,.85,.14,.85,cap);
  }
  function aaltar(x:number,z:number,large:boolean){
    site(x,z);const scale=large?1:.57;
    const cube=(y:number,w:number,h:number,col:number)=>box(0,y*scale,0,w*scale,h*scale,w*scale,col,true);
    cube(.19,4.1,.38,ink);cube(.53,3.35,.3,wall);cube(.81,2.9,.3,violet);
    cube(1.04,2.25,.19,brass);cube(1.2,1.9,.18,ink);
    for(let i=0;i<5;i++){
      const size=[.58,.95,1.2,.94,.50][i];
      cube(1.63+i*.26,size,.29,i%2?0xc89adb:0x9655b1);
    }
    for(const dx of [-1.5,1.5])for(const dz of [-1.5,1.5]){
      box(dx*scale,.78*scale,dz*scale,.43*scale,1*scale,.43*scale,wall);
      box(dx*scale,1.36*scale,dz*scale,.47*scale,.18*scale,.47*scale,water);
    }
  }
  function machine(x:number,z:number,color:number,well:boolean,dynamicWater=false){
    site(x,z);
    box(0,.21,0,well?4.1:3.4,.42,well?3.9:2.8,ink,true);
    if(well){
      for(const side of [-1,1]){
        box(side*1.73,.89,0,.37,1.34,3.65,wall,true);
        box(0,.89,side*1.67,3.65,1.34,.37,wall,true);
        box(side*1.71,1.62,0,.54,.20,3.94,cap);
        box(0,1.62,side*1.72,3.94,.20,.54,cap);
      }
      if(!dynamicWater){
      box(0,1.25,0,3.08,.15,2.98,color,true);
      box(-.49,1.35,.26,1.15,.08,.18,cap);
      box(.58,1.35,-.27,.58,.08,.18,cap);
      }
    }else{
      box(0,1.25,0,1.35,1.75,1.2,wall,true);
      box(.88,1.89,0,2.75,.37,1.05,brass,true);
      box(1.93,1.26,0,.48,1.37,.53,ink,true);
      box(0,2.70,0,1.05,1.23,1,ink,true);
      box(0,3.12,0,1.45,.40,1.35,color,true);
      box(0,3.59,0,.65,.53,.65,color,true);
    }
  }
  for(const p of wardParcels){
    site(p.x,p.z);
    // Engraved corner markers and open thresholds indicate a lot's true extent.
    for(const i of [.35,p.width-.35])for(const j of [.35,p.depth-.35]){
      box(i,.16,j,.62,.31,.62,ink,true);
      box(i,.34,j,.66,.12,.66,p.use==="works"?brass:p.use==="home"?jade:violet);
    }
    // Narrow engraved bands leave every house threshold unobstructed.
    for(const side of [.26,p.width-.26])box(side,.021,p.depth/2,.13,.037,p.depth-.6,wall);
    for(const side of [.26,p.depth-.26])box(p.width/2,.021,side,p.width-.6,.037,.13,wall);
    if(p.use==="home"){
      // A small inset channeling stone occupies a corner beyond the front door.
      box(.9,.32,p.depth-1,.88,.64,.81,wall,true);
      box(.9,.64,p.depth-1,.97,.13,.88,brass);
      box(.9,.86,p.depth-1,.39,.35,.37,violet);
      box(.9,1.10,p.depth-1,.20,.15,.20,water);
    }
  }
  const farm=wardParcels.find(p=>p.use==="works")!;
  site(farm.x,farm.z);
  // Retaining waalls stop short of the street-facing gate. Keep a north exit.
  for(const z of [7,20.5,43.5,57]){
    pillar(31.1,z,1.1);
    box(31.1,.54,z,.45,.94,12.8,wall,true);box(31.1,1.06,z,.64,.14,12.8,cap);
  }
  for(const x of [6,26]){
    box(x,.46,1,10,.83,.48,wall,true);box(x,.92,1,10,.14,.61,cap);
  }
  for(const z of [26.5,35.0]){
    pillar(31.1,z,2.9);box(31.1,3.25,z,.74,.44,.74,water);
  }
  // Four vertically stacked conduits make hydraulic harvesting legible from the road.
  const colors=pumpLines.map(p=>p.color);
  for(let row=0;row<4;row++){
    const line=pumpLines[row], z=line.z;
    tag(line.id);
    machine(line.pumpX,z,colors[row],false);
    machine(line.tankX,z,colors[row],true,true);
    site(farm.x+15,z);
    // Extraction channels and inspection valves follow the buried vein.
    for(const offset of [-3.3,3.3]){
      box(-7.8,.12,offset,8,.20,.37,ink);
      box(-7.8,.238,offset,7.9,.065,.18,colors[row]);
      for(const dx of [-11.3,-8,-4.3])box(dx,.28,offset,.20,.23,.53,brass);
      box(8.5,.13,offset,6.3,.23,.49,wall);
      box(8.5,.27,offset,5.8,.09,.23,colors[row]);
    }
    site(farm.x+23,z);
    box(2.42,.64,0,.62,1.26,.56,ink,true);
    box(2.42,1.30,0,.17,.34,1.25,brass);
    box(2.42,1.30,0,.17,1.22,.18,brass);
    box(2.42,1.30,0,.28,.30,.29,colors[row]);
  }
  tag(null);
  if(mountAltar)mountAltar(farm.x+8,farm.z+31);
  else aaltar(farm.x+8,farm.z+31,true);
  aaltar(-39,31,false);
  aaltar(-16.7,18.0,false);
  machine(31,30.5,water,true);
  machine(32.5,23.7,water,false);
  // A square header tank above the works is visible along the public cross-street.
  site(farm.x+7,farm.z+22);
  for(const sx of [-1.65,1.65])for(const sz of [-1.45,1.45]){
    box(sx,4.25,sz,.52,8.5,.52,wall,true);
    box(sx,4.4,sz,.66,.24,.66,brass);
  }
  box(0,7.9,0,4.2,.61,3.9,ink,true);
  box(0,9.45,0,3.9,2.6,3.6,jade,true);
  for(const y of [8.4,10.4])box(0,y,0,4.3,.23,4,brass);
  box(0,11,0,4.7,.45,4.22,wall,true);
  box(0,11.34,0,3.65,.24,3.20,cap);
  box(0,11.8,0,.61,.82,.61,brass);
  for(const x of [-1.30,-.58])box(x,4.14,1.75,.10,7.98,.13,ink);
  for(let y=.55;y<8;y+=.59)box(-.94,y,1.75,.82,.08,.14,brass);
  for(const sx of [-1.4,1.4])box(sx,9.6,1.85,.22,2.1,.15,brass);
  box(0,9.6,1.87,1.23,1.56,.15,ink);
  for(const yy of [9.11,9.42,9.73,10.04])box(0,yy,1.98,.57,.09,.11,water);
  // Street-level cadastral board: tiny courtyard plaques, a long farm inlay
  // and a continuous public lane. It stands beside the original arrival road.
  tag(farmGate.id);
  site(6.4,3.3,1);
  for(const x of [-1.05,1.05])box(x,1,0,.25,2,.25,timber,true);
  box(0,2.04,0,2.75,1.74,.25,ink,true);
  for(const side of [-1,1]){
    const z=side*.138;
    box(-.72,2.06,z,.77,1.34,.028,jade);
    box(.08,2.32,z,.41,.41,.028,violet);box(.64,2.32,z,.41,.41,.028,violet);
    for(const x of [-.02,.30,.62,.94])box(x,1.75,z,.23,.23,.028,brass);
    box(-.20,2.06,z,.095,1.45,.03,cap);box(.55,2.04,z,1.4,.085,.03,cap);
  }
  // Low overlook inside the public frontage and beside the farm threshold.
  // Every step has <0.35 blocks rise; a player may also walk around its base.
  tag(null);
  site(-43.5,8.5);
  for(let i=0;i<4;i++)box(1.8-i*.89,.14*(i+1),0,.93,.28*(i+1),4.4,wall,true);
  box(-1.83,.56,0,1.93,1.12,4.4,wall,true);
  for(const dz of [-2,2]){pillar(-1.75,dz,2);box(-1.75,2.17,dz,.53,.32,.53,brass);}
}
