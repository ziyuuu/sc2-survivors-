import assert from 'node:assert/strict';
import {HYDRALISK_MELEE} from '../../src/data/sc2-units';
import {plagueWeapon, venomProfiles} from '../../src/data/zerg-plague';
import {unitData, selectWeapon, expeditionWeaponBonuses} from '../../src/simulation/combat/expedition-combat';
import {power} from '../../src/simulation/combat/plague-ledger';
import {tickPlagueOrange} from '../../src/simulation/combat/plague-orange';
import {param as plagueParam, rank as plagueRank} from '../../src/simulation/combat/plague-state';
import {amp, friends, roster, strength, trueMember} from '../../src/simulation/combat/unity-roster';
import {unityRank, unityValue} from '../../src/simulation/combat/unity-state';
import {swarmFormal} from '../../src/simulation/combat/zerg-swarm-state';
import type {Entity} from '../../src/simulation/types';
import type {World} from '../../src/simulation/world';
import {prepare, seeds} from './nine-encounter-setup.mts';
import {encounterWaves} from './nine-encounter-combat.mts';

// Baseline rules at main 4ddbd6e6. Only these four cards differ in this comparison.
const original = {
 delay:[.5,.35,.25], fast:[4.4,6,7.8], heavy:[6,8.2,10.6], scythe:[3.2,4.4,5.8], acid:[4.9,6.6,8.8],
 squad:[90,135,180], army:[4.3,5.8,7.5],
};
const baseline = {'zerg-plague':[15971,1321,1387],'protoss-unity':[17506,2171,1168]};
type Branch = keyof typeof baseline;
type Version = 0 | 1;
type Pair = [number,number];
type Dose = {period:number; chance:number; duration:number; source:number; nativeHit:number; wait:Pair; tick:Pair};
type Sample = {direct:Pair; marks:Dose[]; attackingHz:number};
const versions = [0,1] as const;
const ordinaryArmor = (damage:number,armor:number) => Math.max(.5,damage-armor);

function unityFactors(w:World,u:Entity):Pair {
 if (!trueMember(w,u)) return [1,1];
 const others=friends(w,u).length, persons=roster(w).members.length;
 const squad=others/(others+4)*amp(w)/100, army=persons/100;
 const current=strength(w,u);
 const oldSquad=original.squad[unityRank(w,'W02')-1]??0, oldArmy=original.army[unityRank(w,'W03')-1]??0;
 return [current*(1+squad*oldSquad)/(1+squad*unityValue(w,'W02','limitPct'))
  *(1+army*oldArmy)/(1+army*unityValue(w,'W03','perBodyPct')),current];
}

function sample(w:World,t:Entity,contacts:number):Sample {
 const direct:Pair=[0,0], marks:Dose[]=[];
 let attackingHz=0;
 for (const u of w.allies()) {
  if (u.heldBy || u.hp<=0) continue;
  selectWeapon(w,u,t);
  const data=unitData(u), n=data.attacks;
  if (!n || !u.weaponDamage || !w.targetAllowed(u,t)) continue;
  const bonus=expeditionWeaponBonuses(w,u).bonuses.filter(b=>t.attributes.includes(b.attribute)).reduce((s,b)=>s+b.amount,0);
  const raw=u.weaponDamage+bonus, period=u.attackPeriod;
  const mult:Pair=w.expedition.unity?unityFactors(w,u):[1,1];
  const area=1+(contacts-1)*(data.splash.at(-1)?.fraction??0);
  for (const v of versions) direct[v]+=ordinaryArmor(raw*mult[v],t.armor)*n*area/period;
  const state=w.expedition.plague;
  if (!state || !swarmFormal(w,u)) continue;
  attackingHz+=1/period;
  const close=u.unitType==='hydralisk' && w.edgeDistance(u,t)<=HYDRALISK_MELEE.range;
  const {melee,venom}=plagueWeapon(u.unitType,u.activeWeapon,close);
  if (!melee && !venom) continue;
  const id=melee?'W02':'W05', level=plagueRank(state,id);
  if (!level) continue;
  const val=(key:string)=>plagueParam(state,id,key);
  const duration=melee?val(melee+'Duration'):venomProfiles[venom!].W05[1];
  const source=power(w,u,n), scale=source*(melee?1:4/duration);
  const old=original[melee??'acid'][level-1], next=val(melee?melee+'TickA':'tickA');
  marks.push({period,chance:val('chance'),duration,source,nativeHit:ordinaryArmor(raw,t.armor)*n,
   wait:[original.delay[level-1],val('firstTickS')],tick:[ordinaryArmor(old*scale,t.armor),ordinaryArmor(next*scale,t.armor)]});
 }
 return {direct,marks,attackingHz};
}

// Probability that a periodically firing member has applied its own mark by this time,
// allowing a uniform initial weapon phase and independent per-round application rolls.
function applied(mark:Dose,time:number) {
 const rounds=Math.max(0,time)/mark.period, complete=Math.floor(rounds);
 return 1-(1-mark.chance)**complete*(1-(rounds-complete)*mark.chance);
}

