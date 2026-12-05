import {api,apiBinary,ApiRequestError} from '@/lib/api/client';
type Purpose='workspace'|'publication'|'proposal';
type Part={partNumber:number;etag:string};
type Completed={uploadId:string;id?:string};

// Compatibility threshold, not an audio file-size restriction. Larger files
// use exactly the same bytes via bounded multipart requests.
export const LEGACY_AUDIO_BYTES=16*1024**2;
const mime:Record<string,string>={wav:'audio/wav',mp3:'audio/mpeg',m4a:'audio/mp4',ogg:'audio/ogg',webm:'audio/webm',aac:'audio/aac'};
export function musicAudioMime(file:{name:string;type?:string}){
 return mime[file.name.split('.').pop()?.toLowerCase()||'']||'';
}
function retryable(error:unknown){return !(error instanceof ApiRequestError)||error.status===0||error.status>=500||error.status===429;}
async function retry<T>(work:()=>Promise<T>){
 try{return await work();}catch(e){if(!retryable(e))throw e;return work();}
}
/** Never loads the entire source into a JS ArrayBuffer or modifies its quality. */
export async function transferMusicFile(file:Blob,mimeType:string,purpose:Purpose,scopeId=''):Promise<Completed>{
 const session=await api<{uploadId:string;partBytes:number}>('/api/music-transfers',{method:'POST',auth:'required',body:{purpose,scopeId,mimeType,byteSize:file.size}});
 if(!/^[a-f0-9-]{36}$/.test(session.uploadId)||!Number.isSafeInteger(session.partBytes)||session.partBytes<5*1024**2||session.partBytes>32*1024**2)throw Error('Transfert non confirmé.');
 const path='/api/music-transfers/'+session.uploadId,parts:Part[]=[];
 try{
  for(let offset=0;offset<file.size;offset+=session.partBytes){
   const partNumber=parts.length+1,body=file.slice(offset,Math.min(file.size,offset+session.partBytes));
   const part=await retry(async()=>await (await apiBinary(path+'/parts/'+partNumber,{method:'PUT',body,contentType:'application/octet-stream'})).json() as Part);
   if(part.partNumber!==partNumber||!part.etag)throw Error('Bloc non confirmé.');
   parts.push(part);
  }
  const done=await retry(()=>api<Completed>(path+'/complete',{method:'POST',auth:'required',body:{parts}}));
  if(done.uploadId!==session.uploadId)throw Error('Transfert non confirmé.');
  return done;
 }catch(e){await api(path,{method:'DELETE',auth:'required'}).catch(()=>{});throw e;}
}
