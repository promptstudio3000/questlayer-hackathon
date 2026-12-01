import test from "node:test";
import assert from "node:assert/strict";
import { fieldRoute } from "../src/layer/field-route.ts";
const market = {id:"market",name:"Copper Market",x:-13.5,z:5.5};
const dock = {id:"dock",name:"South Beach Ferry",x:12.5,z:112.5};
const home = {id:"home",name:"Lantern Court",x:12.5,z:1.5};
const ids=(x,z,target,south=false)=>fieldRoute({x,z},target,south).map(p=>p.id);
test("the return walks through the gate and turns at the market intersection",()=>{
 assert.deepEqual(ids(10.71,108.19,market),["gate","junction","lane","market"]);
 assert.deepEqual(ids(12.5,65,market),["junction","lane","market"]);
 assert.deepEqual(ids(12.5,8.3,market),["junction","lane","market"]);
 assert.deepEqual(ids(12.5,9.7,market),["lane","market"]);
 assert.deepEqual(ids(-11.79,8.68,market),["market"]);
});
test("both town origins lead to the same ferry gateway",()=>{
 assert.deepEqual(ids(-13.5,5.5,dock),["lane","junction","gate","dock"]);
 assert.deepEqual(ids(14.5,1.5,dock),["junction","gate","dock"]);
 assert.deepEqual(ids(12.5,65,dock),["dock"]);
 assert.deepEqual(ids(12.5,80,home),["gate","junction","home"]);
 assert.deepEqual(ids(16.5,1.5,market),["junction","lane","market"]);
});
test("unmapped destinations and private expeditions preserve their direct bearing",()=>{
 assert.deepEqual(ids(-15,2,dock,true),["dock"]);
 assert.deepEqual(ids(-15,2,{...dock,id:"signal"}),["signal"]);
});
test("a walker following each live turn crosses the middle of the physical gate in both directions",()=>{
 for(const [origin,destination] of [[{x:10.71,z:108.19},market],[{x:-13.15,z:8.36},dock]]){
   const pos={...origin};
   let crossed=false;
   for(let step=0; step<800 && Math.hypot(pos.x-destination.x,pos.z-destination.z)>1; step++){
     const stop=fieldRoute(pos,destination,false)[0], dx=stop.x-pos.x, dz=stop.z-pos.z;
     const scale=.35/Math.hypot(dx,dz), oldZ=pos.z;
     pos.x+=dx*scale; pos.z+=dz*scale;
     if ((oldZ-65)*(pos.z-65)<=0){
       crossed=true;
       assert.ok(Math.abs(pos.x-12.5)<1.8);
     }
   }
   assert.ok(crossed);
   assert.ok(Math.hypot(pos.x-destination.x,pos.z-destination.z)<=1);
 }
});

test("the marked turn leaves pedestrian clearance around both native Court lamps", () => {
  const pos={x:12.5,z:1.5};
  for(let i=0;i<200 && Math.hypot(pos.x-market.x,pos.z-market.z)>1;i++){
    const stop=fieldRoute(pos,market,false)[0], dx=stop.x-pos.x, dz=stop.z-pos.z;
    const d=Math.hypot(dx,dz);
    pos.x+=dx*.3/d; pos.z+=dz*.3/d;
    for(const lamp of [-6.5,7.5]) assert.ok(Math.hypot(pos.x-lamp,pos.z-7.5)>1.1);
  }
  assert.ok(Math.hypot(pos.x-market.x,pos.z-market.z)<=1);
});

test("Tideglass guides explorers through the same open gateway for each line", async()=>{
 const {farmGate,pumpLines}=await import("../server/layer/tideglass.mjs");
 const route=ids(home.x,home.z,farmGate);
 assert.deepEqual(route,["survey","canal","farmEntry",farmGate.id]);
 for(const line of pumpLines){
  const route=ids(home.x,home.z,line);
  assert.ok(route.indexOf(farmGate.id)>0);
  assert.ok(route.indexOf("worksAisle")>route.indexOf(farmGate.id));
  assert.equal(route.at(-1),line.id);
 }
});
