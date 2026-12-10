import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import test from 'node:test';
import {pathToFileURL} from 'node:url';
import {DOMParser,type Element} from '@xmldom/xmldom';
import {RunSession} from '../src/app/run-session';
import {campaignTerrain,chooseCampaignMap} from '../src/data/campaign-map';
import {HERO_IDS_BY_RACE,type HeroId} from '../src/data/heroes';
import {MVP_TALENTS} from '../src/data/mvp-talents';
import type {Race} from '../src/data/races';
import {RARITIES} from '../src/data/rewards';
import {BIO_CARDS} from '../src/data/terran-bio';
import {isEvoId} from '../src/data/zerg-evolution';
import {readArchive,writeArchive} from '../src/persistence/archive';
import {pendingBuildChoice} from '../src/simulation/combat/armed-support';
import {draftContext,offerEligible} from '../src/simulation/expedition-economy';
import {FlatTerrain} from '../src/simulation/movement/flat-terrain';
import {buildCard,buildCardBranch,buildCardRank,buildOrangeClaims,type BuildBranch,type BuildCardId} from '../src/simulation/progression/build-progress';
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
function shop(race:Race,waiver:Waiver|'product'=null,waves=false,stage=5){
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
 w.stage=stage;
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
function claim(w:World,branch:BuildBranch,at:number,rarity:'purple'|'orange',selected?:BuildCardId,hero?:HeroId,next?:string){
 const node=pendingBuildChoice(w);
 const milestone=rarity==='orange'&&at!==w.expedition.build?.orangeAt?`${branch}:orange:${at}`:`${branch}:${at}`;
 assert.equal(node?.id,milestone);
 assert.ok(node);
 const views=armedNodeViews(w);
 assert.equal(views.length,node.offers.length);
 for(const view of views){
  assert.equal(view.rarity,rarity);
  assert.equal(view.action,'armed-node');
  assert.ok(view.attrs?.includes(`data-milestone="${milestone}"`));
 }
 const panel=renderIntermission(w,'',new IntermissionNavigation());
 assert.match(panel,rarity==='orange'?/选择橙色节点奖励/:/选择紫色节点奖励/);
 assert.ok(panel.includes(`${at} 点解锁`));
 assert.ok(panel.includes('领取不增加构筑进度'));
 const wallet={...w.wallet},before=count(w,branch),ledger=[...w.expedition.draftClaims],revision=w.expedition.shopRevision;
 const id=selected??node.offers.find(id=>!isEvoId(id)||!needsDonor(id));
 assert.ok(id);
 assert.equal(w.claimBuildChoice(node.id,revision-1,id),false);
 assert.ok(w.claimBuildChoice(node.id,revision,id,hero),id);
 assert.equal(w.claimBuildChoice(node.id,revision,id),false);
 assert.equal(count(w,branch),before);
 assert.deepEqual(w.wallet,wallet);
 assert.deepEqual(w.expedition.draftClaims,ledger);
 assert.equal(pendingBuildChoice(w)?.id,next);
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

function advanceBranch(w:World,branch:BuildBranch,to:number){
 for(let at=count(w,branch)+1;at<=to;at++){
  const offer=setShelf(w,id=>{
   if(!id||buildCardBranch(id)!==branch||isEvoId(id)&&needsDonor(id))return false;
   return buildCard(id).purchase!=='white-rank'||!buildCardRank(w.expedition,id);
  });
  buy(w,offer);
  assert.equal(count(w,branch),at);
  if(at===3||at===6||at===9)claim(w,branch,at,'purple');
 }
}
function oracleOrangeIds(white:BuildCardId){
 return [1,2,3].map(i=>white.replace(/W01$/,`O0${i}`) as BuildCardId);
}

for(const [race,branch,white] of routes)test(`orange follow-up: ${branch} offers three, two, one and keeps all three distinct receipts`,()=>{
 let w=shop(race);
 if(branch==='zerg-evolution'||branch==='zerg-swarm')assert.ok(w.acquireHero(HERO_IDS_BY_RACE.zerg[0]));
 advanceBranch(w,branch,11);
 assert.equal(w.expedition.build?.orangeAt,12);
 assert.equal(pendingBuildChoice(w),undefined);
 w=roundtrip(w);
 advanceBranch(w,branch,12);
 const expected=oracleOrangeIds(white);
 const frozenOffers=pendingBuildChoice(w)?.offers;
 assert.ok(frozenOffers);
 assert.deepEqual([...frozenOffers].sort(),expected);
 assert.equal(w.finishIntermission(),false);
 assert.equal(w.reroll(),false);
 const frozen=archive(w);
 for(const id of expected){
  const alternate=restore(w,frozen);
  assert.deepEqual(pendingBuildChoice(alternate)?.offers,frozenOffers);
  assert.equal(armedNodeViews(alternate).filter(c=>c.rarity==='orange'&&!c.locked).length,3);
  claim(alternate,branch,12,'orange',id);
  assert.equal(alternate.expedition.build?.orange,id);
  for(const other of expected){
   assert.equal(buildCardRank(alternate.expedition,other),Number(other===id));
   assert.equal(alternate.claimBuildChoice(`${branch}:12`,alternate.expedition.shopRevision,other),false);
  }
  const reloaded=roundtrip(alternate);
  assert.equal(reloaded.expedition.build?.orange,id);
  assert.equal(pendingBuildChoice(reloaded),undefined);
  if(id===expected[0])w=reloaded;
 }
 for(const at of [15,18,21,24]){
  advanceBranch(w,branch,at);
  if(at<=18){
   const selected=expected[at===15?1:2];
   const node=pendingBuildChoice(w)!;
   assert.deepEqual([...node.offers].sort(),expected.slice(at===15?1:2));
   assert.equal(w.finishIntermission(),false);
   assert.equal(w.reroll(),false);
   w=roundtrip(w);
   claim(w,branch,at,'orange',selected);
   assert.equal(buildCardRank(w.expedition,selected),1);
   assert.deepEqual(buildOrangeClaims(w.expedition.build),expected.slice(0,at===15?2:3));
  }else if(race==='terran'){
   assert.ok(pendingBuildChoice(w)?.offers.every(id=>buildCard(id).purchase==='node'));
   w=roundtrip(w);
   claim(w,branch,at,'purple');
  }else assert.equal(pendingBuildChoice(w),undefined);
  assert.equal(w.expedition.build?.orange,expected[0]);
  w=roundtrip(w);
 }
 assert.deepEqual(w.expedition.build?.milestones.map(m=>m.at),race==='terran'?[3,6,9,12,21,24]:[3,6,9,12]);
 assert.deepEqual(w.expedition.build?.extraOrange?.map(m=>m.at),[15,18]);
});

test('orange follow-up: Evolution shows three choices with two claimable until a hero is available',()=>{
 const w=shop('zerg');
 advanceBranch(w,'zerg-evolution',12);
 assert.equal(w.heroes.size,0);
 const m=pendingBuildChoice(w)!;
 assert.deepEqual(m.offers,['EVO-O01','EVO-O02','EVO-O03']);
 const before=archive(w);
 const empty=restore(w,before);
 assert.deepEqual(armedNodeViews(empty).map(c=>[c.evolutionId,!!c.locked]),[['EVO-O01',false],['EVO-O02',true],['EVO-O03',false]]);
 const disabled=[...shopDom(empty).getElementsByTagName('button')].find(b=>b.getAttribute('data-action')==='armed-node'&&b.getAttribute('data-node')==='EVO-O02');
 assert.ok(disabled?.hasAttribute('disabled'));
 const revision=empty.expedition.shopRevision;
 assert.equal(empty.claimBuildChoice(m.id,revision,'EVO-O02'),false);
 assert.equal(empty.expedition.shopRevision,revision);
 for(const choice of ['EVO-O01','EVO-O03'] as const)claim(restore(w,before),'zerg-evolution',12,'orange',choice);
 const staffed=restore(w,before),[first,second]=HERO_IDS_BY_RACE.zerg;
 assert.ok(staffed.acquireHero(first));
 assert.ok(staffed.acquireHero(second));
 const staffedRevision=staffed.expedition.shopRevision;
 assert.equal(staffed.claimBuildChoice(m.id,staffedRevision,'EVO-O02'),false);
 assert.equal(staffed.expedition.shopRevision,staffedRevision);
 claim(staffed,'zerg-evolution',12,'orange','EVO-O02',second);
 assert.deepEqual([...roundtrip(staffed).heroes.keys()],[second]);
});

test('orange follow-up: Swarm can claim the hero twin before its first hero and keeps the right on import',()=>{
 let w=shop('zerg');
 advanceBranch(w,'zerg-swarm',12);
 assert.equal(w.heroes.size,0);
 claim(w,'zerg-swarm',12,'orange','ZSW-O01');
 w=roundtrip(w);
 assert.ok(w.expedition.zergSwarm?.twin);
 assert.equal(w.expedition.zergSwarm.twin.hero,undefined);
 const hero=HERO_IDS_BY_RACE.zerg[0];
 assert.ok(w.acquireHero(hero));
 assert.ok(w.finishIntermission());
 w.paused=false;
 w.advance(1/30);
 assert.equal(w.expedition.zergSwarm.twin.hero,hero);
});

test('orange follow-up: a reconstructed historical paid orange stays owned and keeps its receipt',()=>{
 const w=shop('terran');
 advanceBranch(w,'armed',9);
 w.wallet.minerals-=325;
 w.wallet.gas-=140;
 const old=w.captureRun(),build=old.state.expedition.build!,armed=old.state.expedition.support.armed!;
 delete build.orangeAt;
 build.orange='O02';
 armed.ranks.O02=1;
 armed.purchases.push({offerId:'old-paid-O02',cardId:'O02',rank:1,progress:0});
 let copy=restore(w,archive(w,old));
 assert.equal(copy.expedition.build?.orange,'O02');
 assert.equal(copy.expedition.build?.orangeAt,undefined);
 advanceBranch(copy,'armed',15);
 assert.equal(buildCardRank(copy.expedition,'O02'),1);
 assert.equal(copy.expedition.support.armed?.purchases.filter(r=>r.cardId==='O02').length,1);
 assert.deepEqual(pendingBuildChoice(copy)?.offers,['O01','O03']);
 claim(copy,'armed',15,'orange','O01');
 copy=roundtrip(copy);
 assert.equal(copy.expedition.build?.orange,'O02');
 assert.equal(pendingBuildChoice(copy),undefined);
});

test('orange follow-up: an older third purple held until ten points sets orange at thirteen',()=>{
 const w=shop('terran');
 advanceBranch(w,'armed',10);
 const old=w.captureRun(),build=old.state.expedition.build!,armed=old.state.expedition.support.armed!;
 const third=build.milestones.find(m=>m.at===9)!;
 const selected=third.claimed as keyof typeof armed.ranks;
 assert.ok(selected);
 if((armed.nodeReserves[selected]??0)>0)armed.nodeReserves[selected]!--;
 else delete armed.ranks[selected];
 delete build.orangeAt;
 third.claimed=null;
 third.offers=third.offers.slice(0,2);
 third.deferredWindow=w.draftWindowId;
 let copy=restore(w,archive(w,old));
 assert.equal(count(copy,'armed'),10);
 claim(copy,'armed',9,'purple');
 assert.equal(copy.expedition.build?.orangeAt,13);
 advanceBranch(copy,'armed',12);
 assert.equal(pendingBuildChoice(copy),undefined);
 copy=roundtrip(copy);
 advanceBranch(copy,'armed',13);
 claim(copy,'armed',13,'orange','O01');
 assert.equal(roundtrip(copy).expedition.build?.orange,'O01');
});

function legacyBio34(waves=false,withTerranHero=false){
 const w=shop('terran',null,waves,17);
 if(withTerranHero)assert.ok(w.acquireHero('raynor'));
 advanceBranch(w,'bio',12);
 claim(w,'bio',12,'orange','BIO-O02');
 const old=w.captureRun(),b=old.state.expedition.build!,bio=old.state.expedition.bio!;
 delete b.orangeCombatTicks; // This historical archive predates the four new combat clocks.
 const nodes=BIO_CARDS.filter(c=>c.purchase==='node').map(c=>c.id);
 for(const at of [15,18,21,24,27,30,33]){
  const chosen=nodes.find(id=>!bio.ranks[id])??nodes.find(id=>(bio.nodeReserves[id]??0)<2)!;
  assert.ok(chosen);
  const offers=[chosen,...nodes.filter(id=>id!==chosen).slice(0,2)];
  b.milestones.push({id:`bio:${at}`,at,branch:'bio',offers,claimed:chosen});
  if(bio.ranks[chosen])bio.nodeReserves[chosen]=(bio.nodeReserves[chosen]??0)+1;
  else bio.ranks[chosen]=1;
 }
 for(const card of BIO_CARDS){
  if(card.purchase==='node'||card.purchase==='orange'||['BIO-W04','BIO-W08','BIO-G05','BIO-G08'].includes(card.id))continue;
  const limit=card.purchase==='white-rank'?1:card.maxRank;
  for(let rank=(bio.ranks[card.id]??0)+1;rank<=limit&&b.counts.bio!<34;rank++){
   bio.ranks[card.id]=rank;
   bio.purchases.push({cardId:card.id,offerId:`historic:${card.id}:${rank}`,rank,progress:1});
   b.counts.bio!++;
  }
 }
 assert.equal(b.counts.bio,34);
 assert.equal(bio.purchases.filter(p=>p.progress===1).length,34);
 assert.equal(b.extraOrange,undefined);
 return {w,old};
}

async function reopenInV22(sourceRoot:string,current:World){
 const moduleUrl=(file:string)=>pathToFileURL(resolve(sourceRoot,'src',file)).href;
 const {World:OldWorld}=await import(moduleUrl('simulation/world.ts')) as typeof import('../src/simulation/world');
 const {RunSession:OldSession}=await import(moduleUrl('app/run-session.ts')) as typeof import('../src/app/run-session');
 const {readArchive:oldRead}=await import(moduleUrl('persistence/archive.ts')) as typeof import('../src/persistence/archive');
 const old=new OldWorld({race:'terran',seed:1209,waves:false,terrain:false,obstacles:[],equipmentAccount:newEquipmentAccount(1209)});
 const session=new OldSession(old,null,{run:null,savedAt:0,notice:''});
 const mixed=current.captureRun();
 mixed.state.expedition.build!.orangeCombatTicks={'BIO-O02':450};
 const preview=session.prepareLoad(archive(current,mixed));
 assert.ok(session.commitLoad(preview.id,'ready','ready'),session.message);
 for(const [i,id] of (['BIO-O01','BIO-O03'] as const).entries()){
  assert.ok(old.claimBuildChoice('bio:orange:'+(15+3*i),old.expedition.shopRevision,id));
  const returned=session.exportJSON();
  const before=oldRead(returned).bundle.run!.state.expedition.build!;
  assert.deepEqual({...before.orangeCombatTicks},{'BIO-O02':450});
  const live=newWorld('terran'),updated=new RunSession(live,null,{run:null,savedAt:0,notice:''});
  const load=updated.prepareLoad(returned);
  assert.ok(updated.commitLoad(load.id,'ready','ready'),updated.message);
  assert.deepEqual(live.expedition.build!.orangeCombatTicks,
   i===0?{'BIO-O02':450,'BIO-O01':0}:{'BIO-O02':450,'BIO-O01':0,'BIO-O03':0});
  assert.deepEqual(buildOrangeClaims(live.expedition.build),['BIO-O02','BIO-O01','BIO-O03'].slice(0,i+2));
  assert.deepEqual(live.expedition.build!.milestones,structuredClone(before.milestones));
  assert.deepEqual(old.expedition.bio!.purchases,live.expedition.bio!.purchases);
  assert.equal(live.heroes.get('kerrigan')?.entityId,old.heroes.get('kerrigan')?.entityId);
  console.log('v22 orange return',JSON.stringify({claimed:id,oldClocks:before.orangeCombatTicks,newClocks:live.expedition.build!.orangeCombatTicks}));
 }
}

test('orange follow-up: a complete 34-point BIO history keeps every paid and purple receipt and backfills two oranges',async()=>{
 const growthFixture=process.env.SC2_QA_BIO_GROWTH_ARCHIVE;
 const fixturePath=growthFixture??process.env.SC2_QA_BIO_LEGACY_ORANGE_ARCHIVE;
 const {w,old}=legacyBio34(!!fixturePath,!!growthFixture);
 const oldBuild=old.state.expedition.build!,oldBio=old.state.expedition.bio!;
 const raw=archive(w,old);
 const live=newWorld('terran');
 const session=new RunSession(live,null,{run:null,savedAt:0,notice:''});
 const load=session.prepareLoad(raw);
 assert.ok(session.commitLoad(load.id,'ready','ready'),session.message);
 const originalBodies=[...live.entities.keys()];
 const queen=live.heroes.get('kerrigan');
 assert.ok(queen&&queen.entityId!==null);
 assert.deepEqual(buildOrangeClaims(live.expedition.build),['BIO-O02']);
 assert.deepEqual(pendingBuildChoice(live)?.offers,['BIO-O01','BIO-O03']);
 assert.deepEqual(live.expedition.build?.orangeCombatTicks,{'BIO-O02':0});
 if(process.env.SC2_QA_V22_ORANGE_SOURCE)await reopenInV22(process.env.SC2_QA_V22_ORANGE_SOURCE,live);
 assert.deepEqual(live.expedition.build?.milestones,oldBuild.milestones);
 assert.deepEqual([...restore(w,raw).entities.keys()],originalBodies);
 const liveBefore=archive(live);
 const resumed=restore(live,liveBefore);
 assert.equal(pendingBuildChoice(resumed)?.id,'bio:orange:15');
 claim(resumed,'bio',15,'orange','BIO-O01',undefined,'bio:orange:18');
 assert.deepEqual([...resumed.entities.keys()],originalBodies);
 assert.deepEqual(resumed.heroes.get('kerrigan'),queen);
 assert.deepEqual(pendingBuildChoice(resumed)?.offers,['BIO-O03']);
 assert.equal(resumed.claimBuildChoice('bio:orange:15',resumed.expedition.shopRevision,'BIO-O03'),false);
 const third=roundtrip(resumed);
 claim(third,'bio',18,'orange','BIO-O03');
 const done=roundtrip(third);
 assert.equal(count(done,'bio'),34);
 assert.deepEqual(buildOrangeClaims(done.expedition.build),['BIO-O02','BIO-O01','BIO-O03']);
 assert.deepEqual(done.expedition.build?.milestones,oldBuild.milestones);
 assert.deepEqual(done.expedition.bio?.purchases,oldBio.purchases);
 assert.deepEqual(done.expedition.bio?.nodeReserves,oldBio.nodeReserves);
 assert.deepEqual(done.heroes.get('kerrigan'),queen);
 assert.equal(done.claimBuildChoice('bio:orange:18',done.expedition.shopRevision,'BIO-O03'),false);
 assert.equal(pendingBuildChoice(done),undefined);
 const invalid=done.captureRun();
 invalid.state.expedition.build!.extraOrange![1].claimed='BIO-O02';
 assert.throws(()=>readArchive(archive(done,invalid)),/追加橙节点选择无效/);
 if(fixturePath)writeFileSync(fixturePath,raw,{flag:'wx'});
});

test('orange follow-up: a frozen historical purple quote is settled before backfilled oranges',()=>{
 const {w,old}=legacyBio34(),b=old.state.expedition.build!,bio=old.state.expedition.bio!;
 const frozen=b.milestones.at(-1)!;
 const previous=frozen.claimed!;
 assert.ok(previous.startsWith('BIO-'));
 const id=previous as keyof typeof bio.ranks;
 if((bio.nodeReserves[id]??0)>0)bio.nodeReserves[id]!--;
 else delete bio.ranks[id];
 frozen.claimed=null;
 const restored=restore(w,archive(w,old));
 assert.deepEqual(pendingBuildChoice(restored)?.offers,frozen.offers);
 claim(restored,'bio',33,'purple',undefined,undefined,'bio:orange:15');
 assert.deepEqual(pendingBuildChoice(restored)?.offers,['BIO-O01','BIO-O03']);
});

test('orange follow-up: a sole unavailable Evolution reward neither blocks the shop nor loses its frozen offer',()=>{
 const w=shop('zerg');
 advanceBranch(w,'zerg-evolution',12);
 claim(w,'zerg-evolution',12,'orange','EVO-O01');
 advanceBranch(w,'zerg-evolution',15);
 claim(w,'zerg-evolution',15,'orange','EVO-O03');
 advanceBranch(w,'zerg-evolution',18);
 assert.equal(w.heroes.size,0);
 assert.equal(pendingBuildChoice(w),undefined);
 assert.deepEqual(w.expedition.build?.extraOrange?.at(-1)?.offers,['EVO-O02']);
 const saved=roundtrip(w);
 assert.equal(pendingBuildChoice(saved),undefined);
 assert.ok(saved.reroll());
 advanceBranch(saved,'zerg-evolution',20);
 assert.ok(saved.finishIntermission());
 saved.endStage();
 assert.ok(saved.skipReward());
 const hero=HERO_IDS_BY_RACE.zerg[0];
 assert.ok(saved.acquireHero(hero));
 claim(saved,'zerg-evolution',18,'orange','EVO-O02',hero);
 assert.deepEqual(buildOrangeClaims(roundtrip(saved).expedition.build),['EVO-O01','EVO-O03','EVO-O02']);
});
