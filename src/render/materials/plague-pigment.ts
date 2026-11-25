// All three coats use the authored weapon's opacity, luminance and UVs. In a
// mixed loadout each material occupies a different part of the same texel field.
export const venomPigmentShader=`
vec3 venomPigment(vec3 source,vec2 uv,float mask,float phase){
 float light=max(source.r,max(source.g,source.b));
 float relief=clamp(sqrt(max(0.,light)),0.,1.);
 float acid=mod(mask,2.),resin=mod(floor(mask*.5),2.),blight=step(4.,mask);
 float ripple=.5+.5*sin(uv.x*10.+2.6*sin(uv.y*5.+phase)+phase);
 float thread=pow(.5+.5*cos(uv.y*17.+2.1*sin(uv.x*4.-phase)),3.);
 float oil=.5+.5*cos(6.*uv.x-8.*uv.y+1.8*sin(5.*uv.y+phase));
 vec3 etched=mix(vec3(.18,.39,.018),vec3(.79,.98,.15),ripple*relief);
 vec3 amber=mix(vec3(.43,.13,.019),vec3(1.,.64,.16),thread*(.55+.45*relief));
 vec3 violet=mix(vec3(.055,.013,.095),vec3(.64,.20,.91),smoothstep(.14,.89,oil));
 violet+=vec3(.15,.07,.16)*pow(oil,12.)*relief;
 vec3 color=acid>.5?etched:resin>.5?amber:violet;
 if(resin>.5&&acid>.5)color=mix(color,amber,smoothstep(.045,.28,thread));
 if(blight>.5&&mask>4.){
  // Keep the resin's raised threads exposed where the oil pools over the base coat.
  float pool=oil-.15*resin*thread;
  color=mix(color,violet,smoothstep(.59,.86,pool));
 }
 return light*color*1.21;
}`;
