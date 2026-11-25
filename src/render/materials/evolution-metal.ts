import {venomPigmentShader} from './plague-pigment';
import {Vector3,type Box3} from 'three';
import {SC2_UNITS} from '../../data/sc2-units';
import {reserveCap} from '../../simulation/combat/evolution-members';
import {growingLimb,recentFluid} from '../../simulation/combat/evolution-presentation';
import type {Entity} from '../../simulation/types';
import type {EvolutionState} from '../../simulation/combat/evolution-state';
import {rank} from '../../simulation/combat/evolution-state';
import type {UnitShader} from '../units/unit-pose-shader';

/** The army's pigment develops with permanent purchases. Individual bodies
 * then deepen with earned growth and inherited, normalized permanent attributes. */
export function evolutionPigment(s:EvolutionState|undefined){
 if(!s)return 0;
 let ranks=0;
 for(const tier of Object.values(s.ranks))ranks+=tier;
 if(!ranks)return 0;
 return 1-Math.exp(-(ranks+Math.min(2,Math.floor(s.orangeClock/120))*2)/11);
}

export function evolutionSkin(s:EvolutionState|undefined,u:Entity,army=evolutionPigment(s)){
 if(!s||!army||u.team!=='player'||u.race!=='zerg')return 0;
 const blood=rank(s,'P03');
 if(u.zergSix?.temp?.kind==='broodling'&&blood)return 11+Math.min(.98,army*.55+blood*.12);
 if(u.temporary||u.heroId&&u.heroId!==s.hero||!u.evolution&&!u.heroId)return 0;
 const b=u.evolution;
 const inherited=b?b.totals.attack/Math.max(1,b.native.attack)+b.totals.health/Math.max(1,b.native.health)+b.totals.armor/Math.max(5,b.native.armor+5):0;
 const trained=Math.min(1,((b?.growth??0)+(b?.repairGrowth??0))/60);
 const local=1-(1-trained)*Math.exp(-Math.max(0,inherited)*.55);
 const depth=Math.min(.98,.12+.86*(1-(1-army)*(1-local)));
 return (u.unitType==='brood_lord'&&blood?11:10)+depth;
}
// Bind-pose skin weights keep the original tips, mouth and plates attached through every clip.
export function evolutionPaintRegion(name:string):readonly [number,number,number]{
 const edge=/bonestock[lr]0[23]|forearm|slicer|claw|tusk|scythe|heat_(left|right)|hand(lft|rt)|talon/i.test(name);
 const mouth=/jaw|mandible|spikes?$|beak|gunbone|proboscis/i.test(name);
 const shell=/k?carap|karap|carapis|crest|plate|chest|back_scale|thorax/i.test(name);
 return [Number(edge),Number(mouth),Number(shell)];
}
export function evolutionOrganDye(s:EvolutionState|undefined,u:Entity){
 if(!s||u.team!=='player'||u.race!=='zerg'||u.temporary)return 0;
 if(u.heroId)return s.hero===u.heroId?64*(1+Number(s.orangeClock>=120)+Number(s.orangeClock>=240)):0;
 if(!u.evolution)return 0;
 const melee=(SC2_UNITS[u.unitType]?.attackRange??u.attackRange)<2.5;
 const blade=melee?Math.max(rank(s,'W01'),u.unitType==='ultralisk'?rank(s,'P01'):0):0;
 const tooth=melee?rank(s,'W05'):0;
 const mouth=melee?0:Math.max(rank(s,'W03'),rank(s,'W06'),rank(s,'G03'));
 const body=u.evolution;
 const shell=Math.max(rank(s,'W07'),rank(s,'G04'),rank(s,'G07'),rank(s,'N03'),rank(s,'N04'),
  u.unitType==='aberration'?rank(s,'P05'):0,body.repairGrowth?1:0);
 return blade+4*tooth+16*mouth+64*shell;
}
/** Encode blood volume and organ activity for this individual only. A single
 * existing instance component carries the paint without consuming another WebGL attribute. */
