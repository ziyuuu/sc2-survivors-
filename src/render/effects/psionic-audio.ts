import type {World} from '../../simulation/world';
import {cues,type PsiCue} from '../../simulation/combat/psionic-presentation';
import type {PsionicShort} from '../../data/protoss-psionic';
import type {SoundCue} from './native-sound-player';

const banks={arc:'melee:Stalker_AttackImpact',shield:'melee:Protoss_ShieldImpact',surge:'melee:HighTemplar_PsionicStormImpact',charge:'melee:Sentry_GuardianShieldLaunch',blade:'melee:Zealot_AttackLaunch',release:'melee:Sentry_GuardianShieldDeath'} as const;
export const psionicCueBanks=Object.values(banks);
const routes:Record<PsionicShort,keyof typeof banks>={
 W01:'arc',W02:'arc',W03:'charge',W04:'shield',W05:'arc',W06:'charge',W07:'blade',W08:'charge',W09:'arc',
 G01:'charge',G02:'arc',G03:'charge',G04:'surge',G05:'shield',G06:'arc',G07:'charge',G08:'arc',G09:'arc',
 B01:'surge',B02:'arc',B03:'release',B04:'arc',B05:'shield',B06:'surge',B07:'arc',B08:'surge',B09:'charge',
 P01:'surge',P02:'charge',P03:'release',P04:'blade',P05:'arc',P06:'arc',
 N01:'shield',N02:'release',N03:'shield',N04:'blade',N05:'charge',N06:'arc',N07:'surge',N08:'charge',N09:'arc',
 O01:'arc',O02:'surge',O03:'charge',
};
function audible(e:PsiCue){
 if(e.card==='P04')return e.phase==='cleave';
 if(e.card==='O03')return e.phase==='advance';
 if(e.card==='W04'&&e.phase==='heal'||e.card==='W05'&&e.phase==='focus'||e.phase==='paid'&&!e.amount)return false;
 if(['B01','B03','B06','B08','N03','N07'].includes(e.card))return e.phase==='pulse';
 return true;
}
export class PsionicAudio{
 private serial=0;private state?:World['expedition']['psionic'];private stage='';private last=new Map<PsionicShort,number>();
 resume(w:World){this.state=w.expedition.psionic;this.stage=this.state?.stage??'';this.serial=cues(w).at(-1)?.serial??0;this.last.clear();}
 update(w:World,play:(cue:SoundCue)=>void){
  const s=w.expedition.psionic;if(!s)return;
  if(s!==this.state||s.stage!==this.stage){this.state=s;this.stage=s.stage;this.serial=0;this.last.clear();}
  const rows=cues(w);if(!rows.length)return;
  let i=rows.length-1;while(i>=0&&rows[i].serial>this.serial&&rows[i].at>=w.time-.22)i--;
  for(i++;i<rows.length;i++){const e=rows[i];if(!audible(e)||w.paused||w.time<(this.last.get(e.card)??-1))continue;
   this.last.set(e.card,w.time+(e.phase==='chain'?.17:e.card==='W04'?1:.29));
   play({bank:banks[routes[e.card]],priority:3,volume:e.phase==='paid'||e.phase==='heal'?.085:.16});
  }
  this.serial=rows.at(-1)!.serial;
 }
}
