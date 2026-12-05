import {Platform} from 'react-native';
import {apiBinary} from '@/lib/api/client';
import type {DreamBlock} from './dreamWorkspace';

export const SEMENCE_MEDIA_MAX_BYTES=100_000_000;
const ref=/^aspiration-media:(aspiration-[a-f0-9-]{36}):([a-f0-9-]{36})$/;
export const isStoredSemenceMedia=(value:string)=>ref.test(value);
const mimeByExtension:Record<string,string>={wav:'audio/wav',mp3:'audio/mpeg',m4a:'audio/mp4',aac:'audio/aac',ogg:'audio/ogg',oga:'audio/ogg',flac:'audio/flac',mp4:'video/mp4',webm:'video/webm',mov:'video/quicktime',mpeg:'video/mpeg',mpg:'video/mpeg',ogv:'video/ogg',mkv:'video/x-matroska',avi:'video/x-msvideo'};
const documentMimeByExtension:Record<string,string>={"pdf":"application/pdf","txt":"text/plain","md":"text/markdown","doc":"application/msword","docx":"application/vnd.openxmlformats-officedocument.wordprocessingml.document","rtf":"application/rtf","odt":"application/vnd.oasis.opendocument.text","csv":"text/csv","xls":"application/vnd.ms-excel","xlsx":"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet","ppt":"application/vnd.ms-powerpoint","pptx":"application/vnd.openxmlformats-officedocument.presentationml.presentation"};
const documentTypes=new Set(Object.values(documentMimeByExtension));
const allowed=new Set([...Object.values(mimeByExtension),...documentTypes,'audio/x-wav','audio/webm','audio/x-flac']);
export function semenceMediaMime(file:{name:string;type:string}){
 const mime=file.type.toLowerCase();
 const extension=file.name.split('.').pop()?.toLowerCase()||'';
 return documentMimeByExtension[extension]||(allowed.has(mime)?mime:mimeByExtension[extension]||'');
}
export function pickSemenceMedia(onSelected:(file:File)=>void,onError:(message:string)=>void,documents=false){
 if(Platform.OS!=='web'||typeof document==='undefined'){onError('L’import de fichiers nécessite actuellement le navigateur web.');return;}
 const chooser=document.createElement('input');chooser.type='file';chooser.accept=documents?Object.keys(documentMimeByExtension).map(ext=>'.'+ext).join(','):'audio/*,video/*';
 chooser.onchange=()=>{
  const file=chooser.files?.[0];if(!file)return;
  const mime=semenceMediaMime(file);
  if(!file.size||!mime||documentTypes.has(mime)!==documents){onError(documents?'Choisis un document valide.':'Choisis un fichier audio ou vidéo valide.');return;}
  if(file.size>SEMENCE_MEDIA_MAX_BYTES){onError('Le fichier dépasse la limite technique de 100 Mo par transfert.');return;}
  onSelected(file);
 };
 chooser.click();
}
export async function saveSemenceMedia(id:string,revision:number,block:DreamBlock,file:File){
 const mime=semenceMediaMime(file);
 if(!mime||!file.size||file.size>SEMENCE_MEDIA_MAX_BYTES)throw Error('Format ou taille du fichier non pris en charge.');
 const {mediaPreview:_oldPreview,...draft}=block;
 const metadata={...draft,content:'',media:[]};
 const query=new URLSearchParams({revision:String(revision),block:JSON.stringify(metadata)});
 const response=await apiBinary('/api/aspirations/'+id+'/media?'+query.toString(),{method:'POST',body:file,contentType:mime});
 return response.json();
}
export async function fetchSemenceMedia(value:string,shareId?:string,options:{range?:string;signal?:AbortSignal}={}){
 const match=ref.exec(value);if(!match)throw Error('Média indisponible.');
 const query=shareId?'?share='+encodeURIComponent(shareId):'';
 return apiBinary('/api/aspirations/'+match[1]+'/media/'+match[2]+query,options);
}

/** Download an authorized private or explicitly shared file without exposing a bearer in its URL. */
export async function downloadSemenceFile(reference:string,name:string,shareId?:string){
 if(Platform.OS!=='web'||typeof document==='undefined')throw Error('Téléchargement indisponible sur cet appareil.');
 const response=await fetchSemenceMedia(reference,shareId);
 const url=URL.createObjectURL(await response.blob());
 try{
  const a=document.createElement('a');a.href=url;a.download=name;
  document.body.appendChild(a);a.click();a.remove();
 }finally{URL.revokeObjectURL(url);}
}
