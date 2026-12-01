import test from "node:test";
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {openDatabase} from "../server/database.mjs";
import {createLayerStore} from "../server/layer/store.mjs";
import {altarCentre,courtLanding,altarLanding,altarDesk,altarGate,courtGate} from "../server/layer/great-altar.mjs";
import {fieldRoute} from "../src/layer/field-route.ts";
import {atlasRegions} from "../server/layer/gotchiverse-world.mjs";
import {naturalExpeditionBlock} from "../server/layer/expedition-world.mjs";
import {BLOCK} from "../server/layer/world.mjs";

test("the Citaadel arch validates physical entry and exit, preserves a personal lantern and replays crossings only once",t=>{
 const previous=process.env.GOTCHIVERSE_LOCAL;process.env.GOTCHIVERSE_LOCAL="1";
 t.after(()=>{if(previous===undefined)delete process.env.GOTCHIVERSE_LOCAL;else process.env.GOTCHIVERSE_LOCAL=previous;});
 const db=openDatabase(":memory:");t.after(()=>db.close());
 let tick=Date.now();const store=createLayerStore(db,{now:()=>tick}),g=store.gotchiverse;
 const player={name:"Lark",id:"lark"},other={name:"Linnet",id:"linnet"};
 for(const p of [player,other])db.prepare("INSERT INTO players(id,name,created_at) VALUES(?,?,?)").run(p.id,p.name,tick);
 const scope=g.status(player).id;
 const act=(action,payload,id=randomUUID())=>g.action(player,{action,payload,scope,requestId:id});
 const stand=(place,dy=0)=>db.prepare("INSERT INTO ml_explorers(layer,player_id,x,y,z,seen_at) VALUES(?,?,?,?,?,?) ON CONFLICT(layer,player_id) DO UPDATE SET x=excluded.x,y=excluded.y,z=excluded.z,seen_at=excluded.seen_at").run(scope,player.id,place.x,place.y+dy,place.z,tick);
 stand({x:28,y:15,z:1});assert.throws(()=>act("altar-cross",{from:courtGate.id}),/Stand at the arch/);
 stand(courtGate,9);assert.throws(()=>act("altar-cross",{from:courtGate.id}),/Stand at the arch/);
 stand(courtGate);tick+=16000;assert.throws(()=>act("altar-cross",{from:courtGate.id}),/Reconnect/);
 stand(courtGate);assert.throws(()=>act("altar-cross",{from:"anywhere",x:-30,z:-1300}),/Stand at the arch/);
 const ticket=randomUUID(),cross=()=>act("altar-cross",{from:courtGate.id},ticket);
 assert.equal(cross().altar.position.z,altarLanding.z);assert.equal(cross().altar.position.z,altarLanding.z);
 assert.throws(()=>act("altar-light",{sigil:"crescent"}),/offering stone/);
 stand(altarDesk);
 assert.equal(act("altar-light",{sigil:"star"}).altar.lit,false);
 const lit=act("altar-light",{sigil:"crescent"});assert.equal(lit.altar.lit,true);assert.deepEqual(lit.receipts,[]);assert.equal(lit.balance,0);
 assert.equal(cross().altar.position.z,altarDesk.z);
 assert.equal(createLayerStore(db,{now:()=>tick}).gotchiverse.state(player).altar.lit,true);assert.equal(g.state(other).altar.lit,false);
 stand(altarGate);assert.equal(act("altar-cross",{from:altarGate.id}).altar.position.x,courtLanding.x);
});

test("the northern pedestrian route reaches the actual altar plaza without cycling, including the homeward leg",()=>{
 const pin=atlasRegions.find(p=>p.id==="great-portal");assert.deepEqual(altarCentre,{x:pin.x,z:pin.z});
 for(const [origin,goal] of [[{x:12.5,z:1.5},altarDesk],[altarGate,courtGate],[{x:1,z:altarCentre.z-41},altarDesk]]){
   const p={...origin};
   for(let i=0;i<3500 && Math.hypot(goal.x-p.x,goal.z-p.z)>2;i++){
     const next=fieldRoute(p,goal,false)[0],dx=next.x-p.x,dz=next.z-p.z,distance=Math.hypot(dx,dz);
     assert.ok(distance>0);const step=Math.min(.65,distance);p.x+=step*dx/distance;p.z+=step*dz/distance;
     assert.ok(Math.hypot(p.x-altarCentre.x,p.z-altarCentre.z)>19.2,"Central plinth blocked the approach");
   }
   assert.ok(Math.hypot(goal.x-p.x,goal.z-p.z)<=2,JSON.stringify({p,goal}));
 }
 for(const gate of [altarDesk,altarGate,courtGate]){
   const x=Math.floor(gate.x),z=Math.floor(gate.z);
   assert.equal(naturalExpeditionBlock(0x51a7e,x,15,z,true),BLOCK.air);
   assert.notEqual(naturalExpeditionBlock(0x51a7e,x,14,z,true),BLOCK.air);
 }
});

test("walking out of Lantern Court advances each turn once and clears the North Road masonry",async()=>{
 const {PLAZA_SPAWN}=await import("../server/layer/expedition-world.mjs");
 const {isSolid}=await import("../server/layer/world.mjs");
 const p={...PLAZA_SPAWN}, passed=new Set(), cache=new Map();
 function stone(x,y,z){
   const k=[x,y,z].join(",");
   if(!cache.has(k))cache.set(k,isSolid(naturalExpeditionBlock(0x51a7e,x,y,z,true)));
   return cache.get(k);
 }
 let last="";
 for(let i=0;i<2200;i++){
   const target=fieldRoute(p,altarDesk,false)[0], dx=target.x-p.x,dz=target.z-p.z,d=Math.hypot(dx,dz);
   if(target.id!==last){
     assert.ok(!passed.has(target.id),"The arrow reversed to "+target.id);
     passed.add(target.id);last=target.id;
   }
   p.x+=.05*dx/d;p.z+=.05*dz/d;
   for(const offset of [-1,0,1]){
     const x=p.x+offset*dz/d,z=p.z-offset*dx/d;
     for(let xx=Math.floor(x-.3);xx<=Math.floor(x+.3);xx++)for(let zz=Math.floor(z-.3);zz<=Math.floor(z+.3);zz++){
       assert.ok(stone(xx,14,zz) && !stone(xx,15,zz) && !stone(xx,16,zz),"Blocked at "+[xx,zz]);
     }
   }
 }
 assert.ok(p.z< -100);
});
