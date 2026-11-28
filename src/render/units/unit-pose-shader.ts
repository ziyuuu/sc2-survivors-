import type * as THREE from 'three';

export type UnitShader=Parameters<THREE.Material['onBeforeCompile']>[0];
export interface UnitPoseUniforms {simple?:boolean;wholeBodyBlend?:boolean;atlas:THREE.DataTexture;bind:THREE.Matrix4;asset:THREE.Matrix4;pivot:THREE.Vector3;accent:THREE.Vector2}
/** One original-pose program for colour, directional shadows and contact depth. */
export function compileUnitPose(shader:UnitShader,pose:UnitPoseUniforms){
 shader.uniforms.turretPivot={value:pose.pivot};shader.uniforms.unitBoneAtlas={value:pose.atlas};shader.uniforms.unitBind={value:pose.bind};shader.uniforms.unitAsset={value:pose.asset};shader.uniforms.unitAccentRange={value:pose.accent};
 // Negative blend weights are reserved for a whole-body clip transition on the colossus.
 const wholeBodyBlend=pose.wholeBodyBlend?`
   if(unitBlend.w < -0.001){
    mat4 outgoing=unitFrame(unitBlend.x);
    if(unitBlend.z>0.001)outgoing=outgoing*(1.0-unitBlend.z)+unitFrame(unitBlend.y)*unitBlend.z;
    a=a*(1.0+unitBlend.w)-outgoing*unitBlend.w;
   }`:'';
 shader.vertexShader=shader.vertexShader.replace('#include <common>',`#include <common>
  attribute vec4 unitAimTier; attribute vec2 unitTurret; uniform vec3 turretPivot;
  vec3 aimTurret(vec3 p){float s=unitAimTier.x,c=unitAimTier.y-4.0*floor((unitAimTier.y+2.0)/4.0);return vec3(p.x*c+p.z*s,p.y,p.z*c-p.x*s);}
  attribute vec4 unitPose; attribute vec4 unitBlend; attribute vec4 unitUpper; attribute vec4 skinIndex; attribute vec4 skinWeight;
  varying vec3 unitPaintRegion;varying vec3 unitSurfacePoint;varying float unitSteelWeight;
  uniform sampler2D unitBoneAtlas; uniform mat4 unitBind; uniform mat4 unitAsset;
  varying float unitHit; varying float specialTier; varying float localAccent; uniform vec2 unitAccentRange;
  mat4 unitBone(float bone,float frame){int x=int(bone)*4;int y=int(frame);return mat4(texelFetch(unitBoneAtlas,ivec2(x,y),0),texelFetch(unitBoneAtlas,ivec2(x+1,y),0),texelFetch(unitBoneAtlas,ivec2(x+2,y),0),texelFetch(unitBoneAtlas,ivec2(x+3,y),0));}
  mat4 unitFrame(float frame){mat4 a=unitBone(skinIndex.x,frame)*skinWeight.x;
   if(skinWeight.y>0.0)a+=unitBone(skinIndex.y,frame)*skinWeight.y;
   if(skinWeight.z>0.0)a+=unitBone(skinIndex.z,frame)*skinWeight.z;
   if(skinWeight.w>0.0)a+=unitBone(skinIndex.w,frame)*skinWeight.w;return a;}
  mat4 unitSkin(){mat4 a=unitFrame(unitPose.x);
   if(unitPose.z>0.001)a=a*(1.0-unitPose.z)+unitFrame(unitPose.y)*unitPose.z;
   ${wholeBodyBlend}
   if(unitBlend.w>0.001&&mod(unitUpper.x,2.)>0.001){mat4 b=unitFrame(unitBlend.x);if(unitBlend.z>0.001)b=b*(1.0-unitBlend.z)+unitFrame(unitBlend.y)*unitBlend.z;float w=unitBlend.w*mod(unitUpper.x,2.);a=a*(1.0-w)+b*w;}
   return unitAsset*a*unitBind;}`)
  .replace(/void main\(\)\s*\{/, 'void main() {\nmat4 unitTransform=unitSkin();')
  .replace('#include <beginnormal_vertex>','#include <beginnormal_vertex>\nobjectNormal=mat3(unitTransform)*objectNormal;objectNormal=mix(objectNormal,aimTurret(objectNormal),unitTurret.x);')
  .replace('#include <begin_vertex>','vec3 transformed=(unitTransform*vec4(position,1.0)).xyz; unitSurfacePoint=position;unitPaintRegion=unitUpper.yzw; unitSteelWeight=max(unitTurret.x,unitTurret.y); transformed=mix(transformed,aimTurret(transformed-turretPivot)+turretPivot,unitTurret.x); unitHit=unitPose.w; specialTier=unitAimTier.z; localAccent=smoothstep(unitAccentRange.x,unitAccentRange.y,position.y);');
 if(pose.simple)shader.vertexShader=shader.vertexShader.replace('attribute vec2 unitTurret;','const vec2 unitTurret=vec2(0.0);').replace('attribute vec4 unitBlend; attribute vec4 unitUpper;','const vec4 unitBlend=vec4(0.0); const vec4 unitUpper=vec4(0.0);');
}
