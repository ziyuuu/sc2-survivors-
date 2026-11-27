import '../../src/ui/presentation/game-shell.css';
import {assetUrl} from '../../src/assets/manifest';
import {World} from '../../src/simulation/world';
import {buildCard, type BuildCardId, type BuildBranch} from '../../src/simulation/progression/build-progress';
import type {ExpeditionOfferEffect, ExpeditionReward} from '../../src/simulation/progression/expedition-drafts';
import {renderIntermission, IntermissionNavigation} from '../../src/ui/presentation/intermission';
import {mountIntermissionSkin} from '../../src/ui/intermission-skin/skin';
import {mountOverlayLayout} from '../../src/ui/presentation/overlay-layout';

const sets = {
  terran:[['armed','','armedSupport'],['doomsday','M-','doomsday'],['bio','BIO-','bio']],
  zerg:[['zerg-swarm','ZSW-','zergSwarm'],['zerg-evolution','EVO-','evolution'],['zerg-plague','ZPL-','plague']]
} as const;
const host=document.getElementById('interface')!,root=document.getElementById('overlay')!;
mountOverlayLayout(root,host);
let skin:ReturnType<typeof mountIntermissionSkin> | undefined;

export function showShelf(race:keyof typeof sets, tier:'W'|'G'|'B'|'P'|'N'|'O'|'common', main=0) {
  skin?.dispose();
  const w=new World({race,sandbox:true,waves:false,terrain:false,obstacles:[],seed:261126});
  w.start();w.endStage();w.rewardRound='random';w.wallet={minerals:9999,gas:9999};
  w.expedition.developmentBought=true;
  const groups=sets[race], [branch,prefix]=groups[main];
  const build=w.expedition.build!;
  const base={id:'common',offerId:'fixture/common',sold:false,name:'补充资源',description:'获得矿物',
    icon:'ui.minerals',rarity:'white',kind:'economy',value:'resource',minerals:0,gas:0,discount:0,
    baseMinerals:0,baseGas:0,expeditionWindow:w.stage,expeditionRound:'random',
    expeditionEffect:{kind:'resource',minerals:10,gas:0,fallback:false}} satisfies ExpeditionReward;
  if(tier==='N'||tier==='O') {
    const at=tier==='O'?12:3;
    build.main=branch;build.counts[branch]=at;
    if(tier==='O')build.orangeAt=at;
    build.milestones=[{id:branch+':'+at,branch,at,claimed:null,offers:['01','02','03'].map(n=>(prefix+tier+n) as BuildCardId)}];
  } else if(tier==='common') {
    w.rewards=[base];
  } else {
    if(tier==='P'){build.main=branch;build.counts[branch]=3;}
    if(tier==='G')w.expedition.freePurchasesRemaining=1;
    w.rewards=groups.map((group,i)=>{
      const [,pre,kind]=tier==='P'?groups[main]:group;
      const card=buildCard((pre+tier+(tier==='P'?String(i+1).padStart(2,'0'):'01')) as BuildCardId);
      const [minerals,gas]=card.price;
      return {...base,id:kind+'.'+card.id,offerId:'fixture/'+card.id,sold:tier==='B'&&i===1,
        name:card.name,kind:'buff',rarity:card.quality,minerals,gas,baseMinerals:minerals,baseGas:gas,
        expeditionEffect:{kind,cardId:card.id,expectedRank:0,expectedReserve:0} as ExpeditionOfferEffect} satisfies ExpeditionReward;
    });
  }
  root.innerHTML=renderIntermission(w,'',new IntermissionNavigation());
  skin=mountIntermissionSkin(root,()=>w,{assets:{resolve:key=>assetUrl('ui.intermission.'+key)}});
  return groups.map(g=>g[0]) as BuildBranch[];
}
