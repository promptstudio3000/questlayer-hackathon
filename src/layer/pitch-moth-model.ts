import * as THREE from "three";

import {bud,silkHalf,strand,wingMembrane,type Surface} from "./pitch-moth-surface";

type Box = [number, number, number, number, number, number, number, number?];
type Batch = (group:THREE.Object3D,id:string,boxes:Box[])=>THREE.InstancedMesh;
type State = {awake?:boolean;complete?:boolean;phase?:string;intent?:string};
const bark=0x52383d, amber=0xffc05a, silk=0xe5c79d, soot=0x392d41, ochre=0xa86b4d;
function joint(parent:THREE.Object3D,x:number,y:number,z:number){
  const group=new THREE.Group();
  parent.add(group);
  group.position.set(x,y,z);
  return group;
}
export function pitchMothModel(root:THREE.Group,id:string,batch:Batch,surface:Surface){
  if(id!=="fud-moth"){
    const live=id==="fud-pod-north", split=id==="fud-pod-west";
    const fork=split ? -.13 : live ? .08 : .18;
    surface(root,id,[
      strand([[-1.46,.04,-.62],[-1.16,.55,-.47],[-1.31,1.15,-.62],[-1.22,1.84,-.57],[-1.0,2.43,-.48],[-.42,2.82,-.45],[.10,2.83,-.5],[.44,2.68,-.52]],.12,bark),
      strand([[-1.29,.24,-.54],[-1.39,1.16,-.63],[-1.27,1.78,-.47],[-1.04,2.40,-.43],[-.53,2.74,-.39]],.065,ochre),
      strand([[-1.23,1.72,-.58],[-1.55,2.18,-.48],[-1.65,2.59+fork,-.36],[-1.51,2.86+fork,-.27]],.065,bark),
      strand([[-.68,2.65,-.45],[-.63,2.94,-.58],[-.30,3.12+fork,-.60]],.048,bark),
      strand([[.12,2.82,-.5],[.13,2.62,-.51],[.12,2.26,-.5]],.028,silk),
      strand([[-1.38,.07,-.62],[-.91,.20,-.47],[-.39,.15,-.32],[.08,.23,-.4],[.49,.14,-.24]],.10,bark),
      strand([[-1.38,.09,-.63],[-1.4,.15,-.92],[-1.1,.11,-1.33],[-1.17,.03,-1.65]],.10,bark),
      bud([.06,.24,-.4],[.17,.14,.17],amber),
      bud([-1.52,2.80+fork,-.27],[.12,.16,.09],0x789372),
      bud([-.29,3.09+fork,-.6],[.14,.09,.095],0x789372),
    ]);
    const shell=joint(root,.12,2.26,-.5);
    const halves=[-1,1].map(sign=>{
      const side=joint(shell,0,0,0);
      surface(side,id,silkHalf(sign,live,split));
      return side;
    });
    return (s:State|undefined,t:number)=>{
      halves.forEach((half,i)=>{
        const sign=i===0?-1:1;
        half.rotation.z=sign * (live ? (s?.awake ? .45 : 0) : split ? .44 : .06);
      });
      shell.rotation.z=live&&!s?.awake?Math.sin(t*2.1)*.06:split ? .16 : .97;
      if(!live&&!split)shell.scale.set(1,.77,.46);
    };
  }
  batch(root,id,[[0,.2,-1.2,1.8,.42,.95,bark],[-.7,.42,-1.2,.42,.6,.55,bark,-.36],[.64,.4,-1.2,.37,.58,.45,bark,.42]]);
  surface(root,id,[
    strand([[-.81,.52,-1.18],[-.46,.47,-1],[.02,.48,-.93],[.49,.52,-1.04],[.75,.59,-1.20]],.032,silk),
    strand([[-.6,.53,-1.3],[-.22,.44,-1.19],[.16,.46,-1.1],[.52,.52,-1.04]],.024,silk),
    bud([-.71,.57,-1.15],[.15,.1,.11],amber),bud([.40,.51,-.91],[.10,.06,.08],amber),
  ]);
  // Short remnants of silk radiate towards all three branches. Distance and
  // colouring are comparable so the trails never give away the occupied one.
  surface(root,id,[[-10,-4],[1,-10],[10,-2]].flatMap(([dx,dz])=>[
    strand([[dx*.10,.36,dz*.10-1],[dx*.22+.21,.07,dz*.22-.71],[dx*.36,.09,dz*.36-.5]],.031,silk),
    strand([[dx*.58,.09,dz*.58-.56],[dx*.69-.13,.07,dz*.69-.65],[dx*.79,.17,dz*.79-.54]],.026,silk),
  ]));
  const body=joint(root,0,1.58,-1.2);
  body.visible=false;
  body.rotation.y=.48;
  surface(body,id,[
    bud([0,-.37,-.06],[.27,.62,.30],soot),bud([0,.10,0],[.42,.49,.39],ochre),
    bud([0,.46,.15],[.35,.33,.33],silk),
    ...[-1,1].flatMap(sign=>[
      bud([sign*.265,.51,.35],[.19,.18,.15],0x422638),
      bud([sign*.308,.55,.46],[.114,.12,.074],amber),
      bud([sign*.315,.55,.526],[.029,.097,.026],soot),
      strand([[sign*.26,-.05,.12],[sign*.51,-.25,.29],[sign*.58,-.36,.48]],.042,ochre),
    ]),
  ]);
  const wings=[-1,1].map(sign=>{
    const wing=joint(body,sign*.24,.18,0);
    surface(wing,id,wingMembrane(sign));
    return wing;
  });
  const feelers=[-1,1].map(sign=>{
    const tip=joint(body,sign*.18,.66,.12);
    surface(tip,id,[
      strand([[0,0,0],[sign*.12,.31,.04],[sign*.36,.55,.11],[sign*.49,.58,.18],[sign*.53,.46,.20]],.038,soot),
      ...[1,2,3].map(i=>strand([[sign*(.12+.06*i),.29+.065*i,.07],[sign*(.24+.09*i),.28+.08*i,.14]],.022,amber)),
    ]);
    return tip;
  });
  const flowers=joint(root,0,.53,-1.05);
  batch(flowers,id,[-1,0,1].flatMap((x):Box[]=>[[x*.55,.12,0,.08,.3,.08,0x5b9765],[x*.55-.12,.30,0,.22,.14,.19,0xf6b6bb,.36],[x*.55+.12,.30,0,.22,.14,.19,0xf6b6bb,-.36],[x*.55,.33,.09,.13,.13,.15,amber]]));
  return (s:State|undefined,t:number)=>{
    body.visible=!!s?.awake;
    flowers.visible=!!s?.complete;
    const resting=!s?.awake||s.complete;
    const intent=s?.phase==="active"?s.intent:"";
    body.position.y=resting?1.03:1.72+Math.sin(t*3)*.12;
    body.rotation.x=intent==="charge" ? .55 : intent==="lunge" ? -.26 : 0;
    wings.forEach((wing,i)=>{
      const sign=i===0?-1:1;
      wing.rotation.y=sign*(resting?1.23:intent==="charge"?1.09:intent==="sweep" ? .08 : .42+Math.sin(t*5)*.22);
      wing.rotation.z=sign*(resting?-.58:intent==="sweep" ? .24 : 0);
    });
    feelers[1].rotation.x=intent==="lunge"?1.2:0;
  };
}
