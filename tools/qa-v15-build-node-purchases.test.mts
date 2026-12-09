import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';
import test from 'node:test';
import {DOMParser,type Element} from '@xmldom/xmldom';
import {RunSession} from '../src/app/run-session';
import {campaignTerrain,chooseCampaignMap} from '../src/data/campaign-map';
import {HERO_IDS_BY_RACE} from '../src/data/heroes';
import {MVP_TALENTS} from '../src/data/mvp-talents';
import type {Race} from '../src/data/races';
import {RARITIES} from '../src/data/rewards';
import {isEvoId} from '../src/data/zerg-evolution';
import {readArchive,writeArchive} from '../src/persistence/archive';
import {pendingBuildChoice} from '../src/simulation/combat/armed-support';
import {draftContext,offerEligible} from '../src/simulation/expedition-economy';
import {FlatTerrain} from '../src/simulation/movement/flat-terrain';
import {buildCard,buildCardBranch,buildCardRank,type BuildBranch,type BuildCardId} from '../src/simulation/progression/build-progress';
import {drawExpeditionReinforcements,inspectShopWeights,type ExpeditionReward} from '../src/simulation/progression/expedition-drafts';
import {needsDonor} from '../src/simulation/progression/evolution-acquisition';
import {PermanentProfile} from '../src/simulation/progression/permanent-profile';
import {withSpecialTicket} from '../src/simulation/special-stages/tickets';
import {equipmentPurchasePrice} from '../src/simulation/starship/economy';
import {grantEquipment,newEquipmentAccount} from '../src/simulation/starship/inventory';
import {prepareEquipmentShelf} from '../src/simulation/starship/modules';
import {World} from '../src/simulation/world';
import {armedNodeViews} from '../src/ui/presentation/armed-cards';
import {catalogueCards,IntermissionNavigation,offerView,renderIntermission} from '../src/ui/presentation/intermission';

type Waiver='R07'|'R09'|null;
const routes=[
 ['terran','bio','BIO-W01'],['terran','armed','W01'],['terran','doomsday','M-W01'],
 ['zerg','zerg-swarm','ZSW-W01'],['zerg','zerg-evolution','EVO-W01'],['zerg','zerg-plague','ZPL-W01'],
 ['protoss','protoss-psionic','PSI-W01'],['protoss','protoss-unity','UNI-W01'],['protoss','protoss-archaeology','ARC-W01'],
] as const satisfies readonly (readonly [Race,BuildBranch,BuildCardId])[];

