import ancientAssets from '../../deploy/runtime/protoss-archaeology-assets.json';
import {TUTORIAL_ASSETS} from './tutorial';
import {TUTORIAL_VOICE_ASSETS} from './tutorial-voice';
import {COMBAT_AUDIO_ASSETS} from './combat-audio';
import {MUSIC_ASSETS} from './music';
import {FUN_PROP_ASSETS} from './fun-props.generated';
import {MISSION_ASSETS} from './mission-assets';
import {RUNTIME_ASSETS} from './runtime.generated';
import protossSixAssets from '../../deploy/runtime/protoss-six-assets.json';
import {ZERG_SIX_ASSETS} from './zerg-six.generated';
import {TERRAN_SIX_ASSETS} from './terran-six';
import {BIO_ASSETS} from './bio';
import {ARMED_SUPPORT_ASSETS} from './armed-support';
import {INTERMISSION_ART_ASSETS} from './intermission-art';
import {NATIVE_HUD_ASSETS} from './native-hud-art';
import {MATERIAL_TEXTURE_ASSETS} from './material-textures';
import {ENVIRONMENT_TEXTURE_ASSETS} from './environment-textures';
import {ENVIRONMENT_SCENERY_ASSETS} from './environment-scenery';
import {COMBAT_EFFECT_ASSETS} from './combat-effects';
import {UI_ART_ASSETS} from './ui-art.generated';
import {STARSHIP_ART_ASSETS} from './starship-art.generated';
import {isRetiredAsset} from './retired';
export const ASSETS=new Map([...TUTORIAL_VOICE_ASSETS,...TUTORIAL_ASSETS,...RUNTIME_ASSETS,...TERRAN_SIX_ASSETS,...ZERG_SIX_ASSETS,...protossSixAssets,...ancientAssets,...BIO_ASSETS,...ARMED_SUPPORT_ASSETS,...FUN_PROP_ASSETS,...MISSION_ASSETS,...UI_ART_ASSETS,...INTERMISSION_ART_ASSETS,...NATIVE_HUD_ASSETS,...MATERIAL_TEXTURE_ASSETS,...ENVIRONMENT_TEXTURE_ASSETS,...ENVIRONMENT_SCENERY_ASSETS,...COMBAT_EFFECT_ASSETS,...COMBAT_AUDIO_ASSETS,...STARSHIP_ART_ASSETS,...MUSIC_ASSETS].filter(a=>!isRetiredAsset(a.id)).map(a=>[a.id,a]));
declare global {interface Window {__SC2_EMBEDDED__?:Record<string,string>;__SC2_PACK_ACTIVE__?:boolean;__SC2_REPORT__?:unknown}}
let platformAssetUrl:((id:string)=>string|null)|null=null;
/** The mini-game host only exposes verified, locally prepared asset paths. */
export function configurePlatformAssetUrl(resolver:((id:string)=>string|null)|null){platformAssetUrl=resolver;}
export function assetUrl(id:string):string|null {if(platformAssetUrl)return platformAssetUrl(id);const host=globalThis as typeof globalThis&{__SC2_EMBEDDED__?:Record<string,string>;__SC2_PACK_ACTIVE__?:boolean};const embedded=host.__SC2_EMBEDDED__?.[id];if(embedded)return embedded;if(host.__SC2_PACK_ACTIVE__)return null;const a=ASSETS.get(id);return a?.status==='available'?a.url:null;}
export const missingAssets=()=>RUNTIME_ASSETS.filter(a=>a.required&&a.status!=='available');
export function icon(id:string,label='',cls=''){const src=assetUrl(id);return src?`<img class="${cls}" src="${src}" alt="${label}" draggable="false">`:`<span class="missing-icon" ${ASSETS.get(id)?.status==='available'?`data-deferred-icon="${id}" data-icon-class="${cls}"`:''} title="${label}">${label||'?'}</span>`;}
