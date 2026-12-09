import {PSIONIC_BY_ID,type PsionicId} from '../../data/protoss-psionic';
import {psionicState} from '../combat/psionic-state';
import {hasOrangeRank,isOrangeShort} from '../combat/orange-maturation';
import type {World} from '../world';
import {ordinaryBuildCardAllowed,addBuildProgress} from './build-progress';
export function psionicLegal(w:World,id:PsionicId){return ordinaryBuildCardAllowed(w.expedition,id)&&(w.expedition.psionic?.ranks[id]??0)<PSIONIC_BY_ID[id].maxRank;}
export function applyPsionic(w:World,id:PsionicId,offerId?:string,paid={minerals:0,gas:0}){
 if(w.expedition.race!=='protoss')return false;
 const c=PSIONIC_BY_ID[id],old=w.expedition.psionic?.ranks[id]??0;
 if(old>=c.maxRank||offerId&&(!psionicLegal(w,id)||w.expedition.psionic?.purchases.some(p=>p.offerId===offerId)))return false;
 const s=w.expedition.psionic??=psionicState(w.runConfig?.seed??1);
 if(isOrangeShort(c.short)){
  if(hasOrangeRank(s.ranks,'PSI-'))(s.orangeStarts??={})[c.short]=s.active;
  else s.clocks.orangeAcquired=s.active;
 }
 s.ranks[id]=old+1;
 if(offerId){s.purchases.push({id,offerId,rank:old+1,revision:w.expedition.shopRevision,oldRank:old,paid,progress:c.purchase==='white-rank'&&old?0:1});addBuildProgress(w.expedition,'protoss-psionic',c.purchase==='white-rank'&&old?0:1);}
 return true;
}
