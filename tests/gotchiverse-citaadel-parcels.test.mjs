import test from "node:test";
import assert from "node:assert/strict";
import { wardParcels, wardStreets, wardSurface } from "../server/layer/citaadel-parcels.mjs";
import { BLOCK, column } from "../server/layer/world.mjs";
import { naturalExpeditionBlock } from "../server/layer/expedition-world.mjs";
const seed=0x51a7e;
test("the western ward uses three distinct historical parcel sizes with public space between landholdings",()=>{
 const surveyed=new Set(),counts={};
 for(const lot of wardParcels){
   const size={humble:[8,8],reasonable:[16,16],spacious:[32,64]}[lot.size];
   assert.deepEqual([lot.width,lot.depth],size);
   counts[lot.size]=(counts[lot.size]??0)+1;
   for(let x=lot.x;x<lot.x+lot.width;x++)for(let z=lot.z;z<lot.z+lot.depth;z++){
     const pos=x+","+z;assert.ok(!surveyed.has(pos),pos);surveyed.add(pos);
     assert.ok(x<48,"the registered eastern homesteads remain available");
   }
 }
 assert.deepEqual(counts,{spacious:1,reasonable:4,humble:5});
 for(const s of wardStreets)for(let x=s.x0;x<=s.x1;x++)for(let z=s.z0;z<=s.z1;z++){
   assert.ok(!surveyed.has(x+","+z),s.name+" overlaps a lot");
   assert.equal(wardSurface(x,z),"path");assert.equal(naturalExpeditionBlock(seed,x,14,z,true),BLOCK.path);
 }
});
test("the public circuit connects the active quest street to the farm's east gate and out the north opening",()=>{
 const ways=[[[12.5,1.5],[12.5,-12.5],[-47.5,-12.5],[-47.5,7],[-66.5,7],[-66.5,-25.5],[-47.5,-25.5]],
             [[-47.5,7],[-47.5,41.5],[-84.5,41.5],[-84.5,-25.5]],
             [[12.5,8.3],[-13.5,8.3]],[[12.5,8.3],[12.5,65],[12.5,108.5]]];
 for(const path of ways)for(let k=1;k<path.length;k++){
   const [x,z]=path[k-1],[u,v]=path[k],n=Math.ceil(Math.hypot(u-x,v-z)*4);
   for(let j=0;j<=n;j++){
     const px=Math.floor(x+(u-x)*j/n),pz=Math.floor(z+(v-z)*j/n);
     assert.equal(column(seed,px,pz,true).height,14);
     assert.equal(naturalExpeditionBlock(seed,px,15,pz,true),BLOCK.air,px+","+pz);
     assert.equal(naturalExpeditionBlock(seed,px,16,pz,true),BLOCK.air,px+","+pz);
   }
 }
});

test("identical northern seeds select separate personal ground and local parcel surfaces",()=>{
 const x=-38,z=-12;
 assert.equal(wardSurface(x,z),"path");
 assert.equal(column(seed,x,z).top,BLOCK.grass);
 assert.equal(column(seed,x,z,true).top,BLOCK.path);
 assert.equal(naturalExpeditionBlock(seed,x,14,z,true),BLOCK.path);
 // The first registered local home and its trophy tile lie east of the exhibit.
 for(const pos of [[48,0],[53,5],[63,15]]){
   const [u,v]=pos;
   assert.equal(wardSurface(u,v),null);
   assert.deepEqual(column(seed,u,v,true),column(seed,u,v));
 }
});
