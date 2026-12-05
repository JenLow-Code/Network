import {InputError} from './profile';

// The existing private R2 binding is shared by Network media. Separate keys
// prevent collisions with music-workspace and publication objects.
export type MediaBucket={
 put(key:string,body:ArrayBuffer|ReadableStream<Uint8Array>,options?:{httpMetadata:{contentType:string}}):Promise<unknown>;
 get(key:string,options?:{range:{offset:number;length:number}}):Promise<{body:ReadableStream<Uint8Array>;size:number;httpMetadata?:{contentType?:string}}|null>;
 head?(key:string):Promise<{size:number;httpMetadata?:{contentType?:string}}|null>;
 delete(key:string):Promise<void>;
};
const uuid='[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}';
const refPattern=new RegExp('^aspiration-media:(aspiration-'+uuid+'):('+uuid+')$');
export const mediaRoute=new RegExp('^/api/aspirations/(aspiration-'+uuid+')/media(?:/('+uuid+'))?$');
const documentTypes=new Set(["application/pdf","text/plain","text/markdown","application/msword","application/vnd.openxmlformats-officedocument.wordprocessingml.document","application/rtf","application/vnd.oasis.opendocument.text","text/csv","application/vnd.ms-excel","application/vnd.openxmlformats-officedocument.spreadsheetml.sheet","application/vnd.ms-powerpoint","application/vnd.openxmlformats-officedocument.presentationml.presentation"]);
export const mediaKindForMime=(mime:string)=>documentTypes.has(mime)?'document':mime.startsWith('video/')?'video':'audio';
export const mediaTypes=new Set([...documentTypes,'audio/wav','audio/x-wav','audio/mpeg','audio/mp4','audio/ogg','audio/webm','audio/aac','audio/flac','audio/x-flac','video/mp4','video/webm','video/quicktime','video/mpeg','video/ogg','video/x-matroska','video/x-msvideo']);
export const MAX_UPLOAD_BYTES=100_000_000; // Cloudflare Free/Pro request-body ceiling, no transcoding.
export const mediaRef=(aspiration:string,asset:string)=>'aspiration-media:'+aspiration+':'+asset;
export const isMediaRef=(value:unknown):value is string=>typeof value==='string'&&refPattern.test(value);
export const isMediaKind=(value:unknown)=>['audio','music','video','document','pdf'].includes(String(value));
export const mediaKey=(aspiration:string,asset:string)=>'aspiration-media/'+aspiration+'/'+asset;
type Obj=Record<string,unknown>;
export const mediaBlocks=(value:unknown):Obj[]=>Array.isArray(value)?value.filter((v):v is Obj=>!!v&&typeof v==='object'&&!Array.isArray(v)):[];
export const hasMedia=(blocks:unknown,ref:string)=>mediaBlocks(blocks).some(b=>isMediaKind(b.kind)&&b.content===ref);
/** Validate bounded, presentation-only metadata without accepting arbitrary image URLs. */
export function validMediaPreview(value:unknown,kind:unknown):boolean{
 if(!value||typeof value!=='object'||Array.isArray(value)||!['video','audio','music'].includes(String(kind)))return false;
 const p=value as Obj;
 if(Object.keys(p).some(k=>!['duration','peaks','poster'].includes(k)))return false;
 if(p.duration!==undefined&&(typeof p.duration!=='number'||!Number.isFinite(p.duration)||p.duration<=0))return false;
 if(p.peaks!==undefined&&(kind==='video'||!Array.isArray(p.peaks)||p.peaks.length<1||p.peaks.length>128||!p.peaks.every(v=>typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=1)))return false;
 if(p.poster!==undefined&&(kind!=='video'||typeof p.poster!=='string'||p.poster.length>24000||!/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(p.poster)))return false;
 return p.peaks!==undefined||p.poster!==undefined;
}
export function validateMediaChanges(previous:unknown,next:unknown){
 const old=mediaBlocks(previous);
 for(const b of mediaBlocks(next)){
  if(b.mediaPreview!==undefined&&(!isMediaRef(b.content)||!validMediaPreview(b.mediaPreview,b.kind)))throw new InputError(400,'invalid_aspiration_media_preview');
  if(isMediaRef(b.content)&&(!isMediaKind(b.kind)||!old.some(a=>a.id===b.id&&a.kind===b.kind&&a.content===b.content)))
   throw new InputError(400,'invalid_aspiration_media');
 }
}
export function validateUpload(request:Request){
 const mime=(request.headers.get('content-type')||'').toLowerCase().split(';')[0].trim();
 if(!mediaTypes.has(mime))throw new InputError(415,'unsupported_aspiration_media');
 const raw=request.headers.get('content-length')||'';
 const size=Number(raw);
 if(!/^[0-9]+$/.test(raw)||!Number.isSafeInteger(size)||size<=0||!request.body)throw new InputError(400,'invalid_aspiration_media');
 if(size>MAX_UPLOAD_BYTES)throw new InputError(413,'aspiration_media_too_large');
 return {mime,size,body:request.body};
}
/** Resolve a single HTTP byte range without downloading the whole object. */
export function mediaByteRange(header:string,size:number):{offset:number;length:number}|null{
 const match=/^bytes=(\d*)-(\d*)$/.exec(header.trim());
 if(!match||(!match[1]&&!match[2])||size<1)return null;
 if(!match[1]){
  const suffix=Number(match[2]);if(!Number.isSafeInteger(suffix)||suffix<=0)return null;
  const length=Math.min(size,suffix);return {offset:size-length,length};
 }
 const offset=Number(match[1]),end=match[2]?Number(match[2]):size-1;
 if(!Number.isSafeInteger(offset)||!Number.isSafeInteger(end)||offset<0||offset>=size||end<offset)return null;
 return {offset,length:Math.min(size-1,end)-offset+1};
}
export async function readStoredMedia(bucket:MediaBucket,key:string,rangeHeader?:string|null){
 const metadata=rangeHeader&&bucket.head?await bucket.head(key):null;
 if(rangeHeader&&bucket.head&&!metadata)throw new InputError(404,'aspiration_media_not_found');
 const range=metadata&&rangeHeader?mediaByteRange(rangeHeader,metadata.size):null;
 if(metadata&&!range)return new Response(null,{status:416,headers:{'Content-Range':'bytes */'+metadata.size,'Accept-Ranges':'bytes','Cache-Control':'no-store'}});
 const object=await bucket.get(key,range?{range}:undefined);
 const mime=object?.httpMetadata?.contentType||metadata?.httpMetadata?.contentType||'';
 if(!object||!mediaTypes.has(mime))throw new InputError(404,'aspiration_media_not_found');
 const headers:Record<string,string>={'Content-Type':mime,'Content-Length':String(range?range.length:object.size),'Content-Disposition':mediaKindForMime(mime)==='document'?'attachment':'inline','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'};
 if(bucket.head)headers['Accept-Ranges']='bytes';
 if(range&&metadata)headers['Content-Range']='bytes '+range.offset+'-'+(range.offset+range.length-1)+'/'+metadata.size;
 return new Response(object.body,{status:range?206:200,headers});
}
