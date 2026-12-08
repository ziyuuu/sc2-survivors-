/** Install before the published game creates WebGL programs. Both modes run the
 * same linked shader. The normal mode keeps the original matrix expression. */
export function installPoseBindExperiment(host = globalThis) {
  const prototype = host.WebGL2RenderingContext?.prototype;
  if (!prototype || host.qaStage17PoseBind) return;
  const contexts = new WeakMap();
  const nativeLocation = prototype.getUniformLocation;
  const nativeProgram = prototype.useProgram, nativeInteger = prototype.uniform1i;
  const undo = [];
  function state(gl) {
    let value = contexts.get(gl);
    if (!value) {
      value = {records:new Map(), locations:new WeakMap(), enabled:false, patched:0, selected:new Set()};
      contexts.set(gl,value);
    }
    return value;
  }
  function hook(name, wrap) {
    const descriptor = Object.getOwnPropertyDescriptor(prototype, name);
    const original = prototype[name];
    prototype[name] = wrap(original);
    undo.push(() => descriptor ? Object.defineProperty(prototype,name,descriptor) : delete prototype[name]);
  }
  const expression = 'return unitAsset*a*unitBind;';
  const declaration = 'uniform mat4 unitBind;';
  const flag = 'qaStage17IdentityBind';
  hook('shaderSource', original => function(shader, source) {
    if (source.includes(expression) && source.includes(declaration)) {
      source = source.replace(declaration,declaration+' uniform bool '+flag+';')
        .replace(expression,'if ('+flag+') return unitAsset*a; '+expression);
      state(this).patched++;
    }
    return original.call(this,shader,source);
  });
  hook('getUniformLocation', original => function(program, name) {
    const location = original.call(this,program,name);
    if (!location || name !== 'unitBind') return location;
    const s = state(this);
    let record = s.records.get(program);
    if (!record) {
      const switchLocation = nativeLocation.call(this, program, flag);
      if (!switchLocation) return location;
      record = {program, matrix:location, switchLocation, identity:false, known:false};
      s.records.set(program,record);
    }
    s.locations.set(location,record);
    return location;
  });
  function isIdentity(values, offset = 0) {
    if (!values || values.length < offset+16) return false;
    for (let i=0; i<16; i++) if (values[offset+i] !== (i%5 === 0 ? 1 : 0)) return false;
    return true;
  }
  hook('uniformMatrix4fv', original => function(location, transpose, values, offset = 0) {
    const result = original.apply(this,arguments);
    const s = contexts.get(this), record = s?.locations.get(location);
    if (record) {
      const identity = !transpose && isIdentity(values,offset);
      if ((!record.known || record.identity !== identity) && s.enabled) {
        nativeInteger.call(this,record.switchLocation,identity ? 1 : 0);
        s.selected.add(record);
      }
      record.known = true;
      record.identity = identity;
    }
    return result;
  });
  hook('deleteProgram', original => function(program) {
    const s = contexts.get(this), record = s?.records.get(program);
    if (record) { s.selected.delete(record);s.records.delete(program); }
    return original.apply(this,arguments);
  });
  host.qaStage17PoseBind = {
    set(gl, enabled) {
      const s=state(gl);
      if (s.enabled === enabled) return;
      const previous=gl.getParameter(gl.CURRENT_PROGRAM);
      try {
        for (const record of s.selected) {
          nativeProgram.call(gl,record.program);
          nativeInteger.call(gl,record.switchLocation,enabled && record.known && record.identity ? 1 : 0);
        }
        s.enabled=enabled;
      } finally { nativeProgram.call(gl,previous); }
    },
    audit(gl, render) {
      const s = state(gl), restore = [], used = new Set();
      let identityDraws=0, generalDraws=0, simplifiedDraws=0;
      function inspect(){
        const program=gl.getParameter(gl.CURRENT_PROGRAM);
        const record=s.records.get(program);
        if (!record) return;
        const identity=isIdentity(gl.getUniform(program,record.matrix));
        const actual=Boolean(gl.getUniform(program,record.switchLocation));
        if (!record.known || record.identity !== identity || actual !== (s.enabled && identity)) {
          throw new Error('Matrix or shader switch disagreed with the actual draw');
        }
        s.selected.add(record);used.add(record);
        if (identity) identityDraws++; else generalDraws++;
        if (actual) simplifiedDraws++;
      }
      try {
        for (const name of ['drawArrays','drawElements','drawArraysInstanced','drawElementsInstanced']) {
          const descriptor=Object.getOwnPropertyDescriptor(gl,name), original=gl[name];
          gl[name]=function(...args) { inspect();return original.apply(this,args); };
          restore.push(() => descriptor ? Object.defineProperty(gl,name,descriptor) : delete gl[name]);
        }
        render();
      } finally {for (const fn of restore.reverse()) fn();}
      return {programs:used.size,patchedShaders:s.patched,identityDraws,generalDraws,simplifiedDraws};
    },
    dispose() {for(const fn of undo.reverse()) fn();delete host.qaStage17PoseBind;}
  };
}
