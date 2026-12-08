import assert from 'node:assert/strict';
import test from 'node:test';
import {installProjectionWarmTrial, projectionTrialBlockers} from './qa-v15-projection-warm-trial.mjs';

function fixture() {
 const parent = {children: [], add(mesh) {mesh.parent = this; this.children.push(mesh);}};
 const makeMesh = name => ({name, material: {}, parent: null, removeFromParent() {
  if (!this.parent) return;
  this.parent.children.splice(this.parent.children.indexOf(this), 1);
  this.parent = null;
 }});
 class Batch {
  apparitionMeshes = [];
  enableApparitions(scene) {
   if (this.apparitionMeshes.length) return;
   const mesh = makeMesh('equipment-apparition');
   scene.add(mesh);
   this.apparitionMeshes.push(mesh);
  }
  dispose() { this.apparitionMeshes.forEach(mesh => mesh.removeFromParent()); }
  add() { this.lastMeshCount = this.apparitionMeshes.length; }
 }
 const ordinary = makeMesh('ordinary');
 const runtime = {enabled: true, account: {run: {race: 'terran'}, equipped: {terran: {}}},
  projections: new Map(), captured: new Map(), combatSources: new Map(), life: {pending: new Map()}};
 const world = {phase: 'reward', battlefield: {mode: 'endless'}, endless: {round: 4},
  expedition: {race: 'terran'}, starship: runtime, tick: 124200, entities: new Map()};
 const model = new Batch(), second = new Batch();
 model.enableApparitions(parent); parent.add(ordinary); second.enableApparitions(parent);
 const firstGhost = model.apparitionMeshes[0], secondGhost = second.apparitionMeshes[0];
 const view = {gpu: new Map([['marine', model], ['thor', second]]), corpses: new Map(), contextEpoch: 1,
  renderer: {render() {}, renderBufferDirect() {}}, screenWarmed: new Set([firstGhost]), async warmPresentationBatches() {}};
 const readiness = {state: {kind: 'load'}, last: {request: {snapshot: {state: world, starship: {runtime}}}},
  background: {async enter() { return () => {}; }}};
 return {view, readiness, world, parent, model, second, Batch, firstGhost, secondGhost, ordinary};
}

test('B waits for the normal gate, detaches apparatus and restores original order and warmed membership', async () => {
 const f = fixture(), trial = installProjectionWarmTrial(f.view, f.readiness, f.world, 'B', projectionTrialBlockers);
 assert.equal(f.view.screenWarmed.has(f.firstGhost), true);
 assert.equal(f.parent.children.length, 3);
 await f.readiness.background.enter();
 assert.equal(trial.report().activated, true);
 assert.deepEqual(f.parent.children, [f.ordinary]);
 assert.equal(f.model.apparitionMeshes.length, 0);
 assert.equal(f.view.screenWarmed.has(f.firstGhost), false);
 const newBatch = new f.Batch(); newBatch.enableApparitions(f.parent);
 assert.equal(newBatch.apparitionMeshes.length, 0);
 trial.restore();
 assert.deepEqual(f.parent.children.slice(0, 3), [f.firstGhost, f.ordinary, f.secondGhost]);
 assert.equal(f.view.screenWarmed.has(f.firstGhost), true);
 assert.equal(newBatch.apparitionMeshes.length, 1);
});

test('unknown or newly enabled producer falls back to old meshes and disqualifies the sample', async () => {
 const f = fixture(), trial = installProjectionWarmTrial(f.view, f.readiness, f.world, 'B', projectionTrialBlockers);
 await f.readiness.background.enter();
 f.readiness.state.kind = 'reinforcement';
 f.world.starship.account.equipped.terran.attribute = 'changed';
 await f.readiness.background.enter();
 assert.equal(f.model.apparitionMeshes.length, 1);
 assert.equal(trial.report().ineligible[0].at, 'departure-gate');
 trial.restore();
});

test('a genuine alpha submit restores before drawing and a retired batch stays retired', async () => {
 const f = fixture(), trial = installProjectionWarmTrial(f.view, f.readiness, f.world, 'B', projectionTrialBlockers);
 await f.readiness.background.enter();
 f.second.dispose();
 f.world.phase = 'battle';
 f.model.add(...Array(15).fill(null), {entityId: 2, apparition: {opacity: .7}});
 assert.equal(trial.report().liveTransparent, 1);
 assert.equal(trial.report().ineligible[0].at, 'actual-transparent-submit');
 assert.equal(f.model.lastMeshCount, 1);
 assert.equal(f.secondGhost.parent, null);
 trial.restore();
});

test('low danger records the first real battle submission without warming or changing meshes', () => {
 const f=fixture(),root={};
 f.view.scene=f.parent;
 f.view.lowDanger={root};
 const material={visible:true},object={name:'native-danger:acid',visible:true,parent:root};
 const draw=()=>f.view.renderer.renderBufferDirect({},f.parent,{},material,object,null);
 const trial=installProjectionWarmTrial(f.view,f.readiness,f.world,'B',projectionTrialBlockers,false,true);
 f.world.phase='battle';
 draw();
 assert.equal(trial.report().firstLowDangerDraw,null);
 f.readiness.state.kind=null;
 draw();
 const event=trial.report().firstLowDangerDraw;
 assert.deepEqual([event.key,event.tick],[object.name,f.world.tick]);
 f.world.tick++;
 draw();
 assert.equal(trial.report().firstLowDangerDraw,event);
 assert.deepEqual(f.parent.children,[f.firstGhost,f.ordinary,f.secondGhost]);
 trial.restore();
});
