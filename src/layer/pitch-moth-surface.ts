import * as THREE from "three";
import {mergeGeometries} from "three/examples/jsm/utils/BufferGeometryUtils.js";

type Triple=[number,number,number];
export type Piece={geometry:THREE.BufferGeometry; color:number; at?:Triple; scale?:Triple; turn?:number};
export type Surface=(group:THREE.Object3D,id:string,pieces:Piece[])=>void;

export function pitchSurfaces(){
  const meshes:THREE.Mesh[]=[];
  const material=new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide});
  const surface:Surface=(parent,id,pieces)=>{
    const parts=pieces.map(({geometry,color,at,scale,turn})=>{
      const g=geometry.index?geometry.toNonIndexed():geometry;
      if(g!==geometry)geometry.dispose();
      g.deleteAttribute("uv");
      if(scale)g.scale(...scale);
      if(turn)g.rotateZ(turn);
      if(at)g.translate(...at);
      const count=g.getAttribute("position").count;
      const rgb=new THREE.Color(color), colors=new Float32Array(count*3);
      for(let n=0;n<count;n++)rgb.toArray(colors,n*3);
      g.setAttribute("color",new THREE.BufferAttribute(colors,3));
      return g;
    });
    const merged=mergeGeometries(parts)!;
    parts.forEach(p=>p.dispose());
    const mesh=new THREE.Mesh(merged,material);
    mesh.receiveShadow=true;
    mesh.userData.siteId=id;
    parent.add(mesh);meshes.push(mesh);
  };
  return {surface,meshes,dispose(){for(const m of meshes)m.geometry.dispose();material.dispose();}};
}

export const bud=(at:Triple,scale:Triple,color:number):Piece=>({geometry:new THREE.SphereGeometry(1,12,8),color,at,scale});
export const strand=(coords:Triple[],r:number,color:number):Piece=>({
  geometry:new THREE.TubeGeometry(new THREE.CatmullRomCurve3(coords.map(p=>new THREE.Vector3(...p))),Math.max(5,coords.length*3),r,5,false),color
});

export function silkHalf(sign:number,live:boolean,split:boolean):Piece[]{
  const profile=[[0,-1.52],[.20,-1.34],[.38,-1.10],[.46,-.77],[.43,-.48],[.31,-.25],[.13,-.09],[0,0]];
  const depth=live ? .85 : split ? .59 : .35;
  const phi=sign<0?Math.PI:0;
  const pieces:Piece[]=[{geometry:new THREE.LatheGeometry(profile.map(([r,y])=>new THREE.Vector2(r,y)),12,phi,Math.PI),scale:[1,1,depth],color:split?0xc19478:0xeed4ab}];
  if(live){
    for(const [radius,y] of [[.43,-.48],[.46,-.77],[.40,-1.06]]){
      const points:Triple[]=Array.from({length:11},(_,i)=>{
        const a=phi+Math.PI*i/10;
        return [Math.sin(a)*radius,y+.025*Math.cos(a*2),Math.cos(a)*radius*depth];
      });
      pieces.push(strand(points,.065,0xae713e));
      pieces.push(strand(points.map(([x,y,z])=>[x,y+.025,z]),.034,0xffdf89));
    }
  }
  return pieces;
}
function membrane(sign:number,lower:boolean):Piece{
  const curve=new THREE.Shape();
  curve.moveTo(.02,0);
  if(lower){
    curve.bezierCurveTo(.24,-.08,1.04,.18,1.49,.04);
    curve.bezierCurveTo(1.38,-.28,1.19,-.59,1.05,-.61);
    curve.quadraticCurveTo(.99,-.55,.92,-.69);
    curve.quadraticCurveTo(.77,-.65,.64,-.81);
    curve.bezierCurveTo(.4,-.70,.17,-.31,.02,0);
  }else{
    curve.bezierCurveTo(.46,.66,1.37,1.52,2.14,1.56);
    curve.bezierCurveTo(2.1,1.16,1.98,.86,1.88,.70);
    curve.quadraticCurveTo(1.76,.72,1.64,.45);
    curve.quadraticCurveTo(1.52,.52,1.42,.29);
    curve.bezierCurveTo(1.05,.23,.52,.13,.02,0);
  }
  const geometry=new THREE.ShapeGeometry(curve,9);
  const pos=geometry.getAttribute("position");
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i),y=pos.getY(i);
    pos.setXYZ(i,x*sign,y,.13*Math.sin(x*1.45)+(lower?-.06:0));
  }
  geometry.computeVertexNormals();
  return {geometry,color:lower?0x865662:0x64465d};
}
export function wingMembrane(sign:number):Piece[]{
  const p=(x:number,y:number,lift=.025):Triple=>[sign*x,y,.13*Math.sin(x*1.45)+lift];
  const out:Piece[]=[membrane(sign,false),membrane(sign,true)];
  for(const [x,y] of [[2.07,1.49],[1.86,.76],[1.60,.53],[1.38,.31],[1.04,-.55],[.65,-.73]]){
    out.push(strand([p(.03,0),p(x*.45,y*.53+.09),p(x,y)],.019,0xb89182));
  }
  for(const [r,c,d] of [[.31,0xd9a456,.038],[.225,0x372b3a,.058],[.12,0xffe2a2,.076]]){
    out.push(bud(p(1.31,.75,d),[r,r*.85,.035],c));
  }
  return out;
}
