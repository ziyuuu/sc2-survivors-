import type {World} from '../../simulation/world';
import type {SoundCue} from './native-sound-player';
export class ArchaeologyAudio {
 private worldState?:World['expedition']['archaeology'];
 private serial=0;private gate=new Map<string,number>();
 resume(w:World){this.worldState=w.expedition.archaeology;this.serial=this.worldState?.serial??0;this.gate.clear();}
 update(w:World,play:(cue:SoundCue)=>void){
  const state=w.expedition.archaeology;if(!state)return;
  if(this.worldState!==state){this.worldState=state;this.serial=0;this.gate.clear();}
  for(const event of state.log){if(event.serial<=this.serial||w.paused||event.at<w.time-.18)continue;
   const {phase,card}=event;let bank:string;
   if(phase==='link'||phase==='unlink')bank='sc2.arc.SentryPurifier_ChronoBeam_'+(phase==='link'?'01':'End_01');
   else if(phase==='write'||phase==='seal'||phase==='fusion')bank='melee:Sentry_GuardianShieldLaunch';
   else if(phase==='close'||phase==='unseal')bank='melee:Sentry_GuardianShieldDeath';
   else if(phase==='stroke'||phase==='impact'&&['B06','N05','O03'].includes(card))bank='melee:HighTemplar_PsionicStormImpact';
   else if(phase==='launch'&&['B08','N02','O01'].includes(card))bank='melee:Colossus_AttackLaunch';
   else if(phase==='absorb'||phase==='restore')bank='melee:Protoss_ShieldImpact';
   else continue;
   if((this.gate.get(bank)??0)>w.time)continue;
   this.gate.set(bank,w.time+.3);play({bank,volume:card[0]==='O'?.16:.11,priority:3});
  }
  this.serial=state.serial;
 }
}
