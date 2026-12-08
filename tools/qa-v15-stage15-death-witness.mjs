/** Untimed visual replay only. Read the presented canvas before WebGL discards it. */
export function installStage15DeathWitness(reference = null) {
 const g = window, world = g.qaWorld, view = g.qaView;
 const controller = view.cameraController, renderer = view.renderer;
 const step = world.step, update = controller.update, render = view.renderScene;
 const live = () => world.stage === 15 && world.phase === 'battle' && !world.paused &&
  !g.qaReady.state.kind && !view.assetsPending && !view.modelErrors.length && !document.hidden;
 let death, captureTick, target, witness, png;
 let serial = world.visualSerial;

 world.step = function (...args) {
  if (captureTick !== undefined && world.tick >= captureTick) return;
  const tick = world.tick;
  const value = step.apply(this, args);
  if (!live() || world.tick === tick || death) return value;
  const event = world.visualEvents.find(e => e.serial > serial && e.kind === 'death' &&
   e.unitType === 'baneling' && e.sourceTeam === 'enemy' && !e.equipmentProjection);
  serial = world.visualSerial;
  if (event) {
   death = {tick: world.tick, seconds: world.stageElapsed, time: event.time, serial: event.serial,
    entity: event.entityId, unit: event.unitType, team: event.sourceTeam, revealed: event.revealed,
    equipmentProjection: Boolean(event.equipmentProjection), x: event.x, z: event.z};
   captureTick = world.tick + 2;
  }
  return value;
 };
 controller.update = function (anchor, ...args) {
  if (!live() || captureTick !== world.tick) return update.call(this, anchor, ...args);
  target ??= reference?.camera.target ?? [death.x, view.ground(death), death.z];
  controller.target.set(...target);
  return update.call(this, {x: target[0], y: target[1], z: target[2]}, ...args);
 };
 view.renderScene = function (displayed = true) {
  if (!displayed || !live() || captureTick !== world.tick || !target || witness) return render.call(this, displayed);
  const draw = renderer.renderBufferDirect, dangerDraws = new Set();
  renderer.renderBufferDirect = function (...args) {
   const before = renderer.info.render.calls;
   const result = draw.apply(this, args);
   const [, , , material, object] = args;
   if (renderer.info.render.calls > before && material?.name === 'original-acid-danger-decal' &&
    object?.parent?.name === 'low-original-texture-danger') dangerDraws.add(object.name);
   return result;
  };
  let value;
  try {value = render.call(this, displayed);}
  finally {renderer.renderBufferDirect = draw;}
  const camera = view.camera, canvas = view.canvas, source = view.sourceCombatEffects;
  const requests = [...source.player.requests].filter(key => key.startsWith(`event:${death.serial}:`));
  const matches = (a, b) => Array.isArray(b) && a.length === b.length && a.every((n, i) => Math.abs(n - b[i]) < 1e-7);
  const pose = {target: controller.target.toArray(), position: camera.position.toArray(),
   quaternion: camera.quaternion.toArray(), projection: camera.projectionMatrix.toArray(),
   ...view.cameraOutput, mode: view.cameraMode};
  const buffer = {width: canvas.width, height: canvas.height,
   cssWidth: view.viewportSize.width, cssHeight: view.viewportSize.height,
   pixelRatio: renderer.getPixelRatio(), antialias: renderer.getContext().getContextAttributes()?.antialias};
  png = canvas.toDataURL('image/png');
  witness = {observed: true, death, tick: world.tick, seconds: world.stageElapsed, age: world.time - death.time,
   camera: pose, buffer, combatDetail: view.combatDetail,
   nativeDeath: {sceneVisible: source.sourceScene.visible, eventRequests: requests,
    frameModelCounts: source.player.modelCounts.get('BanelingDeath') ?? null},
   lowDangerDraws: [...dangerDraws].sort(),
   presented: {...view.displayedFrame}, comparison: reference ? {
    sameDeath: ['tick','serial','entity','unit','team','revealed','x','z'].every(key => death[key] === reference.death[key]),
    sameTick: world.tick === reference.tick,
    sameView: ['target','position','quaternion','projection'].every(key => matches(pose[key], reference.camera[key])),
    sameBuffer: Object.keys(buffer).every(key => buffer[key] === reference.buffer[key]),
   } : null};
  return value;
 };
 return {
  done: () => Boolean(witness),
  result: () => ({witness: witness ?? {observed: false, death, tick: world.tick, seconds: world.stageElapsed}, png}),
 };
}
