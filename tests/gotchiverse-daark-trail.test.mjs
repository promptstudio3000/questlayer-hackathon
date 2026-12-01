import test from "node:test";
import assert from "node:assert/strict";
import {BLOCK,column,forEachFeature} from "../server/layer/world.mjs";
import {fieldRoute} from "../src/layer/field-route.ts";
import {forestTrailhead,forestFork,forestWalk} from "../server/layer/daark-trail.mjs";
import {naturalExpeditionBlock} from "../server/layer/expedition-world.mjs";

const seed=0x51a7e, distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
test("the forest waymarks lead through the north opening onto a continuous walkable glade road",()=>{
  for(const step of [1.1,2.5]){
    const p={x:12.5,z:1.5},visited=new Set();
    for(let i=0;i<3500 && distance(p,forestTrailhead)>2;i++){
      const turn=fieldRoute(p,forestTrailhead,false)[0],d=distance(turn,p);visited.add(turn.id);
      assert.ok(d>.01,"Guide returned a stationary waypoint");
      const ds=Math.min(step,d);p.x+=(turn.x-p.x)*ds/d;p.z+=(turn.z-p.z)*ds/d;
      // The gilded colonnade has solid pillars at radius 33 around the altar.
      if(Math.abs(p.z+700)<10)assert.ok(p.x>39,"The walk must pass outside the colonnade");
      const x=Math.floor(p.x),z=Math.floor(p.z);
      assert.ok(![BLOCK.air,BLOCK.water].includes(naturalExpeditionBlock(seed,x,14,z,true)),JSON.stringify(p));
      for(const y of [15,16])assert.equal(naturalExpeditionBlock(seed,x,y,z,true),BLOCK.air,JSON.stringify(p));
    }
    assert.ok(distance(p,forestTrailhead)<2.1);
    for(const key of [forestFork.id,"way-forest-gate","way-forest-verge"])assert.ok(visited.has(key),key);
  }
  assert.ok(!fieldRoute({x:12,z:196},forestTrailhead,true).some(p=>p.id===forestFork.id));
});
test("the old voxel crown is replaced only on the permanent north, and the clue sites share a stable floor",()=>{
  const snapshot=north=>{const crown=[];forEachFeature(seed,-169,-1964,-158,-1953,(x,y,z,id)=>{if(y>=29)crown.push(id);},north);return crown;};
  assert.ok(snapshot(false).includes(BLOCK.leaves));
  assert.equal(snapshot(true).includes(BLOCK.leaves),false);
  for(const [x,z] of [[-114.5,-1930.5],[-103.5,-1936.5],[-94.5,-1928.5],[-104.5,-1926.5],[-131.5,-1947.5],[-163.5,-1957.5]]){
    assert.equal(column(seed,Math.floor(x),Math.floor(z),true).height,14);
  }
  const lane=forestWalk.find(p=>p.id==="way-crown-lookout");
  assert.ok([BLOCK.loam,BLOCK.stone].includes(column(seed,Math.floor(lane.x),Math.floor(lane.z),true).top));
  assert.ok(forestWalk.every(p=>Number.isFinite(p.x)&&Number.isFinite(p.z)));
});
