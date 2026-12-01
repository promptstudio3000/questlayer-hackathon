import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

type Section = { pieces: THREE.BufferGeometry[]; siteId: string | null };
const ink = 0x533e49, gold = 0xe7af65;

export function makeStreetCraft() {
  const sections = new Map<string, Section>();
  const meshes: THREE.Mesh[] = [];
  const material = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  function writer(x: number, y: number, z: number, turn: number, siteId: string | null) {
    const key = [Math.floor(x / 24), Math.floor(z / 24), siteId].join(',');
    const section = sections.get(key) ?? {pieces: [], siteId};
    sections.set(key, section);
    const transform = new THREE.Matrix4().makeRotationY(-turn * Math.PI / 2).setPosition(x,y,z);
    return (shape: THREE.BufferGeometry, tint: number) => {
      const g = shape.index ? shape.toNonIndexed() : shape;
      if (g !== shape) shape.dispose();
      g.deleteAttribute('uv');
      g.applyMatrix4(transform);
      const c = new THREE.Color(tint), colors = [];
      for (let i = 0; i < g.attributes.position.count; i++) colors.push(c.r,c.g,c.b);
      g.setAttribute('color', new THREE.Float32BufferAttribute(colors,3));
      section.pieces.push(g);
    };
  }
  function cloth(x:number,y:number,z:number,turn:number,tint:number,cream:number,owner:string|null) {
    const add = writer(x,y,z,turn,owner);
    function surface(u:number,v:number) {
      const span = Math.sin(Math.PI*u), depth = Math.sin(Math.PI*v);
      return [-3.04+6.08*u,3.58-.46*v-.22*span-.19*depth+.05*Math.cos(16*Math.PI*u)*depth,-1.63+3.40*v];
    }
    function hem(u:number,t:number) {
      const p = surface(u,1), scallop = Math.abs(Math.sin(8*Math.PI*u));
      return [p[0],p[1]-t*(.18+.25*scallop),p[2]+.10*t];
    }
    function patch(fn:(u:number,v:number)=>number[],lo:number,hi:number,bottom:number,top:number,rows:number,col:number) {
      const verts:number[]=[];
      for(let i=0;i<4;i++)for(let j=0;j<rows;j++){
        const a=lo+(hi-lo)*i/4,b=lo+(hi-lo)*(i+1)/4,c=bottom+(top-bottom)*j/rows,d=bottom+(top-bottom)*(j+1)/rows;
        verts.push(...fn(a,c),...fn(a,d),...fn(b,c),...fn(b,c),...fn(a,d),...fn(b,d));
      }
      const g=new THREE.BufferGeometry().setAttribute('position',new THREE.Float32BufferAttribute(verts,3));
      g.computeVertexNormals();add(g,col);
    }
    for(let stripe=0;stripe<8;stripe++) {
      const a=stripe/8,b=(stripe+1)/8,col=stripe%2?cream:tint;
      patch(surface,a,b,0,1,5,col);
      patch(hem,a,b,0,.82,1,col);
      patch(hem,a,b,.82,1,1,gold);
    }
  }
  function tree(x:number,y:number,z:number,size:number) {
    const turn=Math.abs(Math.floor(x+z))%4,add=writer(x,y,z,turn,null);
    const V=(a:number,b:number,c:number)=>new THREE.Vector3(a*size,b*size,c*size);
    function limb(a:THREE.Vector3,b:THREE.Vector3,r:number,rr:number,col:number) {
      const heading=b.clone().sub(a),mid=a.clone().lerp(b,.5);
      const g=new THREE.CylinderGeometry(rr*size,r*size,heading.length(),7);
      g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),heading.normalize()));
      add(g.translate(mid.x,mid.y,mid.z),col);
    }
    limb(V(0,0,0),V(-.10,2.35,.10),.53,.34,0x674e47);
    limb(V(-.10,2.32,.10),V(.60,4,.1),.34,.16,0x84604d);
    limb(V(-.08,1.64,.02),V(-1.22,3.26,.54),.27,.13,0x785849);
    limb(V(0,2.39,0),V(.12,3.54,-1.16),.22,.11,ink);
    function crown(cx:number,cy:number,cz:number,w:number,h:number,d:number,col:number,angle:number) {
      const g=new THREE.IcosahedronGeometry(1,1),p=g.attributes.position;
      for(let i=0;i<p.count;i++) {
        const a=p.getX(i),b=p.getY(i),c=p.getZ(i);
        const scale=1+.105*Math.sin(3*a+5*b-4*c+angle);
        p.setXYZ(i,a*scale,b*scale,c*scale);
      }
      g.computeVertexNormals();g.rotateY(angle).scale(w*size,h*size,d*size).translate(cx*size,cy*size,cz*size);add(g,col);
    }
    crown(-.9,3.60,.4,1.49,1.04,1.36,0x577f65,1.1);
    crown(.14,3.85,-.68,1.57,1.10,1.45,0x588673,.8);
    crown(.78,4.32,.34,1.61,1.22,1.39,0x7b9e73,.25);
    crown(-.32,4.66,.18,1.31,1.10,1.18,0x96b37c,2);
    // Pale five-petal street flowers grow in separate pockets at the trunk.
    for(let i=0;i<6;i++){
      const a=i*2.39,dx=Math.cos(a)*(.44+.14*(i%3)),dz=Math.sin(a)*(.44+.14*(i%3)),h=.23+.08*(i%3);
      limb(V(dx,0,dz),V(dx+.05,h,dz),.025,.018,0x63765c);
      const bloom=new THREE.Shape();
      for(let petal=0;petal<10;petal++){
        const angle=petal*Math.PI/5+a,radius=(petal%2?.043:.105)*size;
        const xx=radius*Math.cos(angle),yy=radius*Math.sin(angle);
        if(petal===0)bloom.moveTo(xx,yy);else bloom.lineTo(xx,yy);
      }
      bloom.closePath();
      const flower=new THREE.ShapeGeometry(bloom).rotateX(-Math.PI/2+.32).translate((dx+.05)*size,h*size,dz*size);
      add(flower,i%3===0?0xffe0a0:0xe9a8b7);
    }
  }
  function mount(scene:THREE.Scene) {
    for(const {pieces,siteId} of sections.values()){
      const geometry=mergeGeometries(pieces)!;
      for(const g of pieces)g.dispose();
      geometry.computeBoundingSphere();
      const mesh=new THREE.Mesh(geometry,material);
      mesh.name=siteId?'Scalloped market canvas':'Citaadel street trees';
      mesh.userData.siteId=siteId;mesh.castShadow=true;mesh.receiveShadow=true;scene.add(mesh);meshes.push(mesh);
    }
    sections.clear();
  }
  function dispose(){for(const m of meshes){m.removeFromParent();m.geometry.dispose()}material.dispose()}
  return {cloth,tree,mount,meshes,dispose};
}
