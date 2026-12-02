import assert from 'node:assert/strict';
import {World} from '../../src/simulation/world';
import {FlatTerrain} from '../../src/simulation/movement/flat-terrain';
import {grantEquipment,newEquipmentAccount,validateItem} from '../../src/simulation/starship/inventory';
import {EQUIPMENT_TEMPLATES} from '../../src/simulation/starship/catalog';
import {ATTRIBUTE_SLOTS,isOffensiveSlot,type Quality,type Affix} from '../../src/simulation/starship/types';
import type {BuildCardId,BuildBranch} from '../../src/simulation/progression/build-progress';
import type {FamilyId} from '../../src/data/races';
import type {Difficulty} from '../../src/data/stages';
import type {HeroId} from '../../src/data/heroes';
import {familyLine} from '../../src/data/expedition-buildings';
import {formed,raceOf} from '../qa-nine-branches.mts';
import {initializeArmy} from './nine-encounter-infrastructure.mts';

const templates={
 armed:['武装支援','','marine marauder hellion tank viking','hellion medivac','W01 W04 G01 W05 G02 B03 G04 B04 P01 W02 G03 B01','N02 N06 N09',2,'sustain'],
 doomsday:['末日兵器','M-','hellion tank viking science_vessel banshee','banshee thor','W01 W05 G01 W03 G02 B03 G03 B07 P01 W06 G05 B04','N01 N04 N06',2,'iron'],
 bio:['生化协同','BIO-','marine reaper marauder medivac viking','marauder ghost','W01 W02 G03 W03 G02 B02 G05 B04 P05 W06 G06 B07','N03 N02 N05',2,'breakthrough'],
 'zerg-swarm':['虫群增殖','ZSW-','zergling hydralisk roach queen mutalisk','roach lurker','W02 W03 G01 W04 G05 B03 G07 B07 P05 W07 G04 B05','N05 N06 N09',3,'light'],
 'zerg-evolution':['基因进化','EVO-','roach hydralisk queen zergling mutalisk','zergling aberration','W01 W03 G01 W06 G02 B04 G05 B01 P04 W07 G07 B09','N03 N07 N08',2,'survivor'],
 'zerg-plague':['瘟疫侵蚀','ZPL-','zergling roach hydralisk queen ravager','ravager devourer','W02 W05 G01 W03 G02 B01 G03 B02 P01 W06 G05 B07','N02 N05 N06',1,'sustain'],
 'protoss-psionic':['灵能掌控','PSI-','zealot stalker high_templar sentry colossus','colossus phoenix','W01 W02 G01 W03 G02 B01 G03 B04 P04 W04 G04 B05','N01 N03 N04',1,'wall'],
 'protoss-unity':['意念合一','UNI-','zealot stalker sentry high_templar immortal','immortal phoenix','W01 W02 G03 W03 G04 B01 G05 B03 P02 W04 G01 B02','N01 N02 N03',2,'iron sustain'],
 'protoss-archaeology':['辉煌神灵','ARC-','stalker zealot sentry immortal colossus','colossus phoenix','W01 W03 G01 W04 G02 B03 G04 B06 P03 W05 G05 B02','N04 N07 N05',3,'precision'],
} as const;
export const branches=Object.keys(templates) as BuildBranch[];
export const difficulties:Difficulty[]=['easy','normal','hard','hell'];
export const seeds=[17,113,509,1601],holdout=[43,227,907,2401];
export interface EncounterArmy {families:FamilyId[];seats:number[];ranks:number[]}
export interface Cell {branch:BuildBranch;seed:number;difficulty:Difficulty;points:number;alt:boolean;kit:boolean;orange?:number;gearDifficulty?:Difficulty;graduate?:boolean;transitionGear?:boolean;army?:EncounterArmy;fixedArmyPoints?:12;matchedNodes?:BuildCardId[]}
export const nameOf=(b:BuildBranch)=>templates[b][0];
export const mainOrange=(b:BuildBranch)=>templates[b][6];
const atStage:Record<number,number>={0:3,3:3,6:6,9:9,12:15};
class OutpostTerrain extends FlatTerrain {
 override canOccupy(p:{x:number;z:number},r:number) {
  return Number.isFinite(r)&&r>=0&&Math.abs(p.x)+r<=18&&Math.abs(p.z)+r<=16;
 }
}
export function baseCells(){
 const cells:Cell[]=[];
 for(const branch of branches)for(const seed of seeds){
  const base={branch,seed,points:12,difficulty:'normal' as Difficulty,alt:false,kit:true};
  for(const difficulty of difficulties)for(const alt of [false,true])for(const kit of [false,true])cells.push({...base,difficulty,alt,kit});
  for(const points of [3,6,9])cells.push({...base,points});
  for(const orange of [1,2,3])if(orange!==mainOrange(branch))cells.push({...base,orange});
  for(const [difficulty,points] of [['easy',3],['hard',6],['hell',9]] as const)cells.push({...base,difficulty,points});
 }
 assert.equal(cells.length,864);
 return cells;
}

