import {createDaarkUnderstory} from "./daark-understory";
import {createDaarkTree} from "./daark-tree";
import {createForestSigns} from "./daark-waymarks";
import {sanctuaryHalls} from "./sanctuary-halls";
import {createGreatAltar} from "./great-altar-model";
import {altarStops,courtGate} from "../../server/layer/great-altar.mjs";
import {dressWindcut} from "./windcut-models";
// Each solid is drawn and indexed from the same box. The dense masonry shares
// one cube and one material per district; the original chunk terrain remains editable.
import * as THREE from "three";
import {fenceParcels,parcelNameplates} from "./parcel-fronts";
import {dressParcelWard} from "./parcel-models";
import {officialModel,type OfficialAsset} from "./official-models";
import {createRegionalModels} from './regional-models';
import {frontierBiome,soundingRoute} from '../../server/layer/gotchiverse-world.mjs';
import {regionalSites} from '../../server/layer/regional-sites.mjs';
import {createFieldRoamers} from './field-roamers';
import {makeStreetCraft} from './street-craft';
import {pixelSurface} from "./pixel-surface";

type Solid = [number, number, number, number, number, number];
type Part = [number, number, number, number, number, number, number, string | null];
const ink=0x342945, slate=0x665671, stone=0xb19bae, pale=0xe1c9c2;
const cream=0xffdc9d, brass=0xc99750, wood=0x85553e, timber=0x563c3b;
const teal=0x478d88, aqua=0x7de4ce, violet=0x79479e, lilac=0xba85cb, rose=0xdc7798;
const azure=0x5677a0, spruce=0x476e58;
type Site={id:string;name?:string;x:number;z:number;kind?:string;description?:string;fins?:number};
type Options={seed:number;south:boolean;sightDistance?:number;sites:readonly Site[];ground:(x:number,z:number)=>number};