function newWorld(race:Race,permanentProfile=new PermanentProfile()){
 return new World({race,permanentProfile,seed:1209,waves:false,terrain:new FlatTerrain(),obstacles:[],equipmentAccount:newEquipmentAccount(1209)});
}
function shop(race:Race,waiver:Waiver|'product'=null,waves=false){
 const profile=new PermanentProfile();
 if(waiver==='R09'){
  const levels=Object.fromEntries(MVP_TALENTS.filter(n=>n.race===race&&n.line==='resources').map(n=>[n.id,n.maxRank]));
  assert.ok(profile.award('qa:resources',59,race));
  const quote=profile.previewTalentAllocation(race,0,levels);
  assert.ok(quote&&profile.commitTalentAllocation(quote,quote.expectedRevision));
 }
 const w=waves?new World({race,permanentProfile:profile,seed:1209,terrain:campaignTerrain(chooseCampaignMap(1209)),equipmentAccount:newEquipmentAccount(1209)}):newWorld(race,profile);
 if(waiver==='R07'||waiver==='product'){
  const template=waiver==='R07'?'module.unreasonable.4':'module.unreasonable.3';
  const item=grantEquipment(w.starship.account,{template,race,slot:'logistics'},'qa:unreasonable',{kind:'warehouse'});
  assert.ok(item.ok&&w.equipItem(item.value.id,'logistics').ok);
 }
 assert.ok(w.start(HERO_IDS_BY_RACE[race][0]));
 w.wallet={minerals:10000,gas:10000};
 w.stage=5;
 w.endStage();
 assert.ok(w.skipReward());
 return w;
}
const count=(w:World,branch:BuildBranch)=>w.expedition.build?.counts[branch]??0;
const archive=(w:World,run=w.captureRun())=>writeArchive({profile:w.permanentProfile.exportJSON(),run,equipment:run.starship?.runtime.account});
function restore(w:World,data=archive(w)){
 const copy=newWorld(w.expedition.race,w.permanentProfile);
 copy.restoreRun(readArchive(data).bundle.run!);
 assert.deepEqual(copy.wallet,w.wallet);
 return copy;
}
const roundtrip=(w:World)=>{
 const copy=restore(w);
 assert.deepEqual(copy.expedition.build,w.expedition.build);
 assert.deepEqual(copy.expedition.draftClaims,w.expedition.draftClaims);
 assert.deepEqual(copy.rewards,w.rewards);
 return copy;
};
function cardId(r:ExpeditionReward){
 const e=r.expeditionEffect;
 return 'cardId' in e?e.cardId:undefined;
}
const sum=(items:readonly {weight:number}[])=>items.reduce((total,x)=>total+x.weight,0);
const tiers=Object.keys(RARITIES);
function drawShelf(w:World,picks:readonly ((id:BuildCardId|undefined)=>boolean)[]){
 const ctx={...draftContext(w),currentOffers:[]};
 const used=new Set<string>();
 const draws=picks.map((pick,i)=>{
  const pool=inspectShopWeights(ctx,i===0).filter(c=>c.weight>0&&!used.has(c.group)).sort((a,b)=>tiers.indexOf(a.rarity)-tiers.indexOf(b.rarity));
  const index=pool.findIndex(c=>pick(inspectShopKey(c.id)));
  assert.ok(index>=0,`No desired offer in ${w.expedition.race} pool at slot ${i}`);
  const target=pool[index];
  used.add(target.group);
  return {id:target.id,roll:(sum(pool.slice(0,index))+target.weight/2)/sum(pool)};
 });
 const original=ctx.random;
 let draw=0;
 ctx.random=()=>draws[draw++]?.roll??original();
 const shelf=drawExpeditionReinforcements(ctx,true);
 assert.deepEqual(shelf.slice(0,draws.length).map(r=>r.id),draws.map(d=>d.id));
 w.rewards=shelf;
 return shelf;
}
const setShelf=(w:World,pick:(id:BuildCardId|undefined)=>boolean)=>drawShelf(w,[pick])[0];
function inspectShopKey(key:string):BuildCardId|undefined{
 const id=key.slice(key.lastIndexOf('.')+1) as BuildCardId;
 return buildCard(id)?id:undefined;
}
function nextOrdinary(w:World,branch:BuildBranch,id:BuildCardId|undefined){
 return !!id&&buildCardBranch(id)===branch&&!buildCardRank(w.expedition,id)&&(!isEvoId(id)||!needsDonor(id));
}
function buy(w:World,offer:ExpeditionReward,waiver:Waiver=null){
 const wallet={...w.wallet},ledger=w.expedition.draftClaims.length;
 assert.ok(w.choose(offer.offerId),offer.id);
 assert.deepEqual(offer.purchaseReceipt,{minerals:waiver?0:offer.minerals,gas:waiver?0:offer.gas,freeSource:waiver});
 assert.deepEqual(w.wallet,{minerals:wallet.minerals-(waiver?0:offer.minerals),gas:wallet.gas-(waiver?0:offer.gas)});
 assert.equal(w.expedition.draftClaims.length,ledger+1);
 assert.equal(w.choose(offer.offerId),false);
}
function claim(w:World,branch:BuildBranch,at:number,rarity:'purple'|'orange'){
 const node=pendingBuildChoice(w);
 assert.equal(node?.id,`${branch}:${at}`);
 assert.ok(node);
 const views=armedNodeViews(w);
 assert.equal(views.length,3);
 for(const view of views){
  assert.equal(view.rarity,rarity);
  assert.equal(view.action,'armed-node');
  assert.match(view.attrs??'',new RegExp(`data-milestone="${branch}:${at}"`));
 }
 const panel=renderIntermission(w,'',new IntermissionNavigation());
 assert.match(panel,rarity==='orange'?/选择橙色节点奖励/:/选择紫色节点奖励/);
 assert.ok(panel.includes(`${at} 点解锁 · 免费三选一 · 领取不增加构筑进度`));
 const wallet={...w.wallet},before=count(w,branch),ledger=[...w.expedition.draftClaims],revision=w.expedition.shopRevision;
 const id=node.offers.find(id=>!isEvoId(id)||!needsDonor(id));
 assert.ok(id);
 assert.equal(w.claimBuildChoice(node.id,revision-1,id),false);
 assert.ok(w.claimBuildChoice(node.id,revision,id),id);
 assert.equal(w.claimBuildChoice(node.id,revision,id),false);
 assert.equal(count(w,branch),before);
 assert.deepEqual(w.wallet,wallet);
 assert.deepEqual(w.expedition.draftClaims,ledger);
 assert.equal(armedNodeViews(w).length,0);
}