function equipment(w:World,c:Cell){
 const points=c.fixedArmyPoints??c.points;
 const difficulty=c.gearDifficulty??c.difficulty,early=points<12,slots=early?Math.max(2,points/3*2):8;
 const picked=[0,4,1,5,2,6,3,7].slice(0,slots);
 const loadout:string[]=[];
 for(const [i,n] of picked.entries()){
  const slot=ATTRIBUTE_SLOTS[n],off=isOffensiveSlot(slot);
  const quality:Quality=difficulty==='easy'?2:difficulty==='normal'?(early&&i>=slots/2?2:3):difficulty==='hard'?(c.graduate?4:i<6?3:2):(c.graduate?5:c.transitionGear?(i<6?5:4):i<6?4:3);
  const setNames=templates[c.branch][7].split(' '),family=setNames[i%setNames.length];
  // Orange attribute slots are set pieces. Bind the native soldier set to the roster's lead production line.
  const set=quality===5?EQUIPMENT_TEMPLATES['set.orange.soldier.5']:c.kit&&quality>=3&&i<4?Object.values(EQUIPMENT_TEMPLATES).find(t=>t.quality===quality&&t.setFamily?.endsWith('.'+family)&&t.slots.includes(slot)):undefined;
  const template=set?.id??'attribute.'+quality;
  const binding=quality===5?{direction:familyLine(templates[c.branch][2].split(' ')[0] as FamilyId)}:undefined;
  const result=grantEquipment(w.starship.account,{template,race:raceOf(c.branch),slot,binding},'encounter:'+slot,{kind:'warehouse'});
  assert(result.ok,template+' '+slot+' '+(result.ok?'':result.error));
  const item=result.value;
  const offensive:Affix[]=['attack','range','crit','critDamage','trueDps'],defensive:Affix[]=['health','defense','reduction','dodge','move'];
  let keys=off?offensive:defensive;
  if(set)keys=off?offensive:['health','reduction','defense','dodge','move'];
  if(quality===2){
   const greenSpecialDefense=['zerg-swarm','zerg-evolution','protoss-psionic','protoss-unity'].includes(c.branch);
   keys=off?[n<2?'attack':c.kit&&!greenSpecialDefense?(n===3?'crit':'attack'):'range']:[n<6?'health':c.kit&&greenSpecialDefense?(n===6?'reduction':'move'):'defense'];
  }
  if(!set)item.allocation=2;
  item.affixes=item.affixes.map((_,j)=>({key:keys[j],score:150}));
  assert(validateItem(item)&&w.equipItem(item.id,slot).ok,template+' '+slot);
  loadout.push(template);
 }
 return loadout;
}

export function prepare(c:Cell,startingHero?:HeroId){
 const investment=c.fixedArmyPoints??c.points;
 const [name,prefix,list,swap,route,nodes,orange]=templates[c.branch],stage=atStage[investment],race=raceOf(c.branch);
 const world=new World({race,seed:c.seed,difficulty:c.difficulty,waves:false,terrain:new OutpostTerrain(),obstacles:[],equipmentAccount:newEquipmentAccount(c.seed)});
 const gear=equipment(world,c);assert(world.start());
 const count=investment===12?5:investment===9?4:investment===6?3:2;
 const [from,to]=swap.split(' '),roster=c.army?[...c.army.families]:list.split(' ').slice(0,count).map(f=>c.alt&&f===from?to:f) as FamilyId[];
 // Leave a real family slot for a hatch-only orange. Its eventual production pays in time.
 const choice=c.orange??orange;
 if(!c.army&&c.branch==='zerg-evolution'&&c.points===12&&choice!==2)roster.pop();
 const seats=c.army?[...c.army.seats]:roster.map((_,i)=>investment===12&&!i?4:2);
 const hRank=investment<=3?1:investment===6?2:3,rank=investment<=3?1:investment===6?2:investment===9?3:4;
 world.missions.enabled=world.encounters.enabled=false;
 const deck=formed(world,c.branch,0,c.points,{
  stage,families:roster,seats,memberRank:rank,memberRanks:c.army?.ranks,heroRank:hRank,startingHero,initializeArmy:(w,families)=>{
   initializeArmy(w,families);
   if(families.includes('high_templar'))w.expedition.tech.storm=1;
  },cards:route.split(' ').map(k=>(prefix+k) as BuildCardId),preferredNodes:nodes.split(' ').map(k=>(prefix+k) as BuildCardId),
  exactOrange:(prefix+'O0'+choice) as BuildCardId,matchedNodes:c.matchedNodes,
 });
 world.time=world.stageElapsed=world.tick=0;world.phase='battle';world.paused=false;world.anchor={x:0,z:0,facing:0};
 for(const g of world.expedition.building!.groups){
  const evolved=g.outputs.filter(f=>f==='evolution_queen'||f==='evolution_xenomorph');
  g.enabled=!!evolved.length;if(evolved.length){g.outputs=evolved;for(const f of evolved)(g.enabledFamilies??={})[f]=true;}
 }
 for(const u of world.allies()){u.hp=u.maxHp;u.shield=u.maxShield??0;u.weaponCooldown=0;u.attackTarget=u.pendingTarget=null;}
 world.hive=null;world.expansionHives.clear();world.economicTargets.clear();
 // Native purchases consume RNG on different menus. Start the combat stream from the same seed.
 (world as unknown as {rngState:number}).rngState=c.seed;
 return {w:world,roster,seats,gear,deck,name,nodes:world.expedition.build?.milestones.map(m=>m.claimed)??[]};
}
