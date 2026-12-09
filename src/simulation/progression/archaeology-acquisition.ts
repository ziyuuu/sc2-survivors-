import {stageKey} from '../combat/psionic-state';
import {ensureAncientSupport} from '../combat/archaeology-support';
import {reconcileAncientSeats,fuseAncients} from '../combat/archaeology-roster';
import {ARC_BY_ID,type ArcId} from '../../data/protoss-archaeology';
import {newArc} from '../combat/archaeology-state';
import {hasOrangeRank,isOrangeShort} from '../combat/orange-maturation';
import {ordinaryBuildCardAllowed,addBuildProgress} from './build-progress';
import type {World} from '../world';
export function arcPrerequisite(s:World['expedition'],id:ArcId){
 if(id==='ARC-P05'||id==='ARC-N01'){if(!s.archaeology?.ranks['ARC-B01'])return false;}
 if(id==='ARC-N01')return ['high_templar','dark_templar'].every(f=>(s.building?.tech['unlock.'+f]??s.tech['unlock.'+f]??0)>0);
 return true;
}
export function archaeologyLegal(w:World,id:ArcId){
 const c=ARC_BY_ID[id],s=w.expedition.archaeology;
 return ordinaryBuildCardAllowed(w.expedition,id)&&arcPrerequisite(w.expedition,id)&&(s?.ranks[id]??0)<c.maxRank;
}
export function applyArc(w:World,id:ArcId,offerId?:string,paid={minerals:0,gas:0}){
 const c=ARC_BY_ID[id],s=w.expedition.archaeology,old=s?.ranks[id]??0;
 if(w.expedition.race!=='protoss'||!c||old>=c.maxRank||!arcPrerequisite(w.expedition,id))return false;
 if(offerId&&(!archaeologyLegal(w,id)||s?.purchases.some(p=>p.offerId===offerId)))return false;
 const state=w.expedition.archaeology??=newArc(w.runConfig?.seed??1);
 if(isOrangeShort(c.short)){
  if(hasOrangeRank(state.ranks,'ARC-'))(state.orangeStarts??={})[c.short]=state.active;
  else state.orangeAt=state.active;
 }
 state.ranks[id]=old+1;
 if(offerId){
  const progress=c.purchase==='white-rank'&&old?0:1;
  state.purchases.push({id,offerId,rank:old+1,revision:w.expedition.shopRevision,paid:{...paid},progress});
  addBuildProgress(w.expedition,'protoss-archaeology',progress);
 }
 reconcileAncientSeats(w);fuseAncients(w);
 if(id==='ARC-O01'||id==='ARC-O02'||id==='ARC-N02')ensureAncientSupport(w,stageKey(w));
 for(const u of w.entities.values())if(u.team==='player'&&u.hp>0)w.refreshStats(u);
 return true;
}