for(const [race,branch,white] of routes)test(branch+' legal ordinary purchases, repeated white, purple and orange through the HUD routes',()=>{
 let w=shop(race);
 const points:number[]=[];
 buy(w,setShelf(w,id=>id===white));
 points.push(count(w,branch));
 buy(w,setShelf(w,id=>id===white));
 assert.equal(buildCardRank(w.expedition,white),2);
 points.push(count(w,branch));
 for(let at=2;at<=12;at++){
  const offer=setShelf(w,id=>nextOrdinary(w,branch,id));
  assert.ok(cardId(offer));
  buy(w,offer);
  assert.equal(count(w,branch),at,offer.id);
  points.push(count(w,branch));
  if(at%3!==0){
   assert.equal(pendingBuildChoice(w),undefined);
   assert.equal(armedNodeViews(w).length,0);
   if(at===5)w=roundtrip(w);
   continue;
  }
  w=roundtrip(w);
  claim(w,branch,at,at===12?'orange':'purple');
  if(at===3)w=roundtrip(w);
  if(at===9)assert.equal(w.expedition.build?.orangeAt,12);
 }
 assert.deepEqual(points,[1,1,2,3,4,5,6,7,8,9,10,11,12]);
 assert.equal(w.expedition.build?.main,branch);
 assert.ok(w.expedition.build?.orange);
});

test('bio third paid card opens the first node; the remaining two on that shelf do not open another',()=>{
 const fixturePath=process.env.SC2_QA_BIO_ARCHIVE;
 const start=shop('terran',null,!!fixturePath);
 for(const id of ['BIO-W01','BIO-W02'] as const)buy(start,setShelf(start,card=>card===id));
 drawShelf(start,['BIO-W03','BIO-W06','BIO-W07'].map(id=>card=>card===id));
 const raw=archive(start);
 const w=newWorld('terran');
 const session=new RunSession(w,null,{run:null,savedAt:0,notice:''});
 const load=session.prepareLoad(raw);
 assert.equal(load.source,'import');
 assert.ok(session.commitLoad(load.id,'ready','ready'),session.message);
 const shelf=w.rewards as ExpeditionReward[];
 assert.deepEqual(shelf.map(cardId),['BIO-W03','BIO-W06','BIO-W07']);
 assert.equal(count(w,'bio'),2);
 for(const [index,offer] of shelf.entries()){
  buy(w,offer);
  assert.equal(count(w,'bio'),index+3);
  if(index===0)claim(w,'bio',3,'purple');
  else assert.equal(pendingBuildChoice(w),undefined);
 }
 // Ordinary purple stays on the paid shelf and advances only when bought.
 const ordinaryPurple=setShelf(w,id=>nextOrdinary(w,'bio',id)&&!!id&&buildCard(id).quality==='purple');
 const view=offerView(w,ordinaryPurple);
 assert.equal(view.rarity,'purple');
 assert.equal(view.action,'reward');
 assert.equal(view.ordinaryBranch,'bio');
 assert.equal(view.free,false);
 assert.equal(armedNodeViews(w).length,0);
 buy(w,ordinaryPurple);
 claim(w,'bio',6,'purple');
 if(fixturePath)writeFileSync(fixturePath,raw,{flag:'wx'});
});

