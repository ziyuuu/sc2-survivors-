import {EVOLUTION_BY_ID,type EvolutionId,type EvoShort} from '../../data/zerg-evolution';
import {assetUrl,icon} from '../../assets/manifest';
import {paintedArt} from './painted-art';
import {esc} from './reference-primitives';
const motifs:Record<EvoShort,number|string[]>={
 W01:['zergling'],W02:4,W03:['hydralisk'],W04:1,W05:['ultralisk'],W06:['hydralisk','hydralisk'],W07:['roach'],W08:13,W09:11,
 G01:2,G02:['roach','roach'],G03:['devourer','hydralisk'],G04:4,G05:10,G06:13,G07:['roach'],G08:9,G09:['queen','roach'],
 B01:['hydralisk','zergling'],B02:6,B03:10,B04:['ultralisk'],B05:1,B06:['hydralisk'],B07:['lurker'],B08:11,B09:2,
 P01:['ultralisk','zergling'],P02:['mutalisk'],P03:['brood_lord'],P04:7,P05:['aberration'],P06:['lurker'],
 N01:13,N02:['roach','hydralisk','zergling'],N03:['ultralisk','hydralisk'],N04:6,N05:['infestor','roach'],N06:['zergling','hydralisk'],N07:10,N08:2,N09:1,
 O01:['kerrigan'],O02:7,O03:['hydralisk'],
};
export function evolutionCardArt(id:EvolutionId){
 const card=EVOLUTION_BY_ID[id],m=motifs[card.short];
 if(typeof m==='number'){
  const url=assetUrl('ui.intermission.objects-zerg');return url?'<span class="imx-object" aria-hidden="true" style="background-image:url('+esc(url)+');background-position:'+m%4/3*100+'% '+Math.floor(m/4)/3*100+'%"></span>':'';
 }
 const painting=paintedArt(m[0],card.name,m.length,id,m);
 return painting||'<span class="evolution-unit-portrait" aria-hidden="true">'+icon('unit.'+m[0],card.name)+'</span>';
}
