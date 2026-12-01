import {forestGoal} from "../../server/layer/daark-trail.mjs";
import {altarCentre,altarDesk,altarGate,courtGate} from "../../server/layer/great-altar.mjs";
import {researchRoute} from "../../server/layer/northern-roads.mjs";
import { windcutWalk } from "./windcut-route.ts";
// Centreline of the surveyed walks through Lantern Court, Copper Market and
// the ferry. A missed turn or reload derives a new route from the live pose.
import { farmGate, pumpLines, worksAisle } from "../../server/layer/tideglass.mjs";
type Point = { x: number; z: number };
type Stop = Point & { id: string; name: string };
const stops: Record<string, Stop> = {
  survey: { id:"survey", name:"Survey Row", x:12.5,z:-12.5 },
  canal: { id:"canal", name:"Canal Walk", x:-47.5,z:-12.5 },
  farmEntry: { id:"farmEntry", name:"Tideglass Works", x:-47.5,z:7 },
  "tideglass-works": farmGate,
  worksAisle: {...worksAisle,name:"Service aisle"},
  home: { id: "home", name: "Lantern Court", x: 12.5, z: 1.5 },
  market: { id: "market", name: "Copper Market", x: -13.5, z: 5.5 },
  lane: { id: "lane", name: "Copper Market", x: -13.5, z: 9.7 },
  junction: { id: "junction", name: "Market junction", x: 12.5, z: 9.7 },
  gate: { id: "gate", name: "Tide Gate", x: 12.5, z: 65 },
  dock: { id: "dock", name: "South Beach Ferry", x: 12.5, z: 112.5 },
};
const roads = [["home","junction"], ["market","lane"], ["lane","junction"], ["junction","gate"], ["gate","dock"],["home","survey"],["survey","canal"],["canal","farmEntry"],["farmEntry","tideglass-works"]];
// Enter through the opening before turning toward a chosen pump. Each line has
// the same route information; the player must still diagnose the fault on site.
roads.push([farmGate.id,"worksAisle"]);
const aisle=["worksAisle"];
for(const line of pumpLines){
  const id="aisle-"+line.id;
  stops[id]={id,name:"Service aisle",x:stops.worksAisle.x,z:line.z};stops[line.id]=line;
  roads.push([id,line.id]);aisle.push(id);
}
aisle.sort((a,b)=>stops[a].z-stops[b].z);
for(let i=1;i<aisle.length;i++)roads.push([aisle[i-1],aisle[i]]);
const distance = (a: Point, b: Point) => Math.hypot(a.x-b.x, a.z-b.z);

function streetsToward(destination: string) {
  const next = new Map<string,string>();
  const queue = [destination];
  for (const id of queue) {
    for (const edge of roads) {
      if (!edge.includes(id)) continue;
      const neighbor = edge[0] === id ? edge[1] : edge[0];
      if (neighbor === destination || next.has(neighbor)) continue;
      next.set(neighbor,id);
      queue.push(neighbor);
    }
  }
  return next;
}
const directions = new Map(["home","market","dock",farmGate.id,worksAisle.id,...pumpLines.map(l=>l.id)].map(id => [id, streetsToward(id)]));

const northStreet:Stop[]=[
      stops.home,
      {id:"north-cross",name:"Survey Row",x:5,z:-4.5},
      {id:"north-lane",name:"North road",x:-1.5,z:-9.5},
      {id:"north-exit",name:"North road",x:.5,z:-86.5},
      {id:"road-milestone",name:"North road",x:3.5,z:-100.5},
    ];
function remainingRoad(position:Point,street:Stop[],target:Stop){
  let best=Infinity,index=1;
  for(let i=1;i<street.length;i++){
    const a=street[i-1],b=street[i],vx=b.x-a.x,vz=b.z-a.z;
    const t=Math.max(0,Math.min(1,((position.x-a.x)*vx+(position.z-a.z)*vz)/(vx*vx+vz*vz)));
    const offset=distance(position,{x:a.x+t*vx,z:a.z+t*vz});
    if(offset<=best){best=offset;index=i;}
  }
  return [...street.slice(index).filter(p=>distance(position,p)>2),target];
}

export function fieldRoute(position: Point, target: Stop, south: boolean): Stop[] {
  if(!south && [altarDesk.id,altarGate.id,courtGate.id].includes(target.id)){
    const arch=target.id===courtGate.id;
    const street=[...northStreet];
    if(position.z>3.8 || (position.z>-8 && position.x<-5)){
      const homeward=fieldRoute(position,stops.home,false);
      return [...homeward,...(arch?[]:street.slice(1)),target];
    }
    if(arch && position.z>=-4)return [target];
    // Mid-road waypoints lie on the real northern highway. Include its end in
    // the same projection so passing a milestone never sends the walker back.
    street.push({id:"north-avenue",name:"North road",x:29,z:-592});
    street.push({...altarGate,z:altarGate.z+8});
    const dx=position.x-altarCentre.x,dz=position.z-altarCentre.z;
    if(dz<7 && Math.abs(dx)<39 && Math.hypot(dx,dz)<100){
      const side=dx<0?-1:1;
      return [{id:"colonnade",name:"Pilgrims’ Walk",x:altarCentre.x+side*27,z:altarCentre.z+(dz<-12?-7:15)},target];
    }
    if(arch)street.reverse();
    if(!arch && position.z<=street[street.length-1].z)return [target];
    if(arch && position.z<street[0].z)return [...street,target];
    return remainingRoad(position,street,target);
  }
  if(!south && forestGoal(target.id)){
    if(position.z>3.8 || (position.z>-8 && position.x<-5)){
      return [...fieldRoute(position,stops.home,false),...northStreet.slice(1),target];
    }
    if(position.z>-101){
      return remainingRoad(position,[...northStreet,{id:"northern-gate",name:"North road",x:12.5,z:-103.5}],target);
    }
    return researchRoute(position,target)??[target];
  }
  if(!south && target.id.startsWith("north-")){
    const path=researchRoute(position,target);
    if(path)return path;
  }
  if(!south && (target.id==="windcut-survey" || target.id==="windcut-arch")){
    const goal=target.id==="windcut-survey"?4:9;
    if(position.z<63){
      const toGate=fieldRoute(position,stops.dock,false).filter(stop=>stop.id!=="dock");
      return [...toGate,...windcutWalk(stops.gate,goal)];
    }
    return windcutWalk(position,goal);
  }
  if(!south && position.x>37 && position.z>=76 && position.z<140 && directions.has(target.id)){
    const isDock=target.id==="dock";
    return [...windcutWalk(position,isDock?1:0),...(isDock?[target]:fieldRoute(stops.gate,target,false))];
  }
  const next = directions.get(target.id);
  if (south || !next || distance(position, target) <= 5) return [target];
  // Enter from the street closest to the live pose. Its orientation is fixed
  // by the destination, so walking through a turn naturally reveals the next.
  let closest = Infinity, entry = target.id;
  for (const [a,b] of roads) {
    const from = stops[a], to = stops[b], dx = to.x-from.x, dz = to.z-from.z;
    const t = Math.max(0,Math.min(1,((position.x-from.x)*dx+(position.z-from.z)*dz)/(dx*dx+dz*dz)));
    const offset = distance(position,{x:from.x+t*dx,z:from.z+t*dz});
    if (offset >= closest) continue;
    closest = offset;
    entry = next.get(a) === b ? b : a;
  }
  const route: Stop[] = [];
  for (let id = entry; id !== target.id; id = next.get(id)!) {
    if (distance(position,stops[id]) > 0.8) route.push(stops[id]);
  }
  return [...route,target];
}
