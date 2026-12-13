import {InputError,readJson} from './profile';

type PrivateEngine={fetch(request:Request):Promise<Response>};
export type MusicScanEngine={service?:PrivateEngine;token?:string};
const maxBody=5_800_000;
const maxDecoded=4_000_000;
const format=/^data:(image\/(?:png|jpeg|webp)|application\/pdf);base64,([A-Za-z0-9+/]+={0,2})$/;
const error=(status:number,code:string)=>new InputError(status,code);

async function available(engine:MusicScanEngine):Promise<boolean>{
  if(!engine.service||!engine.token||engine.token.length<32)return false;
  try{
    const response=await engine.service.fetch(new Request('https://music-omr.internal/health'));
    if(!response.ok)return false;
    const value=await response.json() as {engine?:string;available?:boolean};
    return value.engine==='audiveris'&&value.available===true;
  }catch{return false;}
}

/** Called only after the workspace handler has verified an active editing member.
 * A private service binding is the only allowed destination. Never accept a URL
 * or forward a user's bearer token, profile or workspace information to Core. */
export async function handleMusicScoreScan(request:Request,engine:MusicScanEngine):Promise<Response>{
  if(request.method==='GET')return Response.json({available:await available(engine)});
  if(request.method!=='POST')throw error(405,'method_not_allowed');
  if(!engine.service||!engine.token||engine.token.length<32)throw error(503,'music_omr_unavailable');
  const input=await readJson(request,maxBody) as {image?:unknown;rotation?:unknown;consent?:unknown}|null;
  if(!input||input.consent!==true)throw error(400,'music_scan_consent_required');
  const match=typeof input.image==='string'?format.exec(input.image):null;
  if(!match||match[2].length%4!==0)throw error(415,'music_scan_format_unsupported');
  const decoded=match[2].length/4*3-(match[2].endsWith('==')?2:match[2].endsWith('=')?1:0);
  if(decoded>maxDecoded)throw error(413,'music_scan_too_large');
  const rotation=input.rotation??0;
  if(![0,90,180,270].includes(rotation as number)||(match[1]==='application/pdf'&&rotation!==0))
    throw error(400,'music_scan_rotation_invalid');
  let response:Response;
  try{
    response=await engine.service.fetch(new Request('https://music-omr.internal/v1/score',{
      method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+engine.token},
      body:JSON.stringify({image:input.image,rotation}),
    }));
  }catch{throw error(503,'music_omr_unavailable');}
  if(!response.ok){
    if(response.status===429)throw error(429,'music_omr_busy');
    if(response.status===504)throw error(504,'music_omr_timeout');
    if([400,413,415,422].includes(response.status))throw error(response.status,'music_scan_rejected');
    throw error(503,'music_omr_unavailable');
  }
  const value=await response.json() as {engine?:string;status?:string;notes?:unknown[];parts?:unknown[];musicXml?:string};
  if(value.engine!=='audiveris'||value.status!=='needs_review'||!Array.isArray(value.notes)||
      !value.notes.length||!Array.isArray(value.parts)||!value.parts.length||
      typeof value.musicXml!=='string'||!value.musicXml.trim())
    throw error(502,'music_scan_invalid_result');
  // Recognition alone never updates a workspace or publishes a file.
  return Response.json(value);
}
