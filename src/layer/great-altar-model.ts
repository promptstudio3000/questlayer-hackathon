import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { altarCentre, altarDesk, altarGate, courtGate } from "../../server/layer/great-altar.mjs";
import { officialModel } from "./official-models";

// The real tower and its silhouette occupy the same point in world space.
export function createGreatAltar(scene: THREE.Scene) {
  const baseY = 15;
  const court = new THREE.Group(), hall = new THREE.Group(), stonework = new THREE.Group();
  hall.name = "Great Altar • central sanctuary";
  hall.position.set(altarCentre.x,baseY,altarCentre.z);
  court.position.set(courtGate.x-4.5,baseY,courtGate.z-2.5);
  hall.add(stonework);
  scene.add(hall,court);
  const material=(color:number,metalness=.14,roughness=.55) =>
    new THREE.MeshStandardMaterial({color,metalness,roughness});
  const marble=material(0xefdcc7,.06), basalt=material(0x494059), gilt=material(0xedba67,.38,.32);
  const verdigris=material(0x549b96), enamel=material(0x594677), inlay=material(0xb27b77);
  const glow=new THREE.MeshStandardMaterial({color:0xd4fff2,emissive:0x74e8c9,emissiveIntensity:.5,roughness:.25});
  const goldLight=new THREE.MeshBasicMaterial({color:0xffdf92});
  const materials:THREE.Material[]=[marble,basalt,gilt,verdigris,enamel,inlay,glow,goldLight];
  const pools=new Map<THREE.Group,Map<THREE.Material,THREE.BufferGeometry[]>>();
  const solids:{x:number;z:number;r:number;top:number}[]=[];
  const meshList: THREE.Mesh[]=[];
  const ids=new Map<THREE.Group,string>([[court,courtGate.id],[stonework,altarDesk.id]]);
  const deposit=(group:THREE.Group,mat:THREE.Material,geom:THREE.BufferGeometry,x:number,y:number,z:number,ry=0,rx=0,rz=0)=>{
    const matrix=new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx,ry,rz,"YXZ")).setPosition(x,y,z);
    const flat=geom.index?geom.toNonIndexed():geom;
    if(flat!==geom)geom.dispose();
    flat.applyMatrix4(matrix);
    let bins=pools.get(group);
    if(!bins){bins=new Map();pools.set(group,bins);}
    const bucket=bins.get(mat)??[];bucket.push(flat);bins.set(mat,bucket);
  };
  const drum=(group:THREE.Group,mat:THREE.Material,top:number,bottom:number,height:number,x:number,y:number,z:number,sides=64)=>
    deposit(group,mat,new THREE.CylinderGeometry(top,bottom,height,sides),x,y,z);
  const tube=(group:THREE.Group,mat:THREE.Material,points:THREE.Vector3[],width:number,steps=24)=>
    deposit(group,mat,new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points),steps,width,8,false),0,0,0);
  const band=(group:THREE.Group,mat:THREE.Material,r:number,h:number,y:number,thick:number)=>{
    const inner=r-thick;
    const shape=new THREE.Shape();shape.absarc(0,0,r,0,Math.PI*2,false);
    const hole=new THREE.Path();hole.absarc(0,0,inner,0,Math.PI*2,true);shape.holes.push(hole);
    deposit(group,mat,new THREE.ExtrudeGeometry(shape,{depth:h,bevelEnabled:false,curveSegments:40}),0,y,0,0,-Math.PI/2);
  };
  const V=(x:number,y:number,z:number)=>new THREE.Vector3(x,y,z);
  const polar=(a:number,r:number,y:number)=>V(Math.sin(a)*r,y,Math.cos(a)*r);
  // A stepped plinth, shallow inscriptions and radiating coloured stone; the ambulatory stays flush.
  drum(stonework,basalt,18.8,19.3,.68,0,.34,0);
  drum(stonework,marble,17.9,18.7,.80,0,1.08,0);
  drum(stonework,gilt,17.75,18.15,.27,0,1.57,0);
  drum(stonework,basalt,16.3,17.65,1.16,0,2.28,0);
  band(stonework,gilt,23.1,.033,.031,.18);band(stonework,inlay,24,.033,.031,.34);
  band(stonework,gilt,36.1,.035,.035,.13);
  for(let i=0;i<32;i++){
    const a=i*Math.PI/16,p=polar(a,24.6,.058);
    deposit(stonework,i%4?basalt:gilt,new THREE.BoxGeometry(i%4?.09:.27,.05,i%4?.57:1.54),p.x,p.y,p.z,a);
  }
  solids.push({x:altarCentre.x,z:altarCentre.z,r:19.2,top:91});
  // Four flying ribs frame the historic sculpt rather than substituting a second tower.
  for(let i=0;i<4;i++){
    const a=Math.PI/4+i*Math.PI/2;
    const spine=[polar(a,16,2),polar(a,18.2,9),polar(a,16.3,20),polar(a,10.3,30),polar(a,7.5,45)];
    tube(stonework,verdigris,spine,1.04,30);
    tube(stonework,gilt,spine.map(v=>V(v.x*1.038,v.y+.1,v.z*1.038)),.23,30);
    const p=polar(a,16,3); drum(stonework,marble,1.85,2.2,2.4,p.x,p.y,p.z,16);
  }
  // Open colonnade bays flank the two walking axes. Fine gold edges follow the vault curves.
  for(let i=0;i<8;i++){
    const a=(i+.5)*Math.PI/4, p=polar(a,33,0);
    const sx=Math.cos(a), sz=-Math.sin(a);
    for(const shift of [-3,3]){
      const x=p.x+sx*shift,z=p.z+sz*shift;
      drum(stonework,basalt,1.22,1.48,.64,x,.32,z,16);
      drum(stonework,marble,.55,.92,7.6,x,4.44,z,16);
      drum(stonework,gilt,.94,.65,.45,x,8.35,z,16);
      solids.push({x:x+altarCentre.x,z:z+altarCentre.z,r:.94,top:8.6});
    }
    const curve=[];
    for(let j=0;j<=12;j++){
      const u=Math.PI*j/12;curve.push(V(p.x+sx*3*Math.cos(u),8.5+2.55*Math.sin(u),p.z+sz*3*Math.cos(u)));
    }
    tube(stonework,marble,curve,.5);tube(stonework,gilt,curve.map(v=>V(v.x,v.y+.37,v.z)),.13);
  }
  // Eight sunken mirror courts and sheltering trees break up the city grid.
  // The compass axes remain open all the way from each gate to the colonnade.
  const roseLeaf=material(0x9c74b3,.04), jadeLeaf=material(0x579483,.05);
  const bough=material(0x705567),mirror=material(0x3f959a,.34,.23);
  materials.push(roseLeaf,jadeLeaf,bough,mirror);
  for(let i=0;i<8;i++){
    const a=(i+.5)*Math.PI/4, p=polar(a,46.5,0);
    const pool=new THREE.Group();pool.position.copy(p);pool.rotation.y=a;hall.add(pool);ids.set(pool,altarDesk.id);
    const dish=new THREE.CylinderGeometry(1,1.04,.52,48);
    deposit(pool,marble,dish.scale(6.3,1,3.25),0,.25,0);
    const basin=new THREE.CylinderGeometry(1,1,.07,48);
    deposit(pool,mirror,basin.scale(5.95,1,2.88),0,.53,0);
    for(const side of [-1,1]){
      const x=side*4.55;
      drum(pool,basalt,.58,.76,.34,x,.68,0,16);
      drum(pool,gilt,.15,.27,1.45,x,1.55,0,12);
      deposit(pool,goldLight,new THREE.OctahedronGeometry(.39),x,2.46,0);
    }
    const tree=polar(a,55+i%2*2,0);
    const trunk=[V(tree.x,0,tree.z),V(tree.x+.6,4,tree.z-.4),V(tree.x,8,tree.z)];
    tube(stonework,bough,trunk,.70,12);
    solids.push({x:altarCentre.x+tree.x,z:altarCentre.z+tree.z,r:.68,top:8});
    for(let j=0;j<5;j++){
      const phi=j*2.4+a,rad=j===0?0:3.1,x=tree.x+Math.cos(phi)*rad,z=tree.z+Math.sin(phi)*rad,y=10.2-j*.63;
      tube(stonework,bough,[trunk[1],V((tree.x+x)/2,y-3,(tree.z+z)/2),V(x,y,z)],.28,10);
      const canopy=new THREE.IcosahedronGeometry(1,1).scale(3.25,2.05,2.95);
      deposit(stonework,i%3===0?roseLeaf:jadeLeaf,canopy,x,y,z,phi);
    }
  }
  // South gate and corresponding small portal in Lantern Court.
  const outerGate=new THREE.Group();outerGate.position.z=altarGate.z-altarCentre.z-2.6;hall.add(outerGate);ids.set(outerGate,altarGate.id);
  const arrivals=officialModel(outerGate,"great-portal",13.2);
  for(const [group,span,high] of [[outerGate,5.7,12.9],[court,4.7,10.6]] as const){
    for(const side of [-1,1]){
      const dots=[V(side*span,.12,0),V(side*(span+.45),high*.47,0),V(side*(span-.82),high*.78,0),V(side*.40,high+.22,0)];
      tube(group,gilt,dots,.14);
      drum(group,marble,.7,1.05,.53,side*span,.27,0,16);
      drum(group,verdigris,.54,.64,1.14,side*span,1.1,0,12);
    }
  }
  for(const side of [-1,1])solids.push({x:altarGate.x+side*5.1,z:altarGate.z-2.6,r:1.05,top:11.6});
  const desk=new THREE.Group();desk.position.set(0,0,altarDesk.z-altarCentre.z-1.7);hall.add(desk);ids.set(desk,altarDesk.id);
  drum(desk,basalt,1.44,1.80,.36,0,.18,0,32);drum(desk,marble,.67,1.12,1,0,.85,0,32);
  drum(desk,gilt,1.49,.97,.32,0,1.49,0,48);drum(desk,enamel,1.34,1.44,.17,0,1.73,0,48);
  solids.push({x:altarDesk.x-.5,z:altarDesk.z-1.7,r:1.46,top:1.83});
  // Each face of the enamel stele bears the same unmistakable crescent.
  const crescent=new THREE.Shape();crescent.moveTo(.64,.88);
  crescent.bezierCurveTo(-1.45,1.23,-1.54,-1.25,.64,-.86);
  crescent.bezierCurveTo(-.28,-.44,-.33,.45,.64,.88);
  deposit(desk,gilt,new THREE.ExtrudeGeometry(crescent,{depth:.13,bevelEnabled:true,bevelThickness:.035,bevelSize:.045,bevelSegments:2,curveSegments:20}),0,3.24,-.28);
  drum(desk,verdigris,.12,.20,.89,-.16,2.13,-.23,12);
  const tower=officialModel(hall,"golden-altar",86,{floor:2.9,onReady:object=>{
    object.traverse(child=>{
      if(!(child instanceof THREE.Mesh))return;
      child.castShadow=true;child.receiveShadow=true;child.userData.siteId=altarDesk.id;
      const base=child.material as THREE.MeshStandardMaterial;
      if(!base.isMeshStandardMaterial)return;
      const finish=base.clone();
      if(base.name.startsWith("z_gold")) {
        finish.color.setHex(base.name==="z_gold_frame"?0xf5ca7d:0xe6b45f);
        finish.metalness=.22;finish.roughness=.34;
      }
      if(base.name==="i_10")finish.color.setHex(0xac4f90);
      finish.emissive.copy(finish.color).multiplyScalar(.20);materials.push(finish);child.material=finish;
      // Preserve the haze of the scene along the 700-block sightline from Lantern Court.
      finish.onBeforeCompile=shader=>{
        shader.fragmentShader=shader.fragmentShader.replace("#include <fog_fragment>",
          "#ifdef USE_FOG\n float altarHaze = smoothstep(130., 1150., vFogDepth); gl_FragColor.rgb=mix(gl_FragColor.rgb,fogColor,altarHaze);\n#endif");
      };
      meshList.push(child);
    });
  }});
  // The relit lamp has a visible heart, slender coronas and matching aisle lights.
  const lantern=new THREE.Group();
  lantern.add(new THREE.Mesh(new THREE.OctahedronGeometry(2.35,1),goldLight));
  for(const tilt of [-.73,.73]){
    const corona=new THREE.Mesh(new THREE.TorusGeometry(3.55,.17,8,64),glow);
    corona.rotation.set(.2,tilt,tilt);lantern.add(corona);
  }
  lantern.position.set(0,93.2,0);hall.add(lantern);lantern.visible=false;
  const cup=new THREE.Mesh(new THREE.SphereGeometry(.46,16,12),glow);cup.position.set(0,2.28,.52);desk.add(cup);cup.visible=false;
  const rings=new THREE.Group();rings.position.y=85;hall.add(rings);ids.set(rings,altarDesk.id);
  for(const [r,angle] of [[5.3,.28],[4.8,1.15]])deposit(rings,gilt,new THREE.TorusGeometry(r,.105,8,80),0,0,0,.48,angle);
  // Combine the architecture by finish so ornament does not cost one draw per detail.
  for(const [group,bins] of pools)for(const [mat,parts] of bins){
    const geometry=mergeGeometries(parts)!;parts.forEach(g=>g.dispose());
    const mesh=new THREE.Mesh(geometry,mat);mesh.castShadow=true;mesh.receiveShadow=true;mesh.userData.siteId=ids.get(group);group.add(mesh);meshList.push(mesh);
  }
  function update(player:THREE.Vector3,t:number,reduced:boolean) {
    const distance=Math.hypot(player.x-altarCentre.x, player.z-altarCentre.z);
    hall.visible=distance<1050;stonework.visible=outerGate.visible=desk.visible=distance<410;
    court.visible=Math.hypot(player.x-court.position.x,player.z-court.position.z)<200;
    rings.rotation.y=reduced?0:t*.055;
  }
  const lit=(on:boolean)=>{lantern.visible=cup.visible=on;};
  return {meshes:meshList,update,lit,
    collides(x:number,y:number,z:number,r:number,h:number){
      if(Math.abs(x-altarCentre.x)>60 || Math.abs(z-altarCentre.z)>60 || y+h<=baseY)return false;
      return solids.some(s=> y<baseY+s.top && (x-s.x)**2+(z-s.z)**2<(s.r+r)**2);
    },
    dispose(){tower.dispose();arrivals.dispose();court.removeFromParent();hall.removeFromParent();
      for(const group of [court, hall])group.traverse(child=>{if(child instanceof THREE.Mesh)child.geometry.dispose();});
      materials.forEach(m=>m.dispose());}
  };
}