export function evolutionVessels(s:EvolutionState|undefined,u:Entity,time:number){
 if(!s||u.team!=='player'||u.race!=='zerg'||u.heroId||u.temporary||!u.evolution)return 0;
 const b=u.evolution,cap=reserveCap(s,u);
 const membrane=(u.unitType==='mutalisk'&&rank(s,'P02'))||(u.unitType==='brood_lord'&&rank(s,'P03'));
 const mouth=u.attackRange>=2.5&&(rank(s,'W06')||rank(s,'G03'));
 const metabolic=rank(s,'W08')&&u.hp>=u.maxHp*.8||rank(s,'G08')&&b.focused>=1;
 const flow=recentFluid(u);
 const recovering=Boolean(u.flying&&rank(s,'W04')&&time-(flow?.recover??-Infinity)<.85);
 const etched=Boolean(membrane||mouth||metabolic||recovering||b.blade||b.repairGrowth||rank(s,'N01'));
 if(!cap&&!etched)return 0;
 const age=time-(flow?.absorb??-Infinity);
 const draw=cap?1+Math.round(Math.min(1,b.reserve/cap)*30):0;
 const pulse=age>=0&&age<.45?1-age/.45:0;
 const wet=cap&&time-(flow?.fill??-Infinity)<.55;
 const wave=pulse||((wet||metabolic||recovering)?(.5+.5*Math.sin(time*7+u.id))*(recovering?.62:.4):0);
 return draw+(etched?32:0)+64*Math.round(wave*7);
}

// The low bits carry wet blood and charged weapons; the remaining bits are
// a root-to-tip regrowth distance. All values are exactly representable by float.
export function evolutionWound(s:EvolutionState|undefined,u:Entity,time:number){
 if(!s||u.hp<=0||u.team!=='player'||u.race!=='zerg'||u.temporary||(u.heroId?u.heroId!==s.hero:!u.evolution))return 0;
 const b=u.evolutionInjury,age=time-(b?.hitAt??time);
 const pigment=rank(s,'N01')*.055+Math.min(.22,(u.evolution?.repairGrowth??0)*.012)+Math.min(.17,(s.meatLevels.attack+s.meatLevels.health+s.meatLevels.armor)*.01);
 const wet=Math.round(15*Math.min(1,pigment+(b&&age>=0?Math.max(0,b.stain-Math.max(0,age-2)*.035):0)));
 const charge=u.evolution?.blade?16:0;
 const progress=b?.sever?growingLimb(time-b.sever.at):1;
 const cut=progress<1?1+Math.round(80*progress):0;
 return wet||charge||cut?2+wet+charge+32*cut:0;
}

/** Directional plate reflections on the posed Hydra surface. Its diffuse texture
 * supplies the plate/gristle mask and its normal map breaks up the reflection. */
