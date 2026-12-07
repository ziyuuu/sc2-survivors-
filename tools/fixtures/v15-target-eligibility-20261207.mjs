import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {registerHooks} from 'node:module';
import {fileURLToPath} from 'node:url';
import {transformSync} from 'esbuild';

// Isolated replacement for the ordinary target-eligibility function. Both
// variants use the same World and all callers still enter through the export.
const candidate = `function candidateAttackTarget(w:World,u:Entity,b:Body){
 if(!sixAllows(u,b)||b.hp<=0||(b as Entity).temporaryKind==='shop-nydus'||u.heldBy||b.heldBy)return false;
 const relation=funRelation(w,u,b);
 if(relation===false||relation!==true&&b.owner===u.owner||!visibleTo(w,b,u.owner))return false;
 const wingedType=u.winged?unitData(u).targetType:undefined;
 if(wingedType!==undefined&&wingedType!=='none')return true;
 if(u.heroId==='purifier_flagship')return true;
 const dual=w.entities.get(b.id)?.unitType==='colossus', plane=b.flying?'air':'ground';
 if(!u.arcForm&&!u.arcSphere&&!u.heroId&&u.unitType in SOURCE_UNIT_WEAPON_IDS){
  const weapons=sourceWeaponsForUnit(u.unitType as VerifiedAddedUnitType,weaponMode(u));
  for(const weapon of weapons){
   const type=weapon.targetType;
   if(type==='both'||type===plane||dual&&(type==='air'||type==='ground'))return true;
  }
  return false;
 }
 const type=wingedType??unitData(u).targetType;
 return type==='both'||type===plane||dual&&(type==='air'||type==='ground');
}`;

export function installTargetExperiment() {
 let consulted = false;
 const hook = registerHooks({load(url, context, nextLoad) {
  if (!url.endsWith('/src/simulation/combat/expedition-combat.ts')) return nextLoad(url, context);
  assert.equal(consulted, false, 'Target module was loaded more than once');
  consulted = true;
  const path = fileURLToPath(url), source = readFileSync(path, 'utf8');
  const original = /^export function validAttackTarget\([^\r\n]+$/m.exec(source)?.[0];
  assert.ok(original?.includes('funRelation(w,u,b)===false||funRelation(w,u,b)!==true') &&
   original.includes("planes=target?.unitType==='colossus'?['ground','air']"), 'Review changed target implementation before applying the experiment');
  const instrumentation = `
${candidate}
const originalAttackTarget=validAttackTarget;
let checked=0;
function compareEachTarget(w:World,u:Entity,b:Body){
 const expected=originalAttackTarget(w,u,b), result=candidateAttackTarget(w,u,b);
 if(expected!==result)throw Error('Target eligibility differs at '+w.tick+' for '+u.id+' → '+b.id);
 checked++;
 return result;
}
globalThis.qaDenseTargetExperiment={
 select(variant:string){validAttackTarget=variant==='candidate'?candidateAttackTarget:variant==='verify'?compareEachTarget:originalAttackTarget;},
 checked(){return checked;},
 reference:originalAttackTarget,
 candidate:candidateAttackTarget
};`;
  const js = transformSync(source + '\n' + instrumentation, {loader: 'ts', format: 'esm', target: 'esnext',
   sourcefile: path, sourcemap: 'inline'}).code;
  return {format: 'module', source: js, shortCircuit: true};
 }});
 return () => { hook.deregister(); assert.ok(consulted, 'Candidate target hook was not used'); };
}
