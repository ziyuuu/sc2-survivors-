import {revivePlagueQueen} from '../simulation/combat/plague-orange';
import {chooseDonor} from './presentation/evolution-donor';
import {isEvoId} from '../data/zerg-evolution';
import {needsDonor} from '../simulation/progression/evolution-acquisition';
import {guided} from '../simulation/tutorial/guided';
import {productionGroupJob} from '../simulation/production-queries';
import {abortSpecialPreparation} from '../simulation/special-stages/bridge';
import {beginSpecialStage,enterSpecialTicket,quitSpecialStage} from '../simulation/special-stages/runtime';
import {collectSpecialRewards} from '../simulation/special-stages/rewards';
import {SPECIAL_STAGE_NAMES} from '../simulation/special-stages/state';
import {specialOverlay} from './hud/special-stages';
import {requestFunAttack} from '../simulation/encounters/expanded';
import {randomMissionMarkup} from './hud/random-mission';
import {FieldInteractions} from './hud/field-interactions';
import {productionGroups} from '../simulation/building/expedition';
import {activeGroupOutputs,type PlacementDraft} from '../simulation/building/rules';
import {NativeHudShell} from './native-hud/shell';
import {renderRunTalents} from './native-hud/run-talents';
import {romanStage} from './native-hud/numbers';
import {renderSkins} from './native-hud/skins';
import {mountOverlayLayout} from './presentation/overlay-layout';
import {mountIntermissionSkin} from './intermission-skin/skin';
import {assetUrl as intermissionAssetUrl} from '../assets/manifest';
import {bindTouchClick} from './presentation/touch-click';

import {PointerCommitGuard} from './presentation/navigation';
import {renderIntermission,IntermissionNavigation,restCards,type IntermissionRoute} from './presentation/intermission';
import {battleInputCapture,trapTab} from './presentation/input-capture';
import {CarrierInspector} from './hud/carrier-inspector';
import {bindHudSafeLayout} from './hud/layout';
import {HudSettings} from './hud/preferences';
import {hudGlyph} from './hud/glyphs';
import {finalObjectives} from './hud/objectives';
import {shopProgress} from './presentation/shop-progress';
import {renderEnhancements,researchOverview,type BaseTab} from './presentation/base-panels';
import {actionForButton,activateBattleAction} from './controls/battle-actions';
import {setTextScale} from './text-scale';
import {displayPreferences,setDisplayPreferences} from './display-preferences';
import {refreshResourceDownloads} from './hud/resource-downloads';
import {ResourceDownloads} from '../app/resource-downloads';

import {toggleNativeFullscreen} from './mobile/viewport';
import {SquadConsole} from './hud/packed-console';
import {DetectionHint} from './hud/detection-hint';
import {RESCUE_PRESENTATION} from '../data/economy';
import {buildCard,type BuildCardId} from '../simulation/progression/build-progress';
import {ArrivalCards} from './presentation/arrival-cards';
import type {SaveControls} from './hud/save-controls';
import type {RunSession,LoadPreview} from '../app/run-session';
import type {AssetReadinessCoordinator} from '../app/asset-readiness';
import {renderMenu,renderReadiness,type MenuPage} from './hud/m3-menu';
import type {Difficulty} from '../data/stages';
import type {PresetSlot} from '../simulation/progression/permanent-profile';
import type {ControlSettings} from './controls/settings';

import {type HeroId} from '../data/heroes';
import {type TalentLine} from '../data/mvp-talents';
import {ELITES,type EliteId} from '../data/elites';

import {Minimap} from './hud/minimap';
import {World} from '../simulation/world';

