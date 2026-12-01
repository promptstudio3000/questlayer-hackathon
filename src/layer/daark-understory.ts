import * as THREE from "three";
import { TreeFacets, treeRandom } from "./daark-tree-geometry";

// The borders frame the approach. The spaces between husks and the cut through
// to the old chime instruments stay clear, even with the camera at ghost height.
const beds = [
  [-82,-1876,3],[-90,-1884,3],[-81,-1892,4],[-96,-1901,4],[-85,-1906,3],
  [-103,-1908,4],[-86,-1916,4],[-88,-1925,3],[-86,-1936,4],[-98,-1943,3],
  [-109,-1947,3],[-120,-1944,4],[-122,-1922,3],[-118,-1913,4],[-126,-1915,3],
  [-140,-1923,4],[-153,-1929,4],[-164,-1933,4],[-149,-1965,4],[-132,-1967,4],
] as const;
const trunk = [0x594558,0x695163,0x805f72];
const cap = [0x80567e,0xd59ac6,0x9a639b,0x9e7eb0,0xcab0cf];
const frond = [0x294c53,0x39635e,0x568176,0x77a39a];

export function createDaarkUnderstory(scene:THREE.Scene, ground:(x:number,z:number)=>number){
  const canopy=new TreeFacets(), random=treeRandom(172746);
  const positions:number[]=[],colors:number[]=[];
  const color=new THREE.Color();
  function triangle(a:number[],b:number[],c:number[],tint:number){
    positions.push(...a,...b,...c);color.setHex(tint);
    for(let i=0;i<3;i++)colors.push(color.r,color.g,color.b);
  }
  for(const [bx,bz,r] of beds){
    for(let plant=0;plant<11;plant++){
      const a=random()*Math.PI*2, radius=Math.sqrt(random())*r;
      const x=bx+Math.cos(a)*radius,z=bz+Math.sin(a)*radius,y=ground(x,z)-.025;
      if(plant<3){
        const h=.31+random()*.67, width=.25+random()*.38, lean=(random()-.5)*.26;
        canopy.wood([[x,y,z,.10],[x+lean,y+h*.58,z,.075],[x+lean*.67,y+h,z,.09]],plant+81,trunk,6);
        canopy.crown(x+lean*.67,y+h,z,width,width*.68,width*.86,Math.round(random()*10000),cap);
        continue;
      }
      for(let i=0;i<7;i++){
        const angle=a+i*.90+random()*.30,dx=Math.cos(angle),dz=Math.sin(angle);
        const length=.30+random()*.66, w=length*(.065+random()*.055);
        const tip=[x+dx*length,y+length*.48,z+dz*length];
        const base=[x,y,z],cx=x+dx*length*.56,cz=z+dz*length*.56;
        const rib=[cx,y+length*.71,cz],left=[cx-dz*w,y+length*.59,cz+dx*w],right=[cx+dz*w,y+length*.59,cz-dx*w];
        triangle(base,left,rib,frond[0]);triangle(base,rib,right,frond[1]);
        triangle(left,tip,rib,frond[2]);triangle(rib,tip,right,frond[3]);
      }
    }
  }
  const leaves=new THREE.BufferGeometry();
  leaves.setAttribute("position",new THREE.Float32BufferAttribute(positions,3));
  leaves.setAttribute("color",new THREE.Float32BufferAttribute(colors,3));
  leaves.computeVertexNormals();
  const material=new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide});
  const group=new THREE.Group(),fungi=canopy.geometry();
  group.add(new THREE.Mesh(fungi,material),new THREE.Mesh(leaves,material));group.visible=false;
  group.name="Fern banks and lanterncaps";scene.add(group);
  return {update(x:number,z:number){group.visible=Math.abs(z+1925)<156 && Math.abs(x+121)<154;},
    dispose(){scene.remove(group);fungi.dispose();leaves.dispose();material.dispose();}};
}
