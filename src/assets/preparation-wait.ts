/** Deadlines apply to asynchronous waits, not synchronous decoding or driver calls.
 * A caller that owns mutable scene work must retain its lane until that work drains. */
export const ASSET_REQUEST_TIMEOUT=60000;
export const PREPARATION_WAIT_TIMEOUT=120000;
/** Retry a complete preparation pass so verified resources from earlier passes remain reusable. */
export async function retryAssetPreparation<T>(work:()=>Promise<T>,onRetry:(attempt:number,delayMs:number)=>void=()=>{},delay=(ms:number)=>new Promise<void>(resolve=>setTimeout(resolve,ms))){
 for(let attempt=0;;attempt++){
  try{return await work();}catch(error){
   if(attempt>=3)throw error;
   const delayMs=1000*2**attempt;onRetry(attempt+1,delayMs);await delay(delayMs);
  }
 }
}
export function waitForAsset<T>(work:PromiseLike<T>,label:string,timeoutMs=ASSET_REQUEST_TIMEOUT,signal?:AbortSignal):Promise<T>{
 return new Promise<T>((resolve,reject)=>{
  let settled=false;
  const finish=(ok:boolean,value:unknown)=>{if(settled)return;settled=true;clearTimeout(timer);signal?.removeEventListener('abort',abort);if(ok)resolve(value as T);else reject(value);};
  const abort=()=>finish(false,Error('资源准备已取消'));
  const timer=setTimeout(()=>finish(false,Error(label+'等待超时，请重试')),timeoutMs);
  Promise.resolve(work).then(value=>finish(true,value),error=>finish(false,error));
  if(signal?.aborted)abort();else signal?.addEventListener('abort',abort,{once:true});
 });
}
/** A group of bounded operations may take longer than any one of its operations. */
export function waitForAssetProgress<T>(start:(progress:(done:number)=>void)=>PromiseLike<T>,label:string,timeoutMs=ASSET_REQUEST_TIMEOUT,signal?:AbortSignal):Promise<T>{
 if(signal?.aborted)return Promise.reject(Error('资源准备已取消'));
 return new Promise<T>((resolve,reject)=>{
  let completed=0,settled=false;
  const finish=(ok:boolean,value:unknown)=>{
   if(settled)return;
   settled=true;clearTimeout(timer);signal?.removeEventListener('abort',abort);
   if(ok)resolve(value as T);else reject(value);
  };
  const abort=()=>finish(false,Error('资源准备已取消'));
  const timeout=()=>finish(false,Error(label+'等待超时，请重试'));
  let timer=setTimeout(timeout,timeoutMs);
  signal?.addEventListener('abort',abort,{once:true});
  const progress=(done:number)=>{
   if(settled||!Number.isFinite(done)||done<=completed)return;
   completed=done;clearTimeout(timer);timer=setTimeout(timeout,timeoutMs);
  };
  try{Promise.resolve(start(progress)).then(value=>finish(true,value),error=>finish(false,error));}
  catch(error){finish(false,error);}
 });
}

/** Keep the abort controller alive through body consumption, including a stalled body. */
export async function fetchAsset<T>(request:typeof fetch,input:RequestInfo|URL,init:RequestInit,consume:(response:Response)=>Promise<T>,timeoutMs=ASSET_REQUEST_TIMEOUT){
 const controller=new AbortController(),abort=()=>controller.abort();
 init.signal?.addEventListener('abort',abort,{once:true});if(init.signal?.aborted)controller.abort();
 try{if(controller.signal.aborted)throw Error('资源准备已取消');return await waitForAsset(request(input,{...init,signal:controller.signal}).then(consume),'资源读取',timeoutMs,controller.signal);}
 finally{init.signal?.removeEventListener('abort',abort);controller.abort();}
}
