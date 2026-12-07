import {updateExpeditionProduction} from '../../src/simulation/expedition-production';
import {FAMILIES_BY_RACE} from '../../src/data/races';
import {EVOLUTION_BY_ID,type EvolutionId,type EvoShort} from '../../src/data/zerg-evolution';
import {SC2_UNITS,type UnitType,type CombatUnitType} from '../../src/data/sc2-units';
import {campaignTerrain,chooseCampaignMap} from '../../src/data/campaign-map';
import {evoBody,evolutionState} from '../../src/simulation/combat/evolution-state';
import {updateTemplate,inheritEvolution} from '../../src/simulation/combat/evolution-members';
import {applyEvolution,donorChoices,needsDonor,selectEvolutionDonor} from '../../src/simulation/progression/evolution-acquisition';
import {deployExpeditionHero} from '../../src/simulation/combat/expedition-heroes';
import {World} from '../../src/simulation/world';
import type {ShowcaseOption} from './options';

const leads:Partial<Record<EvoShort,UnitType>>={W01:'zergling',W02:'roach',W05:'ultralisk',W07:'roach',G04:'roach',G05:'roach',G07:'roach',B04:'ultralisk',B07:'roach',P01:'ultralisk',P02:'mutalisk',P03:'brood_lord',P05:'aberration',P06:'lurker',N02:'zergling',N06:'zergling'};
const support:Partial<Record<EvoShort,EvoShort[]>>={G06:['G02'],G09:['W04'],B01:['G01'],B05:['W04'],B09:['W04'],N01:['B02'],N02:['G02'],N03:['W01','W03','W06','B04','G03','B05'],N05:['G02'],N07:['W04'],N08:['G01'],N09:['W04','B05']};
// Training uses the campaign battlefield without its intermission deadline.
class EvolutionTrialWorld extends World {
 override get duration(){return Infinity;}
 override updateProduction(dt:number){updateExpeditionProduction(this,dt,true);}
}
export function evolutionScenario(option:ShowcaseOption){
 const c=EVOLUTION_BY_ID[option.id],k=c.short,seed=231123,fast=option.cargo!=='clock';
 const w=new EvolutionTrialWorld({race:'zerg',seed,waves:false,sandbox:true,terrain:campaignTerrain(chooseCampaignMap(seed)),obstacles:[]});
 if(!w.start())throw Error('战场无法启动');
 w.entities.clear();w.expedition.zerglingPairs=[];w.expedition.ledger=[];w.pods=[];w.missions.enabled=w.encounters.enabled=false;
 w.anchor={x:0,z:0,facing:0};w.trail=[{x:0,z:0}];
 const s=w.expedition.evolution=evolutionState(),family=option.cargo==='stack'?'ultralisk':leads[k]??'hydralisk';
 const nodeTrial=k.startsWith('N')||c.purchase==='orange';
 const injuryTrial=nodeTrial&&(option.cargo==='regrow'||option.cargo==='stack');
 const sourceFamily=(k==='N01'||k==='N04'||k==='B02')?FAMILIES_BY_RACE.zerg.find(f=>option.cargo==='family/'+f):undefined;
 w.expedition.familySlots=[...new Set<UnitType>([family,...(sourceFamily?[sourceFamily]:[]),'roach','queen','mutalisk','zergling','ravager'])].slice(0,5);
 for(const f of w.expedition.familySlots)w.expedition.tech['unlock.'+f]=1;
 for(const g of w.expedition.building!.groups)g.enabled=false;
 let leader=w.addFamilyMember(family,{x:0,z:1},3);
 const pick=(f:UnitType)=>w.familyBodies(f);
 const needsGroup=['G02','G06','N02','N05','B01','N08'].includes(k);
 const spineTrial=k==='O03'&&['spine','larva-spine'].includes(option.cargo);
 const organTrial=['W01','W03','W05','W07'].includes(k);
 for(const [i,f] of w.expedition.familySlots.entries()){
  if((organTrial||spineTrial)&&f!==family)continue;
  const n=needsGroup&&f===family?5:needsDonor(c.id)?2:1;
  while(w.familySeatCount(f)<n)w.addFamilyMember(f,{x:(i%3-1)*1.5,z:-2-w.familySeatCount(f)},2+w.familySeatCount(f)%3);
 }
 if(k==='O02'){const id=option.hero,rec={id,rank:2,entityId:null,skillReady:0,revivePaid:false,awaitingSpawn:true};w.heroes.set(id,rec);deployExpeditionHero(w,rec,false);}
 const options=[{id:'fast',label:'快显预设'},{id:'clock',label:'真实计时'}];
 if(nodeTrial)options.push({id:'regrow',label:'浴血与断肢再生'},{id:'stack',label:'终局叠加 · 重伤雷兽'});
 if(k==='N01'||k==='N04'||k==='B02')for(const f of FAMILIES_BY_RACE.zerg)options.push({id:'family/'+f,label:'吸收'+SC2_UNITS[f].zh});
 if(k==='G01')options.push({id:'pigment',label:'同族对照 · 0／30／60层'});
 if(k==='O02')options.push({id:'shared',label:'共享储血与受疗'});
 if(k==='N02')options.push({id:'feed',label:'满编训练供体'},{id:'promotion',label:'精英优先'});
 if(k==='O03')options.push({id:'spine',label:'成年毒刺'},{id:'larva-spine',label:'幼体毒刺'},{id:'hatch',label:'寄生与转正'},{id:'reserve',label:'满编候补'},{id:'feed',label:'候补供体'});
 if(k==='O01'||k==='O03')options.push({id:'train',label:'从孵化场训练'});
 if(needsDonor(c.id))for(const row of donorChoices(w,c.id))options.push({id:row.family+'/'+(row.body??0),label:SC2_UNITS[row.family].zh+(row.body?' · '+row.body:'')});
 function grant(id:EvolutionId,level:number){
  for(let i=0;i<level;i++){
   if(needsDonor(id)){const choices=donorChoices(w,id),selected=choices.find(v=>v.family+'/'+(v.body??0)===option.cargo)??choices.find(v=>v.family===sourceFamily)??choices.find(v=>v.family!==family)??choices[0];if(!selected||!selectEvolutionDonor(w,id,selected.family,selected.body))throw Error('供体已经离场');}
   if(!applyEvolution(w,id,undefined,option.hero))throw Error('无法准备 '+EVOLUTION_BY_ID[id].name);
  }
 }
 if(option.cargo==='stack'&&nodeTrial&&option.rank){
  for(const id of ['W01','W05','W07','W04','G01','B03','B09'] as const)grant(('EVO-'+id) as EvolutionId,2);
  // A legal three-purple-node loadout. The selected card occupies its own seat.
  const others=(['N01','N07','N09'] as const).filter(id=>id!==k).slice(0,k.startsWith('N')?Math.max(0,3-option.rank):3);
  for(const id of others)grant(('EVO-'+id) as EvolutionId,1);
 }
 if(k==='O02'&&option.cargo==='shared')grant('EVO-B05',1);
 if(k==='O03'&&option.cargo==='feed')grant('EVO-N02',1);
 for(const pre of injuryTrial&&!option.rank?[]:support[k]??[])grant(('EVO-'+pre) as EvolutionId,1);
 if(['B01','N08'].includes(k)&&fast){evoBody(leader).growthClock=400;evoBody(leader).clock=400;evoBody(leader).growth=20;w.refreshStats(leader);}
 grant(c.id,c.purchase==='orange'?Math.min(option.rank,1):option.rank);
 if(c.purchase==='orange'&&option.rank)s.orangeClock=(option.rank-1)*120;
 if(k==='B01'&&option.rank){updateTemplate(w,leader);const recruit=w.addFamilyMember(family,{x:1,z:1});inheritEvolution(w,recruit);leader=recruit;}
 if((k==='O01'||k==='O03')&&option.rank){
  const f=k==='O01'?'evolution_queen':'evolution_xenomorph';w.expedition.familySlots.pop();w.expedition.familySlots.push(f);if(option.cargo!=='train'){if(spineTrial)w.entities.delete(leader.id);leader=w.addFamilyMember(f,{x:-2.5,z:1});w.refreshStats(leader,true);}
  if(option.cargo==='reserve'||option.cargo==='feed')while(w.familySeatCount(f)<w.familyMemberCap(f))w.addFamilyMember(f,{x:w.familySeatCount(f)-2,z:-1});
  const home=w.expedition.building?.groups.find(g=>g.kind==='hatchery');if(home&&option.cargo==='train'){home.outputs=[f];home.enabled=true;home.enabledFamilies={[f]:true};w.stage=12;}
  else if(home)home.enabled=false;
 }
 if(!w.entities.has(leader.id))leader=w.allies()[0];
 const hurt=['W04','G05','G09','B09','N07'].includes(k);
 if(hurt)leader.hp*=.35;
 if(['G09','B05','N09'].includes(k))for(const u of w.allies())if(u!==leader&&k==='G09')u.hp*=.55;
 if(fast&&['G01','G02','G06','N05'].includes(k)){evoBody(leader).growthClock=19;evoBody(leader).clock=19;s.familyClock[family]=29.9;}
 if(fast&&needsDonor(c.id))for(const d of s.digestion)d.elapsed=Math.max(0,d.duration-6);
 const foes=spineTrial?0:organTrial?1:['B04','B06','P02','P06','P03','O03'].includes(k)?10:5;
 for(let i=0;i<foes;i++){
  const rear=k==='P05'&&i>1,far=['B05','N09'].includes(k);
  const x=k==='B06'||k==='P06'?(i%3-1)*.6:(i%3-1)*1.15;
  const z=rear?-4-i*.2:(far?15:k==='W03'?8:k==='W01'?2.3:3.8)+Math.floor(i/3)*1.3;
  const enemy=w.addUnit(k==='B04'||k==='P03'&&i===0?'zergling':k==='P02'&&i%2?'mutalisk':'roach','zerg',k==='B04'?Math.sin((i-4)*.17)*1.4:x,k==='B04'?1+Math.cos((i-4)*.17)*1.4:z);
  enemy.hp=enemy.maxHp=['G02','G06','G05','B03','N05','O03'].includes(k)?120:30000;
  enemy.weaponDamage=k==='N07'||k==='B09'?1:k==='G07'?(i===0?leader.maxHp*.24:1):['B07','B08'].includes(k)?leader.maxHp*.19:8;enemy.moveSpeed=far?.1:1;enemy.armor=k==='W05'?25:2;
  enemy.nativeStatScale={hp:enemy.maxHp/SC2_UNITS[enemy.unitType].maxHp,damage:enemy.weaponDamage/SC2_UNITS[enemy.unitType].attackDamage,period:1,move:enemy.moveSpeed/SC2_UNITS[enemy.unitType].movementSpeed,armor:enemy.armor-SC2_UNITS[enemy.unitType].armor};
 }
 if(k==='O02'&&option.cargo==='shared'){
  for(const u of w.allies())u.hp=u.maxHp*.66;
  evoBody(leader).reserve=Math.min(10,leader.maxHp*.1);
  const queen=w.familyBodies('queen')[0];if(queen){queen.x=leader.x+1;queen.z=leader.z-.5;queen.energy=queen.maxEnergy;}
  for(const foe of w.entities.values())if(foe.owner==='zerg'){foe.x=leader.x+.4;foe.z=leader.z+1.5;foe.nextShotAt=.2;}
 }
 if(k==='P03'){
  // Keep escorts behind the flying mother. Exposed hatchlings draw ground fire.
  for(const ally of w.allies())if(ally.id!==leader.id){ally.x-=5;ally.z-=11;}
  leader.z+=1.4;leader.prev.z=leader.z;
  const targets=[...w.entities.values()].filter(e=>e.owner==='zerg');
  for(const [i,e] of targets.entries()){
   // The first impact is on the open flank. The other enemies still provide real incoming fire.
   e.x=i===0?-1:(i%3)*2.6+1;e.z=i===0?4.4:6.2+Math.floor(i/3)*2.2;
   e.weaponDamage=i===0?3:180;e.nextShotAt=3.2+i*.12;
   e.nativeStatScale!.damage=e.weaponDamage/SC2_UNITS[e.unitType].attackDamage;
  }
 }
 if(k==='W09'){
  const source=[...w.entities.values()].find(u=>u.owner==='zerg')!;
  const dot=w.statuses.apply(leader.id,source.id,'corruption',0,8,w.time);dot.periodic={owner:'zerg',interval:1,nextTick:1,damage:leader.maxHp*.05};
 }
 if(k==='B03'&&fast)s.meat=[20,20,15,10][option.rank]-1;
 if(k==='B07'&&fast)evoBody(leader).blocked=leader.maxHp*.196;
 if(k==='N07'&&fast){evoBody(leader).repaired=leader.maxHp*.46;evoBody(leader).wound=leader.maxHp*.25;}
 if(k==='G05'||k==='B03')for(const e of w.entities.values())if(e.owner==='zerg')e.hp=10;
 if(k==='B05'||k==='N09'){
  for(const e of w.entities.values())if(e.owner==='zerg'){if(k==='N09'&&fast){e.z=leader.z+6+(e.id%3);}else{e.x+=15;e.z+=12;}e.moveSpeed=.2;}
  if(k==='N09'&&fast&&option.rank)evoBody(leader).reserve=leader.maxHp*.75;
  if(k==='B05'&&fast&&option.rank)evoBody(leader).reserve=leader.maxHp*([1,1.5,2][option.rank-1]-.05);
 }
 if(k==='N07'||k==='B09'){
  const healer=w.familyBodies('queen')[0];if(healer){healer.energy=healer.maxEnergy;healer.x=leader.x+.6;healer.z=leader.z-.6;healer.abilityReady=0;}
 }
 if(k==='B09'&&fast){evoBody(leader).wound=leader.maxHp*.35;evoBody(leader).bladeRecovery=leader.maxHp*.22;}
 if(k==='G09'){const receiver=w.familyBodies(family)[0];if(receiver){receiver.hp=receiver.maxHp;evoBody(receiver).wound=0;const other=w.addFamilyMember(family,{x:1,z:1},2);other.hp*=.3;}}
 if(k==='G07'||k==='B08')for(const e of w.entities.values())if(e.owner==='zerg'&&e.slot===0)e.nextShotAt=1;
 if(k==='G02'||k==='G06'||k==='N05')s.rng=1;
 if(k==='N08'&&fast){updateTemplate(w,leader);for(const other of pick(family))if(other!==leader)evoBody(other).clock=4.9;}
 if(k==='N02'&&option.rank){
  for(const u of w.familyBodies(family)){u.rank=5;w.refreshStats(u,true);}
  const home=w.expedition.building?.groups.find(g=>g.kind==='hatchery');
  if(home){home.enabled=true;home.outputs=[family];home.enabledFamilies={[family]:true};}
  if(fast)s.feedTime[family]=[45,36,30][option.rank-1]-.2;
  if(option.cargo==='promotion')w.pendingElites.push('zergling.1');
  if(fast&&option.cargo!=='promotion'){w.updateProduction(0);const job=w.expedition.ledger.find(j=>j.family===family&&j.passengers[0]?.purpose==='evolution-feed');if(job)job.remaining=.8;}
 }
 if(k==='O03'&&option.rank&&['hatch','reserve','feed','larva-spine'].includes(option.cargo)){
  s.rng=1972;
  const host=w.addUnit('roach','zerg',leader.x,leader.z+2);host.hp=1;
  w.hash.rebuild(w.entities.values());w.fire(leader,host);
  // Start the hatch preset after its opening shot has really arrived.
  for(let i=0;i<8&&host.hp>0;i++)w.advance(1/60);
  const larva=w.allies().find(u=>u.alienLarva);
  if(!larva?.alienLarva)throw Error('开场毒刺未孵出异形幼体');
  if(option.cargo==='larva-spine'){w.entities.delete(leader.id);leader=larva;}
  else larva.alienLarva.born=s.active-57;
  if(option.cargo==='feed')s.feedTime.evolution_xenomorph=45;
 }
 if(spineTrial){
  leader.x=-2.5;leader.z=0;leader.nextShotAt=w.time+.75;
  const foe=w.addUnit('roach','zerg',leader.x+leader.attackRange-.15,leader.z);
  foe.maxHp=foe.hp=12000;foe.moveSpeed=.15;foe.weaponDamage=2;
  const base=SC2_UNITS.roach;
  foe.nativeStatScale={hp:foe.maxHp/base.maxHp,damage:foe.weaponDamage/base.attackDamage,move:foe.moveSpeed/base.movementSpeed,period:1,armor:0};
 }
 if(k==='N06'){const ranged=w.familyBodies('roach')[0];if(ranged){ranged.x=0;ranged.z=3;}}
 if(k==='W02'){
  for(const foe of w.entities.values())if(foe.owner==='zerg'){foe.x+=15;foe.z+=8;}
  w.issueMove({x:8,z:-3});
 }
 if(k==='G01'&&option.cargo==='pigment'){
  const samples=[leader,w.addFamilyMember(family,{x:0,z:0},leader.rank),w.addFamilyMember(family,{x:3,z:0},leader.rank)];
  for(const ally of w.allies())if(!samples.includes(ally)){ally.x-=7;ally.z-=6;}
  for(const [i,unit] of samples.entries()){
   unit.x=(i-1)*3.2;unit.z=-1.5;unit.prev={x:unit.x,z:unit.z};
   const body=evoBody(unit),layers=option.rank?i*30:0;
   body.growth=layers;body.clock=body.growthClock=layers*20;w.refreshStats(unit,true);
  }
  for(const foe of w.entities.values())if(foe.owner==='zerg'){foe.x+=4;foe.z+=12;}
 }
 if(k==='W04'){
  for(const foe of w.entities.values())if(foe.owner==='zerg')foe.z+=8;
 }
 if(k==='B05'&&fast){
  // Quiet approach first, then the forward patient takes an ordinary enemy volley.
  leader.z=2;
  for(const mate of w.allies())if(mate!==leader){mate.x-=3;mate.z-=4;}
  const incoming=[...w.entities.values()].find(e=>e.owner==='zerg')!;
  incoming.x=leader.x;incoming.z=leader.z+7.5;incoming.moveSpeed=1.4;
  incoming.nativeStatScale!.move=incoming.moveSpeed/SC2_UNITS.roach.movementSpeed;
  incoming.nextShotAt=4;incoming.weaponDamage=45;incoming.nativeStatScale!.damage=45/SC2_UNITS.roach.attackDamage;
 }
 if(injuryTrial){
  if(option.cargo==='stack')leader=w.familyBodies('ultralisk')[0]??leader;
  else if(k==='O02')leader=w.allies().find(u=>u.heroId===option.hero)??leader;
  leader.x=-1.2;leader.z=.1;leader.prev={x:leader.x,z:leader.z};
  // Leave the original opponent close enough to fire one heavy, nonlethal volley.
  for(const ally of w.allies())if(ally!==leader){ally.x-=12;ally.z-=15;ally.prev={x:ally.x,z:ally.z};}
  const foes=[...w.entities.values()].filter(e=>e.owner==='zerg');
  for(const foe of foes.slice(1))w.entities.delete(foe.id);
  let foe=foes[0];
  if(leader.flying){w.entities.delete(foe.id);foe=w.addUnit('mutalisk','zerg',leader.x+2,leader.z+2);}
  foe.x=leader.x+2;foe.z=leader.z+2;foe.prev={x:foe.x,z:foe.z};
  foe.nextShotAt=1.1;
  // The awakened commander can kill the showcase opponent during its first windup.
  // Give that opponent time to fire without changing the damage of the incoming shot.
  foe.hp=foe.maxHp=k==='O02'&&option.cargo==='regrow'&&option.rank?(leader.flying?180000:120000):90000;
  leader.hp=leader.maxHp;
  if(leader.evolution){
   leader.evolution.reserve=0;
   if(option.cargo==='stack'&&option.rank){
    leader.evolution.growth=48;
    if(s.ranks['EVO-N07'])leader.evolution.repairGrowth=24;
    w.refreshStats(leader,true);
   }
  }
  // Size the showcase volley from the lead body after its earned growth is applied.
  const strength=k==='O02'&&option.rank?(option.cargo==='stack'?1.35:1.7):k==='N04'&&option.rank&&option.cargo==='regrow'?1.0:.32;
  foe.weaponDamage=leader.maxHp*strength+leader.armor+3;foe.attackPeriod=7;
  const source=SC2_UNITS[foe.unitType];
  foe.nativeStatScale={hp:foe.maxHp/source.maxHp,damage:foe.weaponDamage/source.attackDamage,period:7/source.attackPeriod,move:1,armor:0};
 }
 w.hash.rebuild(w.entities.values());
 const companions=option.cargo==='stack'&&option.rank
  ? Object.keys(s.ranks).filter(id=>id!==c.id&&id.startsWith('EVO-N')).map(id=>EVOLUTION_BY_ID[id as EvolutionId].name)
  : (k==='O02'&&option.cargo==='shared'?['B05' as const]:(injuryTrial&&!option.rank?[]:support[k]??[])).map(v=>EVOLUTION_BY_ID[('EVO-'+v) as EvolutionId].name);
 return {world:w,leadId:leader.id,focus:c.brief,context:companions.join('、'),nearClock:fast&&(['B05','N02'].includes(k)||['hatch','reserve','feed'].includes(option.cargo)||['B03','B07','N07','N09','W09','G01','G02','G06','N05','N08','B01'].includes(k)||needsDonor(c.id)),options,extraModels:(k==='P03'?['zerg_broodling']:k==='O01'?['evolution_queen']:k==='O03'?['evolution_xenomorph']:k==='N01'||k==='N04'?['zerg_locust','zerg_broodling']:[]) as CombatUnitType[]};
}
export function readScene(w:World,_scene:ReturnType<typeof evolutionScenario>){
 const s=w.expedition.evolution!;
 return {time:w.time,leadId:_scene.leadId,damage:w.stats.damage,healed:w.stats.healed,kills:w.stats.kills,units:w.allies().map(u=>({id:u.id,type:u.unitType,injury:u.evolutionInjury,hp:u.hp,maxHp:u.maxHp,damage:u.weaponDamage,armor:u.armor,move:u.moveSpeed,range:u.attackRange,period:u.attackPeriod,reserve:u.evolution?.reserve??0,gene:u.evolution?.totals.attack??0,genes:u.evolution?.totals,growth:u.evolution?.growth??0})),events:s.events,receipts:s.receipts??{},active:s.active,feed:s.feedTime,meat:s.meat,meatLevels:s.meatLevels,orangeSeconds:s.orangeClock,squads:w.expedition.familySlots,banned:s.banned,sealed:s.sealed,larvae:w.allies().filter(u=>u.alienLarva).map(u=>({id:u.id,age:s.active-u.alienLarva!.born,pending:u.alienLarva!.pending})),orders:w.expedition.ledger.map(v=>({family:v.family,state:v.state,remaining:v.remaining})),digestion:s.digestion.map(d=>({family:d.family,elapsed:d.elapsed,duration:d.duration}))};
}
