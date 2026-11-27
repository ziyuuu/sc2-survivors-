import type {World} from '../world';
import {captureTactics,restoreTactics} from './tactics/planner';
import {captureApproaches,restoreApproaches} from '../movement/melee-approach';
import type {Point} from '../types';

export function capturePsiNavigation(w:World){
 return {contacts:w.combatSlots.snapshot(w.time),tactics:captureTactics(w),approaches:captureApproaches(w)};
}
export type PsiNavigation=ReturnType<typeof capturePsiNavigation>;
export function restorePsiNavigation(w:World,saved:PsiNavigation){
 if(!restoreTactics(w,saved.tactics))return;
 w.combatSlots.restore(saved.contacts,w.entities,id=>w.body(id));restoreApproaches(w,saved.approaches);
}
export function validPsiNavigation(n:PsiNavigation){
 const id=(a:number)=>Number.isSafeInteger(a)&&a>0,point=(p:Point)=>p&&Number.isFinite(p.x)&&Number.isFinite(p.z),finite=Number.isFinite;
 const list=<T>(a:T[],check:(v:T)=>unknown,limit=4096)=>Array.isArray(a)&&a.length<=limit&&a.every(v=>v!=null&&check(v));
 return !!n?.contacts&&!!n.tactics&&typeof n.tactics.command==='string'&&
 list(n.contacts.cache,e=>id(e.id)&&finite(e.until)&&point(e.target)&&list(e.peers,p=>id(p.id)&&finite(p.range)&&typeof p.flying==='boolean')&&list(e.goals,p=>id(p.unit)&&point(p))&&list(e.blocked,id))&&
 list(n.contacts.reservations,r=>id(r.unit)&&id(r.target)&&point(r.point)&&finite(r.until))&&list(n.contacts.deferred,r=>id(r.unit)&&id(r.target)&&finite(r.until))&&
 list(n.tactics.plans,p=>id(p.unit)&&id(p.target)&&point(p.point)&&[p.until,p.arrival,p.role,p.created,p.command].every(finite)&&(p.firstHit==null||finite(p.firstHit))&&['windup','position'].includes(p.confidence))&&list(n.tactics.held,r=>id(r.id)&&id(r.target)&&finite(r.until))&&
 list(n.approaches,r=>id(r.id)&&id(r.target)&&point(r.goal)&&finite(r.until)&&list(r.points,point,2050));
}
