// Distant, unlit scenery is drawn beyond the mobile chunk radius. Bearings
// use the northern atlas, so the peaks agree with the compass.
import * as THREE from 'three';
import {atlasRegions} from '../../server/layer/gotchiverse-world.mjs';
export function createRealmHorizon(scene:THREE.Scene){
 const root=new THREE.Group();scene.add(root);
 const box=new THREE.BoxGeometry(1,1,1),material=new THREE.MeshBasicMaterial({color:0xffffff,fog:false});
 const parts=new Map<THREE.Group,{matrix:THREE.Matrix4;color:THREE.Color}[]>();
 const batches:THREE.InstancedMesh[]=[];
 const landmarks:{root:THREE.Group;mapX:number;mapZ:number;distance:number}[]=[];
 function landmark(name:string,distance:number){
   const region=atlasRegions.find(r=>r.name===name)!;const group=new THREE.Group();root.add(group);
   landmarks.push({root:group,mapX:region.x,mapZ:region.z,distance});return group;
 }
 function stone(g:THREE.Group,x:number,y:number,z:number,w:number,h:number,d:number,c:number){
   let stones=parts.get(g);if(!stones){stones=[];parts.set(g,stones)}
   stones.push({matrix:new THREE.Matrix4().makeScale(w,h,d).setPosition(x,y,z),color:new THREE.Color(c)});
 }
 const peaks=landmark('Laughing Peaks',450);
 for(const [i,[x,height,w]]of[[-57,27,25],[-34,47,44],[-7,36,31],[19,56,51],[45,39,34],[68,23,32]].entries()){
   for(let n=0;n<7;n++)stone(peaks,x,height*(n+.5)/7,-i,w*(1-n/7),height/7+.5,10,n>4?0xb4adbc:0x9793ae)
 }
 const volcano=landmark('Mount Oomf',430);
 for(let i=0;i<6;i++)stone(volcano,0,2.3+i*4.6,0,50-i*6,5,18,i===5?0xc5a6ab:0xa69bb0);
 for(const [group,stones] of parts){
   const batch=new THREE.InstancedMesh(box,material,stones.length);
   stones.forEach((stone,i)=>{batch.setMatrixAt(i,stone.matrix);batch.setColorAt(i,stone.color)});
   batch.computeBoundingSphere();group.add(batch);batches.push(batch);
 }
 const white=new THREE.Color(0xffffff);
 return {tint(haze:THREE.Color){material.color.copy(haze).lerp(white,.3)},update(p:THREE.Vector3){
   root.visible=Math.abs(p.x)<135&&p.z>-150&&p.z<142;if(!root.visible)return;
   for(const l of landmarks){const dx=l.mapX-p.x,dz=l.mapZ-p.z,dist=Math.hypot(dx,dz)||1;
     l.root.position.set(p.x+dx/dist*l.distance,13,p.z+dz/dist*l.distance);l.root.rotation.y=Math.atan2(-dx,-dz)}
 },dispose(){scene.remove(root);batches.forEach(b=>b.dispose());box.dispose();material.dispose()}}
}
