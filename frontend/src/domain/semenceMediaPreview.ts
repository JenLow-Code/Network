import type {SemenceMediaPreview} from './dreamWorkspace';
import {extractAudioPeaks} from './audioPeaks';

/** A small JPEG taken from the actual video, never a placeholder. */
export function videoFramePreview(video:HTMLVideoElement):SemenceMediaPreview|undefined{
 if(!video.videoWidth||!video.videoHeight||video.readyState<2)return;
 const canvas=document.createElement('canvas');
 const scale=Math.min(1,240/video.videoWidth,160/video.videoHeight);
 canvas.width=Math.max(1,Math.round(video.videoWidth*scale));
 canvas.height=Math.max(1,Math.round(video.videoHeight*scale));
 const context=canvas.getContext('2d');if(!context)return;
 context.drawImage(video,0,0,canvas.width,canvas.height);
 for(const quality of [.7,.45,.25]){
  const poster=canvas.toDataURL('image/jpeg',quality);
  if(poster.startsWith('data:image/jpeg;base64,')&&poster.length<=24000)
   return {poster,...(Number.isFinite(video.duration)&&video.duration>0?{duration:video.duration}:{})};
 }
}
async function previewVideo(blob:Blob):Promise<SemenceMediaPreview|undefined>{
 if(typeof document==='undefined')return;
 const video=document.createElement('video'),url=URL.createObjectURL(blob);
 video.preload='auto';video.muted=true;video.playsInline=true;
 try{
  return await new Promise(resolve=>{
   let done=false;
   const finish=(preview?:SemenceMediaPreview)=>{if(done)return;done=true;clearTimeout(timeout);resolve(preview);};
   const capture=()=>{try{finish(videoFramePreview(video));}catch{finish();}};
   const timeout=setTimeout(()=>finish(),10000);
   video.onerror=()=>finish();
   video.onloadeddata=()=>{
    const offset=Math.min(1,video.duration*.1);
    if(Number.isFinite(offset)&&offset>.05){
     video.onseeked=capture;
     try{video.currentTime=offset;}catch{capture();}
    }else capture();
   };
   video.src=url;
  });
 }finally{
  video.onloadeddata=null;video.onseeked=null;video.onerror=null;
  video.removeAttribute('src');video.load();URL.revokeObjectURL(url);
 }
}
/** Keep extraction independent from transfer; a failed decoder never fails upload. */
export async function buildSemenceMediaPreview(blob:Blob,kind:'audio'|'video'):Promise<SemenceMediaPreview|undefined>{
 if(typeof window==='undefined')return;
 if(kind==='video')return previewVideo(blob);
 if(typeof AudioContext==='undefined')return;
 const {duration,peaks}=await extractAudioPeaks(blob,128);
 if(!Number.isFinite(duration)||duration<=0)return;
 return {duration,peaks:peaks.map(v=>Math.max(0,Math.min(1,Number.isFinite(v)?v:0)))};
}
