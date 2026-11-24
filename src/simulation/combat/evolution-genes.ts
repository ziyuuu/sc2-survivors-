/** Endpoints are absolute attribute points. Intervals freeze the original
 * amount, so a later promotion cannot enlarge an earlier transfer. */
export type GeneAttribute='attack'|'health'|'armor'|'haste'|'move'|'regen'|'heal'|'range';
export type GeneTotals=Record<GeneAttribute,number>;
export interface Band {end:number;coverage:number;amplified:number}
export type GeneProfile=Record<string,Band[]>;
export const emptyTotals=():GeneTotals=>({attack:0,health:0,armor:0,haste:0,move:0,regen:0,heal:0,range:0});
export function deposit(p:GeneProfile,origin:string,a:GeneAttribute,points:number){
 if(points>0)p[origin+'/'+a]=[{end:points,coverage:1,amplified:1}];
}
export function mergeGenes(target:GeneProfile,source:GeneProfile,factor:number,amplifier=1,bonus?:{attribute:GeneAttribute;factor:number}){
 const delta=emptyTotals();
 for(const [key,incoming] of Object.entries(source)){
  const attr=key.slice(key.lastIndexOf('/')+1) as GeneAttribute,scale=factor+(attr===bonus?.attribute?bonus.factor:0);
  const old=target[key]??[],merged:Band[]=[];
  let previous=0,i=0,j=0;
  while(i<old.length||j<incoming.length){
   const a=old[i],b=incoming[j],end=Math.min(a?.end??Infinity,b?.end??Infinity);
   const coverage=Math.max(a?.coverage??0,(b?.coverage??0)*scale);
   const amplified=Math.max(a?.amplified??0,scale*Math.max(b?.amplified??0,(b?.coverage??0)*amplifier));
   delta[attr]+=(end-previous)*(amplified-(a?.amplified??0));
   const last=merged.at(-1);
   if(last&&last.coverage===coverage&&last.amplified===amplified)last.end=end;
   else merged.push({end,coverage,amplified});
   previous=end;if(a?.end===end)i++;if(b?.end===end)j++;
  }
  if(scale>0)target[key]=merged;
 }
 return delta;
}
export function geneTotals(p:GeneProfile){
 const out=emptyTotals();
 for(const [key,bands] of Object.entries(p)){
  const attr=key.slice(key.lastIndexOf('/')+1) as GeneAttribute;
  let prev=0;for(const b of bands){out[attr]+=(b.end-prev)*b.amplified;prev=b.end;}
 }
 return out;
}
export function validateGenes(p:GeneProfile){
 if(!p||typeof p!=='object'||Array.isArray(p))throw Error('基因来源表无效');
 for(const [key,bands] of Object.entries(p)){
  if(!Object.hasOwn(emptyTotals(),key.slice(key.lastIndexOf('/')+1))||!Array.isArray(bands)||!bands.length)throw Error('基因属性无效');
  let end=0;for(const band of bands){
   if(!band||!Number.isFinite(band.end)||band.end<=end||!Number.isFinite(band.coverage)||band.coverage<0||!Number.isFinite(band.amplified)||band.amplified<band.coverage)throw Error('基因覆盖区间无效');
   end=band.end;
  }
 }
}

/** Keep the amount newly exposed in this transaction on the same origin intervals. */
export function incrementProfile(after:GeneProfile,before:GeneProfile):GeneProfile{
 const result:GeneProfile={};
 for(const [key,newBands] of Object.entries(after)){
  const oldBands=before[key]??[],bands:Band[]=[];let i=0,j=0;
  while(i<newBands.length){const n=newBands[i],o=oldBands[j],end=Math.min(n.end,o?.end??Infinity);
   const amplified=Math.max(0,n.amplified-(o?.amplified??0)),coverage=Math.min(amplified,Math.max(0,n.coverage-(o?.coverage??0)));
   bands.push({end,coverage,amplified});if(n.end===end)i++;if(o?.end===end)j++;
  }
  if(bands.some(b=>b.amplified>0))result[key]=bands;
 }
 return result;
}

/** A consumable body's birth points are never published before consumption.
 * Give each such receipt a disjoint interval. Consecutive equal coverage
 * coalesces exactly; a late recruit can only receive its suffix. */
export function sealBirth(profile:GeneProfile,origin:string,stream:string,issued:Record<string,number>){
 for(const key of Object.keys(profile)){
  if(!key.startsWith(origin+'/'))continue;const bands=profile[key],attr=key.slice(origin.length),name='retired:'+stream+attr,start=issued[name]??0;
  if(bands.length!==1||bands[0].coverage!==1||bands[0].amplified!==1)continue;
  const end=start+bands[0].end;issued[name]=end;delete profile[key];
  const next:GeneProfile={[name]:[...(start?[{end:start,coverage:0,amplified:0}]:[]),{end,coverage:1,amplified:1}]};mergeGenes(profile,next,1);
 }
}

export interface CatchBand extends Band {start:number;held:number;boost:number}
export type CatchPlan=Record<string,CatchBand[]>;
/** Interpolate each fixed deficit on its own activity clock. A changed template only
 * restarts the newly exposed intervals; progress on unrelated origins continues. */
export function chaseTemplate(current:GeneProfile,template:GeneProfile,plan:CatchPlan,scale:number,seconds:number,now:number,elapsed:number){
 const addition:GeneProfile={};
 for(const [key,goal] of Object.entries(template)){
  const old=current[key]??[],prior=plan[key]??[],fresh:CatchBand[]=[],out:Band[]=[];
  let i=0,j=0,k=0,left=0;
  while(i<goal.length){
   const t=goal[i],h=old[j],p=prior[k],end=Math.min(t.end,h?.end??Infinity,p?.end??Infinity);
   const coverage=t.coverage*scale,amplified=t.amplified*scale;
   const same=p&&Math.abs(p.coverage-coverage)<1e-10&&Math.abs(p.amplified-amplified)<1e-10;
   const start=same?p.start:now-elapsed,held=same?p.held:h?.coverage??0,boost=same?p.boost:h?.amplified??0,fraction=Math.min(1,Math.max(0,(now-start)/seconds));
   const a=Math.max(h?.coverage??0,held+Math.max(0,coverage-held)*fraction),b=Math.max(h?.amplified??0,boost+Math.max(0,amplified-boost)*fraction);
   const last=fresh.at(-1);if(last&&last.start===start&&last.held===held&&last.boost===boost&&last.coverage===coverage&&last.amplified===amplified)last.end=end;
   else fresh.push({end,start,held,boost,coverage,amplified});
   const prev=out.at(-1);if(prev&&prev.coverage===a&&prev.amplified===b)prev.end=end;else out.push({end,coverage:a,amplified:b});
   left=end;if(t.end===left)i++;if(h?.end===left)j++;if(p?.end===left)k++;
  }
  plan[key]=fresh;addition[key]=out;
 }
 return addition;
}
