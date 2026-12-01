import test from "node:test";
import assert from "node:assert/strict";
import { column,forEachFeature } from "../server/layer/world.mjs";
import { southernSites } from "../server/layer/regional-sites.mjs";

test("southern encounters have headroom around the chase camera beyond the old road boundary",()=>{
 for(let seed=334461;seed<334481;seed++){
   for(const site of southernSites(seed)){
     const x=Math.floor(site.x),z=Math.floor(site.z);
     for(let a=-7;a<=7;a++)for(let b=-7;b<=7;b++)if(Math.hypot(a,b)<=7){
       assert.equal(column(seed,x+a,z+b).height,14,seed+" "+site.id+" "+a+","+b);
     }
     forEachFeature(seed,x-7,z-7,x+8,z+8,(xx,y,zz)=>{
       if(Math.hypot(xx-x,zz-z)<=7)assert.ok(y<15||y>21,"prop inside camera apron");
     });
   }
 }
});
