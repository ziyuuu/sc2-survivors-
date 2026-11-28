import contract from '../../../docs/project/protoss-unity-contract-20261127.json';
import type {World} from '../../simulation/world';
import type {SoundCue} from './native-sound-player';
const routes=new Map(contract.cards.map(c=>[c.id.slice(4),contract.audio[c.audio as keyof typeof contract.audio].banks]));
export const unityBanks=[...new Set([...routes.values()].flat())];
export class UnityAudio {
 private serial=0;private state?:World['expedition']['unity'];private next=new Map<string,number>();
 resume(w:World){this.state=w.expedition.unity;this.serial=this.state?.serial??0;this.next.clear();}
 update(w:World,play:(cue:SoundCue)=>void){
  const s=w.expedition.unity;if(!s)return;
  if(this.state!==s){this.state=s;this.serial=0;this.next.clear();}
  const previous=this.serial;
  if(s.serial===previous)return;
  this.serial=s.serial;
  if(w.paused)return;
  // Receipts are appended in serial order, including after the oldest block is trimmed.
  let first=s.log.length;
  while(first>0&&s.log[first-1].serial>previous)first--;
  for(let i=first;i<s.log.length;i++){
   const e=s.log[i];if(e.at<w.time-.25)continue;
   const banks=routes.get(e.id),bank=banks?.[e.id==='O03'&&e.phase==='impact'&&banks.length>1?1:0];
   if(!bank||w.time<(this.next.get(bank)??0))continue;
   this.next.set(bank,w.time+.32);play({bank,priority:3,volume:e.id[0]==='O'?.17:.105});
  }
 }
}