function bossRate(w:World,t:Entity,s:Sample,v:Version,life:number) {
 const state=w.expedition.plague!, cd=(id:'P01'|'G03')=>plagueParam(state,id,'targetCd');
 let natural=0, blackCount=0, blackExtra=0, reserve=0;
 for (const mark of s.marks) {
  let ticks=0;
  for (let k=0;k<mark.duration;k++) ticks+=applied(mark,life-mark.wait[v]-k);
  natural+=ticks*mark.tick[v];
  const cap=Math.min(t.maxHp*plagueParam(state,'P01','targetMaxHp'),mark.source*plagueParam(state,'P01','bossCapA'));
  const extra=ordinaryArmor(cap,t.armor)-mark.tick[v];
  if (extra>0) {blackCount+=ticks;blackExtra+=ticks*extra;}
  // The burst can release one balance. Credit only ticks beyond those already counted above.
  reserve=Math.max(reserve,applied(mark,life/2)*(mark.duration-ticks)*mark.tick[v]);
 }
 const blackHz=blackCount*plagueParam(state,'P01','chance')/life;
 const burstHz=s.attackingHz*plagueParam(state,'G03','chance');
 return s.direct[v]+natural/life+(blackCount?blackExtra/blackCount*blackHz/(1+cd('P01')*blackHz):0)
  +reserve*burstHz/(1+cd('G03')*burstHz);
}

function single(w:World,t:Entity,s:Sample,base:number,share:number) {
 if (w.expedition.unity) return base/(1-share+share*s.direct[0]/s.direct[1]);
 const life=t.maxHp/base, fixed=life*(1-share), budget=(life-fixed)*bossRate(w,t,s,0,life);
 // A stronger squad kills the boss sooner, so it cannot also collect the old boss's late ticks.
 let lo=fixed, hi=life;
 assert(bossRate(w,t,s,1,hi)*(hi-fixed)>=budget,'plague estimate expects a buff');
 for (let i=0;i<30;i++) {
  const mid=(lo+hi)/2;
  if (bossRate(w,t,s,1,mid)*(mid-fixed)<budget) lo=mid; else hi=mid;
 }
 return t.maxHp/hi;
}

// For a short-lived infected target, cap both the first natural tick and the competing
// G03 burst at remaining health. The arrival model prices only the first such payment.
function shortPoison(w:World,t:Entity,s:Sample,field:'ground'|'air',waveCount:number,base:number):Pair {
 const state=w.expedition.plague!, result:Pair=[0,0];
 const life=field==='ground'?-.5/Math.log(7/177):2*t.maxHp/base;
 const trigger=s.attackingHz/waveCount*plagueParam(state,'G03','chance');
 const burstShare=Math.min(1,life*trigger/(1+trigger*plagueParam(state,'G03','targetCd')));
 for (const m of s.marks) {
  const hp=Math.max(0,t.maxHp-m.nativeHit);
  for (const v of versions) {
   const survive=Math.exp(-m.wait[v]/life);
   const paid=survive*Math.min(hp,m.tick[v])+(1-survive)*burstShare*Math.min(hp,m.tick[v]*m.duration);
   result[v]+=m.chance/m.period*paid;
  }
 }
 return result;
}

function packRatio(w:World,field:'ground'|'air',base:number) {
 const waves=encounterWaves(w,field), types=[...waves.values()].flat();
 const totals:Pair=[0,0];
 let pool=0;
 for (const type of new Set(types)) {
  const t=w.addUnit(type,'zerg',0,14), count=types.filter(k=>k===type).length;
  const s=sample(w,t,field==='ground'?3:2), hp=t.maxHp+(t.maxShield??0);
  const rates=w.expedition.plague?shortPoison(w,t,s,field,types.length/waves.size,base):s.direct;
  for (const v of versions) totals[v]+=rates[v]*count*hp;
  pool+=count*hp;
 }
 assert(totals[0]>0 && pool>0);
 const ratio=totals[1]/totals[0];
 if (!w.expedition.plague) return ratio;
 // Four earlier telemetry fixtures used the same waves. Their combined paid poison
 // was 377 on ground and 18,704 in air, including naturally settled and detonated marks.
 assert.equal(types.length*4,field==='ground'?632:176,'wave composition no longer matches the telemetry');
 const paid=field==='ground'?377:18704;
 const fraction=paid/(4*pool);
 assert(fraction>0 && fraction<=1);
 return 1+fraction*(ratio-1);
}

export function sustainDps() {
 const output={} as Record<Branch,number[][]>;
 for (const branch of ['zerg-plague','protoss-unity'] as const) {
  const base=baseline[branch], rows:number[][][]=[];
  for (const seed of seeds) {
   const {w}=prepare({branch,seed,difficulty:'normal',points:12,kit:true,alt:false});
   if (w.expedition.plague) tickPlagueOrange(w);
   for (const u of w.allies()) w.refreshStats(u);
   const boss=w.spawnSpecial('ultralisk','boss',{x:0,z:10},{stage:18,progress:1,density:1});
   assert(boss);
   const panel=sample(w,boss,1);
   const row=[[.65,.80,.95].map(f=>single(w,boss,panel,base[0],f))];
   for (const [index,field] of (['ground','air'] as const).entries()) {
    const old=base[index+1], r=packRatio(w,field,old);
    row.push([.35,.60,.80].map(f=>old/(1-f+f/r)));
   }
   assert.equal(w.tick,0);
   rows.push(row);
  }
  output[branch]=rows[0].map((field,i)=>field.map((_,j)=>{
   const sorted=rows.map(r=>r[i][j]).sort((a,b)=>a-b), mid=sorted.length>>1, step=i?10:100;
   return step*Math.round((sorted[mid]+sorted[(sorted.length-1)>>1])/(2*step));
  }));
 }
 return output;
}