test('one zero-priced ordinary card and two paid cards can follow the first purple node',()=>{
 const w=shop('terran','product');
 for(const id of ['BIO-W01','BIO-W02','BIO-W03'] as const){
  const page=drawShelf(w,[card=>card===id]);
  w.starship.account.rng=33;
  prepareEquipmentShelf(w,page,r=>offerEligible(w,r));
  assert.ok(page[0].minerals+page[0].gas>0);
  buy(w,page[0]);
 }
 claim(w,'bio',3,'purple');
 const shelf=drawShelf(w,['BIO-W06','BIO-W07','BIO-W09'].map(id=>card=>card===id));
 w.starship.account.rng=1; // The real shelf generator rolls its free product into the first slot.
 prepareEquipmentShelf(w,shelf,r=>offerEligible(w,r));
 assert.deepEqual(shelf.map(r=>r.minerals+r.gas===0),[true,false,false]);
 for(const [index,r] of shelf.entries()){
  assert.equal(offerView(w,r).action,'reward');
  buy(w,r);
  assert.equal(count(w,'bio'),4+index);
  assert.equal(pendingBuildChoice(w)?.at,index===2?6:undefined);
 }
 claim(w,'bio',6,'purple');
});

for(const waiver of ['R07','R09'] as const)test(`bio ${waiver}: a waived ordinary shop order is one receipt and one progress point`,()=>{
 let w=shop('terran',waiver);
 const atOne=setShelf(w,id=>id==='BIO-W01');
 assert.equal(offerView(w,atOne).action,'reward');
 buy(w,atOne,waiver);
 assert.equal(count(w,'bio'),1);
 w=roundtrip(w);
 if(waiver==='R09'){
  buy(w,setShelf(w,id=>id==='BIO-W02'),waiver);
  assert.equal(count(w,'bio'),2);
 }
 for(let at=count(w,'bio')+1;at<=6;at++){
  buy(w,setShelf(w,id=>nextOrdinary(w,'bio',id)));
  assert.equal(count(w,'bio'),at);
  if(at===3||at===6)claim(w,'bio',at,'purple');
  else assert.equal(pendingBuildChoice(w),undefined);
 }
});

test('legacy two-choice deferred node at four ordinary purchases resumes at four',()=>{
 let w=shop('terran');
 for(let at=1;at<=3;at++)buy(w,setShelf(w,id=>nextOrdinary(w,'armed',id)));
 const first=pendingBuildChoice(w)!;
 const oldPair=first.offers.slice(0,2);
 claim(w,'armed',3,'purple');
 buy(w,setShelf(w,id=>nextOrdinary(w,'armed',id)));
 const old=w.captureRun(),b=old.state.expedition.build!,m=b.milestones[0];
 assert.equal(b.counts.armed,4);
 assert.ok(m.claimed&&old.state.expedition.support.armed);
 delete old.state.expedition.support.armed.ranks[m.claimed as keyof typeof old.state.expedition.support.armed.ranks];
 m.claimed=null;
 m.offers=oldPair;
 m.deferredWindow=w.draftWindowId;
 b.main=null;
 w=restore(w,archive(w,old));
 assert.deepEqual(pendingBuildChoice(w)?.offers.slice(0,2),oldPair);
 assert.equal(pendingBuildChoice(w)?.deferredWindow,undefined);
 claim(w,'armed',3,'purple');
 for(const at of [5,6]){
  buy(w,setShelf(w,id=>nextOrdinary(w,'armed',id)));
  assert.equal(count(w,'armed'),at);
  assert.equal(pendingBuildChoice(w)?.at,at===6?6:undefined);
 }
});

