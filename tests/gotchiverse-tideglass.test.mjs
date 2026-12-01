import test from "node:test";
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {createLayerStore} from "../server/layer/store.mjs";
import {openDatabase} from "../server/database.mjs";
import {farmGate, pumpLines} from "../server/layer/tideglass.mjs";
import {regionalSites} from "../server/layer/regional-sites.mjs";

test("pump shift requires observing the actual joint; mistakes, retries and another explorer keep their own system state", t=>{
  const previous=process.env.GOTCHIVERSE_LOCAL;process.env.GOTCHIVERSE_LOCAL="1";
  t.after(()=>{if(previous===undefined)delete process.env.GOTCHIVERSE_LOCAL;else process.env.GOTCHIVERSE_LOCAL=previous;});
  const db=openDatabase(":memory:");t.after(()=>db.close());
  const now=Date.now(), game=createLayerStore(db,{now:()=>now}).gotchiverse;
  const a={id:"Tideglass1",name:"Tideglass1"}, b={id:"Tideglass2",name:"Tideglass2"};
  for(const actor of [a,b])db.prepare("INSERT INTO players(id,name,created_at) VALUES (?,?,?)").run(actor.id,actor.name,now);
  const home=game.status(a);
  const go=(actor,site,offset=0,dy=0,age=0)=>db.prepare(
    "INSERT INTO ml_explorers(layer,player_id,x,y,z,seen_at) VALUES(?,?,?,?,?,?) ON CONFLICT(layer,player_id) DO UPDATE SET x=excluded.x,y=excluded.y,z=excluded.z,seen_at=excluded.seen_at"
  ).run(home.id,actor.id,site.x+offset,site.y+dy,site.z,now-age);
  const act=(actor,verb,payload={},key=randomUUID())=>game.action(actor,{scope:home.id,action:"regional-tideglass-"+verb,payload,requestId:key});
  const fault=pumpLines.find(row=>row.broken),sound=pumpLines.find(row=>!row.broken);
  assert.equal(regionalSites(home.seed).filter(row=>row.kind==="pipe").length,4);
  assert.equal(regionalSites(home.seed,true).some(row=>row.kind==="pipe"),false);
  assert.equal(game.state(a).trials.farm.started,false);
  go(a,farmGate);assert.equal(act(a,"start").trials.farm.started,true);
  assert.throws(()=>act(a,"inspect",{site:fault.id}),/Approach/);
  go(a,sound);act(a,"inspect",{site:sound.id});
  const goodLine=act(a,"repair",{site:sound.id,choice:"couple"});
  assert.equal(goodLine.trials.farm.done,false);assert.match(goodLine.message,/already carrying/);
  go(a,fault);assert.throws(()=>act(a,"repair",{site:fault.id,choice:"couple"}),/Inspect this joint/);
  go(a,fault,0,4);assert.throws(()=>act(a,"inspect",{site:fault.id}),/Approach/);
  go(a,fault,0,0,20_000);assert.throws(()=>act(a,"inspect",{site:fault.id}),/Reconnect/);
  go(a,fault);act(a,"inspect",{site:fault.id});
  for(const choice of ["drive","drain"]){
    const r=act(a,"repair",{site:fault.id,choice});assert.equal(r.trials.farm.done,false);assert.match(r.message,/basin stays dry/);
  }
  assert.throws(()=>act(a,"repair",{site:fault.id,choice:"invented"}),/Choose a repair/);
  const key=randomUUID(),fix=()=>act(a,"repair",{site:fault.id,choice:"couple"},key);
  assert.equal(fix().trials.farm.done,true);assert.equal(fix().trials.farm.done,true);
  assert.deepEqual(game.state(a).trials.farm.seen,[sound.id,fault.id]);
  assert.equal(game.state(b).trials.farm.done,false);
  assert.equal(createLayerStore(db,{now:()=>now}).gotchiverse.state(a).trials.farm.done,true);
  assert.deepEqual(game.state(a).receipts,[]);assert.equal(game.state(a).balance,0);
});
