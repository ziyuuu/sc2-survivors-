// A fixed-pose diagnostic. No changes to asset matrices, simulation or release files.
export function specializeIdentityBind(shader) {
  const matrix = shader.uniforms.unitBind?.value?.elements;
  const multiply = 'return unitAsset*a*unitBind;';
  if (matrix?.length !== 16 || !shader.vertexShader.includes(multiply)) return false;
  for (let i=0; i<16; i++) if (matrix[i] !== (i%5 === 0 ? 1 : 0)) return false;
  shader.vertexShader = shader.vertexShader.replace(multiply, 'return unitAsset*a;');
  return true;
}

export function prepareBindTrial(view, specialize) {
  const renderer = view.renderer, gl = renderer.getContext(), materials = new Set();
  const direct = renderer.renderBufferDirect;
  // Collect the real materials produced by the colour and depth passes.
  try {
    renderer.renderBufferDirect = function (...args) {
      const result = direct.apply(this,args);
      const mat = args[3];
      const program = renderer.properties.get(mat).currentProgram?.program;
      if (!materials.has(mat) && program) {
        const slot = gl.getUniformLocation(program,'unitBind');
        const value = slot && gl.getUniform(program,slot);
        if (value?.length === 16 && value.every((v,i) => v === (i%5 === 0 ? 1 : 0))) materials.add(mat);
      }
      return result;
    };
    view.renderScene(true);
  } finally { renderer.renderBufferDirect = direct; }
  if (!materials.size) throw Error('No submitted material has an identity unitBind');
  const entries = [...materials].map(mat => {
    const compile = mat.onBeforeCompile, key = mat.customProgramCacheKey;
    const originalKey = key.call(mat);
    const specializedKey = () => originalKey + ':qa-identity-bind';
    const specializedCompile = function (shader,renderer) {
      compile.call(this,shader,renderer);
      specialize(shader);
    };
    return {mat,compile,key,specializedCompile,specializedKey};
  });
  return {
    materials,
    set(optimized) {
      for (const {mat,compile,key,specializedCompile,specializedKey} of entries) {
        mat.onBeforeCompile = optimized ? specializedCompile : compile;
        mat.customProgramCacheKey = optimized ? specializedKey : key;
        // Refresh both arms equally. Three retains both linked programs in
        // the same material's cache after the first two actual renders.
        mat.needsUpdate = true;
      }
    },
  };
}
