import type {UnitShader} from './unit-pose-shader';
import type {Box3} from 'three';
/** Rest-space facet seams stay attached to the original animated Dark Templar bones.
 * The marker occupies the existing instance colour slot only on actual quantum members. */
export function compileQuantumSkin(s:UnitShader,box:Box3,depth=false){
 const f=(n:number)=>n.toFixed(6),extent=[box.max.x-box.min.x,box.max.y-box.min.y,box.max.z-box.min.z].map(n=>f(Math.max(.01,n)));
 const attr=s.vertexShader.includes('attribute vec4 unitApparition;')?'':'attribute vec4 unitApparition;';
 s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\n'+attr+' varying vec4 qLayer; varying vec3 qRest;')
 .replace('#include <project_vertex>',`qLayer=unitApparition;qRest=(position-vec3(${f(box.min.x)},${f(box.min.y)},${f(box.min.z)}))/vec3(${extent.join(',')});if(qLayer.x>8.){float slice=floor(qRest.y*4.+qRest.x*.75);float side=sin(slice*47.3+qLayer.x);transformed.x+=(qLayer.z*.08+.31*(1.-qLayer.y))*side;transformed.y+=(1.-qLayer.y)*.52*abs(side);}
#include <project_vertex>`);
 s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nvarying vec4 qLayer;varying vec3 qRest;')
 .replace('#include <alphatest_fragment>',`#include <alphatest_fragment>
 float qEdge=0.;float qTone=0.;
 if(qLayer.x>8.){vec3 cell=qRest*vec3(2.5,3.6,2.2);cell.x+=cell.y*.30;cell.y+=cell.z*.33;cell+=vec3(.23,.14,.33);
 vec3 seed=floor(cell);float h=fract(sin(dot(seed,vec3(12.7,67.1,31.9)))*4375.85);
 vec3 local=fract(cell);vec3 seam=min(local,1.-local);
 vec3 slope=fwidth(cell);float e=slope.x<slope.y&&slope.x<slope.z?min(seam.y,seam.z):slope.y<slope.z?min(seam.x,seam.z):min(seam.x,seam.y);if(e<.034||qRest.y*.72+h*.27>qLayer.y+.02)discard;
 qEdge=(1.-smoothstep(.033,.077,e))*smoothstep(.07,.29,h);qTone=h;
 }`);
 if(!depth)s.fragmentShader=s.fragmentShader.replace('#include <opaque_fragment>',`if(qLayer.x>8.){vec3 facetNormal=normalize(cross(dFdx(vViewPosition),dFdy(vViewPosition)));float rim=pow(1.-abs(dot(facetNormal,normalize(vViewPosition))),3.5);
 outgoingLight=mix(vec3(.009,.028,.088),vec3(.041,.125,.236),.68*qRest.y+.22*qTone)+vec3(.07,.57,.95)*(qEdge*(.36+.12*sin(qLayer.x*3.+qTone*16.))+rim*.11)+vec3(.12,.33,.45)*unitHit;}
#include <opaque_fragment>`);
}