export function compileEvolutionMetal(shader:UnitShader,box:Box3){
 const size=box.getSize(new Vector3());
 shader.uniforms.evoMin={value:box.min};
 shader.uniforms.evoInv={value:new Vector3(1/Math.max(.0001,size.x),1/Math.max(.0001,size.y),1/Math.max(.0001,size.z))};
 shader.vertexShader=shader.vertexShader.replace('#include <project_vertex>',`#include <project_vertex>
  float dye=floor((unitAimTier.y+2.)/4.);
  evoDye=vec4(mod(dye,4.),mod(floor(dye/4.),4.),mod(floor(dye/16.),4.),mod(floor(dye/64.),4.))/3.;
  evoFilm=vec2(floor(dye/256.),floor(unitUpper.x*.5)/255.);
  evoParts=unitUpper.yzw;
  evoWound=unitAimTier.x;
  float packedFinish=unitAimTier.w;
  float blood=packedFinish<-.5?max(0.,-packedFinish-1.):floor(packedFinish/16.);
  evolutionFinish=packedFinish<-.5?-1.:mod(packedFinish,16.);
  evoVessel=vec3(mod(blood,32.),mod(floor(blood/32.),2.),floor(blood/64.)/7.);
  evoRest=clamp((position-evoMin)*evoInv,0.,1.);`);
 const vary='varying vec2 evoFilm;flat varying float evoWound;flat varying vec4 evoDye;varying vec3 evoParts;flat varying float evolutionFinish;flat varying vec3 evoVessel;varying vec3 evoRest;';
 shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\n'+vary+'uniform vec3 evoMin;uniform vec3 evoInv;');
 shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\n'+vary+venomPigmentShader);
 shader.fragmentShader=shader.fragmentShader.replace('#include <lights_physical_fragment>',`

  float shellPlate=0.;
  if(evolutionFinish>=10.0 && evolutionFinish<12.0){
   float depth=fract(evolutionFinish);
   bool brood=evolutionFinish>=11.0;
   vec3 source=diffuseColor.rgb;
   float luma=dot(source,vec3(.30,.57,.13));
   float grain=sqrt(clamp(luma,0.,1.));
   float ridges=smoothstep(.12,.72,grain);
   // Evolve the light and shadow pigments separately to retain authored plates and folds.

   if(brood){
    // Keep the authored marbling, bright bone, dark wing tips and segmentation.
    // Dye the membranes through the diffuse texture instead of replacing its values.
    bool mother=evoVessel.y>.5;
    float wing=abs(evoRest.x*2.-1.);
    float bone=smoothstep(.16,.44,luma);
    float tissue=(1.-.80*bone)*(1.-smoothstep(.72,1.,wing)*.55);
    vec3 wine=vec3(1.40,.50,.66);
    vec3 crimson=mother?vec3(2.40,.43,.58):vec3(3.30,.32,.47);
    vec3 stained=source*mix(wine,crimson,tissue);
    float inner=(1.-smoothstep(.24,.84,wing))*smoothstep(.09,.43,evoRest.y);
    stained+=vec3(.25,.006,.024)*(mother?.70:1.12)*grain*(.3+.7*inner)*tissue;
    diffuseColor.rgb=mix(source,stained,mother?.79:.95);
    roughnessFactor=max(roughnessFactor,mix(.48,.64,bone));
    totalEmissiveRadiance=min(totalEmissiveRadiance*vec3(.22,.045,.045),vec3(.060,.014,.018));
   }else{
    vec3 pigment=mix(vec3(1.50,.75,.80),vec3(1.18,.36,1.42),depth);
    float coverage=mix(.40,.93,depth)*(1.-.42*smoothstep(.23,.67,luma));
    diffuseColor.rgb=mix(source,source*pigment,coverage);
    diffuseColor.rgb+=vec3(.042,.004,.052)*depth*grain*(1.-ridges*.6);
    roughnessFactor=mix(roughnessFactor,.46,.40+.42*ridges);
   }
  }
  if(evolutionFinish<-.5){
   float grain=dot(diffuseColor.rgb,vec3(.2126,.7152,.0722));
   shellPlate=mix(.48,1.,smoothstep(.018,.25,grain));
   diffuseColor.rgb=mix(vec3(.028,.035,.045),vec3(.33,.43,.51),sqrt(clamp(grain,0.,1.)));
   roughnessFactor=mix(.40,.22,shellPlate);
   metalnessFactor=.86*shellPlate;
  }
  if(evoVessel.x+evoVessel.y>0.){
   // Pigment follows the original animated skin. Paired vessels branch outward from
   // the dorsal folds; the quieter detail in between still comes from the original albedo.
   float side=abs(evoRest.x*2.-1.), along=evoRest.y, high=evoRest.z;
   float course=.23+.11*sin(4.6*along+high*2.)+.04*sin(10.*along);
   float stem=abs(side-course);
   float trunk=1.-smoothstep(.012,.071,stem);
   float branch=abs(fract(along*5.+side*1.8+.23*sin(side*5.+high*3.))-.5);
   float twigs=(1.-smoothstep(.026,.095,branch))*smoothstep(course-.02,course+.10,side)*(1.-smoothstep(.61,.98,side));
   float mask=max(trunk,twigs*.72)*smoothstep(.05,.22,along)*(1.-smoothstep(.79,.98,along));
   float fill=clamp((evoVessel.x-1.)/30.,0.,1.);
   float front=evoVessel.x>.5?1.-smoothstep(fill-.08,fill+.10,along):0.;
   float pigment=max(front,evoVessel.y*.36);
   vec3 ink=mix(vec3(.16,.012,.038),vec3(.64,.039,.102),pigment);
   ink=mix(ink,vec3(.90,.17,.22),evoVessel.z*.57);
   float coverage=mask*(.24+.61*pigment+.10*evoVessel.z);
   diffuseColor.rgb=mix(diffuseColor.rgb,ink*(.57+.48*high),coverage);
   roughnessFactor=mix(roughnessFactor,.32,coverage);
  }
  // Stain the authored albedo, leaving pores, normal detail and dark edges intact.
  float blade=evoParts.x*evoDye.x, tooth=max(evoParts.x,evoParts.y)*evoDye.y;
  float mouth=evoParts.y*evoDye.z, shell=evoParts.z*evoDye.w;
  if(blade+tooth+mouth+shell>0.){
   diffuseColor.rgb*=mix(vec3(1.),vec3(1.55,1.24,.91),blade);
   diffuseColor.rgb*=mix(vec3(1.),vec3(1.44,.69,.50),tooth);
   diffuseColor.rgb*=mix(vec3(1.),vec3(.83,1.34,.85),mouth);
   diffuseColor.rgb*=mix(vec3(1.),vec3(.72,.82,1.04),shell);
   roughnessFactor=mix(roughnessFactor,max(.38,roughnessFactor*.8),max(blade,shell));
  }
  if(evoWound>=2. || evoWound< -1.5){
   float packedBlood=evoWound<0.?12.:mod(evoWound-2.,32.);
   float wet=mod(packedBlood,16.)/15.;
   float charge=step(16.,packedBlood)*max(evoParts.x,evoParts.y);
   float grain=dot(diffuseColor.rgb,vec3(.27,.54,.19));
   float recess=1.-smoothstep(.05,.46,grain);
   float folds=.52+.48*sin(evoRest.y*9.+evoRest.z*5.+evoRest.x*3.);
   float coverage=clamp(wet*(.20+.62*recess)*(.46+.54*folds)+charge*.72,0.,.86);
   if(evolutionFinish<-.5)coverage*=.32+.36*recess;
   diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.94,.20,.24)+vec3(.046,.002,.006)*sqrt(max(0.,grain)),coverage);
   roughnessFactor=mix(roughnessFactor,.23,coverage*.85);
  }
  if(evoFilm.x>.5&&evoFilm.y>.01){
   float style=floor((evoFilm.x-1.)/8.);
   float amount=(1.+mod(evoFilm.x-1.,8.))/8.;
   float w=smoothstep(.18,.92,evoFilm.y)*amount;
   vec3 ink=style<.5?vec3(.46,.068,.083):style<1.5?vec3(.32,.038,.063):style<2.5?vec3(.27,.40,.115):vec3(.70,.28,.056);
   float grain=sqrt(clamp(dot(diffuseColor.rgb,vec3(.25,.60,.15)),0.,1.));
   if(style>=3.)ink=venomPigment(vec3(.85),evoRest.xy,style-2.,evoRest.z*2.);
   diffuseColor.rgb=mix(diffuseColor.rgb,ink*(.28+1.28*grain)+diffuseColor.rgb*.34,w*.76);
   roughnessFactor=mix(roughnessFactor,.19,w*.85);
  }
  #include <lights_physical_fragment>`);
 shader.fragmentShader=shader.fragmentShader.replace('#include <lights_fragment_end>',`#include <lights_fragment_end>
  if(evolutionFinish<-.5){
   vec3 reflected=inverseTransformDirection(reflect(-normalize(vViewPosition),normal),viewMatrix);
   float sky=smoothstep(-.18,.45,reflected.y);
   float strip=pow(max(0.,dot(reflected,normalize(vec3(-.55,.68,.45)))),10.);
   float horizon=exp(-8.*abs(reflected.y-.08));
   float fresnel=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),3.);
   vec3 env=mix(vec3(.014,.022,.030),vec3(.19,.31,.41),sky)
      +strip*vec3(1.6,1.73,1.82)+horizon*vec3(.42,.47,.46);
   reflectedLight.indirectSpecular+=env*shellPlate*(.64+.36*fresnel);
  }`);
}
