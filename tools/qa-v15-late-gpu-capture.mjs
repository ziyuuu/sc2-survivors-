/** Two bounded CDP captures. Hold completed streams until play ends. */
import fs from 'node:fs/promises';
import path from 'node:path';

export const lateGpuFocus = [[2563, 2569], [2639, 2646]];
export const lateGpuWindows = [[2545, 2581], [2620, 2658]];

export function lateGpuCategories(available) {
 const base = ['toplevel', 'blink.user_timing', 'cc', 'viz', 'gpu'];
 const detail = available.filter(name => /^(?:disabled-by-default-)?gpu\.(?:service|decoder|command_buffer|client|angle|ipc)(?:[._-](?:decoder|scheduler|commands))?$/i.test(name));
 return [...new Set([...base, ...detail])];
}

export async function endLateTrace(cdp) {
 const result = new Promise(resolve => cdp.once('Tracing.tracingComplete', resolve));
 await cdp.send('Tracing.end');
 return result;
}

export async function saveLateTrace(cdp, stream, filename) {
 const output = await fs.open(filename, 'wx');
 try {
  for (;;) {
   const data = await cdp.send('IO.read', {handle:stream,size:1024*1024});
   await output.write(Buffer.from(data.data,data.base64Encoded?'base64':'utf8'));
   if (data.eof) break;
  }
 } finally {
  await output.close();
  await cdp.send('IO.close', {handle:stream});
 }
}

export async function bindLateGpuCapture(page, directory, ranges=lateGpuWindows) {
 const cdp = await page.context().newCDPSession(page);
 const categoryResult = await cdp.send('Tracing.getCategories').catch(error => ({error:String(error)}));
 const categories = lateGpuCategories(categoryResult.categories ?? []);
 const windows = ranges.map(([low, high], index) => ({index, low, high}));
 let queue = Promise.resolve(), active = null;

 async function closeWindow(window) {
  const {stream, dataLossOccurred} = await endLateTrace(cdp);
  active = null;
  window.stream = stream;
  window.dataLossOccurred = dataLossOccurred ?? null;
  if (!stream) window.error = 'Trace stream missing';
 }

 function boundary({index, edge, tick, at}) {
  const window = windows[index];
  if (!window) return;
  queue = queue.then(async () => {
   if (edge === 'start') {
    window.requestedStart = {tick,at};
    if (active) throw Error(`Prior trace ${active.index} still active`);
    await cdp.send('Tracing.start',{transferMode:'ReturnAsStream',traceConfig:{recordMode:'recordUntilFull',
     traceBufferSizeInKb:16384,includedCategories:categories}});
    active = window;
    window.clock = await page.evaluate(i => ({tick:window.qaWorld.tick,
     at:performance.mark(`sc2-v15-late-gpu-anchor:${i}`).startTime}),index);
   } else if (edge === 'end') {
    window.requestedEnd = {tick,at};
    if (active === window) await closeWindow(window);
   }
  }).catch(error => { window.error = String(error); });
 }

 await page.exposeBinding('qaLateGpuTraceBoundary', (_, value) => boundary(value));
 return {async finish() {
  try {
   await queue;
   if (active) {active.forcedStop = true;await closeWindow(active);}
   for (const window of windows) {
    if (!window.stream) continue;
    const stream = window.stream;
    delete window.stream;
    try {
     const filename = `gpu-window-${window.index + 1}.json`;
     await saveLateTrace(cdp, stream, path.join(directory,filename));
     window.filename = filename;
    } catch (error) {window.error = String(error);}
   }
   return {categoryResult,categories,windows};
  } finally {await cdp.detach();}
 }};
}