function shopDom(w:World,offer?:ExpeditionReward){
 const nav=new IntermissionNavigation();
 if(offer)nav.push({page:'offer',id:offer.offerId});
 return new DOMParser().parseFromString('<html><body>'+renderIntermission(w,'',nav)+'</body></html>','text/html');
}
function withClass(elements:Iterable<Element>,name:string){
 return [...elements].find(el=>el.getAttribute('class')?.split(/\s+/).includes(name));
}
function offerArticle(w:World,quote:ExpeditionReward){
 const article=[...shopDom(w).getElementsByTagName('article')].find(el=>el.getAttribute('data-card-id')===quote.offerId);
 assert.ok(article);
 return article;
}
function checkWaivedOffer(w:World,quote:ExpeditionReward){
 const article=offerArticle(w,quote);
 const action=withClass(article.getElementsByTagName('button'),'im-card-action');
 assert.ok(action);
 assert.equal(action.getAttribute('data-action'),'reward');
 assert.equal(action.textContent,'免单购买');
 assert.equal(action.hasAttribute('disabled'),false);
 assert.doesNotMatch(article.getAttribute('class')??'',/im-short/);
 const detail=withClass(shopDom(w,quote).getElementsByTagName('*'),'im-detail-dialog');
 assert.ok(detail);
 assert.equal(withClass(detail.getElementsByTagName('*'),'im-detail-price')?.textContent,'00');
 assert.equal(withClass(detail.getElementsByTagName('*'),'purchase-shortfall'),undefined);
 const confirm=[...detail.getElementsByTagName('button')].find(el=>el.getAttribute('data-action')==='reward');
 assert.ok(confirm);
 assert.equal(confirm.textContent,'免单购买');
 assert.equal(confirm.hasAttribute('disabled'),false);
 assert.equal(confirm.getAttribute('data-id'),quote.offerId);
}

test('shop display: zero-wallet R07 purple purchase and node reward use distinct native controls',()=>{
 const fixturePath=process.env.SC2_QA_BIO_WAIVER_ARCHIVE;
 const start=shop('terran','R07',!!fixturePath);
 for(const [i,id] of ['BIO-W01','BIO-W02','BIO-W03','BIO-W06','BIO-W07'].entries()){
  buy(start,setShelf(start,card=>card===id),i===0?'R07':null);
  if(i===2)claim(start,'bio',3,'purple');
 }
 assert.ok(start.reroll()); // The next real page grants a fresh equipment waiver.
 const purple=setShelf(start,id=>id==='BIO-P01');
 assert.equal(purple.rarity,'purple');
 assert.ok(purple.minerals>0&&purple.gas>0);
 start.wallet={minerals:0,gas:0};
 const raw=archive(start);
 const w=newWorld('terran');
 const session=new RunSession(w,null,{run:null,savedAt:0,notice:''});
 const load=session.prepareLoad(raw);
 assert.ok(session.commitLoad(load.id,'ready','ready'),session.message);
 const quote=w.rewards.find(r=>r.offerId===purple.offerId) as ExpeditionReward;
 assert.equal(equipmentPurchasePrice(w,quote).firstFree,true);
 assert.equal(count(w,'bio'),5);
 checkWaivedOffer(w,quote);
 buy(w,quote,'R07');
 assert.equal(count(w,'bio'),6);
 const shopReceipts=[...w.starship.account.run!.receipts];
 const screen=shopDom(w);
 const heading=screen.getElementsByTagName('h1')[0];
 assert.match(heading.textContent??'',/节点奖励/);
 const footer=screen.getElementsByTagName('footer')[0].textContent??'';
 assert.match(footer,/6 点解锁/);
 assert.match(footer,/免费三选一/);
 assert.match(footer,/领取不增加构筑进度/);
 claim(w,'bio',6,'purple');
 assert.deepEqual([...w.starship.account.run!.receipts],shopReceipts);
 const sold=offerArticle(w,quote);
 assert.equal(withClass(sold.getElementsByTagName('button'),'im-card-action')?.textContent,'已获得');
 assert.equal(withClass(sold.getElementsByTagName('*'),'im-card-price')?.textContent,'00');
 if(fixturePath)writeFileSync(fixturePath,raw,{flag:'wx'});
});

