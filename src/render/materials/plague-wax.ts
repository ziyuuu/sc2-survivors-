import type {UnitShader} from '../units/unit-pose-shader';

// One gravity-oriented relief field feeds the posed silhouette, lighting and shadow.
// Its lateral coordinates stay attached to the original skin as the queen walks.
const relief=`
 float waxLoad(vec3 p,float t){
  float seam=p.x*2.2+.75*p.z+.16*sin(4.8*p.z+2.1*p.y)+.085*sin(6.1*p.y+t);
  float other=p.z*2.3-.6*p.x+.13*sin(5.2*p.x+2.7*p.y-.5*cos(t));
  float fold=smoothstep(-.64,.89,cos(6.2831853*seam));
  float bead=smoothstep(-.84,.87,cos(p.y*9.1+2.*t+2.1*sin(3.*p.z)+.9*p.x));
  float rivulet=smoothstep(-.37,.95,cos(6.2831853*other));
  float wave=.5+.5*cos(7.8*p.y+t+3.2*p.x+.8*sin(5.*p.z));
  return max(fold*(.21+.79*bead),rivulet*(.14+.63*wave));
 }`;

export function compilePlagueWax(shader:UnitShader,height:number,depth=false){
 shader.uniforms.waxUnitHeight={value:Math.max(.01,height)};
 const varying='varying vec3 waxPoint;flat varying float waxPhase;uniform float waxUnitHeight;';
 shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\n'+varying+relief)
  .replace('#include <project_vertex>',`
   waxPhase=-1.;waxPoint=vec3(0.);
   float waxFinish=mod(max(0.,unitAimTier.w),16.);
   if(waxFinish>=12. && waxFinish<13.){
    waxPhase=fract(waxFinish)*6.2831853;
    vec3 rest=(unitAsset*unitBind*vec4(position,1.)).xyz/waxUnitHeight;
    waxPoint=vec3(rest.x,transformed.y/waxUnitHeight,rest.z);
    float wax=waxLoad(waxPoint,waxPhase);
    vec3 n=mat3(unitTransform)*normal;
    n*=inversesqrt(max(dot(n,n),.000001));
    float layer=smoothstep(.02,.22,waxPoint.y);
    transformed+=n*(.012+.057*wax)*waxUnitHeight*layer;
    transformed.y-=wax*wax*(.057*waxUnitHeight)*layer;
   }
   #include <project_vertex>`);
 if(depth)return;
 shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\n'+varying+relief)
  .replace('#include <lights_physical_fragment>',`
   float mantle=0.;
   if(waxPhase>=0.){
    mantle=waxLoad(waxPoint,waxPhase);
    float grain=dot(diffuseColor.rgb,vec3(.30,.55,.15));
    float wet=smoothstep(.10,.83,mantle);
    vec3 skin=diffuseColor.rgb*vec3(.64,.30,.75);
    vec3 oil=mix(vec3(.019,.004,.033),vec3(.110,.032,.145),sqrt(clamp(grain,0.,1.)));
    diffuseColor.rgb=mix(skin,oil+diffuseColor.rgb*.22,.22+.72*wet);
    roughnessFactor=mix(.53,.22,wet);
    // Perturb the source normal with the changing thickness of the film.
    vec3 dx=dFdx(-vViewPosition),dy=dFdy(-vViewPosition);
    vec3 tx=cross(dy,normal),ty=cross(normal,dx);
    float area=dot(dx,tx);
    float rise=.073*waxUnitHeight*mantle;
    if(abs(area)>.0000001)normal=normalize(abs(area)*normal-sign(area)*(dFdx(rise)*tx+dFdy(rise)*ty));
   }
   #include <lights_physical_fragment>`)
  .replace('#include <lights_fragment_end>',`#include <lights_fragment_end>
   if(waxPhase>=0.){
    vec3 refl=reflect(-normalize(vViewPosition),normal);
    float glint=pow(max(0.,dot(refl,normalize(vec3(-.46,.71,.75)))),11.);
    float edge=pow(1.-abs(dot(normal,normalize(vViewPosition))),2.);
    reflectedLight.indirectSpecular+=(.18+.82*mantle)*(vec3(.52,.30,.58)*glint+vec3(.16,.06,.20)*edge);
   }`);
}
