import type {World} from '../world';
import type {Entity} from '../types';
import type {UnityShort} from '../../data/protoss-unity';
import {receipt} from './unity-roster';
import {launchWeaponFlight,launchMothershipBeams} from './weapon-flight';
import {layerOutput} from './unity-beam';

export function unityNativeRound(w:World,u:Entity,t:Entity){
 return layerOutput(w,u,t.flying,false);
}
export function unityDerived(w:World,id:UnityShort,u:Entity,t:Entity,amount:number){
 if(t.hp<=0||amount<=0)return 0;const before=t.hp+(t.shield??0);
 w.hit(t,amount,[],1,'terran',0,0,u.id,false,false,0,false,false,false,{derived:true});
 const loss=Math.max(0,before-t.hp-(t.shield??0));receipt(w,id,u,t,loss);return loss;
}


/** Fire a weapon-only projection. Native missiles, scarab travel and shoulder beams
 * use the same arrival handlers as a formal body, with a non-recursive hit token. */
export function projectWeapon(w:World,card:'G04'|'N01'|'N06',u:Entity,t:Entity,round:number,hits:number,phrase?:number){
 if(round<=0||t.hp<=0)return 0;
 const count=Math.max(1,hits);
 const emitter:Entity={...u,eliteId:undefined,weaponDamage:round/count,unityShot:{factor:1,assist:card,target:t.id,phrase}};
 if(card==='N06')receipt(w,card,emitter,t,round,'launch');
 w.visual('attack',emitter,t);
 if(u.unitType==='mothership')launchMothershipBeams(w,emitter,t,1);
 if(launchWeaponFlight(w,emitter,t,[],0,1,u.unitType==='mothership'?1:count))return 0;
 w.visual('support-flight',emitter,t);
 return unityDerived(w,card,emitter,t,u.unitType==='mothership'?round/count:round);
}
