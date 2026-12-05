import {fetchSemenceMedia} from './semenceMedia';
import {ApiRequestError} from '@/lib/api/client';

const workerPath='/semence-media-worker.js';
const route='/_jenlow/semence-media/';
/** The browser's media element cannot attach a bearer. An isolated same-origin
 * transport forwards range requests to the active authenticated page; the
 * worker never receives credentials and never caches any private bytes. */
function transferableStreams(){
 try{
  const channel=new MessageChannel(),stream=new ReadableStream({start(c){c.close();}});
  try{channel.port1.postMessage(stream,[stream as unknown as Transferable]);return true;}
  finally{channel.port1.close();channel.port2.close();}
 }catch{return false;}
}
async function controlledWorker(signal:AbortSignal):Promise<ServiceWorker|null>{
 if(typeof navigator==='undefined'||!navigator.serviceWorker||!transferableStreams())return null;
 const service=navigator.serviceWorker,expected=new URL(workerPath,location.origin).href;
 try{
  const registration=await service.getRegistration();
  const existing=registration?.active||registration?.waiting||registration?.installing;
  if(existing&&existing.scriptURL!==expected)return null;
  if(service.controller?.scriptURL===expected)return service.controller;
  await service.register(workerPath,{scope:'/'});
  if(signal.aborted)return null;
  if(service.controller?.scriptURL===expected)return service.controller;
  return await new Promise(resolve=>{
   const finish=()=>{clearTimeout(timer);service.removeEventListener('controllerchange',finish);signal.removeEventListener('abort',finish);resolve(!signal.aborted&&service.controller?.scriptURL===expected?service.controller:null);};
   const timer=setTimeout(finish,2000);
   service.addEventListener('controllerchange',finish);signal.addEventListener('abort',finish,{once:true});
   if(signal.aborted||service.controller?.scriptURL===expected)finish();
  });
 }catch{return null;}
}
export async function openSemenceStream(reference:string,shareId:string|undefined,signal:AbortSignal):Promise<{uri:string;release:()=>void}|null>{
 const worker=await controlledWorker(signal);
 if(!worker||signal.aborted)return null;
 const id=crypto.randomUUID();
 const service=navigator.serviceWorker;
 const controller=new AbortController();
 const release=()=>{controller.abort();service.removeEventListener('message',onMessage);signal.removeEventListener('abort',release);};
 const onMessage=(event:MessageEvent)=>{
  const data=event.data,port=event.ports[0];
  if(event.source!==worker||data?.type!=='jenlow-semence-media'||data.id!==id||!port||controller.signal.aborted)return;
  const range=typeof data.range==='string'&&/^bytes=\d*-\d*$/.test(data.range)?data.range:undefined;
  void (async()=>{
   try{
    const response=await fetchSemenceMedia(reference,shareId,{range,signal:controller.signal});
    const headers:Record<string,string>={};
    for(const name of ['Content-Type','Content-Length','Content-Range','Accept-Ranges']){const value=response.headers.get(name);if(value)headers[name]=value;}
    const body=response.body;
    if(body)port.postMessage({status:response.status,headers,body},[body as unknown as Transferable]);
    else port.postMessage({status:response.status,headers,body:null});
   }catch(e){try{port.postMessage({status:e instanceof ApiRequestError&&[401,403,404,416].includes(e.status)?e.status:503,headers:{},body:null});}catch{}}
   finally{port.close();}
  })();
 };
 service.addEventListener('message',onMessage);signal.addEventListener('abort',release,{once:true});
 if(signal.aborted){release();return null;}
 return {uri:new URL(route+id,location.origin).href,release};
}
