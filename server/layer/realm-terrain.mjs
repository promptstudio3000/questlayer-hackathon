// Physical, authored geography sampled by the native voxel mesher and server.
import {atlasRegions,regionAt,fieldSites,EQUATOR_Z,frontierBiome,soundingRoute} from './gotchiverse-world.mjs';
import { altarCentre } from "./great-altar.mjs";
const sites=Object.fromEntries(atlasRegions.map(p=>[p.biome==='city'?'city':p.id,p]));
const clamp=(v,lo,hi)=>Math.max(lo,Math.min(v,hi));
const smooth=v=>{v=clamp(v,0,1);return v*v*(3-2*v);};
const mix=(a,b,t)=>a+(b-a)*t;
const ell=(x,z,r)=>Math.hypot((x-r.x)/(r.width/2),(z-r.z)/(r.depth/2));
const city=sites.city;
const northSeed=0x51a7e;
const programSeed=(z,seed)=>z<EQUATOR_Z?northSeed:seed;
export {programSeed};
const river=[
 [-3920,480],[-3610,590],[-3210,630],[-2940,765],[-2530,680],[-2140,790],
 [-1970,1080],[-1810,1270],[-1600,1190],[-1240,1170],[-850,1230],[-630,1290],[-355,1240],[-140,1150]
];
function riverX(z){
 if(z<river[0][0]||z>river.at(-1)[0])return -1e6;
 for(let i=1;i<river.length;i++)if(z<=river[i][0]){
  const [a,x]=river[i-1],[b,y]=river[i];return mix(x,y,smooth((z-a)/(b-a)));
 }
 return -1e6;
}
// Routes are broad, walkable strips that meet the ferries and regional landmarks.
const node=(id)=>{const p=sites[id];return [p.x,p.z];};
const routes=[
 [[12,112],[12,-100],node('great-portal'),node('the-aarena'),node('yield-fields'),node('alpha-river-valley'),node('north-beach')],
 [node('yield-fields'),node('poly-lakes'),node('phaantastic-grounds'),node('open-steppe'),node('the-ranging-range')],
 [node('the-aarena'),node('daark-forest'),node('tree-of-fud'),node('caaverns'),node('defi-desert'),node('broken-line'),node('rofl-reefs')],
 [node('defi-desert'),node('genesis-blocks'),node('alpha-river-valley'),node('shelnot-pass'),node('laughing-peaks'),node('the-beyond')],
 [node('poly-lakes'),[1211,-1676]],
 [node('poly-lakes'),node('aalpha-lake'),node('liquidator-ruins'),node('maagma-springs'),node('mount-oomf'),node('the-infinity-cliffs')]
];
export const atlasRoutes=Object.freeze(routes.map(r=>Object.freeze(r.map(([x,z])=>Object.freeze({x,z})))));
const buckets=new Map();
for(const route of routes)for(let i=1;i<route.length;i++){
 const [x,z]=route[i-1],[xx,zz]=route[i],dx=xx-x,dz=zz-z,den=dx*dx+dz*dz;
 for(let bx=Math.floor((Math.min(x,xx)-20)/128);bx<=Math.floor((Math.max(x,xx)+20)/128);bx++)
  for(let bz=Math.floor((Math.min(z,zz)-20)/128);bz<=Math.floor((Math.max(z,zz)+20)/128);bz++){
   const key=bx+','+bz;const list=buckets.get(key)??[];list.push({x,z,dx,dz,den});buckets.set(key,list);
  }
}
function trailDistance(x,z){
 let best=100;
 for(const r of buckets.get(Math.floor(x/128)+','+Math.floor(z/128))??[]){
  const t=clamp(((x-r.x)*r.dx+(z-r.z)*r.dz)/r.den,0,1);
  const a=x-r.x-r.dx*t,b=z-r.z-r.dz*t;best=Math.min(best,a*a+b*b);
 }
 return Math.sqrt(best);
}
// The starting coast and southern landfalls have connected approach paths. At each
// stage, branches approach their own mainland spine instead of teleporting between sites.
export function fieldRoad(seed,x,z){
 if(z < -18 || z > 281 || Math.abs(x)>90)return 99;
 const southern=z>=EQUATOR_Z,spine=12;
 let dist=z<=257?Math.abs(x-spine):99;
 for(const p of fieldSites(seed,southern)){
   const px=Math.floor(p.x),pz=Math.floor(p.z);
   const dx=Math.max(0,Math.min(px,spine)-x,x-Math.max(px,spine));
   dist=Math.min(dist,Math.hypot(dx,z-pz));
 }
 if(southern){
   const path=soundingRoute(seed);
   for(let i=1;i<path.length;i++){
     const a=path[i-1],b=path[i], dx=b.x-a.x,dz=b.z-a.z;
     const t=clamp(((x+.5-a.x)*dx+(z+.5-a.z)*dz)/(dx*dx+dz*dz),0,1);
     dist=Math.min(dist,Math.hypot(x+.5-a.x-t*dx,z+.5-a.z-t*dz));
   }
 }
 return dist;
}
export function realmColumn(seed,x,z,B,fbm,naturalColumn){
 const approach=fieldRoad(seed,x,z);
 if(approach<=2)return {height:14,biome:'settlement',top:z>99&&z<183?B.plank:B.path};
 let height=14,biome='meadow',top=null;
 if(z>=EQUATOR_Z){
   height=naturalColumn(seed,x,z).height;
   const type=frontierBiome(seed).id;
   // Gradual transitions to new belts beyond the first stretch of an expedition.
   const belt=(type+Math.max(0,Math.floor((z-EQUATOR_Z)/512)))%4;
   switch(belt){
    case 0:height=11+(height-13)*.55;biome='wetland';top=B.marsh;break;
    case 1:height=16+(height-13)*1.4;biome='crag';top=B.basalt;break;
    case 2:height=15+(height-13)*.55+3*Math.sin((x+z)/19);biome='desert';top=B.ochre;break;
    case 3:height=15+(height-13)*.8;biome='forest';top=B.forest;break;
   }
   if(z<EQUATOR_Z+18)height=mix(7,height,smooth((z-EQUATOR_Z)/18));
 }else{
   const r=regionAt(x,z),style=r?.biome??'meadow';
   const noise=fbm(northSeed+77,x/75,z/75,2),ripple=Math.sin(x/17+z/31)*1.1;
   const edge=r?Math.min(r.width/2-Math.abs(x-r.x),r.depth/2-Math.abs(z-r.z)):0;
   const blend=smooth(edge/34);
   const plain=15+noise*4;
   height=plain;biome='meadow';top=B.grass;
   switch(style){
    case 'city':case 'portal':{
      height=14;biome='settlement';
      const street=Math.min(Math.abs(((x%80+80)%80)-40),Math.abs(((z%80+80)%80)-40))<3;
      top=street?B.path:B.grass;
      if(style==='city'){
       const wall=Math.min(city.width/2-Math.abs(x-city.x),city.depth/2-Math.abs(z-city.z));
       if(wall>=0&&wall<5){height+=9+((Math.floor((x+z)/5)&1)?2:0);top=B.rampart;}
      }break;}
    case 'sea':case 'reef':height=6+noise*3+(style==='reef'&&noise>.24?5:0);top=style==='reef'?B.coral:B.sand;break;
    case 'beach':height=12+noise*3;top=B.sand;break;
    case 'dune':case 'antenna':case 'pyramid':height=17+noise*4+2.5*Math.sin((x+z*.46)/37);biome='desert';top=B.ochre;break;
    case 'lake':height=8+smooth((ell(x,z,r)-.7)/.32)*8+noise;biome='wetland';top=B.mud;break;
    case 'peak':case 'beyond':case 'pass':{
      const fold=1-Math.abs(Math.sin(x/75+z/111+2*noise));
      height=style==='pass'?15+noise*2:18+fold*fold*17+noise*5;biome='crag';top=height>32?B.snow:B.shale;break;}
    case 'tree':case 'forest':height=15+noise*3;biome='forest';top=B.forest;break;
    case 'fields':height=14+Math.floor((noise+1)*2);top=(Math.floor(x/5)%3===0)?B.harvest:B.moss;break;
    case 'steppe':height=15+noise*5;top=B.harvest;break;
    case 'glade':height=15+noise*3;biome='crystal';top=B.bloom;break;
    case 'springs':height=13+noise*5;biome='crag';top=Math.sin(x/12)*Math.cos(z/12)>.5?B.ember:B.basalt;break;
    case 'volcano':{const radius=ell(x,z,r);height=15+21*(1-clamp(Math.abs(radius-.21),0,1))+noise*2;
       biome='crag';top=radius<.20?B.ember:B.basalt;break;}
    case 'cliff':height=23+Math.floor(noise*8)+ripple;biome='crag';top=B.shale;break;
    case 'cave':case 'ruins':case 'arena':height=15+noise*3;biome='crag';top=style==='ruins'?B.ochre:B.moss;break;
    case 'river':height=13+noise*2;top=B.moss;break;
   }
   if(style!=='city'&&style!=='portal')height=mix(plain,height,blend);
   const riverDist=Math.abs(x-riverX(z))-17;
   if(riverDist<22){const t=smooth(riverDist/22);height=mix(7,height,t);if(t<.65)top=B.sand;}
   if(x<-1311||x>2785||z<-3936){height=6+noise*2;top=B.sand;}
   if(z>98){const shore=106+Math.sin(x/57)*6;
     height=mix(height,7+noise*2,smooth((z-shore)/16));top=B.sand;}
   const path=trailDistance(x,z);
   if(path<10){height=mix(14,height,smooth((path-2)/8));if(path<2.5)top=riverDist<3||style==='lake'?B.plank:B.path;}
 }
 if(approach<11){height=mix(14,height,smooth((approach-2)/9));if(approach<4.5)top=z>99&&z<183?B.plank:B.path;}
 // The encounter models have a flat camera apron with the local biome surface.
 // It extends beyond the trail carving bounds for high Ember Shelf escarpments.
 if(z>=172 && z<=287 && x>5 && x<104){
   const [,wreck,guard]=soundingRoute(seed);
   const radius=Math.min(Math.hypot(x+.5-wreck.x,z+.5-wreck.z),Math.hypot(x+.5-guard.x,z+.5-guard.z));
   if(radius<30)height=mix(14,height,smooth((radius-8)/22));
 }
 if(Math.abs(x+132)<=26 && Math.abs(z+1948)<=26){
   const radius=Math.hypot(x+132,z+1948);
   if(radius<26)height=mix(14,height,smooth((radius-16)/10));
 }
 // Flush marble ambulatory and radial paths share the same walkable ground as the server.
 if(Math.abs(x-altarCentre.x)<59 && Math.abs(z-altarCentre.z)<62) {
   const dx=x+.5-altarCentre.x, dz=z+.5-altarCentre.z, radius=Math.hypot(dx,dz);
   if(radius<57) {
     height=mix(14,height,smooth((radius-46)/11));
     if(radius<41)top=(Math.abs(radius-23.5)<.8 || Math.abs(radius-36)<.85)?B.path:B.stone;
     if(radius>=41 && (Math.abs(dx)<3 || Math.abs(dz)<3))top=B.path;
   }
 }
 return {height:clamp(Math.round(height),2,39),biome,top:top??B.grass};
}
