/** Serialize with page.evaluate after binding qaView. Reads active Three bookkeeping without creating a texture or querying GL. */
export function inspectMaterialTables() {
  const view=window.qaView, world=window.qaWorld, props=view?.renderer?.properties;
  if (!view?.gpu) throw Error('Missing release unit batches');
  const batches=new Map(), surfaces=new Set(), textures=new Set(), buffers=new Set(), handles=new Set();
  const rows=[], widths={}, zeroSlotBuffers=new Set(), usedSlotBuffers=new Set();
  let projected128Bytes=0, gpuHandleTexelsBytes=0, peakKnown=true, privateBackings=true;
  const canReadHandles=typeof props?.has==='function' && typeof props.get==='function';
  for (const [key,batch] of view.gpu) {
    const names=batches.get(batch);
    if (names) names.push(key); else batches.set(batch,[key]);
  }
  for (const [batch,models] of batches) for (const [index,surface] of batch.materialSurfaces.entries()) {
    const texture=surface.texture, image=texture.image, data=image.data;
    if (data!==surface.data || !texture.isDataTexture || !(data instanceof Float32Array) ||
        image.height!==40 || image.width*image.height*16!==data.byteLength) throw Error('Unexpected animated material table layout');
    (batch.count>0 ? usedSlotBuffers:zeroSlotBuffers).add(data.buffer);
    if (surfaces.has(surface)) continue;
    surfaces.add(surface);
    const highWater=Array.isArray(surface.slotRows)?surface.slotRows.length:null;
    if (highWater===null) peakKnown=false;
    const cols128=highWater===null?null:Math.min(surface.capacity,Math.max(128,2**Math.ceil(Math.log2(Math.max(highWater,1)))));
    if (buffers.has(data.buffer) || data.byteOffset!==0 || data.byteLength!==data.buffer.byteLength) privateBackings=false;
    buffers.add(data.buffer);
    if (cols128!==null) projected128Bytes+=cols128*image.height*16;
    const meta=canReadHandles && props.has(texture)?props.get(texture):undefined;
    const handle=meta?.__webglTexture;
    if (handle && !handles.has(handle)) { handles.add(handle); gpuHandleTexelsBytes+=data.byteLength; }
    if (!textures.has(texture)) {textures.add(texture); widths[image.width]=(widths[image.width]??0)+1;}
    rows.push({models,index,surfaceMaterial:surface.material.name,textureId:texture.id,capacity:surface.capacity,
      width:image.width,height:image.height,backingBytes:data.buffer.byteLength,texelBytes:data.byteLength,
      lastBatchSlots:batch.count,highestWrittenSlotCount:highWater,projected128Columns:cols128,
      hasWebGlHandle:canReadHandles?!!handle:null,latestThreeVersionOnGpu:handle?meta.__version===texture.version:null});
  }
  let jsBackingBytes=0,zeroLastBatchBytes=0;
  for (const buffer of buffers) jsBackingBytes+=buffer.byteLength;
  for (const buffer of zeroSlotBuffers) if(!usedSlotBuffers.has(buffer))zeroLastBatchBytes+=buffer.byteLength;
  return {stage:world?.stage,tick:world?.tick,phase:world?.phase,batches:batches.size,surfaces:surfaces.size,
    textures:textures.size,buffers:buffers.size,widths,jsBackingBytes,zeroLastBatchBytes,
    projection128Bytes:peakKnown&&privateBackings?projected128Bytes:null,
    webGlHandles:canReadHandles?handles.size:null,logicalTexelBytesWithHandle:canReadHandles?gpuHandleTexelsBytes:null,rows};
}
