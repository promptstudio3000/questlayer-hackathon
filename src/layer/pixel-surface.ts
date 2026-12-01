// World-aligned pixel texels continue across chunk boundaries and instanced models.
import type * as THREE from 'three';
export function pixelSurface(mat:THREE.MeshLambertMaterial,terrain=false){
 mat.onBeforeCompile=shader=>{
  shader.vertexShader='varying vec3 vTownPoint;\nvarying vec3 vTownNormal;\n'+shader.vertexShader;
  shader.vertexShader=shader.vertexShader.replace('#include <project_vertex>',`
    vec4 townPoint = vec4(transformed,1.);
    #ifdef USE_INSTANCING
      townPoint=instanceMatrix*townPoint;
    #endif
    vTownPoint=(modelMatrix*townPoint).xyz;
    vTownNormal=normal;
    #include <project_vertex>`);
  shader.fragmentShader='varying vec3 vTownPoint;\nvarying vec3 vTownNormal;\nfloat townNoise(vec2 p){vec3 p3=fract(vec3(p.xyx)*.1031);p3+=dot(p3,p3.yzx+33.33);return fract((p3.x+p3.y)*p3.z);}\n'+shader.fragmentShader;
  shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`
    #include <color_fragment>
    vec3 N=abs(vTownNormal);
    vec2 face=N.y>.5?vTownPoint.xz:N.x>.5?vTownPoint.zy:vTownPoint.xy;
    vec2 tile=floor(face*7.99+.02);float fine=townNoise(tile);float coarse=townNoise(floor(face*2.));
    ${terrain?`
      vec3 ink=diffuseColor.rgb;
      bool turf=ink.g>ink.r*1.15&&ink.g>ink.b*1.05;
      bool paving=ink.r>ink.g&&ink.b>ink.g&&N.y>.5;
      diffuseColor.rgb=pow(ink,vec3(1.82));
      if(paving){vec2 stoneUV=face*vec2(.91,1.65);stoneUV.x+=mod(floor(stoneUV.y),2.)*.5;
        vec2 joint=fract(stoneUV);float seam=min(min(joint.x,1.-joint.x),min(joint.y,1.-joint.y));
        diffuseColor.rgb*=mix(.70,1.,smoothstep(.01,.06,seam))*(.87+.19*townNoise(floor(stoneUV)));}
      if(turf&&fine>.82)diffuseColor.rgb*=vec3(.80,.94,.71);
    `:''}
    diffuseColor.rgb*=.90+.13*fine+.10*coarse;
  `);
 };
 mat.customProgramCacheKey=()=>terrain?'realm-terrain-1':'realm-blocks-1';
}
