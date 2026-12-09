import {UNITY_BY_ID,type UnityId} from '../../data/protoss-unity';
import {newUnity} from '../combat/unity-state';
import {hasOrangeRank,isOrangeShort} from '../combat/orange-maturation';
import {ordinaryBuildCardAllowed,addBuildProgress} from './build-progress';
import type {World} from '../world';
export function unityLegal(w:World,id:UnityId){
 const c=UNITY_BY_ID[id],s=w.expedition.unity;
 return ordinaryBuildCardAllowed(w.expedition,id)&&(!c.requires||!!s?.ranks[c.requires])&&(s?.ranks[id]??0)<c.maxRank;
}
export function applyUnity(w:World,id:UnityId,offerId?:string,paid={minerals:0,gas:0}){
 const c=UNITY_BY_ID[id],s=w.expedition.unity,old=s?.ranks[id]??0;
 if(w.expedition.race!=='protoss'||!c||old>=c.maxRank||c.requires&&!s?.ranks[c.requires])return false;
 if(offerId&&(!unityLegal(w,id)||s?.purchases.some(p=>p.offerId===offerId)))return false;
 const state=w.expedition.unity??=newUnity(w.runConfig?.seed??1);
 if(isOrangeShort(c.short)){
  if(hasOrangeRank(state.ranks,'UNI-'))(state.orangeStarts??={})[c.short]=state.active;
  else state.orangeAt=state.active;
 }
 state.ranks[id]=old+1;
 if(id==='UNI-B02'||id==='UNI-N05'||id==='UNI-G03')for(const echo of state.echoes){const u=w.entities.get(echo.id);if(u&&u.hp>0&&echo.kind!=='hero')w.refreshStats(u);}
 if(offerId){
  const progress=c.purchase==='white-rank'&&old?0:1;
  state.purchases.push({id,offerId,oldRank:old,rank:old+1,revision:w.expedition.shopRevision,paid:{...paid},progress});
  addBuildProgress(w.expedition,'protoss-unity',progress);
 }
 return true;
}
