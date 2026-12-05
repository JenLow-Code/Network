import {authenticate,findPublication,InputError,readJson,type ProfileDatabase} from './profile';
import {matchesAudio,publishableAudioTypes,readMusicBytes} from './musicUploads';
import type {MediaBucket} from './semenceMedia';

// Operational storage ceilings, independent of the transport chunk size.
export const workspaceQuota=10*1024**3;
export const maxMusicFileBytes=2*1024**3;
export const musicPartBytes=8*1024**2;
type Purpose='workspace'|'publication'|'proposal';
type Transfer={id:string;owner_profile_id:string;purpose:Purpose;scope_id:string;object_key:string;upload_id:string;byte_size:number;mime_type:string;state:string};
type Security={fetch(request:Request):Promise<Response>};
type Part={partNumber:number;etag:string};
type Upload={uploadId:string;uploadPart(number:number,bytes:ArrayBuffer):Promise<Part>;complete(parts:Part[]):Promise<{size:number}>;abort():Promise<void>};
type MultipartBucket=MediaBucket&{createMultipartUpload(key:string,options:{httpMetadata:{contentType:string}}):Promise<Upload>;resumeMultipartUpload(key:string,id:string):Upload};
const multipart=(b?:MediaBucket):b is MultipartBucket=>!!b&&'createMultipartUpload' in b&&typeof b.createMultipartUpload==='function'&&'resumeMultipartUpload' in b&&typeof b.resumeMultipartUpload==='function';
const uuid='[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}';
const item=new RegExp('^/api/music-transfers/('+uuid+')(?:/(complete|parts/([1-9][0-9]*)))?$');
export const musicTransferRoute=new RegExp('^/api/music-transfers(?:/'+uuid+'(?:/(?:complete|parts/[1-9][0-9]*))?)?$');
const fail=(status:number,code:string):never=>{throw new InputError(status,code);};
const allowedMime=(mime:unknown)=>typeof mime==='string'&&(publishableAudioTypes as readonly string[]).includes(mime);
const editable="(w.owner_profile_id=? OR EXISTS (SELECT 1 FROM net_music_memberships m WHERE m.workspace_id=w.id AND m.profile_id=? AND m.status='accepted' AND m.role IN ('co-owner','active')))";
const get=(db:ProfileDatabase,viewer:string,id:string)=>db.prepare("SELECT * FROM net_music_transfers WHERE id=? AND owner_profile_id=?").bind(id,viewer).first<Transfer>();
async function canUpload(db:ProfileDatabase,viewer:string,purpose:Purpose,scope:string){
 if(purpose==='workspace')return !!await db.prepare("SELECT w.id FROM net_music_workspaces w JOIN net_identity_profiles n ON n.id=w.owner_profile_id JOIN product_profiles p ON p.id=n.id AND p.user_id=n.user_id JOIN users u ON u.id=n.user_id WHERE w.id=? AND "+editable+" AND p.product='network' AND p.status='active' AND u.account_status='active'").bind(scope,viewer,viewer).first();
 if(purpose==='proposal'){const song=await findPublication(db,viewer,scope);return !!song&&song.kind==='music'&&!!song.audio_object_key&&song.owner_profile_id!==viewer;}
 return scope===''&&!!await db.prepare("SELECT id FROM net_identity_profiles WHERE id=? AND profile_visibility<>'private'").bind(viewer).first();
}
export async function readyMusicTransfer(db:ProfileDatabase,viewer:string,id:unknown,purpose:Purpose,scope=''){
 if(typeof id!=='string'||!new RegExp('^'+uuid+'$').test(id))return fail(400,'invalid_music_transfer');
 const row=await get(db,viewer,id);
 if(!row||row.purpose!==purpose||row.scope_id!==scope||row.state!=='ready')return fail(404,'music_transfer_not_ready');
 if(!await canUpload(db,viewer,purpose,scope))return fail(403,'music_edit_forbidden');
 return row;
}
async function cleanup(db:ProfileDatabase,bucket:MultipartBucket,row:Transfer){
 const lock=await db.prepare("UPDATE net_music_transfers SET state='aborting',updated_at=CURRENT_TIMESTAMP WHERE id=? AND owner_profile_id=? AND state IN ('open','ready','aborting')").bind(row.id,row.owner_profile_id).run();
 if(!lock.success||!lock.meta?.changes)return false;
 await bucket.resumeMultipartUpload(row.object_key,row.upload_id).abort().catch(()=>{});
 await bucket.delete(row.object_key);
 if(row.purpose==='workspace')await db.prepare("DELETE FROM net_music_assets WHERE id=? AND workspace_id=? AND attached=0 AND state='pending'").bind(row.id,row.scope_id).run();
 await db.prepare("DELETE FROM net_music_transfers WHERE id=? AND state='aborting'").bind(row.id).run();
 await db.prepare("DELETE FROM net_music_asset_cleanup WHERE object_key=?").bind(row.object_key).run();
 return true;
}
export async function expireMusicTransfers(db:ProfileDatabase,bucket:MediaBucket,viewer:string){
 if(!multipart(bucket))return;
 const rows=await db.prepare("SELECT * FROM net_music_transfers WHERE owner_profile_id=? AND (state='aborting' OR (state IN ('open','ready') AND updated_at<datetime('now','-24 hours'))) LIMIT 10").bind(viewer).all<Transfer>();
 for(const row of rows.results)await cleanup(db,bucket,row).catch(()=>{});
}
function completion(row:Transfer){return {uploadId:row.id,...(row.purpose==='workspace'?{id:'r2:'+row.scope_id+':'+row.id}:{})};}
async function verifyObject(bucket:MediaBucket,row:Transfer){
 const object=await bucket.get(row.object_key);if(!object)return false;
 const reader=object.body.getReader(),head=new Uint8Array(12);let size=0;
 try{while(size<head.length){const {done,value}=await reader.read();if(done)break;const chunk=value.subarray(0,head.length-size);head.set(chunk,size);size+=chunk.length;}
 return object.size===row.byte_size&&object.httpMetadata?.contentType===row.mime_type&&matchesAudio(head.subarray(0,size),row.mime_type);
 }finally{await reader.cancel().catch(()=>{});}
}
async function start(request:Request,db:ProfileDatabase,bucket:MultipartBucket,viewer:string){
 const b=await readJson(request,1024) as Record<string,unknown>;
 if(!b||!['workspace','publication','proposal'].includes(String(b.purpose))||typeof b.scopeId!=='string'||typeof b.byteSize!=='number'||!Number.isSafeInteger(b.byteSize)||b.byteSize<=0||!allowedMime(b.mimeType))return fail(400,'invalid_music_transfer');
 const purpose=b.purpose as Purpose,scope=b.scopeId,mime=b.mimeType as string,size=b.byteSize;
 if(size>maxMusicFileBytes)return fail(413,'music_file_too_large');
 if(purpose==='workspace'&&!/^music-[a-z0-9-]{1,80}$/.test(scope)||purpose==='proposal'&&(!new RegExp('^music-'+uuid+'$').test(scope)||mime!=='audio/wav')||purpose==='publication'&&scope!=='')return fail(400,'invalid_music_transfer');
 if(!await canUpload(db,viewer,purpose,scope))return fail(403,'music_edit_forbidden');
 await expireMusicTransfers(db,bucket,viewer);
 const id=crypto.randomUUID(),key=purpose==='workspace'?scope+'/'+id:'music-transfer/'+id;
 const upload=await bucket.createMultipartUpload(key,{httpMetadata:{contentType:mime}});
 try{
  if(purpose==='workspace'){
   const reserve=await db.prepare("INSERT INTO net_music_assets(id,workspace_id,uploader_id,byte_size,mime_type) SELECT ?,?,?,?,? WHERE EXISTS(SELECT 1 FROM net_music_workspaces w WHERE w.id=? AND "+editable+") AND (SELECT COALESCE(SUM(byte_size),0) FROM net_music_assets WHERE workspace_id=?)+?<=? AND (SELECT COUNT(*) FROM net_music_assets WHERE workspace_id=?)<500").bind(id,scope,viewer,size,mime,scope,viewer,viewer,scope,size,workspaceQuota,scope).run();
   if(!reserve.success||!reserve.meta?.changes)return fail(409,'music_asset_quota_or_permission');
  }
  const result=await db.prepare("INSERT INTO net_music_transfers(id,owner_profile_id,purpose,scope_id,object_key,upload_id,byte_size,mime_type) SELECT ?,?,?,?,?,?,?,? WHERE (SELECT COALESCE(SUM(byte_size),0) FROM net_music_transfers WHERE owner_profile_id=? AND state<>'consumed')+?<=? AND (SELECT COUNT(*) FROM net_music_transfers WHERE owner_profile_id=? AND state<>'consumed')<20").bind(id,viewer,purpose,scope,key,upload.uploadId,size,mime,viewer,size,workspaceQuota,viewer).run();
  if(!result.success||!result.meta?.changes)return fail(409,'music_transfer_quota');
  return Response.json({uploadId:id,partBytes:musicPartBytes},{status:201});
 }catch(e){await upload.abort().catch(()=>{});if(purpose==='workspace')await db.prepare("DELETE FROM net_music_assets WHERE id=? AND state='pending'").bind(id).run().catch(()=>{});throw e;}
}
export async function handleMusicTransfers(request:Request,db:ProfileDatabase,security:Security,requestId:string,bucket?:MediaBucket):Promise<Response>{
 try{
  const identity=await authenticate(request,security),viewer=identity.profile_id;
  const active=await db.prepare("SELECT n.id FROM net_identity_profiles n JOIN product_profiles p ON p.id=n.id AND p.user_id=n.user_id JOIN users u ON u.id=n.user_id WHERE n.id=? AND n.user_id=? AND p.product='network' AND p.status='active' AND u.account_status='active'").bind(viewer,identity.id).first();
  if(!active)return fail(403,'network_identity_required');
  if(!multipart(bucket))return fail(503,'music_transfer_unavailable');
  const path=new URL(request.url).pathname,method=request.method;
  if(path==='/api/music-transfers'){
   if(method!=='POST')return fail(405,'method_not_allowed');
   return await start(request,db,bucket,viewer);
  }
  const route=item.exec(path);if(!route)return fail(404,'music_transfer_not_found');
  const row=await get(db,viewer,route[1]);if(!row)return fail(404,'music_transfer_not_found');
  if(method==='DELETE'&&!route[2]){
   if(!await cleanup(db,bucket,row))return fail(409,'music_transfer_locked');
   return Response.json({deleted:true});
  }
  if(!await canUpload(db,viewer,row.purpose,row.scope_id))return fail(403,'music_edit_forbidden');
  const upload=bucket.resumeMultipartUpload(row.object_key,row.upload_id),count=Math.ceil(row.byte_size/musicPartBytes);
  if(method==='PUT'&&route[3]){
   if(row.state!=='open')return fail(409,'music_transfer_locked');
   const number=Number(route[3]);if(number>count)return fail(400,'invalid_music_part');
   const expected=Math.min(musicPartBytes,row.byte_size-(number-1)*musicPartBytes);
   const bytes=await readMusicBytes(request,expected);
   if(bytes.byteLength!==expected||number===1&&!matchesAudio(new Uint8Array(bytes),row.mime_type))return fail(400,'invalid_music_part');
   const part=await upload.uploadPart(number,bytes);
   await db.prepare("UPDATE net_music_transfers SET updated_at=CURRENT_TIMESTAMP WHERE id=? AND state='open'").bind(row.id).run();
   return Response.json(part);
  }
  if(method!=='POST'||route[2]!=='complete')return fail(405,'method_not_allowed');
  if(row.state==='ready'||row.state==='consumed')return Response.json(completion(row));
  if(!['open','finishing'].includes(row.state))return fail(409,'music_transfer_locked');
  const b=await readJson(request,100000) as {parts?:Part[]};
  if(!Array.isArray(b?.parts)||b.parts.length!==count||b.parts.some((p,i)=>!p||p.partNumber!==i+1||typeof p.etag!=='string'||!p.etag||p.etag.length>200))return fail(400,'invalid_music_parts');
  const changed=await db.prepare("UPDATE net_music_transfers SET state='finishing',updated_at=CURRENT_TIMESTAMP WHERE id=? AND state IN ('open','finishing')").bind(row.id).run();
  if(!changed.success||!changed.meta?.changes)return fail(409,'music_transfer_locked');
  // Recover a completed object if a prior response or database write failed.
  if(!await verifyObject(bucket,row)){
   await upload.complete(b.parts);
   if(!await verifyObject(bucket,row))return fail(422,'invalid_music_transfer_object');
  }
  if(row.purpose==='workspace'){
   const asset=await db.prepare("UPDATE net_music_assets SET state='ready' WHERE id=? AND workspace_id=? AND uploader_id=? AND EXISTS(SELECT 1 FROM net_music_workspaces w WHERE w.id=? AND "+editable+")").bind(row.id,row.scope_id,viewer,row.scope_id,viewer,viewer).run();
   if(!asset.success||!asset.meta?.changes)return fail(409,'music_asset_quota_or_permission');
  }
  const saved=await db.prepare("UPDATE net_music_transfers SET state=?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND state='finishing'").bind(row.purpose==='workspace'?'consumed':'ready',row.id).run();
  if(!saved.success||!saved.meta?.changes)return fail(503,'music_transfer_unavailable');
  return Response.json(completion(row));
 }catch(e){const problem=e instanceof InputError?e:new InputError(503,'music_transfer_unavailable');return Response.json({error:{code:problem.code,requestId}},{status:problem.status});}
}
