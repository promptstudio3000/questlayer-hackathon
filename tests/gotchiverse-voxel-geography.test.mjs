import test from 'node:test';
import assert from 'node:assert/strict';
import {atlasRegions,regionAt,fieldSites,SOUTH_CAMP,SOUTH_DOCK,EQUATOR_Z,frontierBiome} from '../server/layer/gotchiverse-world.mjs';
import {column,columnBlock,forEachFeature,atlasRoutes,HEIGHT,SEA_LEVEL,BLOCK} from '../server/layer/world.mjs';
import {expeditionBlock,naturalExpeditionBlock,DIAMOND_ORE} from '../server/layer/expedition-world.mjs';
const seed=0x51a7e;

test('27 northern regions have real voxel-space anchors and distinct physical geography',()=>{
 assert.equal(atlasRegions.length,27);
 const named=id=>atlasRegions.find(r=>r.id===id);
 const sample=(id,dx=0,dz=0)=>{const r=named(id);return column(seed,r.x+dx,r.z+dz);};
 const five=atlasRegions.filter(r=>['peak','beach','lake','volcano','city'].includes(r.biome));
 for(const r of five)assert.ok(regionAt(r.x,r.z));
 assert.ok(sample('impassable-sea').height<SEA_LEVEL);
 assert.ok(sample('poly-lakes',48,-34).height<SEA_LEVEL);
 assert.equal(sample('defi-desert',51,-32).top,BLOCK.ochre);
 assert.equal(sample('daark-forest',-120,21).biome,'forest');
 assert.equal(sample('laughing-peaks',-120,21).biome,'crag');
 assert.ok(atlasRoutes.some(route=>route.some(p=>p.x===named('tree-of-fud').x&&p.z===named('tree-of-fud').z)));
 assert.equal(regionAt(0,EQUATOR_Z),null);
 for(const r of atlasRegions)assert.deepEqual(column(100,r.x,r.z),column(101,r.x,r.z));
});
test('harbour causeway and generated survey stops are walkable across expedition seeds',()=>{
 for(let n=0;n<48;n++){
  const coords=[...fieldSites(n,true),...fieldSites(n,false)];
  for(const p of coords){const x=Math.floor(p.x),z=Math.floor(p.z),col=column(n,x,z);
   assert.equal(col.height,14,p.name);
   assert.equal(naturalExpeditionBlock(n,x,15,z),BLOCK.air,p.name);}
  for(let z=Math.floor(SOUTH_DOCK.z);z<=SOUTH_CAMP.z;z++){
   const col=column(n,Math.floor(SOUTH_DOCK.x),z);assert.equal(col.height,14);
  }
  const camp=fieldSites(n,true).find(s=>s.id==='camp');
  assert.equal(camp.x,SOUTH_CAMP.x);assert.equal(camp.z,SOUTH_CAMP.z);
  for(const p of fieldSites(n,true)){
   for(let x=Math.floor(Math.min(camp.x,p.x));x<=Math.floor(Math.max(camp.x,p.x));x++){
    assert.equal(column(n,x,Math.floor(p.z)).height,14);
   }
  }
 }
 assert.deepEqual(fieldSites(7,true),fieldSites(7,true));
 assert.notDeepEqual(fieldSites(7,true),fieldSites(8,true));
 assert.notEqual(frontierBiome(7).id,frontierBiome(8).id);
});
test('large landmark is physical chunk geometry and the original mining vein survives',()=>{
 const r=atlasRegions.find(r=>r.id==='tree-of-fud'),hits=[];
 forEachFeature(seed,r.x-18,r.z-18,r.x+19,r.z+19,(x,y,z,b)=>{if(y>=32)hits.push([x,y,z,b])});
 assert.ok(hits.filter(p=>p[3]===BLOCK.leaves||p[3]===BLOCK.bloom).length>500);
 assert.ok(hits.every(([,y])=>y<HEIGHT));
 assert.equal(expeditionBlock(seed,5,15,-50),DIAMOND_ORE);
 assert.equal(columnBlock(column(seed,12,131),14),BLOCK.plank);
});
