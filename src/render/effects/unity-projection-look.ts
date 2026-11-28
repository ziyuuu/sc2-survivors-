import type {World} from '../../simulation/world';
import {unityRank} from '../../simulation/combat/unity-state';
export type ProjectionKind='blood'|'elite'|'hero'|'spirit';
const tones:Record<ProjectionKind,readonly (readonly [number,number,number])[]>={
 blood:[[-.26,.62,.92],[-.58,.53,1],[-.93,.66,1]],
 elite:[[-.35,.88,.95],[-.69,.64,1],[-1,.83,.57]],
 hero:[[-.75,.67,.47],[-.90,.77,.58],[-1,.91,.67]],
 spirit:[[-.24,.62,.73],[-.32,.81,.86],[-.64,.93,1]],
};
export function projectionRank(w:World,kind:ProjectionKind){
 if(kind==='hero')return unityRank(w,'O01')||1;
 if(kind==='spirit')return unityRank(w,'N01')||1;
 return Math.max(1,unityRank(w,'G03'),unityRank(w,'N05'),unityRank(w,'B02'));
}
export function projectionLook(kind:ProjectionKind,rank:number){
 const stage=Math.max(1,Math.min(3,rank));
 return {tint:tones[kind][stage-1],opacity:(kind==='spirit'?.37:.56)+.12*(stage-1)};
}
