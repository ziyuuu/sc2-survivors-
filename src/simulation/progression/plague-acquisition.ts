import {PLAGUE_BY_ID,type PlagueId} from '../../data/zerg-plague';
import {plagueState} from '../combat/plague-state';
import {hasOrangeRank,isOrangeShort} from '../combat/orange-maturation';
import type {World} from '../world';
import {ordinaryBuildCardAllowed,addBuildProgress} from './build-progress';
export function plagueLegal(w:World,id:PlagueId){return ordinaryBuildCardAllowed(w.expedition,id)&&(w.expedition.plague?.ranks[id]??0)<PLAGUE_BY_ID[id].maxRank;}
export function applyPlague(w:World,id:PlagueId,offerId?:string){
 if(w.expedition.race!=='zerg')return false;
 const c=PLAGUE_BY_ID[id],old=w.expedition.plague?.ranks[id]??0;
 if(old>=c.maxRank||offerId&&(!plagueLegal(w,id)||w.expedition.plague?.purchases.some(p=>p.offerId===offerId)))return false;
 const s=w.expedition.plague??=plagueState();
 if(isOrangeShort(c.short)&&hasOrangeRank(s.ranks,'ZPL-'))(s.orangeStarts??={})[c.short]=s.active;
 s.ranks[id]=old+1;
 if(offerId){s.purchases.push({id,offerId,rank:old+1});addBuildProgress(w.expedition,'zerg-plague',c.purchase==='white-rank'&&old?0:1);}
 return true;
}