export function createCitaadelModels(scene:THREE.Scene,opts:Options){
 const street=makeStreetCraft();
 const forestFloor=opts.south?null:createDaarkUnderstory(scene,opts.ground);
 const forestSigns=opts.south?null:createForestSigns(scene,opts.ground);
 const sanctuary=opts.south?null:createGreatAltar(scene);
 const daarkTree=opts.south?null:createDaarkTree(scene,opts.ground);
 const arcades=opts.south?null:sanctuaryHalls(scene,opts.ground);
 const districts=new Map<string,Part[]>(), collision=new Map<string,Solid[]>();
 const originals:{group:THREE.Group;range:number;dispose:()=>void}[]=[],officialHits:THREE.Mesh[]=[];
 function landmarkModel(asset:OfficialAsset,x:number,z:number,height:number,id?:string){
   const group=new THREE.Group();group.position.set(x,15,z);scene.add(group);
   const model=officialModel(group,asset,height,{onReady(node){
     if(id)node.traverse(n=>{if(n instanceof THREE.Mesh){n.userData.siteId=id;officialHits.push(n)}});
   }});
   originals.push({group,range:asset==="great-portal" || asset==="golden-altar" ? (opts.sightDistance??300) : 92,dispose:()=>{model.dispose();scene.remove(group)}});
 }
 const meshRoot=new THREE.Group();meshRoot.name="Gotchiverse architecture";scene.add(meshRoot);
 const grid=(n:number)=>Math.floor(n/8);
 let bx=0,bz=0,base=15,turn=0,owner:string|null=null;
 function site(x:number,z:number,rotation=0,floor?:number){bx=x;bz=z;turn=rotation;base=floor??opts.ground(x,z)}
 function registerSolid(a:Solid){
   for(let i=grid(a[0]);i<=grid(a[3]);i++)for(let j=grid(a[2]);j<=grid(a[5]);j++){
     const key=i+','+j;if(!collision.has(key))collision.set(key,[]);collision.get(key)!.push(a)
   }
 }
 function cube(x:number,y:number,z:number,w:number,h:number,d:number,col:number,solid=false){
   const wx=bx+[x,-z,-x,z][turn], wz=bz+[z,x,-z,-x][turn], wy=base+y;
   if(turn%2){const t=w;w=d;d=t}
   const id=Math.floor(wx/24)+','+Math.floor(wz/24);
   if(!districts.has(id))districts.set(id,[]);
   districts.get(id)!.push([wx,wy,wz,w,h,d,col,owner]);
   if(!solid)return;
   registerSolid([wx-w/2,wy-h/2,wz-d/2,wx+w/2,wy+h/2,wz+d/2]);
 }
 function post(x:number,z:number,height:number,thickness=.22,col=timber){cube(x,height/2,z,thickness,height,thickness,col,true)}
 function flame(x:number,y:number,z:number){
   cube(x,y,z,.58,.1,.58,ink);cube(x,y+.31,z,.43,.52,.43,cream);
   for(const a of [-.22,.22])for(const b of [-.22,.22])cube(x+a,y+.3,z+b,.055,.5,.055,brass);
   cube(x,y+.61,z,.62,.13,.62,ink);cube(x,y+.73,z,.27,.14,.27,brass)
 }
 function flag(x:number,y:number,z:number,color:number){
   cube(x,y+.7,z,.1,1.5,.1,brass);cube(x+.55,y+1.18,z,1.08,.51,.08,color);
   cube(x+.84,y+.89,z,.51,.19,.08,color);cube(x+.32,y+1.15,z-.05,.17,.17,.04,cream)
 }
 function plaque(x:number,y:number,z:number,art:string[],palette:number[],px=.12){
   const width=Math.max(...art.map(r=>r.length))*px,height=art.length*px;
   cube(x,y,z,width+.26,height+.26,.17,timber);cube(x,y,z+.105,width+.12,height+.12,.07,brass);
   cube(x,y,z+.15,width,height,.05,ink);
   art.forEach((row,i)=>[...row].forEach((v,j)=>{if(v!=='.')cube(x+(j+.5)*px-width/2,y+height/2-(i+.5)*px,z+.20,px*.99,px*.99,.07,palette[Number(v)])}))
 }
 const ghost=['..000..','.00000.','0010100','0000000','0022200','0000000','0.0.0.0'];
 function window(x:number,y:number,z:number){
   cube(x,y,z,1.30,1.55,.13,timber);cube(x,y,z+.09,1.07,1.31,.08,0x548da0);
   cube(x-.22,y+.30,z+.14,.30,.42,.045,0xa6dace);
   cube(x,y,z+.16,.105,1.34,.08,cream);cube(x,y,z+.16,1.07,.105,.08,cream);
   cube(x,y-.80,z+.1,1.52,.16,.42,wood)
 }
 // Front (+z) has a two-block-wide door and vertical clearance for the avatar.
 function house(x:number,z:number,rot:number,roof:number,sign:number,wide=6){
   site(x,z,rot);const d=5.6,h=4.2,side=(wide-2)/2;
   cube(0,-.025,0,wide+.45,.12,d+.35,stone);
   cube(0,h/2,-d/2,wide,h,.36,pale,true);
   for(const s of [-1,1]){
     cube(s*wide/2,h/2,0,.36,h,d,pale,true);
     cube(s*(1+side/2),h/2,d/2,side,h,.36,pale,true);
     for(const f of [-1,1])cube(s*wide/2,h/2,f*d/2,.32,h,.43,timber,true);
     window(s*(wide/2-.86),1.93,d/2+.19);
     cube(s*wide/2,1.8,0,.38,.20,d,timber);
     cube(s*wide/2,3.5,0,.38,.15,d,timber);
     cube(s*wide/2+.05*s,.78,-.4,.41,1.36,1.3,slate);
     // A low bench and open shelving inside each walk-in house.
     cube(s*(wide/2-.74),.55,-d/2+.8,1,.18,1.45,wood,true)
   }
   cube(0,3.58,d/2,2.1,1.24,.38,pale,true);
   cube(0,3.03,d/2+.1,2.36,.20,.5,timber,true);
   for(const s of [-1,1])cube(s*1.10,1.44,d/2+.13,.18,2.9,.38,timber);
   for(const f of [-1,1])cube(0,h-.2,f*(d/2+.1),wide+.38,.32,.42,timber);
   const rows=Math.ceil(wide/1.03);
   for(let n=0;n<rows;n++){
     const width=wide+1.15-n*(wide+.35)/rows;
     cube(0,h+.20+n*.42,0,width,.47,d+.95,n%2?roof:roof+0x080505,true);
     cube(0,h+.43+n*.42,-d/2,width*.91,.11,.84,brass);
     cube(0,h+.16+n*.42,d/2+.52,Math.max(.28,width-.90),.40,.07,pale);
     cube(0,h+.16+n*.42,d/2+.57,.20,.41,.06,timber);
     if(n===1)cube(0,h+.16+n*.42,d/2+.6,width-.87,.12,.07,wood);
     cube(0,h+.18+n*.42,d/2+.49,width,.14,.13,n%2?roof:slate)
   }
   cube(0,h+.14+rows*.42,0,.84,.29,d+1.05,ink);
   cube(-wide*.29,h+1.55,-d*.27,.73,2.8,.86,slate,true);
   cube(-wide*.29,h+3.03,-d*.27,.98,.25,1.07,stone);
   cube(-wide*.29,h+3.19,-d*.27,.60,.11,.66,ink);
   plaque(0,3.60,d/2+.27,ghost,[cream,ink,sign],.105);
   flame(1.38,1.86,d/2+.42);
   // Deep window boxes and loose stalks give each house its own frontage.
   for(const side of [-1,1]){
     const xx=side*(wide/2-.86);
     cube(xx,.97,d/2+.42,1.54,.28,.53,wood);
     for(let j=0;j<5;j++){const xx2=xx-.5+j*.25,yy=1.23+(j%3)*.07;
       cube(xx2,yy,d/2+.45,.12,.21,.12,spruce);
       cube(xx2,yy+.12,d/2+.45,.19,.11,.19,[rose,cream,lilac][(j+(sign%3))%3])}
   }
   cube(-wide*.28,2.62,d/2+.48,2.09,.12,.99,roof);
   cube(-wide*.28,2.53,d/2+.95,2.14,.19,.15,brass);
   for(const f of [-1,1])cube(f*(wide/2-.60),.54,d/2+.24,1.15,.67,.29,stone);
   cube(0,.10,d/2+.54,2.30,.19,.75,stone);
   cube(0,1.3,-d/2+.27,wide-1,.18,.74,wood);
   for(let i=0;i<4;i++)cube(i*.55-1,1.57,-d/2+.26,.30,.38+i%2*.21,.36,[teal,lilac,brass,rose][i]);
 }
 function tower(x:number,z:number,tall:number,col:number){
   site(x,z);const w=4.4;
   cube(0,.38,0,w+.65,.76,w+.65,slate,true);
   cube(0,tall/2,0,w,tall,w,stone,true);
   for(const s of [-1,1])for(const f of [-1,1])for(let j=0;j<tall;j+=1.1)
     cube(s*(w/2-.17),j+.48,f*(w/2-.17),.46,.96,.46,j%2>1?pale:slate);
   for(const f of [-1,1]){
     cube(0,tall*.56,f*(w/2+.03),.68,1.37,.11,ink);
     cube(0,tall*.60,f*(w/2+.11),.21,1.16,.08,cream);
     cube(0,tall*.29,f*(w/2+.08),1.1,1.74,.12,col);
     cube(0,tall*.22,f*(w/2+.16),.66,.9,.11,col);
     cube(0,tall*.32,f*(w/2+.16),.36,.36,.11,cream)
   }
   cube(0,tall,0,w+.77,.57,w+.77,slate,true);
   for(const s of [-1,0,1])for(const f of [-1,1]){
     cube(s*1.7,tall+.61,f*2.05,.86,.84,.60,pale,true);
     if(s===0)for(const side of [-1,1])cube(side*2.05,tall+.61,0,.60,.84,.86,pale,true)
   }
   for(let i=0;i<5;i++)cube(0,tall+.83+i*.49,0,3.80-i*.68,.52,3.80-i*.68,i%2?col:ink);
   flag(0,tall+3.23,0,col)
 }
 function gate(x:number,z:number,width:number,col:number){
   tower(x-width/2-2,z,8.8,col);tower(x+width/2+2,z,8.8,col);
   site(x,z);cube(0,6.75,0,width+2,1.5,2.6,slate,true);
   for(const s of [-1,1]){cube(s*(width/2-.45),5.30,0,1.6,1.47,2.6,stone,true);
    cube(s*(width/2-1.1),6.14,0,1.5,.53,2.72,pale,true)}
   cube(0,7.70,0,width+2,.40,3,stone);plaque(0,6.9,1.36,ghost,[aqua,ink,rose],.15)
 }
 function stall(x:number,z:number,turn:number,col:number,wares:number){
   site(x,z,turn);for(const xx of [-2.35,2.35])for(const zz of [-1.45,1.45])post(xx,zz,3.1);
   street.cloth(x,base,z,turn,col,cream,owner);
   // Keep the canvas solid above head height; counters and corner posts define the open aisle.
   const w=turn%2?1.65:3.04,d=turn%2?3.04:1.65;
   registerSolid([x-w,base+2.84,z-d,x+w,base+3.52,z+d]);
   cube(0,.53,.61,4.18,1.06,1.0,wood,true);cube(0,1.13,.61,4.55,.19,1.25,brass);
   for(let i=0;i<7;i++)cube(-1.8+i*.60,.51,1.12,.49,.80,.06,i%2?wood:timber);
   for(let j=0;j<3;j++){
     const cx=-1.39+j*1.35;cube(cx,1.26,.6,1.18,.15,1,slate);
     for(let n=0;n<5;n++){const xx=cx+(n%3-1)*.29,zz=.35+Math.floor(n/3)*.34,tint=[rose,aqua,lilac,cream,spruce,brass][(j+wares)%6];cube(xx,1.45,zz,.23,.25,.25,tint);cube(xx,1.63,zz,.12,.13,.12,wares%2?teal:cream)}
   }
   plaque(-2.28,2.2,1.54,wares%2?['.0...0.','..000..','..000..','.00000.','0000000','.00000.','..000..']:['...0...','..000..','.00000.','0000000','.00000.','..000..','...0...'],[cream],.115)
 }
 function lantern(x:number,z:number){site(x,z);post(0,0,2.65,.19,ink);cube(.29,2.67,0,.72,.14,.15,ink);flame(.52,1.84,0);cube(0,.22,0,.52,.43,.52,slate,true)}
 function tree(x:number,z:number,s:number){
   site(x,z);street.tree(x,base,z,s);
   registerSolid([x-s/2,base,z-s/2,x+s/2,base+s*3.4,z+s/2]);
 }
 function portal(x:number,z:number){
   landmarkModel("great-portal",x,z,9.8,courtGate.id);
   // The original arch leaves the square open on both sides of its piers.
   for(const side of [-1,1])registerSolid([x+side*3.8-.52,15,z-.75,x+side*3.8+.52,18.6,z+.75]);
 }

 function lighthouse(x:number,z:number){
   site(x,z);const stripe=[pale,rose,pale,rose,pale];for(let i=0;i<5;i++){
     const w=4.4-i*.36;cube(0,i*1.67+.835,0,w,1.67,w,stripe[i],true);
     cube(0,i*1.67+.82,w/2+.04,.48,.79,.1,ink)
   }
   cube(0,8.5,0,4.85,.4,4.85,slate,true);
   for(const a of [-1.3,1.3])for(const b of [-1.3,1.3])cube(a,9.69,b,.18,2.09,.18,brass);
   cube(0,9.55,0,1.57,1.44,1.57,cream);cube(0,9.57,0,2.15,.31,2.15,aqua);
   cube(0,10.82,0,3.84,.37,3.84,ink);cube(0,11.23,0,2.72,.52,2.72,violet);
   cube(0,11.7,0,1.53,.46,1.53,lilac);flag(0,11.98,0,rose)
 }
 function cargo(x:number,z:number,rot:number){
   site(x,z,rot);for(const [a,b] of [[0,0],[1.22,0],[.6,.98]]){
    cube(a,.59+b,0,1.16,1.16,1.13,wood,true);for(const dx of [-.43,.43])cube(a+dx,.59+b,.59,.13,1.16,.10,timber);
    cube(a,.23+b,.59,1.15,.15,.11,brass)
   }
 }
 function curtain(ax:number,z:number,length:number,height=4.25){
   site(ax,z);
   cube(0,height/2,0,length,height,1.2,stone,true);cube(0,.43,0,length+.12,.86,1.5,slate,true);
   cube(0,height+.1,0,length+.24,.33,1.6,pale,true);
   for(let i=-length/2+1;i<length/2;i+=2.5){
     cube(i,height+.66,0,1.18,.82,1.25,slate,true);
     cube(i,height+1.13,0,1.33,.15,1.38,pale);
     cube(i,2.45,.65,.34,1,.13,slate);
   }
 }
 // A gentle, hovering local silhouette, with complementary role-specific dress.
 function resident(x:number,z:number,hat:number,coat:number,role:'smith'|'pilot'|'seller'){
   site(x,z,0,15);
   cube(0,.94,0,.82,1.02,.56,pale,true);cube(0,1.53,0,.67,.32,.52,pale);
   cube(-.47,.91,.04,.18,.37,.36,pale);cube(.47,.91,.04,.18,.37,.36,pale);
   for(const i of [-1,0,1])cube(i*.30,.37,0,.19,.19,.43,pale);
   cube(0,.70,.0,.88,.33,.61,coat);cube(-.30,.55,.34,.30,.35,.12,coat);
   for(const i of [-1,1]){cube(i*.22,1.24,.30,.13,.19,.075,violet);
     cube(i*.30,1.06,.30,.13,.07,.075,rose)}
   cube(0,1.64,0,.90,.14,.66,hat);cube(0,1.79,-.03,.62,.22,.49,hat);
   if(role==='smith'){cube(0,1.47,.31,.77,.10,.12,brass);cube(.47,1.0,.21,.12,.80,.12,wood);cube(.47,1.4,.21,.46,.23,.23,slate)}
   else if(role==='pilot'){cube(.22,1.83,.06,.21,.08,.52,brass);cube(.45,.95,.29,.15,.16,.55,brass)}
   else{cube(-.25,1.98,-.02,.16,.38,.16,rose);cube(.48,.83,.29,.30,.38,.26,teal)}
 }
 function crystal(x:number,y:number,z:number,s:number,color:number){
   cube(x,y+.23*s,z,.45*s,.48*s,.45*s,color);
   cube(x,y+.78*s,z,.69*s,.73*s,.67*s,color);
   cube(x-.04*s,y+1.28*s,z,.41*s,.35*s,.4*s,color);
   cube(x-.07*s,y+1.50*s,z,.18*s,.16*s,.17*s,cream)
 }
 function chest(){
   cube(0,.24,0,2.18,.43,1.31,timber,true);cube(0,.77,0,2.1,.77,1.22,wood,true);
   cube(0,1.20,0,2.09,.20,1.12,rose);cube(0,1.37,0,1.94,.14,.84,rose);
   for(const side of [-.78,0,.78]){
     cube(side,.80,.64,.14,.91,.09,brass);cube(side,1.28,0,.15,.17,1.1,cream)
   }
   cube(0,.82,.75,.42,.35,.13,cream);cube(0,.81,.83,.10,.14,.075,ink)
 }
 function warden(boss:boolean){
   const s=boss?1.5:1,metal=boss?0x745480:teal;
   for(const k of [-1,1]){
     cube(k*.53*s,.22*s,0,.68*s,.45*s,1.02*s,ink,true);
     cube(k*.5*s,.73*s,0,.39*s,.65*s,.49*s,brass,true);
     cube(k*.95*s,1.5*s,0,.44*s,.76*s,.60*s,metal,true);
     cube(k*.96*s,1.96*s,0,.68*s,.45*s,.88*s,brass,true)
   }
   cube(0,1.42*s,0,1.35*s,1.24*s,.90*s,slate,true);cube(0,1.53*s,.49*s,.8*s,.64*s,.16*s,metal);
   cube(0,2.43*s,0,1.38*s,.82*s,.90*s,metal,true);cube(0,2.5*s,.48*s,1.27*s,.32*s,.12*s,ink);
   cube(0,2.49*s,.56*s,.41*s,.20*s,.07*s,0xffa09c);
   cube(-.9*s,1.13*s,.43*s,.76*s,1.08*s,.17*s,brass,true);
   cube(-.9*s,1.10*s,.56*s,.5*s,.78*s,.10*s,violet);
   cube(.66*s,2.93*s,0,.19*s,.76*s,.26*s,ink);
   if(boss){crystal(-.56*s,2.88*s,0,.59*s,lilac);crystal(.46*s,2.88*s,0,.47*s,rose)}
 }
 function mast(fins:number){
   cube(0,.26,0,1.87,.52,1.87,slate,true);cube(0,1.68,0,.74,2.46,.74,wood,true);
   cube(0,2.74,0,1.44,.27,1.44,brass);cube(0,3.24,0,.71,.84,.71,cream);cube(0,3.83,0,1.22,.31,1.22,ink);
   // Fins are physically countable from above and between gaps in their ring.
   for(let i=0;i<fins;i++){const a=Math.PI*2*i/fins,x=Math.cos(a),z=Math.sin(a);
     cube(x,2.45,z,.23,1.05,.23,brass);cube(x,2.97,z,.43,.71,.43,[aqua,lilac,rose,cream,azure][i])
   }
 }
 function camp(){
   for(const x of [-2,2])post(x,-1.8,2.6,.18,wood);
   for(let i=0;i<7;i++)cube(-2.1+i*.7,1.53+Math.min(i,6-i)*.4,-1.8,.75,.27,3.3,i%2?teal:spruce);
   cube(0,.14,-1.5,2.13,.24,1.25,rose);
   cube(0,.35,1.1,1.24,.26,.36,timber);cube(0,.36,1.1,.35,.3,1.2,wood);
   crystal(0,.51,1.1,.59,0xff995a)
 }
 function dock(s:Site){
   site(s.x,s.z,0,15);
   for(const side of [-1,1]){post(side*2.7,1.6,2.8,.39,wood);cube(side*2.7,2.65,1.6,.59,.28,.59,cream);flame(side*2.7,2.84,1.6)}
   // Moored shallow-draft ferry on the right side of the public landing.
   site(s.x+8,s.z+5,0,15);
   for(let i=0;i<9;i++){const w=2.9-Math.max(0,Math.abs(i-4)-2)*.66;
     cube(0,.36,i-4,w,.63,.98,wood,true);cube(0,.72,i-4,w-.28,.13,.99,brass);
     for(const side of [-1,1])cube(side*w/2,.85,i-4,.18,.50,.98,timber)
   }
   post(0,-.4,5.4,.16,wood);
   for(let i=0;i<4;i++)cube(.57+i*.25,2.67+i*.64,-.40,1.18+i*.5,.67,.12,i%2?cream:rose);
   flag(0,5.38,-.4,violet)
 }
 const gateNames=opts.south?null:parcelNameplates(scene);
 if(!opts.south){
   fenceParcels(site,cube);
   dressParcelWard(site,cube,id=>{owner=id},(x,z)=>{
     landmarkModel("golden-altar",x,z,3.25);
     registerSolid([x-1.22,15,z-1.22,x+1.22,17,z+1.22]);
   });
   landmarkModel("starter",-51,3.6,1.7,"tideglass-works");
   // Lantern Court has a long sightline down the main street towards the harbour.
   // Facades face the road, with openings on both sides of each courtyard.
   for(const [x,z,r,col,sig,w] of [
     [6,-17,0,slate,rose,6],[18,-20,0,teal,lilac,7],[29,-14,0,violet,aqua,6],
     [38,-4,3,azure,rose,6],[-12,-17,0,violet,aqua,7],[-23,-17,0,rose,teal,6],
     [-37,-17,0,azure,cream,6],[24,11,3,teal,rose,6],[25,25,3,slate,lilac,7],
     [-10,24,1,azure,cream,6],[-10,37,1,teal,rose,7],[24,41,3,violet,aqua,6],
     [-24,10,2,teal,cream,6],[32,43,0,azure,lilac,6],[-34,29,1,rose,aqua,6]
   ])house(x,z,r,col,sig,w);
   dressWindcut(site,cube,opts.ground);
   landmarkModel("lick-speedy",100.6,99.1,3.7,"windcut-arch");
   portal(0,-1);
   // Dress the native four corner lamps without touching their editable voxel ids.
   for(const xx of [-6.5,7.5])for(const zz of [-6.5,7.5]){
     site(xx,zz,0,15);cube(0,.26,0,1.54,.5,1.54,slate);cube(0,.61,0,1.17,.22,1.17,brass);
     for(const j of [1.15,2.15,3.05])cube(0,j,0,1.09,.12,1.09,slate);
     cube(0,4.12,0,1.51,.25,1.51,slate);cube(0,4.37,0,1.06,.26,1.06,teal);
     cube(0,4.60,0,.53,.22,.53,brass);
     for(const ax of [-.52,.52])for(const az of [-.52,.52])cube(ax,3.53,az,.11,.92,.11,ink)
   }
   owner='market';resident(-13,.35,violet,rose,'seller');
   owner='home';resident(18.1,-12.4,teal,wood,'smith');
   owner='dock';resident(15.5,110,azure,teal,'pilot');owner=null;
   // Small triangular pennants identify the public market lane from the home crossing.
   site(12.5,-10.2,0,15);for(const side of [-1,1])post(side*5,0,4.3,.16,wood);
   for(let i=0;i<=20;i++){const x=-5+i*.5,hh=4.26-.47*(1-x*x/25);
     cube(x,hh,0,.52,.056,.07,timber);
     if(i%3===1){const cc=[cream,teal,rose,violet][i%4];cube(x,hh-.18,0,.43,.32,.08,cc);cube(x,hh-.41,0,.24,.17,.08,cc);cube(x,hh-.53,0,.11,.09,.08,cc)}
   }
   // A town bell under an open stone arcade is visible from the arrival crossing.
   tower(12,-30,12,teal);tower(-36,-27,9,violet);
   curtain(-20,-29,17,3.5);curtain(27,-29,17,3.5);
   owner="gate";gate(12,65,7.5,azure);owner=null;curtain(-11,65,27,3.9);curtain(32,65,19,3.9);
   owner="market";stall(-13,-.6,0,rose,1);stall(-19,2,1,teal,2);stall(-9,12,2,violet,3);owner=null;
   for(const [x,z] of [[9,-8],[17,-7],[9,6],[17,6],[9,16],[17,16],[9,32],[16,33],[9,51],[16,51],[9,76],[17,76],[9,100],[16,102]])lantern(x,z);
   for(const [x,z,s] of [[-6,-11,1.15],[26,-4,1.16],[21,20,1],[5,24,1.12],[-35,8,1.15],[-22,38,1.18],[20,59,1.01],[-5,72,1.18],[24,80,1.2]])tree(x,z,s);
   owner="signal";lighthouse(31,98);owner=null;house(-8,95,1,teal,cream,6);cargo(18,103,0);cargo(6,110,3);
   // Pilots can see their destination before leaving town: a row of alternating
   // swallowtail standards leads from the plaza to the coast.
   for(const [x,z,col] of [[7,3,violet],[8,24,teal],[7,43,rose],[8,62,violet],[8,83,teal]]){
     site(x,z);post(0,0,3.3,.17,brass);flag(0,2.5,0,col)
   }
 }
 const voyageRoute=opts.south?soundingRoute(opts.seed):[];
 function keepRoadClear(x:number,z:number,r:number){
   let best=Infinity,offset={x,z};
   for(let i=1;i<3&&i<voyageRoute.length;i++){
     const a=voyageRoute[i-1],b=voyageRoute[i],dx=b.x-a.x,dz=b.z-a.z,len=Math.hypot(dx,dz);
     const t=Math.max(0,Math.min(1,((x-a.x)*dx+(z-a.z)*dz)/(len*len)));
     const cx=a.x+t*dx,cz=a.z+t*dz,d=Math.hypot(x-cx,z-cz);
     if(d<r&&d<best){
       const side=((x-cx)*(-dz)+(z-cz)*dx)>=0?1:-1;
       offset={x:cx-side*dz/len*r,z:cz+side*dx/len*r};best=d;
     }
   }
   return offset;
 }
 for(const s of opts.sites){
   owner=s.id;
   const placement=opts.south&&(s.kind==='vent'||s.kind==='boss')?keepRoadClear(s.x,s.z-1.8,s.kind==='boss'?2.85:2.0):{x:s.x,z:s.z-1.8};
   site(placement.x,placement.z,0,15);
   switch(s.kind){
    case 'home':if(opts.south)camp();else{site(s.x+7.3,s.z-3.9,0,15);post(0,0,2.34,.16,wood);plaque(0,2.08,.06,ghost,[pale,ink,rose]);}break;
    case 'market':if(opts.south){stall(s.x,s.z-3.2,0,rose,1);resident(s.x,s.z-3.45,teal,rose,'seller')}break;
    case 'altar':landmarkModel("golden-altar",s.x,s.z-2.25,3.6,s.id);
      registerSolid([s.x-.7,15,s.z-2.95,s.x+.7,17,s.z-1.55]);break;
    case 'keeper':post(0,0,3.4,.2,brass);cube(.65,2.40,0,1.1,1.55,.12,violet);plaque(.65,2.58,.10,ghost,[cream,ink,rose],.09);break;
    case 'camp':if(opts.south)site(s.x+5.4,s.z+1,1,15);camp();break;
    case 'dock':dock(s);break;
    case 'gate':if(opts.south){for(const side of [-1,1])cube(side*1.9,1.6,0,.78,3.2,.85,stone,true);cube(0,3.48,0,4.7,.58,.96,pale,true)}break;
    case 'chest':chest();break;
    case 'guardian':landmarkModel('lick-soldier',s.x,s.z-1.8,2.75,s.id);break;
    case 'boss':warden(true);break;
    case 'wisp':cube(0,.45,0,.72,.88,.6,spruce,true);crystal(0,1.12,0,.58,aqua);cube(.70,1.65,.08,.19,.19,.19,cream);break;
    case 'vent':{const i=Number(s.id.slice(4))||1,col=[aqua,rose,cream,lilac,pale][(i-1)%5];
      cube(0,.27,0,1.9,.52,1.63,slate,true);cube(0,.79,0,1.45,.55,1.24,teal,true);
      cube(0,1.12,0,1.68,.20,1.39,brass);post(-.59,-.2,2.1,.13,ink);
      cube(-.14,1.90,-.2,.95,.32,.12,col);cube(.2,1.67,-.2,.38,.17,.12,col);break;}
    case 'signal':mast(s.fins??3);break;
   }
 }
 const regionalPoints=regionalSites(opts.seed,opts.south);
 const signal=opts.sites.find(s=>s.id==="signal");
 const frontier=opts.south&&signal?{biome:frontierBiome(opts.seed).id,signal,ground:opts.ground}:undefined;
 const regional=regionalPoints.length?createRegionalModels(scene,regionalPoints,frontier,opts.sightDistance):null;
 const wreck=regionalPoints.find(s=>s.id==="echo-wreck");
 // The centre of the site is the dry working shore. Only the hull and raised
 // mast are solid; the player's route to the bell stays unobstructed.
 if(wreck){
   const y=wreck.y, z=wreck.z-2.65;
   for(const [x,w,d]of [[wreck.x,4.9,1.86],[wreck.x-2.85,.89,.65],[wreck.x+2.85,.89,.65]]){
     registerSolid([x-w/2,y,z-d/2,x+w/2,y+1.12,z+d/2]);
   }
   registerSolid([wreck.x+.05,y+1.1,z-.2,wreck.x+.49,y+3.9,z+.20]);
 }
 street.mount(scene);
 const roamers=createFieldRoamers(scene,opts.seed,opts.south);
 const geo=new THREE.BoxGeometry(1,1,1),mat=new THREE.MeshLambertMaterial({color:0xffffff});
 pixelSurface(mat);
 const matrix=new THREE.Matrix4(),color=new THREE.Color();
 for(const [key,list] of districts){
   const batch=new THREE.InstancedMesh(geo,mat,list.length);batch.name='Built quarter '+key;batch.castShadow=true;batch.receiveShadow=true;
   list.forEach(([x,y,z,w,h,d,tint],i)=>{matrix.makeScale(w,h,d).setPosition(x,y,z);
     batch.setMatrixAt(i,matrix);batch.setColorAt(i,color.setHex(tint))});
   batch.userData.siteIds=list.map(p=>p[7]);batch.computeBoundingSphere();meshRoot.add(batch)
 }
 function collides(x:number,y:number,z:number,radius:number,height:number){
   if(forestSigns?.collides(x,y,z,radius,height))return true;
   if(daarkTree?.collides(x,y,z,radius,height) || sanctuary?.collides(x,y,z,radius,height) || arcades?.collides(x,y,z,radius,height) || regional?.collides(x,y,z,radius,height))return true;
   for(let i=grid(x-radius);i<=grid(x+radius);i++)for(let j=grid(z-radius);j<=grid(z+radius);j++)
     for(const a of collision.get(i+','+j)??[])if(x+radius>a[0]&&y+height>a[1]&&z+radius>a[2]&&x-radius<a[3]&&y<a[4]&&z-radius<a[5])return true;
   return false;
 }
 // Visible physical pennant: two gold diamond faces and a split silk tail.
 const marker=new THREE.Group(),goldMat=new THREE.MeshBasicMaterial({color:0xffd16a});
 const markMat=new THREE.MeshBasicMaterial({color:0x55305d}),edgeMat=new THREE.MeshBasicMaterial({color:0xfff1bb});
 const markPieces:THREE.BoxGeometry[]=[];
 function piece(w:number,h:number,d:number,x:number,y:number,material:THREE.Material,rotation=0,z=0){
    const g=new THREE.BoxGeometry(w,h,d);markPieces.push(g);const p=new THREE.Mesh(g,material);
    p.position.set(x,y,z);p.rotation.z=rotation;marker.add(p)
 }
 piece(.87,.87,.17,0,.22,markMat,Math.PI/4);piece(.74,.74,.11,0,.22,goldMat,Math.PI/4,.11);
 piece(.11,.34,.08,0,.29,markMat,0,.20);piece(.12,.10,.08,0,.04,markMat,0,.20);
 piece(.20,.42,.12,-.12,-.43,edgeMat,-.16);piece(.18,.31,.12,.12,-.39,goldMat,.16);
 marker.visible=false;marker.userData.hideOnSurvey=true;scene.add(marker);let active:Site|undefined;
 function setWaypoint(id:string|null){active=(opts.south?undefined:altarStops.find(p=>p.id===id))??regionalPoints.find(s=>s.id===id)??opts.sites.find(s=>s.id===id)??(roamers.meshes.some(m=>m.userData.siteId===id)?{id:id!,x:0,z:0}:undefined);marker.visible=false}
 function updateMarker(pos:THREE.Vector3,camera:THREE.Camera,time:number,reduced:boolean){
   forestFloor?.update(pos.x,pos.z);
   forestSigns?.update(pos.x,pos.z);
   daarkTree?.update(pos);
   gateNames?.update(pos);arcades?.update(pos.x,pos.z);sanctuary?.update(pos,time,reduced);
   for(const m of originals)m.group.visible=Math.hypot(pos.x-m.group.position.x,pos.z-m.group.position.z)<m.range;
   regional?.update(pos,time,reduced);
   roamers.update(Date.now()/1000,reduced);
   if(!active)return;
   const target=roamers.meshes.find(m=>m.userData.siteId===active?.id)?.position??active;
   const distance=Math.hypot(pos.x-target.x,pos.z-target.z);
   marker.visible=distance<85;
   if(!marker.visible)return;
   const height=Math.min(5,distance*.095),wave=reduced?0:Math.sin(time*2.25)*.11;
   marker.position.set(target.x,(regionalPoints.find(s=>s.id===active?.id)?.y??15)+3.7+height+wave,target.z);
   marker.quaternion.copy(camera.quaternion);marker.scale.setScalar(Math.max(.76,Math.min(2.05,distance*.054)));
 }
 function pick(ray:THREE.Raycaster,maximum:number){
    const oldFar=ray.far;ray.far=Math.min(30,maximum);
    const [hit]=ray.intersectObjects([...meshRoot.children,...(sanctuary?.meshes??[]).filter(m=>{for(let n:THREE.Object3D|null=m;n;n=n.parent)if(!n.visible)return false;return true}),...(forestSigns?.hits()??[]),...street.meshes,...roamers.meshes,...officialHits,...(regional?.pickables()??[])],false);ray.far=oldFar;
    if(hit?.object.userData.siteId)return String(hit.object.userData.siteId);
    return hit?.instanceId!=null?hit.object.userData.siteIds[hit.instanceId] as string|null:null;
 }
 return {collides,pick,setWaypoint,updateMarker,lightAltar:(lit:boolean)=>sanctuary?.lit(lit),dispose(){daarkTree?.dispose();forestFloor?.dispose();forestSigns?.dispose();sanctuary?.dispose();arcades?.dispose();street.dispose();gateNames?.dispose();for(const m of originals)m.dispose();regional?.dispose();roamers.dispose();for(const b of meshRoot.children)(b as THREE.InstancedMesh).dispose();
    scene.remove(meshRoot,marker);markPieces.forEach(g=>g.dispose());goldMat.dispose();markMat.dispose();edgeMat.dispose();geo.dispose();mat.dispose()}}
}
