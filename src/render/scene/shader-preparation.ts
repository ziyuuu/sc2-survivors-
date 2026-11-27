import type {Material, WebGLRenderer} from 'three';
import {ASSET_REQUEST_TIMEOUT} from '../../assets/preparation-wait';

type ShaderProgram = {program?: WebGLProgram; isReady(): boolean};
type MaterialPrograms = {programs?: Map<string, ShaderProgram>; currentProgram?: ShaderProgram};

// Three creates a new native handle for each link, including after context restoration.
const linked = new WeakSet<WebGLProgram>();
const pollMs = 16;
const stallMs = 1500;

export function verifyShaderLink(gl: WebGLRenderingContext, handle: WebGLProgram) {
 if (gl.isContextLost()) throw Error('着色器编译时 GPU 上下文丢失');
 if (linked.has(handle)) return;
 if (!gl.getProgramParameter(handle, gl.LINK_STATUS)) {
  if (gl.isContextLost()) throw Error('着色器编译时 GPU 上下文丢失');
  throw Error('着色器链接失败：' + (gl.getProgramInfoLog(handle) || '驱动未提供日志'));
 }
 linked.add(handle);
}

export async function waitForShaderLinks(renderer: WebGLRenderer, materials: Set<Material>, cancelled: () => boolean,
 progress?: (done: number, total: number) => void) {
 const gl = renderer.getContext();
 const parallel = renderer.extensions.has('KHR_parallel_shader_compile');
 const pending = new Set<ShaderProgram>();
 for (const material of materials) {
  const {programs, currentProgram} = renderer.properties.get(material) as MaterialPrograms;
  // One material can submit several variants, and several materials can share a program.
  if (programs) for (const program of programs.values()) pending.add(program);
  if (currentProgram) pending.add(currentProgram);
 }
 const total = pending.size;
 let lastProgress = performance.now(), checkingStalled = false;
 progress?.(0, total);
 // Loading pauses normal drawing, which would otherwise submit these commands.
 if (pending.size) gl.flush();
 for (;;) {
  if (gl.isContextLost()) throw Error('着色器编译时 GPU 上下文丢失');
  if (cancelled()) throw Error('战场准备已取消');
  const before = pending.size;
  let next: ShaderProgram | undefined;
  for (const program of pending) {
   const handle = program.program;
   if (!handle || linked.has(handle)) pending.delete(program);
   else if (!parallel || program.isReady()) {
    next = program;
    break;
   }
  }
  const now = performance.now();
  if (pending.size < before) lastProgress = now;
  // A large scene can take longer than one minute while individual links keep finishing.
  if (!next && pending.size && now - lastProgress >= ASSET_REQUEST_TIMEOUT) throw Error('着色器编译等待超时，请重试');
  // Some ANGLE drivers keep reporting KHR completion=false even for linked programs.
  // LINK_STATUS can block, so check one outstanding link per event-loop turn.
  if (!next && pending.size && (checkingStalled || now - lastProgress >= stallMs)) {
   checkingStalled = true;
   next = pending.values().next().value;
  }
  if (next) {
   verifyShaderLink(gl, next.program!);
   pending.delete(next);
  }
  if (pending.size < before) {
   lastProgress = performance.now();
   progress?.(total - pending.size, total);
  }
  if (!pending.size) return;
  await new Promise<void>(resolve => setTimeout(resolve, next ? 0 : pollMs));
 }
}