for(const waiver of ['R09','product'] as const)test(`shop display: ${waiver} ordinary purchase uses its effective price in both routes`,()=>{
 const w=shop('terran',waiver);
 const quote=setShelf(w,id=>id==='BIO-W01');
 if(waiver==='product'){
  w.starship.account.rng=1;
  prepareEquipmentShelf(w,w.rewards,r=>offerEligible(w,r));
  assert.equal(quote.minerals+quote.gas,0);
 }
 w.wallet={minerals:0,gas:0};
 checkWaivedOffer(w,quote);
 buy(w,quote,waiver==='R09'?'R09':null);
 assert.equal(count(w,'bio'),1);
});

test('shop display: the armed catalogue describes the lock when the first branch reaches three points',()=>{
 const card=catalogueCards(shop('terran')).find(c=>c.armedId==='N01');
 assert.ok(card);
 assert.match(card.detail,/率先达到 3 点.*锁定为主分支/);
 assert.doesNotMatch(card.detail,/首次领取确定主分支/);
});

test('shop display: first purple reward shows the real threshold and leaves unused talent waivers intact',()=>{
 const w=shop('terran','R09');
 for(const id of ['BIO-W01','BIO-W02'] as const)buy(w,setShelf(w,card=>card===id),'R09');
 assert.ok(w.finishIntermission());
 w.endStage();
 assert.ok(w.skipReward());
 const quote=setShelf(w,id=>id==='BIO-W03');
 buy(w,quote,'R09');
 assert.equal(w.expedition.freePurchasesRemaining,1);
 const dom=shopDom(w);
 assert.match(dom.getElementsByTagName('h1')[0].textContent??'',/紫色节点奖励/);
 assert.match(dom.getElementsByTagName('footer')[0].textContent??'',/3 点解锁.*领取不增加构筑进度/);
 claim(w,'bio',3,'purple');
 assert.equal(w.expedition.freePurchasesRemaining,1);
});

test('shop display: after the waiver, paid cards still need funds and a genuinely waived white repeat still adds zero',()=>{
 const w=shop('terran','R07');
 const [first,second]=drawShelf(w,['BIO-W01','BIO-W02'].map(id=>card=>card===id));
 w.wallet={minerals:0,gas:0};
 buy(w,first,'R07');
 const article=offerArticle(w,second);
 const action=withClass(article.getElementsByTagName('button'),'im-card-action');
 assert.ok(action?.hasAttribute('disabled'));
 assert.equal(action.textContent,'购买');
 const detail=withClass(shopDom(w,second).getElementsByTagName('*'),'im-detail-dialog');
 assert.ok(detail);
 assert.equal(withClass(detail.getElementsByTagName('*'),'purchase-shortfall')?.textContent,'资源不足');
 assert.equal(w.choose(second.offerId),false);
 w.wallet={minerals:1000,gas:1000};
 assert.ok(w.reroll());
 const repeat=setShelf(w,id=>id==='BIO-W01');
 w.wallet={minerals:0,gas:0};
 checkWaivedOffer(w,repeat);
 buy(w,repeat,'R07');
 assert.equal(count(w,'bio'),1);
});

test('shop display: a special ticket keeps its free claim and leaves both ordinary purchase waivers available',()=>{
 const w=shop('terran','R09');
 w.specialStages.ticket={stage:w.stage+1,kind:'resources',claimed:false};
 w.specialStages.offerChecked=w.stage+1;
 w.rewards=withSpecialTicket(w,w.rewards);
 const quote=w.rewards.find(r=>r.id.startsWith('special-ticket.')) as ExpeditionReward;
 assert.ok(quote);
 const article=offerArticle(w,quote);
 const label=withClass(article.getElementsByTagName('button'),'im-card-action')?.textContent;
 assert.equal(label,'免费领取');
 assert.ok(w.choose(quote.offerId));
 assert.equal(w.expedition.freePurchasesRemaining,2);
 assert.equal(count(w,'bio'),0);
});
