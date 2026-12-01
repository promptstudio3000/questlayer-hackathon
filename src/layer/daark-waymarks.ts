import * as THREE from "three";
import {forestWalk} from "../../server/layer/daark-trail.mjs";

const positions=[
  {x:9.2,z:6.6,next:{x:5,z:-4.5}}, {x:-3.4,z:-88.8,next:{x:3.5,z:-100.5}},
  ...[0,2,3,5].map(i=>({x:forestWalk[i].x-3.6,z:forestWalk[i].z+1.8,next:forestWalk[i+1]}))
];
export function nearForestSign(x:number,y:number,z:number){
  return Math.abs(y-15)<2.6 && positions.some(p=>Math.hypot(p.x-x,p.z-z)<3.8);
}
function canopySeal(){
  const canvas=document.createElement("canvas");canvas.width=640;canvas.height=180;
  const ctx=canvas.getContext("2d")!;
  ctx.fillStyle="#332842";ctx.fillRect(0,0,640,180);
  ctx.strokeStyle="#ddb76c";ctx.lineWidth=6;ctx.strokeRect(6,6,628,168);
  ctx.beginPath();ctx.moveTo(51,125);ctx.lineTo(71,104);ctx.lineTo(65,78);ctx.lineTo(42,65);
  ctx.moveTo(68,91);ctx.lineTo(87,68);ctx.lineTo(106,64);
  ctx.strokeStyle="#f5d799";ctx.lineWidth=10;ctx.lineJoin="round";ctx.stroke();
  for(const [x,y,rx,ry] of [[39,58,20,9],[64,49,20,12],[96,54,24,10],[113,67,12,7]]){
    ctx.beginPath();ctx.ellipse(x,y,rx,ry,0,0,2*Math.PI);ctx.fillStyle="#99dcc5";ctx.fill();
  }
  ctx.font='bold 61px system-ui';ctx.textBaseline="middle";ctx.fillStyle="#fff1cc";
  ctx.fillText("DAARK FOREST",137,91,473);
  const tex=new THREE.CanvasTexture(canvas);tex.colorSpace=THREE.SRGBColorSpace;return tex;
}
export function createForestSigns(scene:THREE.Scene,ground:(x:number,z:number)=>number){
  const texture=canopySeal();
  const wood=new THREE.MeshLambertMaterial({color:0x684c57});
  const metal=new THREE.MeshLambertMaterial({color:0xd8aa64});
  const enamel=new THREE.MeshBasicMaterial({map:texture});
  const pole=new THREE.CylinderGeometry(.15,.23,2.86,8);
  // A separate, solid arrow indicates the outgoing track even viewed side-on.
  const shape=new THREE.Shape();
  shape.moveTo(-.54,-.13);shape.lineTo(.27,-.13);shape.lineTo(.27,-.39);shape.lineTo(1.02,0);
  shape.lineTo(.27,.39);shape.lineTo(.27,.13);shape.lineTo(-.54,.13);shape.closePath();
  const pointer=new THREE.ExtrudeGeometry(shape,{depth:.20,bevelEnabled:true,bevelSegments:1,steps:1,bevelSize:.05,bevelThickness:.045});
  const board=new THREE.BoxGeometry(3.65,1.04,.16),face=new THREE.PlaneGeometry(3.6,1.01);
  const collar=new THREE.CylinderGeometry(.245,.245,.10,8);
  const posts=positions.map(p=>{
    const group=new THREE.Group();group.name="Daark Forest waymark";group.position.set(p.x,ground(p.x,p.z),p.z);
    function piece(geo:THREE.BufferGeometry,mat:THREE.Material,y:number,z=0){
      const mesh=new THREE.Mesh(geo,mat);mesh.position.set(0,y,z);mesh.userData.siteId="daark-waymark";group.add(mesh);return mesh;
    }
    piece(pole,wood,1.43);piece(collar,metal,2.43);
    const arrow=piece(pointer,metal,4.22);
    arrow.rotation.y=-Math.atan2(p.next.z-p.z,p.next.x-p.x);
    piece(board,wood,3.27);const front=piece(face,enamel,3.27,.083),back=piece(face,enamel,3.27,-.083);
    back.rotation.y=Math.PI;scene.add(group);return {group,surfaces:[front,back]};
  });
  return {
    hits:()=>posts.filter(p=>p.group.visible).flatMap(p=>p.surfaces),
    update(x:number,z:number){for(const {group} of posts)group.visible=Math.hypot(group.position.x-x,group.position.z-z)<112;},
    collides(x:number,y:number,z:number,r:number,h:number){
      return posts.some(({group:g})=>y<g.position.y+3.95 && y+h>g.position.y && Math.hypot(x-g.position.x,z-g.position.z)<r+.21);
    },
    dispose(){posts.forEach(p=>p.group.removeFromParent());[pole,board,face,collar,pointer,wood,metal,enamel,texture].forEach(a=>a.dispose());}
  };
}
