// Native roaming encounters share the position used to validate a player's challenge.
import {officialModel} from "./official-models";
import * as THREE from 'three';
import {fieldPatrol} from '../../server/layer/gotchiverse-patrol.mjs';

export function createFieldRoamers(scene:THREE.Scene,seed:number,south:boolean){
 const meshes:THREE.InstancedMesh[]=[];
 const geo=new THREE.BoxGeometry(1,1,1),mat=new THREE.MeshLambertMaterial({color:0xffffff});
 const ink=0x34283f, alloy=0x807088, amber=0xffc75a, brass=0xc78e50, crimson=0xe26b7d;
 for(let i=0;i<2;i++){
   const parts:{matrix:THREE.Matrix4,color:THREE.Color}[]=[];
   function piece(x:number,y:number,z:number,w:number,h:number,d:number,tint:number,angle=0){
     const matrix=new THREE.Matrix4().makeRotationX(angle).scale(new THREE.Vector3(w,h,d)).setPosition(x,y,z);
     parts.push({matrix,color:new THREE.Color(tint)});
   }
   if(i===0){
     for(const x of [-.67,.67]){
       piece(x,.40,0,.42,.66,1.58,ink);
       for(let j=0;j<6;j++)piece(x,.36,-.65+j*.26,.48,.74,.12,alloy);
       for(const z of [-.46,.46])piece(x*1.09,.36,z,.38,.41,.40,brass);
     }
     piece(0,.74,0,1.16,.73,1.15,brass);piece(0,1.19,-.08,.93,.35,.84,alloy);
     piece(0,.96,.63,.79,.47,.20,ink);piece(0,.98,.76,.49,.26,.11,amber);
     piece(0,.99,.84,.16,.23,.08,ink);piece(-.4,1.64,-.25,.09,.64,.08,ink);piece(-.4,1.96,-.25,.16,.16,.17,crimson);
   }else{
     for(let n=0;n<12;n++){
       const a=n*Math.PI/6,c=Math.cos(a),s=Math.sin(a);
       piece(0,1.08+.73*c,.73*s,.68,.39,.53,ink,a);
       piece(0,1.08+.95*c,.95*s,.25,.29,.22,n%2?alloy:brass,a);
     }
     for(const side of [-1,1]){
       piece(side*.31,1.08,0,.16,1.24,.32,alloy);
       piece(side*.31,1.08,0,.16,.32,1.24,alloy);
       piece(side*.43,1.08,0,.23,.48,.48,brass);
       piece(side*.56,1.08,0,.13,.26,.26,crimson);
     }
   }
   const m=new THREE.InstancedMesh(geo,mat,parts.length);m.receiveShadow=true;
   parts.forEach((p,j)=>{m.setMatrixAt(j,p.matrix);m.setColorAt(j,p.color)});
   m.computeBoundingSphere();m.userData.siteId=i===0?'roamer1':'roamer2';meshes.push(m);scene.add(m);
 }
 const wheelRoot=new THREE.Group();scene.add(wheelRoot);
 const wheel=officialModel(wheelRoot,'lick-speedy',1.94,{onReady(){meshes[1].visible=false}});
 let lastUpdate=0;
 function update(time:number,reduced:boolean){
   if(time>=lastUpdate&&time-lastUpdate<.08)return;
   lastUpdate=time;
   for(const [i,p] of fieldPatrol(seed,south,time).entries()){
      const m=meshes[i],dx=p.x-m.position.x;
      if(Math.abs(dx)>.001)m.rotation.y=dx>0?Math.PI/2:-Math.PI/2;
      m.position.set(p.x,15,p.z);
      if(i===1){
        if(!reduced)m.rotation.x=Math.sin(time*.8)*.27;
        wheelRoot.position.copy(m.position);wheelRoot.rotation.y=m.rotation.y;wheelRoot.rotation.z=reduced?0:Math.sin(time*1.2)*.045;
      }
      if(i===0&&!reduced)m.position.y+=Math.sin(time*8)*.035;
   }
 }
 update(Date.now()/1000,true);
 return {meshes,update,dispose(){wheel.dispose();scene.remove(wheelRoot);for(const m of meshes){scene.remove(m);m.dispose()}geo.dispose();mat.dispose()}}
}
