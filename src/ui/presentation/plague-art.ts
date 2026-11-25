import {PLAGUE_BY_ID,type PlagueId,type PlagueShort} from '../../data/zerg-plague';
import {assetUrl} from '../../assets/manifest';
import {paintedArt} from './painted-art';
import {esc} from './reference-primitives';
const motifs:Record<PlagueShort,number|string[]>={
 W01:['zergling'],W02:['ultralisk'],W03:['roach'],W04:4,W05:['hydralisk'],W06:['baneling'],W07:13,W08:['zergling'],W09:['hydralisk'],
 G01:1,G02:6,G03:['baneling'],G04:['queen'],G05:10,G06:['roach'],G07:13,G08:1,G09:['roach'],
 B01:['infestor'],B02:9,B03:6,B04:['ultralisk'],B05:['mutalisk'],B06:1,B07:['hydralisk'],B08:['overseer'],B09:4,
 P01:13,P02:6,P03:['infestor'],P04:['aberration'],P05:['baneling'],P06:['roach'],
 N01:['ultralisk'],N02:6,N03:['viper'],N04:['infestor'],N05:['hydralisk','zergling'],N06:['mutalisk'],N07:13,N08:['ultralisk'],N09:['baneling'],
 O01:['queen'],O02:6,O03:['brood_lord','zerg_broodling'],
};
export function plagueCardArt(id:PlagueId){
 const card=PLAGUE_BY_ID[id],m=motifs[card.short];
 if(typeof m==='number'){
  const url=assetUrl('ui.intermission.objects-zerg');return url?'<span class="imx-object" aria-hidden="true" style="background-image:url('+esc(url)+');background-position:'+m%4/3*100+'% '+Math.floor(m/4)/3*100+'%"></span>':'';
 }
 const painting=paintedArt(m[0],card.name,m.length,id,m),url=assetUrl('unit.'+m[0]);
 return painting||(url?'<img alt="" class="swarm-unit-portrait" src="'+esc(url)+'">':'');
}