import {SC2_UNITS} from '../data/sc2-units';
import {missingAssets} from '../assets/manifest';
import type {BattleRenderer} from '../render/scene/battle-renderer';
import {resolveOrdinaryEffects,resolveHeroEffects,resolveQuality,resolveAnimationMode} from '../render/settings/quality';
import {RACES,type Race,type FamilyId} from '../data/races';
import {PRODUCTION_LINES,type ProductionLineId} from '../data/expedition-buildings';
import {renderFamilyReceipt} from './hud/expedition-panel';
import {renderMvpTalentPanel,type TalentPage} from './hud/mvp-talent-panel';
import {glyph,image,button,modal,esc} from './presentation/reference-primitives';
import {cameraModeHelp,renderSettings,type SettingsTab} from './presentation/settings-screen';
import {renderPause,renderVictory,renderEndless} from './presentation/end-screens';
import {renderProductionWindow} from './hud/expedition-panel';
import type {AudioEffects} from '../render/effects/audio';
import {decisionSaveActions,renderTalentLoot,renderEliteRescue,renderEliteMembers,renderSupplyReplacement} from './presentation/decision-screens';
import {transitionCover} from './presentation/cover-transition';
import {CoverPreference} from './presentation/cover-preference';
import {MapPreview,savedRunInfo} from './presentation/map-preview';
import {RecentCache} from './presentation/recent-cache';
import {renderRepairs} from './hud/expedition-panel';
import {referenceCard} from './presentation/reference-card';
import {RefreshBatch} from './hud/refresh-batch';
const fmt=(n:number)=>String(Math.max(0,Math.ceil(n))).padStart(2,'0');
const clock=(n:number)=>{const seconds=Math.max(0,Math.ceil(n));return fmt(Math.floor(seconds/60))+':'+fmt(seconds%60);};
const cost=(m:number,g:number)=>`${m} 矿${g?' / '+g+' 气':''}`;
export class HUD {
 private worldRefresh=new RefreshBatch(()=>this.update());
 advanceSimulation<T>(advance:()=>T){return this.worldRefresh.run(advance);}
 starship?:{open:()=>void;close:()=>void;sync:()=>void;readonly isOpen:boolean;ui:ReturnType<typeof import('./starship/view').mountStarshipUI>};
 playerServices?:import('./hud/player-services').PlayerServices;
 private battlePanel:'base'|'progress'|'talents'|null=null;
 private buildingDraft:PlacementDraft|null=null;private buildingDraftKey='';private buildingOpener='';private panelWasPaused=false;private progressTab:'summary'|'sources'='summary';
 private fieldInteractions:FieldInteractions;private arrivalCards:ArrivalCards;private nativeHud:NativeHudShell;private settingsWasPaused=false;
 private intermissionSkin:ReturnType<typeof mountIntermissionSkin>;
 private detectionHint=new DetectionHint();readonly intermission=new IntermissionNavigation();
 private overlayKey='';private overlayScroll=new RecentCache<number[]>(64,128*1024,(key,values)=>key.length*2+values.length*8);
 private pendingFocus:(()=>HTMLElement|null|undefined)|null=null;private focusQueued=false;
 saveUI:SaveControls|null=null;
 session:RunSession|null=null;readiness:AssetReadinessCoordinator|null=null;
 coverIndexes:Record<Race,number>={terran:0,zerg:0,protoss:0};readonly coverPreference:CoverPreference;private coverAt=0;
 private get coverRace(){return this.coverPreference.preferredRace(this.world.permanentProfile.activeRace);}
 loadingMapName='战役前线';menuPage:MenuPage='title';menuRace:Race='terran';menuDifficulty:Difficulty='normal';menuPreset:PresetSlot=0;loadPreview:LoadPreview|null=null;flowError='';pendingStageAdvance=false;
 onTutorialChoice:(accept:boolean)=>void=()=>{};onTutorialExit:()=>void=()=>{};onPrepareNew:()=>void=()=>{};onPrepareLoad:()=>void=()=>{};onPrepareEndless:()=>void=()=>{};onCommitFlow:()=>void=()=>{};onCancelFlow:()=>void=()=>{};onPrepareReinforcement:()=>void=()=>{};
 talentPage:TalentPage='races';talentRace:Race='terran';talentLine:TalentLine='resources';
 private commitGuard=new PointerCommitGuard();
 audio:AudioEffects|null=null;private uiMotion=true;private auxiliaryProduction=false;private productionTab:BaseTab='facilities';private importInput=document.createElement('input');
 private decisionDetail:string|null=null;private decisionTarget:number|null=null;private talentRulesOpen=false;private information:{title:string;copy:string;service?:'repair'|'revive'}|null=null;
 private mapPreview=new MapPreview(()=>this.update());
 afterRender(){this.fieldInteractions.update(this.world,this.view);const output=this.root.querySelector<HTMLElement>('[data-camera-output]');if(output){const text=`当前视角：${this.view.cameraOutput.pitch.toFixed(1)}° ／ ${Math.round(this.view.cameraOutput.zoom*100)}%`;if(output.textContent!==text)output.textContent=text;}const help=this.root.querySelector<HTMLElement>('[data-camera-mode-help]');if(help&&help.textContent!==cameraModeHelp(this.view.cameraMode))help.textContent=cameraModeHelp(this.view.cameraMode);this.arrivalCards.update(!this.readiness?.state.kind&&!this.settingsOpen&&!this.talentOpen);this.mapPreview.capture(this.world,this.view.canvas);if(this.world.phase==='menu'&&this.menuPage==='title'&&!this.talentOpen&&!this.settingsOpen&&!this.coverPreference.lockedRace&&this.uiMotion&&!matchMedia('(prefers-reduced-motion: reduce)').matches&&performance.now()-this.coverAt>18000&&!this.root.querySelector('.cover-factions:hover,.cover-factions:focus-within')){this.coverAt=performance.now();const race=this.coverRace;this.coverIndexes[race]=(this.coverIndexes[race]+1)%3;this.update();}}
 readonly downloads=new ResourceDownloads();private fullscreenMessage='';private fullscreenBusy=false;
 settingsOpen=false;private settingsTab:SettingsTab='controls';talentOpen=false;selectedTalentId:string|null=null;ready=true;loading='载入战场';lastPhase='';starterHeroChoice:HeroId|null=null;inputReset:()=>void=()=>{};onStart:()=>void=()=>{};onRestart:()=>void=()=>{};
 readonly carrierInspector:CarrierInspector;root:HTMLElement;readonly minimap:Minimap;readonly squadConsole:SquadConsole;private cache=new Map<string,string>();private iconLoaded=new Set<string>();private preparingElite:EliteId|null=null;
 constructor(readonly world:World,readonly view:BattleRenderer,readonly controls:ControlSettings,readonly preferences=new HudSettings(),readonly equipmentUI=false){this.root=document.querySelector('#interface')!;this.root.classList.add('game-frame');this.root.dataset.device=matchMedia('(pointer:coarse)').matches?'mobile':'desktop';
  let coverStorage:Storage|undefined;try{coverStorage=localStorage;}catch{}this.coverPreference=new CoverPreference(coverStorage);this.coverAt=performance.now();
  this.menuRace=world.permanentProfile.activeRace;this.menuPreset=world.permanentProfile.activePreset;try{const value=localStorage.getItem('sc2.newGameDifficulty');if((value==='easy'||value==='normal'||value==='hard'||value==='hell')&&world.permanentProfile.difficultyUnlocked(value))this.menuDifficulty=value;}catch{}
  this.root.innerHTML=`<header id="topbar" class="battle-top"><span class="battle-location" id="battle-location"></span><div class="battle-resources"><span class="money minerals">${image('ui.minerals')}<b id="minerals">50</b></span><span class="money gas">${image('ui.gas')}<b id="gas">0</b></span></div><div class="battle-stage"><b id="stage"></b><strong id="clock">02:00</strong></div><button data-action="pause" class="icon-button" aria-label="暂停">${glyph('pause')}</button></header>
   <div id="mission"></div><aside id="random-mission" aria-label="随机任务"></aside><div id="notice" role="status" aria-live="polite"></div><div id="production-status"></div>

   <div id="battle-ui-field" class="battle-playfield"><div class="battle-map-rim" aria-hidden="true"><i></i><i></i><i></i><i></i></div><div id="joystick" class="joystick" aria-label="移动小队摇杆"><span class="stick-axis"></span><div class="stick-knob"></div></div></div><div id="stretch"></div><div id="portrait-hint" hidden></div>
<section id="overlay"></section><aside id="debug" class="console" hidden></aside>`;
  this.fieldInteractions=new FieldInteractions(this.root);this.arrivalCards=new ArrivalCards(world,this.root);
  this.intermissionSkin=mountIntermissionSkin(this.root.querySelector<HTMLElement>('#overlay')!,()=>this.world,{assets:{resolve:key=>intermissionAssetUrl('ui.intermission.'+key)}});
  this.squadConsole=new SquadConsole(world,this.root,preferences);this.carrierInspector=new CarrierInspector(world,this.root);this.minimap=new Minimap(world,view,this.root.querySelector('#battle-ui-field')!,controls);
  this.nativeHud=new NativeHudShell(this.root,this.minimap.element,world,equipmentUI);
  bindTouchClick(this.root,b=>this.squadConsole.blocksTap(b));
  this.minimap.element.querySelector('#map-toggle')!.addEventListener('click',()=>preferences.toggle('mapCollapsed'));
  preferences.listeners.add(()=>{this.update();document.dispatchEvent(new Event('sc2-hud-layout'));});
  this.uiMotion=displayPreferences().motion;this.root.classList.toggle('ui-reduced-motion',!this.uiMotion);
  this.importInput.type='file';this.importInput.accept='.json,application/json';this.importInput.hidden=true;this.importInput.setAttribute('aria-label','导入战局文件');this.root.append(this.importInput);
  mountOverlayLayout(document.getElementById('overlay')!,this.root);
  this.importInput.addEventListener('change',async()=>{const file=this.importInput.files?.[0];if(!file)return;try{if(file.size>32*1024*1024)throw Error('存档文件过大');const raw=await (this.readiness?.readImportFile(file)??file.text());if(raw===null)return;this.readiness?.cancel();this.loadPreview=this.session?.prepareLoad(raw)??null;this.settingsOpen=true;this.settingsTab='saves';this.menuPage='title';this.flowError='';this.onPrepareLoad();}catch(error){this.readiness?.cancel();this.flowError='存档无法读取。';}this.importInput.value='';this.update();});
  bindHudSafeLayout(this.root);
  this.downloads.onChange=()=>refreshResourceDownloads(this.root,this.downloads,world.phase==='menu'?this.menuRace:world.expedition.race);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)this.downloads.stop();else this.update();});window.addEventListener('pagehide',()=>this.downloads.stop());
  for(const event of ['fullscreenchange','webkitfullscreenchange'])document.addEventListener(event,()=>{this.fullscreenMessage='';if(this.settingsOpen)this.update();});
  this.root.addEventListener('keydown',e=>{const dialog=[...this.root.querySelectorAll<HTMLElement>('#overlay .modal-window')].at(-1);if(dialog)trapTab(e,dialog);
   if((e.target as HTMLElement).closest('.wb-base-tabs')&&['ArrowLeft','ArrowRight','Home','End'].includes(e.key)){
    e.preventDefault();e.stopPropagation();const tabs:BaseTab[]=['facilities','technology','production'],at=tabs.indexOf(this.productionTab),next=e.key==='Home'?0:e.key==='End'?2:(at+(e.key==='ArrowRight'?1:2))%3;this.productionTab=tabs[next];this.intermission.productionTab=this.productionTab;this.update();this.focusAfterUpdate(()=>this.root.querySelector<HTMLElement>('.wb-base-tabs [data-tab="'+this.productionTab+'"]'));
   }
  });
  this.root.addEventListener('input',e=>{const el=e.target;if(!(el instanceof HTMLInputElement))return;const key=el.dataset.setting;if(key!=='camera-zoom'&&key!=='camera-pitch')return;if(key==='camera-zoom')view.setCameraZoom(Number(el.value)/100);else view.setCameraPitch(Number(el.value));const output=el.parentElement?.querySelector('output');if(output)output.textContent=key==='camera-zoom'?Math.round(view.cameraZoom*100)+'%':view.cameraPitch+'°';const mode=this.root.querySelector<HTMLSelectElement>('[data-setting="camera-mode"]');if(mode)mode.value='fixed';const other=this.root.querySelector<HTMLInputElement>(`[data-setting="${key==='camera-zoom'?'camera-pitch':'camera-zoom'}"]`);if(other){other.value=String(key==='camera-zoom'?view.cameraPitch:Math.round(view.cameraZoom*100));const label=other.parentElement?.querySelector('output');if(label)label.textContent=other.value+(key==='camera-zoom'?'°':'%');}});
  this.root.addEventListener('input',e=>{const el=e.target;if(!(el instanceof HTMLInputElement)||!el.dataset.audio||!this.audio)return;const a=this.audio,v=Math.max(0,Math.min(1,Number(el.value)/100));a.setMix(el.dataset.audio==='master'?v:a.masterVolume,el.dataset.audio==='battle'?v:a.battleVolume,el.dataset.audio==='interface'?v:a.interfaceVolume,el.dataset.audio==='music'?v:a.musicVolume);const output=el.parentElement?.querySelector('output');if(output)output.textContent=Math.round(v*100)+'%';});
  this.root.addEventListener('input',e=>{const el=e.target;if(el instanceof HTMLInputElement&&el.dataset.catalogFilter==='query'){this.intermission.query=el.value;this.intermission.page=0;this.update();const input=this.root.querySelector<HTMLInputElement>('[data-catalog-filter="query"]');input?.focus({preventScroll:true});input?.setSelectionRange(el.selectionStart,el.selectionEnd);}});

  this.root.addEventListener('change',e=>{const el=e.target;if(!(el instanceof HTMLSelectElement))return;if(el.dataset.evolutionFacility!==undefined){this.intermission.evolutionFacility=Number(el.value);this.update();return;}if(el.dataset.developmentTarget!==undefined)return;if(el.dataset.catalogFilter){const key=el.dataset.catalogFilter;if(key==='group')this.intermission.filter=el.value as IntermissionNavigation['filter'];else if(key==='quality')this.intermission.quality=el.value as IntermissionNavigation['quality'];this.intermission.page=0;this.update();return;}if(el.dataset.setting==='graphics-preset')view.setGraphicsPreset(el.value==='auto'?'auto':el.value==='high'?'high':el.value==='medium'?'medium':'low');else if(el.dataset.setting==='texture-quality')view.setTextureQuality(el.value==='high'?'high':el.value==='medium'?'medium':'low');else if(el.dataset.setting==='combat-detail')view.setCombatDetail(el.value==='full'?'full':el.value==='medium'?'medium':'low');else if(el.dataset.setting==='combat-preset')view.setCombatPreset(el.value==='low'?'low':el.value==='medium'?'medium':el.value==='full'?'full':'custom');else if(el.dataset.setting==='text-scale')setTextScale(Number(el.value));else if(el.dataset.setting==='camera-mode')view.setCameraMode(el.value==='cinematic'?'cinematic':el.value==='auto'?'auto':'fixed');else if(el.dataset.setting==='health-bars')view.setHealthBarMode(el.value==='always'?'always':el.value==='hidden'?'hidden':'needed');else if(el.dataset.setting==='camera-shake')view.setCameraShake(el.value==='true');else if(el.dataset.setting==='ordinary-effects'){view.nonHeroEffects.setQuality(resolveOrdinaryEffects(el.value));view.markGraphicsCustom();}else if(el.dataset.setting==='hero-effects'){view.fx.setHeroQuality(resolveHeroEffects(el.value));view.markGraphicsCustom();}else if(el.dataset.setting==='quality')view.setQuality(resolveQuality(el.value));else if(el.dataset.setting==='animation-mode')view.setAnimationMode(resolveAnimationMode(el.value));else if(el.dataset.setting==='menu-preset'){this.menuPreset=Number(el.value) as PresetSlot;this.starterHeroChoice=null;}else if(el.dataset.setting==='menu-hero')this.starterHeroChoice=el.value as HeroId;else if(el.dataset.setting==='development-target')world.setDevelopmentTarget(el.value||null);else if(el.dataset.setting==='hatchery-sequence')world.assignHatcherySequence(Number(el.dataset.id),el.value as ProductionLineId);else if(el.dataset.setting==='desktop'||el.dataset.setting==='touch')controls.set(el.dataset.setting,el.value);this.update();});
  this.root.addEventListener('click',e=>{const button=(e.target as HTMLElement).closest<HTMLButtonElement>('button[data-action]');if(!button||button.disabled||this.commitGuard.blocks(e,performance.now()))return;const action=button.dataset.action!;if(action==='fun-attack'){requestFunAttack(world,button.dataset.kind??'');this.update();return;}const battleAction=actionForButton(world,action);if(battleAction){if(battleInputCapture())return;activateBattleAction(world,battleAction);this.update();return;}if(action==='resource-downloads'){if(world.phase!=='battle'||world.paused){this.settingsWasPaused=world.paused;this.settingsOpen=true;this.settingsTab='downloads';this.inputReset();this.update();}return;}if(action.startsWith('download-')){if(action==='download-stop')this.downloads.stop();else if(action==='download-clear')void this.downloads.clear();else if(action==='download-race'||action==='download-all')void this.downloads.start(action==='download-all'?'all':'race',world.phase==='menu'?this.menuRace:world.expedition.race);return;}if(action==='fullscreen'){if(this.fullscreenBusy)return;this.fullscreenBusy=true;this.fullscreenMessage='';const request=toggleNativeFullscreen();this.update();void request.then(ok=>{this.fullscreenBusy=false;this.fullscreenMessage=ok?'':'浏览器未允许此次全屏切换，请重试或使用主屏幕打开方式。';this.update();});return;}
   if(action==='starship'||action==='menu-edit-starship'||action==='starship-backpack'){this.starship?.open();return;}
   if(action==='battle-base'||action==='battle-progress'||action==='battle-research'||action==='battle-talents'){this.openBattlePanel(action==='battle-base'?'base':action==='battle-progress'?'progress':action==='battle-talents'?'talents':'research');return;}
   if(action==='battle-panel-close'){this.closeBattlePanel();return;}
   if(action==='building-output'||action==='building-enable'){this.editBuildingDraft(button);return;}
   if(action==='building-panel-apply'){this.applyBuildingDraft();return;}
   if(action==='ui-evolution'&&world.phase==='reward'&&world.expedition.race==='zerg'){if(world.rewardRound==='building')world.prepareHatcheryEvolution();this.intermission.evolutionFacility=Number(button.dataset.facility??0);this.intermission.push({page:'evolution'});this.update();return;}
   if(action==='development-purchase'){const field=this.root.querySelector<HTMLSelectElement>('[data-development-target][data-offer-id="'+CSS.escape(button.dataset.id??'')+'"]'),target=button.dataset.facility?Number(button.dataset.facility):field?Number(field.value):undefined;this.inputReset();if(world.purchaseDevelopmentOffer(button.dataset.window??'',button.dataset.id??'',Number(button.dataset.revision),target))this.finishPurchase(e);this.update();return;}
   if(action==='battle-progress-tab'){this.progressTab=button.dataset.tab==='sources'?'sources':'summary';this.update();return;}
   if(action==='special-retry'){this.view.retrySpecialAssets(button.dataset.instance??'');this.update();return;}
   if(action==='special-cancel'){if(this.view.specialLoadError)abortSpecialPreparation(world,button.dataset.instance??'');this.update();return;}
   if(action==='special-enter'){const s=world.specialStages;if(s.ticket?.claimed&&s.ticket.stage===world.stage)enterSpecialTicket(world);else if(s.portal?.manual)beginSpecialStage(world,s.portal.kind,'portal');this.update();return;}
   if(action==='special-return'){this.inputReset();quitSpecialStage(world);this.update();return;}
   if(action==='special-claim'){collectSpecialRewards(world);return;}
   if(action==='special-dismiss'){world.specialStages.last=null;this.update();return;}
   if(this.saveUI?.handle(action))return;
   if(action==='ui-info'){this.information={title:button.dataset.title??'详情',copy:button.dataset.copy??''};this.update();this.focusAfterUpdate(()=>this.root.querySelector<HTMLElement>('.detail-modal .modal-heading button'));return;}
   else if(action==='ui-rest-repair'||action==='ui-rest-revivals'){this.information={title:action==='ui-rest-repair'?'修复部队':'英雄复活',copy:'',service:action==='ui-rest-repair'?'repair':'revive'};this.update();return;}
   else if(action==='ui-info-close'){this.information=null;this.update();return;}
   else if(action==='decision-back'){this.decisionDetail=null;this.update();return;}
   else if(action==='ui-decision-info'){this.decisionDetail=button.dataset.id??null;}
   else if(action==='ui-decision-target')this.decisionTarget=Number(button.dataset.id);
   else if(action==='ui-back'){if(this.intermission.current.page==='production')this.clearBuildingDraft();const entry=this.intermission.back();this.update();if(entry?.focus)this.focusAfterUpdate(()=>this.root.querySelector<HTMLElement>(entry.focus));return;}

   else if(action==='ui-page'&&world.phase==='reward'&&['direction','production','rest','contracts'].includes(button.dataset.page??'')){if(this.intermission.current.page==='menu')this.intermission.back();if(button.dataset.page==='production')this.openBuildingDraft('[data-action="ui-page"][data-page="production"]');this.intermission.push({page:button.dataset.page} as IntermissionRoute,`[data-action="ui-page"][data-page="${button.dataset.page}"]`);}
   else if(action==='ui-offer'&&world.phase==='reward'&&world.rewards.some(r=>r.offerId===button.dataset.id)){this.intermission.push({page:'offer',id:button.dataset.id!},`[data-action="ui-offer"][data-id="${CSS.escape(button.dataset.id!)}"]`);}
   else if(action==='ui-contract'&&world.phase==='reward'){this.intermission.push({page:'contract',id:button.dataset.id!},`[data-action="ui-contract"][data-id="${CSS.escape(button.dataset.id!)}"]`);}
   else if(action==='ui-elite'&&world.phase==='reward'&&button.dataset.variant&&button.dataset.variant in ELITES){this.intermission.push({page:'elite',id:button.dataset.id!,variant:button.dataset.variant as EliteId,contract:button.dataset.contract==='true'},`[data-action="ui-elite"][data-variant="${button.dataset.variant}"]`);}
   else if(action==='ui-catalog-filter'&&['ordinary','elite','hero','development','support','training'].includes(button.dataset.filter??'')){this.intermission.filter=button.dataset.filter as IntermissionNavigation['filter'];}
   else if(action==='ui-variant-select'&&button.dataset.variant&&button.dataset.variant in ELITES)this.intermission.variant=button.dataset.variant as EliteId;
   else if(action==='ui-catalog-race'&&(button.dataset.race==='all'||RACES.includes(button.dataset.race as Race))){this.intermission.race=button.dataset.race as IntermissionNavigation['race'];this.intermission.page=0;}
   else if(action==='ui-catalog-prev'||action==='ui-catalog-next')this.intermission.page=Math.max(0,this.intermission.page+(action==='ui-catalog-next'?1:-1));
   else if(action==='cover-race'&&RACES.includes(button.dataset.race as Race)){this.coverPreference.toggleLock(button.dataset.race as Race);this.coverAt=performance.now();}
   else if(action==='menu-new'){this.flowError='';this.menuPage='race';this.menuRace=world.permanentProfile.activeRace;this.menuPreset=world.permanentProfile.activePreset;}
   else if(action==='menu-stage'&&['race','difficulty','confirm'].includes(button.dataset.page??''))this.menuPage=button.dataset.page as MenuPage;
   else if(action==='menu-preset-select'){const at=Number(button.dataset.slot);if(at===0||at===1||at===2){this.menuPreset=at;this.starterHeroChoice=null;}}
   else if(action==='menu-race'&&RACES.includes(button.dataset.race as Race)){this.menuRace=button.dataset.race as Race;this.menuPreset=world.permanentProfile.activePresetFor(this.menuRace);this.starterHeroChoice=null;}
   else if(action==='menu-race-next')this.menuPage='difficulty';
   else if(action==='menu-difficulty'){const d=button.dataset.difficulty;if((d==='easy'||d==='normal'||d==='hard'||d==='hell')&&world.permanentProfile.difficultyUnlocked(d)){this.menuDifficulty=d;try{localStorage.setItem('sc2.newGameDifficulty',d);}catch{}}}
   else if(action==='menu-difficulty-next'&&world.permanentProfile.difficultyUnlocked(this.menuDifficulty))this.menuPage='confirm';
   else if(action==='menu-edit-talents'){this.talentRace=this.menuRace;this.talentPage='lines';this.talentOpen=true;this.selectedTalentId=null;this.flowError='';}
   else if(action==='menu-start'){this.flowError='';this.onPrepareNew();}
   else if((action==='menu-load'||action==='menu-load-summary')){this.flowError='';this.settingsOpen=true;this.settingsTab='saves';}
   else if(action==='menu-load-local'&&world.phase==='menu'){try{this.loadPreview=this.session?.prepareLoad()??null;this.flowError='';this.onPrepareLoad();}catch{this.flowError='存档无法读取。';}}
   else if(action==='menu-load-file'&&world.phase==='menu')this.importInput.click();
   else if(action==='menu-load-ready'){this.flowError='';this.onPrepareLoad();}
   else if(action==='menu-back')this.menuBack();
   else if(action==='flow-cancel')this.cancelFlow();
   else if(action==='flow-retry')void this.readiness?.retry();
   else if(action==='flow-continue')this.onCommitFlow();
   else if(action==='endless'){this.inputReset();world.chooseCampaignExit('endless');}
   else if(action==='evacuate'){this.inputReset();world.chooseCampaignExit('evacuate');}
   else if(action==='extract'){this.inputReset();world.extractEquipment();}
   else if(action==='endless-back'){this.inputReset();world.backFromEndlessPreparation();}
   else if(action==='endless-prepare'){this.inputReset();this.onPrepareEndless();}
   else if(action==='restart'){this.squadConsole.close();this.carrierInspector.close();this.settingsOpen=false;this.talentOpen=false;this.menuPage='title';this.readiness?.cancel();this.onRestart();}else if(action==='pause')this.pause();else if(action==='settings'){this.starship?.close();this.settingsWasPaused=world.paused;this.inputReset();this.talentOpen=false;this.settingsOpen=true;if(this.saveUI?.failed){this.settingsTab='saves';this.readiness?.cancel();}if(world.phase==='battle')world.paused=true;}else if(action==='settings-tab'&&['controls','graphics','skins','downloads','saves'].includes(button.dataset.tab??''))this.settingsTab=button.dataset.tab as typeof this.settingsTab;else if(action==='hud-skin-select'&&RACES.includes(button.dataset.race as Race)){world.permanentProfile.selectHudSkin(button.dataset.race as Race,Number(button.dataset.variant) as 1|2);}else if(action==='settings-back'){this.flowError='';this.settingsOpen=false;if(world.phase==='battle')world.paused=this.settingsWasPaused;}
   else if(action==='talents'){this.settingsOpen=false;this.talentOpen=true;this.talentPage='races';}else if(action==='talents-back')this.talentBack();
   else if(action==='talent-level'&&['races','lines'].includes(button.dataset.page??'')){this.talentPage=button.dataset.page as TalentPage;this.selectedTalentId=null;}
   else if(action==='talent-rules-close')this.talentRulesOpen=false;
   else if(action==='talent-exit')this.talentOpen=false;
   else if(action==='talent-presets')this.talentPage='presets';
   else if(action==='talent-rules'){this.talentRulesOpen=true;}
   else if(action==='mvp-talent-race'&&RACES.includes(button.dataset.race as Race)){this.talentRace=button.dataset.race as Race;this.talentPage='lines';this.selectedTalentId=null;}
   else if(action==='talent-line'&&['resources','soldiers','army','micro'].includes(button.dataset.line??'')){this.talentLine=button.dataset.line as TalentLine;this.talentPage='tree';this.selectedTalentId=null;}
   else if(action==='mvp-talent-preset'){world.permanentProfile.activatePreset(this.talentRace,Number(button.dataset.slot) as PresetSlot);}
   else if(action==='mvp-talent-select'){this.selectedTalentId=button.dataset.id??null;this.talentPage='node';}
   else if(action==='mvp-talent-buy'){if(world.selectRace(this.talentRace))world.permanentProfile.buy(button.dataset.id!);}
   else if(action==='mvp-talent-respec'){if(world.selectRace(this.talentRace))world.permanentProfile.respec(button.dataset.line as TalentLine|'all');}
   else if(action==='mvp-talent-copy'){world.permanentProfile.savePresetBlueprint(this.talentRace,Number(button.dataset.slot) as PresetSlot,world.permanentProfile.levelsFor(this.talentRace));}
   
   else if(action==='pause-production'){this.auxiliaryProduction=true;this.openBuildingDraft('[data-action="pause-production"]');}
   else if(action==='pause-production-close'){this.closeAuxiliaryProduction();return;}
   else if(action==='ui-production-tab'&&['facilities','production','technology'].includes(button.dataset.tab??'')){this.productionTab=button.dataset.tab as typeof this.productionTab;this.intermission.productionTab=this.productionTab;}
   else if(action==='camera-zoom-reset'){view.resetCameraZoom();}
   else if(action==='toggle-ui-motion'){setDisplayPreferences({motion:!this.uiMotion});this.uiMotion=displayPreferences().motion;this.root.classList.toggle('ui-reduced-motion',!this.uiMotion);}
   else if(action==='production-line-enable'){const p=world.expedition.production[button.dataset.line as ProductionLineId],next=!p?.outputs.some(f=>p.enabled[f]);if(p)for(const f of p.outputs)world.setProductionEnabled(f,next);}
   else if(action==='production-output'){const line=button.dataset.line as ProductionLineId,family=button.dataset.family as FamilyId,plan=world.expedition.production[line];if(plan)world.setProductionOutputs(line,plan.outputs.includes(family)?plan.outputs.filter(id=>id!==family):[...plan.outputs,family]);}
   else if(action==='production-enable'){const family=button.dataset.family as FamilyId,plan=Object.values(world.expedition.production).find(plan=>plan?.outputs.includes(family));if(plan)world.setProductionEnabled(family,!plan.enabled[family]);}
   else if(action==='tactical-bind'){const family=button.dataset.family as FamilyId,field=button.closest<HTMLElement>('[data-tactical-family]'),target=Number(field?.querySelector<HTMLSelectElement>('[data-tactical-target]')?.value),direction=field?.querySelector<HTMLSelectElement>('[data-tactical-direction]')?.value as 'assault'|'guard'|'mobility';world.setTacticalEvolutionPlan(family,target,direction);}
   else if(action==='evolution-feed-toggle'){const family=button.dataset.family as FamilyId,s=world.expedition.evolution;if(s?.ranks['EVO-N02']&&world.expedition.familySlots.includes(family)&&family!=='evolution_queen'){s.feedOff[family]=!s.feedOff[family];world.changed();}}
   else if(action==='tactical-toggle'){const family=button.dataset.family as FamilyId,plan=world.expedition.tacticalPlans[family];if(plan)world.setTacticalEvolutionEnabled(family,!plan.enabled);}
   else if(action==='tactical-cancel')world.cancelTacticalEvolutionPlan(button.dataset.family as FamilyId,Number(button.dataset.revision));
   else if(action==='family-replace'){this.inputReset();world.commitFamilyReplacement(button.dataset.request!,button.dataset.old as FamilyId,Number(button.dataset.revision));}
   else if(action==='family-reject'){this.inputReset();world.rejectIncomingBatch(button.dataset.request!,Number(button.dataset.revision));}
   else if(action==='elite-contract'){this.inputReset();if(world.buyEliteContract(button.dataset.id!,button.dataset.variant as EliteId|undefined)&&!world.expedition.pendingShopElite)this.finishPurchase(e);}
   else if(action==='talent-loot'){this.inputReset();world.claimTalentLoot(button.dataset.receipt!,button.dataset.id!,button.dataset.variant as EliteId|undefined);}
   else if(action==='elite-rescue-claim'){this.inputReset();world.claimEliteRescueRight(button.dataset.receipt!,button.dataset.variant as EliteId|undefined);}
   else if(action==='elite-rescue-decline'){this.inputReset();world.declineEliteRescueRight(button.dataset.receipt!);}
   else if(action==='elite-cancel'){this.inputReset();world.cancelPendingEliteChoice(button.dataset.elite as EliteId);}
   else if(action==='repair-all'){const units=button.dataset.family?world.familyBodies(button.dataset.family as FamilyId):world.allies(),quote=world.previewRepair(units.filter(unit=>!unit.temporary&&!unit.summonOwnerId).map(unit=>unit.id));if(quote&&quote.id===button.dataset.quote)world.purchaseRepair(quote.id);}
   else if(action==='revive-plague-queen')revivePlagueQueen(world);
   else if(action==='revive')world.reviveHero(button.dataset.id as HeroId);
   else if(action==='elite-replace'){const elite=ELITES[button.dataset.elite as EliteId];if(elite&&this.view.gpu.has(elite.model)&&this.view.assetsPending===0){this.inputReset();world.replaceWithElite(elite.id,Number(button.dataset.id));}}
   else if(action==='elite-assets-retry')this.onPrepareReinforcement();
   else if(action==='armed-node'){
    const id=button.dataset.node as BuildCardId;
    if(isEvoId(id)&&needsDonor(id)&&!button.dataset.evolutionConfirmed){chooseDonor(world,id,()=>{button.dataset.evolutionConfirmed='1';button.click();delete button.dataset.evolutionConfirmed;});return;}
    const face=button.closest('.im-card');
    const art=face?.querySelector('.imx-art > .painted-art,.imx-art > .imx-object,.im-card-art')?.cloneNode(true) as Element|undefined;
    if(world.claimBuildChoice(button.dataset.milestone!,Number(button.dataset.revision),id,(this.root.querySelector<HTMLSelectElement>('[data-swarm-hero]')?.value||undefined) as HeroId|undefined)){
     const card=buildCard(id);
     this.arrivalCards.showNode({kind:'node',identity:id,name:card.name,quality:card.purchase==='orange'?'orange':'purple',art:art??null});
     this.finishPurchase(e);
    }
   }else if(action==='shop-supply-cancel')world.cancelShopSupply();else if(action==='shop-supply-confirm'){if(world.confirmShopSupply(button.dataset.family as FamilyId))this.finishPurchase(e);}else if(action==='shop-elite-cancel')world.cancelShopElite();else if(action==='shop-elite-confirm'){if(world.confirmShopElite(Number(button.dataset.id)))this.finishPurchase(e);}else if(action==='development-direction'){const panel=button.closest('details');if(panel)panel.open=false;if(world.setDevelopmentDirection(button.dataset.line as ProductionLineId))this.intermission.reset();}else if(action==='reroll')world.reroll();else if(action==='reward'){const card=(world.rewards.find(r=>r.offerId===button.dataset.id) as import('../simulation/progression/expedition-drafts').ExpeditionReward|undefined)?.expeditionEffect;
    if(card?.kind==='evolution'&&needsDonor(card.cardId)&&!button.dataset.evolutionConfirmed){chooseDonor(world,card.cardId,()=>{button.dataset.evolutionConfirmed='1';button.click();delete button.dataset.evolutionConfirmed;});return;}
    this.inputReset();if(world.choose(button.dataset.id!,button.dataset.variant as EliteId|undefined)&&!world.expedition.pendingShopElite&&!world.expedition.pendingShopSupply)this.finishPurchase(e);}else if(action==='skip'){
    this.inputReset();
    if(world.phase==='reward'&&world.rewardRound==='random'&&!world.endlessEntry){this.pendingStageAdvance=true;this.onPrepareReinforcement();}
    else world.skipReward();
   }
   this.update();
  });controls.listeners.add(()=>this.update());world.listeners.add(()=>{shopProgress(world).observe();this.worldRefresh.request();});world.permanentProfile.listeners.add(()=>this.update());this.update();
 }
 graphicsControls(){return '<button class="small" data-action="settings">设置 · 操作与画面</button>';}
 tutorialBuildingDraft(){return this.buildingDraft?structuredClone(this.buildingDraft):undefined;}
 /** Prepare native pages without purchasing, equipping or applying a draft. */
 prepareTutorialSurface(surface:'production'|'backpack'|'warehouse'|'rest'|'main',draft?:PlacementDraft,item?:string){
  this.intermission.sync(this.world);
  if(surface==='rest'){this.starship?.close();this.intermission.reset();this.intermission.push({page:'rest'});this.update();return;}
  if(surface==='production'){
   this.starship?.close();
   if(this.world.phase==='battle'){this.panelWasPaused=false;this.battlePanel='base';this.world.paused=true;}
   else {this.intermission.reset();this.intermission.push({page:'production'});}
   this.productionTab='facilities';this.intermission.productionTab='facilities';this.openBuildingDraft('');if(draft)this.buildingDraft=structuredClone(draft);this.update();return;
  }
  if(this.battlePanel){this.battlePanel=null;this.world.paused=this.panelWasPaused;this.clearBuildingDraft();}
  this.auxiliaryProduction=false;
  if(surface==='backpack'||surface==='warehouse'){
   if(!this.starship?.isOpen)this.starship?.open();
   if(surface==='warehouse')this.starship?.ui.open('warehouse');
   if(item)this.starship?.ui.prepareTutorialDetail(item);return;
  }
  this.starship?.close();if(this.world.phase==='reward')this.intermission.reset();this.update();
 }
 private buildingKey(){return [this.world.runId,this.world.phase,this.world.draftWindowKey,this.world.rewardRound].join(':');}
 private clearBuildingDraft(){this.buildingDraft=null;this.buildingDraftKey='';}
 private visibleFocus(selector:string){if(!selector)return undefined;return [...this.root.querySelectorAll<HTMLElement>(selector)].find(el=>el.getClientRects().length&&!el.closest('[inert]'));}
 private openBuildingDraft(opener:string){this.buildingDraft=this.world.beginBuildingPlacement();this.buildingDraftKey=this.buildingKey();this.buildingOpener=opener;}
 private editBuildingDraft(button:HTMLButtonElement){
  const draft=this.buildingDraft,g=draft?.groups.find(g=>g.id===button.dataset.facility);if(!g)return;
  if(button.dataset.action==='building-enable')g.enabled=!g.enabled;
  else {const f=button.dataset.family as FamilyId,at=g.outputs.indexOf(f);if(at>=0)g.outputs.splice(at,1);else if(g.outputs.length<2)g.outputs.push(f);}
  const action=button.dataset.action!,id=button.dataset.facility!,family=button.dataset.family;this.update();this.focusAfterUpdate(()=>[...this.root.querySelectorAll<HTMLButtonElement>('.wb-facility button')].find(b=>b.dataset.action===action&&b.dataset.facility===id&&b.dataset.family===family));
 }
 private applyBuildingDraft(){
  if(!this.buildingDraft||!this.world.applyBuildingPlacement(this.buildingDraft)){this.world.announce('设施状态已变化，请重新调整布置');this.openBuildingDraft(this.buildingOpener);this.update();return;}
  const opener=this.buildingOpener;this.clearBuildingDraft();
  if(this.battlePanel==='base')this.closeBattlePanel();else if(this.auxiliaryProduction){this.closeAuxiliaryProduction();}else if(this.intermission.current.page==='production'){this.intermission.back();this.update();}
  this.focusAfterUpdate(()=>this.visibleFocus(opener));
 }
 private closeAuxiliaryProduction(){const opener=this.buildingOpener;this.auxiliaryProduction=false;this.clearBuildingDraft();this.inputReset();this.update();this.focusAfterUpdate(()=>this.visibleFocus(opener));}
 private openBattlePanel(panel:'base'|'progress'|'research'|'talents'){
  if(!['battle','reward'].includes(this.world.phase)||this.world.phase==='battle'&&this.world.requiresPlayerDecision)return;
  if(!this.battlePanel)this.panelWasPaused=this.world.paused;this.battlePanel=panel==='research'?'base':panel;this.productionTab=panel==='research'?'technology':'facilities';this.intermission.productionTab=this.productionTab;this.progressTab='summary';
  if(this.battlePanel==='base')this.openBuildingDraft('[data-action="battle-'+(panel==='research'?'research':'base')+'"]');else this.clearBuildingDraft();
  if(this.world.phase==='battle')this.world.paused=true;this.inputReset();this.world.changed();
 }
 private closeBattlePanel(){if(!this.battlePanel)return;const old=this.battlePanel,opener=this.buildingOpener;this.battlePanel=null;this.clearBuildingDraft();if(this.world.phase==='battle')this.world.paused=this.panelWasPaused;this.inputReset();this.world.changed();this.focusAfterUpdate(()=>this.visibleFocus(old==='base'?opener:'[data-action="battle-'+old+'"]'));}
 private finishPurchase(event:MouseEvent){this.intermission.reset();this.commitGuard.commit(event,performance.now());}
 talentBack(){if(this.talentPage==='node')this.talentPage='tree';else if(this.talentPage==='presets')this.talentPage='lines';else if(this.talentPage==='tree')this.talentPage='lines';else if(this.talentPage==='lines')this.talentPage='races';else this.talentOpen=false;}
 talentPanel(){return renderMvpTalentPanel(this.world.permanentProfile,this.selectedTalentId,{page:this.talentPage,race:this.talentRace,line:this.talentLine})+(this.talentRulesOpen?modal('战术天赋','','<p class="detail-copy">三族独立积攒资源。后勤、武装、军团和微操合计最多 80 点；每学一级占 1 点。洗点返还本族已投入资源。</p>','detail-modal',button('返回','talent-rules-close','primary'),'talent-rules-close'):'');}

 private menuHTML(){const w=this.world,race=this.menuPage==='title'?this.coverRace:this.menuRace;return renderMenu({equipmentUI:this.equipmentUI,coverIndex:this.coverIndexes[race],coverLockedRace:this.coverPreference.lockedRace,page:this.menuPage,race,difficulty:this.menuDifficulty,preset:this.menuPreset,hero:this.starterHeroChoice,loadPreview:this.loadPreview,previewImage:['load','load-preview'].includes(this.menuPage)?this.mapPreview.forRun(this.loadPreview?.snapshot??this.session?.savedSnapshot):null,error:this.flowError},w.permanentProfile,this.session);}
 settingsPanel(){return renderSettings(this.settingsTab,this.view,this.controls,this.audio,this.uiMotion,renderSkins(this.world.permanentProfile),{message:this.fullscreenMessage,busy:this.fullscreenBusy},(this.saveUI?.render('settings')??'')+(this.flowError?'<p class="menu-error" role="alert">'+esc(this.flowError)+'</p>':''));}
 private presentationKey(){const w=this.world;return JSON.stringify([w.runId,w.phase,this.readiness?.state.kind,this.readiness?.state.phase,this.talentOpen?[this.talentPage,this.talentRace,this.talentLine]:null,this.settingsOpen?this.settingsTab:null,this.menuPage,this.battlePanel,this.productionTab,this.progressTab,this.intermission.current,this.intermission.filter,w.expedition.pendingShopSupply?.offerId,w.expedition.pendingShopElite?.offerId,w.expedition.bossLootOpen,w.expedition.pendingReceipt?.id]);}
 private navigationFocus(){const dialogs=[...this.root.querySelectorAll<HTMLElement>('#overlay .modal-window')],dialog=dialogs.at(-1);if(dialog)return dialog.querySelector<HTMLElement>('[data-autofocus]')??dialog.querySelector<HTMLElement>('button:not(:disabled)');const autofocus=this.root.querySelector<HTMLElement>('#overlay [data-autofocus]');if(autofocus)return autofocus;if(this.talentOpen&&this.talentPage==='tree'&&this.selectedTalentId)return this.root.querySelector<HTMLElement>('[data-action="mvp-talent-select"][data-id="'+this.selectedTalentId+'"]');return this.root.querySelector<HTMLElement>('#overlay button:not(:disabled)');}
 private focusAfterUpdate(pick:()=>HTMLElement|null|undefined){this.pendingFocus=pick;if(this.focusQueued)return;this.focusQueued=true;queueMicrotask(()=>{this.focusQueued=false;const target=this.pendingFocus?.();this.pendingFocus=null;if(target?.isConnected&&document.activeElement!==target)target.focus({preventScroll:true});});}
 put(id:string,html:string){if(id==='overlay'&&this.information)html+=modal(this.information.title,'',this.information.service==='repair'?renderRepairs(this.world):this.information.service==='revive'?'<div class="im-choice-grid">'+restCards(this.world).slice(1).map((c,i)=>referenceCard(c,i)).join('')+'</div>':'<p class="detail-copy">'+esc(this.information.copy)+'</p>','detail-modal',button('返回','ui-info-close','primary'),'ui-info-close');if(this.cache.get(id)===html)return;const root=document.getElementById(id)!,oldCover=id==='overlay'?root.querySelector<HTMLImageElement>('.cover-layer.is-active')?.cloneNode(true) as HTMLImageElement|null:null,focused=document.activeElement as HTMLElement|null,wasInside=!!focused&&root.contains(focused),panel=focused?.tagName==='SUMMARY'?focused.parentElement?.dataset.panel:null;const focusKeys=['action','id','setting','race','slot','tab','line','page','filter','family','variant','heroSlot','mode','receipt','audio','catalogFilter','index','imxFlip'] as const,focusIdentity=Object.fromEntries(focusKeys.filter(key=>focused?.dataset[key]!==undefined).map(key=>[key,focused!.dataset[key]]));const oldIndex=wasInside?[...root.querySelectorAll('button,select,summary,input')].indexOf(focused!):-1;const panels=[...root.querySelectorAll<HTMLDetailsElement>('details[data-panel][open]')].map(e=>e.dataset.panel);const scrollSelector='[data-ui-scroll],.modal-content,.ui12-body,.mvp-talents,.title-screen,.end-screen,.reward-screen,.intermission-screen>.im-choice-grid',nextKey=id==='overlay'?this.presentationKey():'';if(id==='overlay'){this.overlayScroll.set(this.overlayKey,[root.scrollTop,...[...root.querySelectorAll<HTMLElement>(scrollSelector)].map(e=>e.scrollTop)]);this.overlayKey=nextKey;}root.innerHTML=html;if(id==='overlay')transitionCover(root,oldCover,this.uiMotion);if(id==='overlay'){const saved=this.overlayScroll.get(nextKey);if(saved){root.scrollTop=saved[0];[...root.querySelectorAll<HTMLElement>(scrollSelector)].forEach((e,i)=>e.scrollTop=saved[i+1]??0);}}for(const panel of root.querySelectorAll<HTMLDetailsElement>('details[data-panel]'))if(panels.includes(panel.dataset.panel))panel.open=true;this.cache.set(id,html);if(wasInside)this.focusAfterUpdate(()=>{const all=[...root.querySelectorAll<HTMLElement>('button,select,summary,input')].filter(e=>e.getClientRects().length&&!e.closest('[inert]'));const same=all.find(e=>!e.matches(':disabled')&&(panel?e.tagName==='SUMMARY'&&e.parentElement?.dataset.panel===panel:Object.keys(focusIdentity).length>0&&Object.entries(focusIdentity).every(([key,value])=>e.dataset[key]===value)));return same??all.slice(Math.max(0,oldIndex)).find(e=>!e.matches(':disabled'))??all.find(e=>!e.matches(':disabled'));});}
 private cancelFlow(){const loading=this.readiness?.state.kind==='load';this.readiness?.cancel();this.onCancelFlow();if(loading){this.session?.cancelPreparedLoad();this.loadPreview=null;this.menuPage='title';}this.flowError='';this.update();}
  menuBack(){if(this.readiness?.state.kind){this.cancelFlow();return;}if(this.talentOpen){this.talentBack();this.update();return;}if(this.menuPage==='load-preview'){this.session?.cancelPreparedLoad();this.loadPreview=null;this.menuPage='load';}else if(this.menuPage==='load'||this.menuPage==='race')this.menuPage='title';else if(this.menuPage==='difficulty')this.menuPage='race';else if(this.menuPage==='confirm')this.menuPage='difficulty';this.flowError='';this.update();}
  pause(){if(this.starship?.isOpen){this.starship.close();return;}if(this.battlePanel&&!this.information){this.closeBattlePanel();return;}if(this.information){this.information=null;this.update();return;}if(this.talentRulesOpen){this.talentRulesOpen=false;this.update();return;}if(this.decisionDetail){this.decisionDetail=null;this.update();return;}if(this.playerServices?.close())return;if(this.squadConsole.close()){this.inputReset();return;}if(!this.carrierInspector.root.hidden){this.carrierInspector.close();return;}if(this.readiness?.state.kind){this.menuBack();return;}if(this.auxiliaryProduction){this.closeAuxiliaryProduction();return;}if(this.settingsOpen){this.settingsOpen=false;if(this.world.phase==='battle')this.world.paused=this.settingsWasPaused;this.inputReset();this.update();return;}if(this.talentOpen){this.talentBack();this.inputReset();this.update();return;}if(this.world.phase==='menu'){this.menuBack();return;}if(this.world.expedition.pendingShopSupply){this.world.cancelShopSupply();this.inputReset();this.update();return;}if(this.world.expedition.pendingShopElite){this.world.cancelShopElite();this.inputReset();this.update();return;}if(this.world.phase==='reward'&&this.intermission.depth){if(this.intermission.current.page==='production')this.clearBuildingDraft();const entry=this.intermission.back();this.update();if(entry?.focus)this.focusAfterUpdate(()=>this.root.querySelector<HTMLElement>(entry.focus));return;}if(this.world.phase==='reward'&&this.world.endlessEntry){this.world.backFromEndlessPreparation();return;}if(this.world.expedition.pendingReceipt||this.world.expedition.pendingTalentLoot||this.world.eliteRescueChoice||this.world.eliteChoice){this.root.querySelector<HTMLButtonElement>('#overlay [data-action=restart]')?.click();return;}if(this.world.phase==='battle'){this.world.paused=!this.world.paused;this.inputReset();this.world.changed();}}
 setLoading(text:string){this.loading=text;this.update();}
 finishLoading(){const missing=missingAssets();this.ready=this.view.initialAssetsLoaded&&missing.length===0&&this.view.modelErrors.length===0;this.loading=this.ready?'战场就绪':'缺少战场素材';this.update();this.root.querySelector<HTMLButtonElement>('[data-action=save-continue]:not(:disabled),[data-action=start]')?.focus();}
 update(){this.downloads.setAllowed(this.settingsOpen&&!this.readiness?.state.kind&&!document.hidden&&(this.world.phase!=='battle'||this.world.paused));shopProgress(this.world).observe();const w=this.world,tutorialInvite=w.starship.account.tutorial?.status==='invited'&&w.starship.account.tutorial.run===w.runId,decisionArchive=this.saveUI&&!this.session?.memoryOnly?decisionSaveActions(this.session?.busy??false):'';this.intermission.sync(w);if(this.buildingDraft&&this.buildingDraftKey!==this.buildingKey())this.clearBuildingDraft();document.body.dataset.rules='mvp';document.body.dataset.race=w.expedition.race;this.root.dataset.race=w.phase==='menu'?(this.menuPage==='title'?this.coverRace:this.menuRace):w.expedition.race;document.body.dataset.touchControls=this.controls.touch;document.body.dataset.desktopControls=this.controls.desktop;const battleUI=w.phase==='battle'&&!w.paused&&(!w.requiresPlayerDecision||tutorialInvite||!!guided(w))&&!this.readiness?.state.kind&&!this.settingsOpen&&!this.talentOpen;const battleShell=w.phase==='battle'&&!this.readiness?.state.kind;this.root.classList.toggle('battle-page',battleShell);this.root.dataset.page=battleShell?'battle':w.phase;document.body.dataset.uiPhase=this.readiness?.state.kind?'loading':this.talentOpen?'talents':this.settingsOpen?'settings':w.phase==='battle'&&!battleUI?'pause':w.phase;this.nativeHud.update(this.squadConsole.mode);this.minimap.update(battleShell,this.preferences.mapCollapsed);
  this.put('minerals',String(Math.floor(w.wallet.minerals)));this.put('gas',String(Math.floor(w.wallet.gas)));this.put('stage',w.endless?`∞ ${w.endless.round}`:romanStage(w.stage));this.put('clock',w.specialStages.active?'挑战':clock(w.duration-w.stageElapsed));
  this.root.dataset.specialKind=w.specialStages.active?.kind??'';this.put('battle-location',esc(w.specialStages.active?SPECIAL_STAGE_NAMES[w.specialStages.active.kind]:w.terrain?.definition?.source.name??'战役前线'));this.put('mission',finalObjectives(w));this.put('random-mission',w.phase==='battle'?randomMissionMarkup(w):'');
  const routine=/守住小队|增援即将落地|已加入队伍|雇佣兵抵达|小队转移完成/.test(w.notice);this.put('notice',w.time<w.noticeUntil&&!routine?w.notice.split(' · ')[0]:'');document.querySelector<HTMLElement>('#notice')!.title=w.notice;this.put('stretch','');
  this.squadConsole.update(battleShell,!!this.view.assetsPending||!!this.readiness?.state.kind);this.carrierInspector.update();
  const actionsReady=!this.view.assetsPending&&!this.readiness?.state.kind;document.body.dataset.battleActionsReady=String(actionsReady);
  const detection=this.root.querySelector<HTMLButtonElement>('#detection')!,nearbyCloak=this.detectionHint.update(w);detection?.classList.toggle('cloak-threat',nearbyCloak);if(nearbyCloak)detection?.setAttribute('aria-label','附近有隐形威胁，使用侦测 · G');

  if(!this.root.querySelector<HTMLElement>('#production-detail')?.hidden)this.put('production-detail',`<span>${RESCUE_PRESENTATION[w.expedition.race].workerName} ${w.workers}</span>${productionGroups(w.expedition).map(group=>{const job=productionGroupJob(w,group),name=group.kind==='hatchery'?'孵化场 '+group.ids[0]:group.kind==='crystal'?'折跃水晶':PRODUCTION_LINES[group.line].name;return `<span>${name} · ${job?SC2_UNITS[job.family].zh+(job.refit?' · 原位改装':' ×'+job.passengers.filter(p=>p.status==='waiting').length)+' · '+(job.state==='training'?fmt(job.remaining)+'s':'救援中'):activeGroupOutputs(group).map(f=>SC2_UNITS[f].zh).join(' / ')||'已关闭'}</span>`;}).join('')}`);
  this.put('production-status',`<span>${RESCUE_PRESENTATION[w.expedition.race].workerName} ${w.workers}</span>`);
  const overlay=document.querySelector<HTMLElement>('#overlay')!;overlay.hidden=!this.battlePanel&&!this.readiness?.state.kind&&!this.settingsOpen&&!this.talentOpen&&w.phase==='battle'&&!w.paused&&(!w.requiresPlayerDecision||tutorialInvite||!!guided(w));
  if(this.saveUI?.failed&&!this.settingsOpen&&(!this.readiness?.showLoading||this.readiness.state.phase==='error')){this.starship?.close();overlay.hidden=false;this.put('overlay',this.saveUI.failureDialog());}
  else if(this.readiness?.showLoading)this.put('overlay',renderReadiness(this.readiness.state,{canExport:!this.session?.memoryOnly,race:this.readiness.state.kind==='load'?this.loadPreview?.snapshot?.config.race??w.expedition.race:this.readiness.state.kind==='new'?this.menuRace:w.expedition.race,difficulty:this.readiness.state.kind==='load'?this.loadPreview?.snapshot?.config.difficulty??w.difficulty:this.readiness.state.kind==='new'?this.menuDifficulty:w.difficulty,map:this.readiness.state.kind==='load'?savedRunInfo(this.loadPreview?.snapshot)?.mapName:this.readiness.state.kind==='endless'?'无尽战场':this.readiness.state.kind==='new'?this.loadingMapName:w.terrain?.definition?.source.name}));

  else if(this.talentOpen)this.put('overlay',this.talentPanel());
  else if(this.settingsOpen)this.put('overlay',(w.phase==='menu'?renderMenu({equipmentUI:this.equipmentUI,page:'title',race:this.coverRace,difficulty:this.menuDifficulty,preset:this.menuPreset,hero:this.starterHeroChoice,loadPreview:null,error:'',coverIndex:this.coverIndexes[this.coverRace],coverLockedRace:this.coverPreference.lockedRace},w.permanentProfile,this.session):w.phase==='reward'?renderIntermission(w,this.saveUI?.render('reward')??'',this.intermission,this.buildingDraft??undefined,this.equipmentUI):'')+this.settingsPanel());
  else if(this.battlePanel)this.put('overlay',(w.phase==='reward'?renderIntermission(w,this.saveUI?.render('reward')??'',this.intermission,undefined,this.equipmentUI):'')+(this.battlePanel==='base'?renderProductionWindow(w,this.productionTab,'battle-panel-close',this.buildingDraft??undefined):this.battlePanel==='progress'?renderEnhancements(w,this.progressTab):renderRunTalents(w)));
  else if(this.auxiliaryProduction)this.put('overlay',renderProductionWindow(w,this.productionTab,'pause-production-close',this.buildingDraft??undefined));
  else if(w.specialStages.active&&w.specialStages.active.phase!=='active')this.put('overlay',specialOverlay(w,this.view.specialLoadError));
  else if(w.expedition.pendingTalentLoot)this.put('overlay',renderTalentLoot(w,this.decisionDetail,decisionArchive));
  else if(w.expedition.pendingShopSupply)this.put('overlay',renderSupplyReplacement(w));
  else if(w.expedition.pendingShopElite){const choice=w.expedition.pendingShopElite,elite=ELITES[choice.variantId],loaded=this.view.gpu.has(elite.model)&&this.view.assetsPending===0,failed=this.view.modelErrors.some(error=>error.startsWith(elite.model+':'));if(loaded)this.preparingElite=null;else if(!failed&&this.preparingElite!==choice.variantId){this.preparingElite=choice.variantId;queueMicrotask(()=>{if(w.expedition.pendingShopElite?.variantId===choice.variantId)this.onPrepareReinforcement();});}this.put('overlay',renderEliteMembers(w,choice.variantId,loaded,failed,this.decisionTarget,true,decisionArchive));}
  else if(w.expedition.pendingReceipt)this.put('overlay',renderFamilyReceipt(w));
  else if(w.eliteRescueChoice){this.put('overlay',renderEliteRescue(w,this.decisionDetail,decisionArchive));}
  else if(w.eliteChoice){const id=w.eliteChoice,e=ELITES[id];const loaded=this.view.gpu.has(e.model)&&this.view.assetsPending===0,failed=this.view.modelErrors.some(error=>error.startsWith(e.model+':'));if(loaded)this.preparingElite=null;else if(!failed&&this.preparingElite!==id){this.preparingElite=id;queueMicrotask(()=>{if(w.eliteChoice===id)this.onPrepareReinforcement();});}this.put('overlay',renderEliteMembers(w,id,loaded,failed,this.decisionTarget,false,decisionArchive));}
  else if(w.phase==='menu')this.put('overlay',this.menuHTML());
  else if(w.phase==='reward')this.put('overlay',renderIntermission(w,this.saveUI?.render('reward')??'',this.intermission,undefined,this.equipmentUI));
  else if(w.phase==='endless-ready')this.put('overlay',renderEndless(w,this.mapPreview.live(w)??''));
  else if(w.phase==='won'||w.phase==='lost'||w.phase==='finished')this.put('overlay',renderVictory(w,this.saveUI?.render('ended')??'',this.session?.busy??false,this.equipmentUI));
  else if(w.paused)this.put('overlay',renderPause(w,this.saveUI?.render('pause')??''));
  else this.put('overlay','');
  const captures=!overlay.hidden||this.squadConsole.isOpen;for(const selector of ['#topbar','#battle-ui-field','#battle-console .console-body']){const node=this.root.querySelector<HTMLElement>(selector);if(node)node.inert=captures;}
  this.root.classList.toggle('in-battle',w.phase==='battle');this.playerServices?.mount(this.root);refreshResourceDownloads(this.root,this.downloads,w.phase==='menu'?this.menuRace:w.expedition.race);
  const focusPhase=this.readiness?.state.kind?'loading:'+this.readiness.state.kind+':'+this.readiness.state.phase:this.talentOpen?'talents:'+this.talentPage+':'+this.talentRace+':'+this.talentLine:this.settingsOpen?'settings':w.phase==='menu'?'menu:'+this.menuPage:w.expedition.pendingTalentLoot?'loot:'+w.expedition.pendingTalentLoot.receipt:w.eliteRescueChoice?'scout:'+w.eliteRescueChoice.receipt:w.expedition.pendingShopSupply?'shop-supply:'+w.expedition.pendingShopSupply.offerId:w.expedition.pendingShopElite?'shop-elite:'+w.expedition.pendingShopElite.offerId+':'+w.expedition.pendingShopElite.variantId:w.expedition.pendingReceipt?'receipt:'+w.expedition.pendingReceipt.id:w.eliteChoice?'elite:'+w.eliteChoice:w.phase==='reward'?'intermission:'+JSON.stringify(this.intermission.current)+':'+w.rewardRound:w.phase+':'+w.paused;if(this.lastPhase!==focusPhase){this.lastPhase=focusPhase;this.inputReset();if(w.phase==='menu'||this.readiness?.state.kind||w.phase==='reward'||w.expedition.pendingReceipt||w.expedition.pendingTalentLoot||w.expedition.pendingShopElite||w.eliteRescueChoice)this.focusAfterUpdate(()=>this.navigationFocus());}
  this.starship?.sync();
 }
 async iconReport(){const ids=[...new Set([...document.querySelectorAll<HTMLImageElement>('img')].map(i=>i.src))];await Promise.all(ids.map(src=>new Promise<void>(resolve=>{const im=new Image();im.onload=()=>{if(im.naturalWidth)this.iconLoaded.add(src);resolve();};im.onerror=()=>resolve();im.src=src;})));return this.iconLoaded.size;}
}
