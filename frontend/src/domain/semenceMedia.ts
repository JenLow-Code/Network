import {Platform} from 'react-native';
import {apiBinary} from '@/lib/api/client';
import type {DreamBlock} from './dreamWorkspace';

export const SEMENCE_MEDIA_MAX_BYTES=100_000_000;
const ref=/^aspiration-media:(aspiration-[a-f0-9-]{36}):([a-f0-9-]{36})$/;
export const isStoredSemenceMedia=(value:string)=>ref.test(value);
const mimeByExtension:Record<string,string>={wav:'audio/wav',mp3:'audio/mpeg',m4a:'audio/mp4',aac:'audio/aac',ogg:'audio/ogg',oga:'audio/ogg',flac:'audio/flac',mp4:'video/mp4',webm:'video/webm',mov:'video/quicktime',mpeg:'video/mpeg',mpg:'video/mpeg',ogv:'video/ogg',mkv:'video/x-matroska',avi:'video/x-msvideo'};
const allowed=new Set([...Object.values(mimeByExtension),'audio/x-wav','audio/webm','audio/x-flac']);
export function semenceMediaMime(file:{name:string;type:string}){
 const mime=file.type.toLowerCase();
 return allowed.has(mime)?mime:mimeByExtension[file.name.split('.').pop()?.toLowerCase()||'']||'';
}
export function pickSemenceMedia(onSelected:(file:File)=>void,onError:(message:string)=>void){
 if(Platform.OS!=='web'||typeof document==='undefined'){onError('L’import de fichiers nécessite actuellement le navigateur web.');return;}
 const chooser=document.createElement('input');chooser.type='file';chooser.accept='audio/*,video/*';
 chooser.onchange=()=>{
  const file=chooser.files?.[0];if(!file)return;
  if(!file.size||!semenceMediaMime(file)){onError('Choisis un fichier audio ou vidéo valide.');return;}
  if(file.size>SEMENCE_MEDIA_MAX_BYTES){onError('Le fichier dépasse la limite technique de 100 Mo par transfert.');return;}
  onSelected(file);
 };
 chooser.click();
}
export async function saveSemenceMedia(id:string,revision:number,block:DreamBlock,file:File){
 const mime=semenceMediaMime(file);
 if(!mime||!file.size||file.size>SEMENCE_MEDIA_MAX_BYTES)throw Error('Fichier audio ou vidéo non pris en charge.');
 const metadata={...block,content:'',media:[]};
 const query=new URLSearchParams({revision:String(revision),block:JSON.stringify(metadata)});
 const response=await apiBinary('/api/aspirations/'+id+'/media?'+query.toString(),{method:'POST',body:file,contentType:mime});
 return response.json();
}
export async function fetchSemenceMedia(value:string,shareId?:string){
 const match=ref.exec(value);if(!match)throw Error('Média indisponible.');
 const query=shareId?'?share='+encodeURIComponent(shareId):'';
 return apiBinary('/api/aspirations/'+match[1]+'/media/'+match[2]+query);
}
