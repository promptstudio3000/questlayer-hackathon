import * as THREE from "three";
import {mergeGeometries} from "three/addons/utils/BufferGeometryUtils.js";
import {altarCentre} from "../../server/layer/great-altar.mjs";

// The processional quarter frames the altar. The open aisles run through the
// arcades, and the same supports and walls supply their movement collision.
export function sanctuaryHalls(scene:THREE.Scene, ground:(x:number,z:number)=>number) {
  const pieces:THREE.BufferGeometry[]=[];
  const solids: {x:number;y:number;z:number;w:number;d:number;h:number}[]=[];
  const brass=0xecc279, limestone=0xddc9b7, plinth=0x645568, dark=0x534260;
  const roofs=[0x488d90,0x856690,0x597b9e];
  const glass=0xf6d293, glassBlue=0x98cfc5;
  let x=0,y=15,z=0;
  function add(g:THREE.BufferGeometry,colour:number,ox:number,oy:number,oz:number) {
    const flat=g.index?g.toNonIndexed():g;
    if(flat!==g)g.dispose();
    flat.translate(x+ox,y+oy,z+oz);
    const c=new THREE.Color(colour),rgb=new Float32Array(flat.attributes.position.count*3);
    for(let i=0;i<rgb.length;i+=3){rgb[i]=c.r;rgb[i+1]=c.g;rgb[i+2]=c.b;}
    flat.setAttribute("color",new THREE.BufferAttribute(rgb,3));pieces.push(flat);
  }
  function box(w:number,h:number,d:number,ox:number,oy:number,oz:number,color:number,solid=false) {
    add(new THREE.BoxGeometry(w,h,d),color,ox,oy,oz);
    if(solid)solids.push({x:x+ox,y:y+oy-h/2,z:z+oz,w:w/2,d:d/2,h});
  }
  // Radial crossings, the north road and the return gate stay open.
  const courts=[[-64,-31],[-37,-78],[-78,12],[64,-34],[78,12],
    [28,-81],[-99,-63],[-67,-107],[77,-106],[98,-76],[-75,53],[72,54]];
  for(const [i,[dx,dz]] of courts.entries()){
    x=altarCentre.x+dx;z=altarCentre.z+dz;y=ground(x,z);
    const roof=roofs[i%3],tower=i%4===1,w=i%3===1?6.6:5.4,cap=tower?13.4:9.2+i%3;
    // Identical front and rear arcades can be entered from either street.
    for(const side of [-1,1]){
      for(const end of [-1,1]){
        const ox=side*w,oz=end*3.9;
        box(1.58,.7,1.65,ox,.35,oz,plinth,true);
        box(.9,5.2,1.1,ox,3.24,oz,limestone,true);
        box(1.58,.45,1.65,ox,5.85,oz,brass);
      }
      box(.85,6,7.8,side*w,3,0,limestone,true);
      const curve=new THREE.EllipseCurve(0,5.9,w,2.6,0,Math.PI,false,0);
      const points=curve.getPoints(22).map(p=>new THREE.Vector3(p.x,p.y,side*3.9));
      add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points),24,.36,6,false),limestone,0,0,0);

      for(const ox of [-2.9,0,2.9]){
        box(1.78,1.75,.14,ox,cap+1.32,side*4.21,dark);
        box(1.27,1.22,.17,ox,cap+1.32,side*4.3,i%2?glass:glassBlue);
        box(.14,1.28,.20,ox,cap+1.30,side*4.4,brass);
      }
    }
    box(w*2+2,.6,10.1,0,cap,0,dark);
    const upper=cap-7.1;
    box(w*2+.6,upper+2.65,8.4,0,7.1+(upper+2.65)/2,0,limestone);
    box(w*2+1.65,.34,9.2,0,cap+2.71,0,brass);
    const profile = [[0,0],[1.04,0],[1.09,.09],[1,.14],[.90,.27],[.77,.53],[.42,.80],[.12,.95],[0,1]]
      .map(([u,v])=>new THREE.Vector2(u*(w+.7),v*(tower?8.7:5.2)));
    const dome=new THREE.LatheGeometry(profile,28).scale(1,1,4.75/(w+.7));
    add(dome,roof,0,cap+2.78,0);
    const tip=cap+2.78+(tower?8.7:5.2);
    add(new THREE.SphereGeometry(.42,12,8),brass,0,tip,0);
    add(new THREE.ConeGeometry(.13,1.45,8),brass,0,tip+.66,0);
  }
  const geo=mergeGeometries(pieces)!;pieces.forEach(g=>g.dispose());
  const mat=new THREE.MeshLambertMaterial({vertexColors:true});
  const mesh=new THREE.Mesh(geo,mat);mesh.name="Processional arcades";mesh.castShadow=mesh.receiveShadow=true;scene.add(mesh);
  return {
    update(px:number,pz:number){mesh.visible=Math.hypot(px-altarCentre.x,pz-altarCentre.z)<420;},
    collides(px:number,py:number,pz:number,r:number,h:number){
      if(Math.abs(px-altarCentre.x)>112||Math.abs(pz-altarCentre.z)>124)return false;
      return solids.some(s=>py<s.y+s.h&&py+h>s.y&&Math.abs(px-s.x)<s.w+r&&Math.abs(pz-s.z)<s.d+r);
    },
    dispose(){mesh.removeFromParent();geo.dispose();mat.dispose();}
  };
}
