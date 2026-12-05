import {InputError} from './profile';

export const musicAssetLimit=16*1024*1024;
export const publishableAudioTypes=['audio/wav','audio/mpeg','audio/mp4','audio/ogg','audio/webm','audio/aac'] as const;
const fail=(status:number,code:string):never=>{throw new InputError(status,code);};
type Obj=Record<string,unknown>;
const object=(x:unknown):x is Obj=>!!x&&typeof x==='object'&&!Array.isArray(x);
export function validateMusicPassage(passage:unknown){
 if(passage!==undefined&&(!object(passage)||typeof passage.bookCode!=='string'||!/^[1-3]?[A-Za-z]{2,5}$/.test(passage.bookCode)||typeof passage.bookName!=='string'||!passage.bookName.trim()||passage.bookName.length>80||typeof passage.chapter!=='number'||!Number.isInteger(passage.chapter)||passage.chapter<1||passage.chapter>150||typeof passage.verse!=='number'||!Number.isInteger(passage.verse)||passage.verse<1||passage.verse>176||typeof passage.text!=='string'||!passage.text.trim()||passage.text.length>4000))return fail(400,'invalid_music_bible_passage');
 return passage;
}

export async function readMusicBytes(request:Request,maxBytes=musicAssetLimit){
 const declared=Number(request.headers.get('content-length')||0);
 if(declared>maxBytes)return fail(413,'music_asset_too_large');
 if(!request.body)return fail(400,'music_asset_empty');
 const reader=request.body.getReader(),chunks:Uint8Array[]=[];let total=0;
 try{for(;;){const {done,value}=await reader.read();if(done)break;total+=value.byteLength;if(total>maxBytes){await reader.cancel();return fail(413,'music_asset_too_large');}chunks.push(value);}}
 finally{reader.releaseLock();}
 if(!total)return fail(400,'music_asset_empty');
 const bytes=new Uint8Array(total);let offset=0;for(const c of chunks){bytes.set(c,offset);offset+=c.byteLength;}return bytes.buffer;
}

const extensionMime:Record<string,string>={wav:'audio/wav',mp3:'audio/mpeg',m4a:'audio/mp4',ogg:'audio/ogg',webm:'audio/webm',aac:'audio/aac'};
export const uploadRights='Le membre confirme disposer des droits de publication et avoir respecté les crédits requis.';
export function matchesAudio(bytes:Uint8Array,mime:string){
 const at=(index:number,text:string)=>text.split('').every((c,i)=>bytes[index+i]===c.charCodeAt(0));
 switch(mime){
  case 'audio/wav':return (at(0,'RIFF')||at(0,'RF64')||at(0,'RIFX'))&&at(8,'WAVE');
  case 'audio/mpeg':return at(0,'ID3')||(bytes[0]===255&&(bytes[1]&224)===224);
  case 'audio/mp4':return at(4,'ftyp');
  case 'audio/ogg':return at(0,'OggS');
  case 'audio/webm':return bytes[0]===26&&bytes[1]===69&&bytes[2]===223&&bytes[3]===163;
  case 'audio/aac':return at(0,'ID3')||(bytes[0]===255&&(bytes[1]&246)===240);
  default:return false;
 }
}
export async function readFinishedMusic(request:Request){
 const type=request.headers.get('content-type')||'';
 if(!/^multipart\/form-data\s*;/i.test(type))return fail(400,'invalid_music_upload');
 const body=await readMusicBytes(request,musicAssetLimit+32768);
 let form:FormData;
 try{form=await new Response(body,{headers:{'Content-Type':type}}).formData();}catch{return fail(400,'invalid_music_upload');}
 const seen=new Set<string>();
 form.forEach((_value,key)=>{if(seen.has(key)||!['audio','biblePassage','uploadId','rightsConfirmed','title','creator','source'].includes(key))fail(400,'invalid_music_upload');seen.add(key);});
 const file=form.get('audio'),id=form.get('uploadId'),confirmed=form.get('rightsConfirmed');
 if(confirmed!=='true')return fail(400,'music_rights_confirmation_required');
 if(typeof id!=='string'||!/^music-[a-z0-9-]{1,80}$/.test(id))return fail(400,'invalid_music_upload');
 if(!file||typeof file==='string'||!file.size||file.size>musicAssetLimit)return fail(400,'invalid_music_upload');
 const fallbackTitle=file.name.replace(/\.[^.]+$/,'').trim().slice(0,200);
 const suppliedTitle=form.get('title'),suppliedCreator=form.get('creator'),suppliedSource=form.get('source');
 const metadata=(value:FormDataEntryValue|null,max:number,code:string)=>{
  if(value===null)return undefined;
  if(typeof value!=='string'||!value.trim()||value.trim().length>max||/[\u0000-\u001f]/.test(value))return fail(400,code);
  return value.trim();
 };
 const title=metadata(suppliedTitle,200,'invalid_music_title')??fallbackTitle;
 const creator=metadata(suppliedCreator,200,'invalid_music_creator');
 const source=metadata(suppliedSource,2048,'invalid_publication_link');
 if(!title||/[\u0000-\u001f]/.test(title))return fail(400,'invalid_music_title');
 const extension=file.name.split('.').pop()?.toLowerCase()||'';
 if(!Object.hasOwn(extensionMime,extension))return fail(415,'music_asset_not_playable');
 const mime=extensionMime[extension];
 const bytes=await file.arrayBuffer();
 if(!matchesAudio(new Uint8Array(bytes),mime))return fail(422,'music_asset_not_playable');
 let passage:unknown;
 const raw=form.get('biblePassage');
 if(raw!==null){if(typeof raw!=='string'||raw.length>12000)return fail(400,'invalid_music_bible_passage');try{passage=JSON.parse(raw);}catch{return fail(400,'invalid_music_bible_passage');}validateMusicPassage(passage);}
 return {title,creator,source,mime,bytes,sourceKey:'upload:'+id,biblePassage:passage};
}
