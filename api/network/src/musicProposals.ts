import {readyMusicTransfer} from './musicTransfers';
import {authenticate,findPublication,InputError,readJson,type ProfileDatabase} from './profile';
import type {MediaBucket} from './semenceMedia';
type Security={fetch(request:Request):Promise<Response>};
const uuid='[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}';
const trackRoute=new RegExp('^/api/music/(music-'+uuid+')/proposals$');
const itemRoute=new RegExp('^/api/music-proposals/('+uuid+')/(audio|playback|review|accept|reject)$');
export const musicProposalRoute=new RegExp('^/api/(?:me/music-proposals|music/music-'+uuid+'/proposals|music-proposals/'+uuid+'/(?:audio|playback|review|accept|reject))$');
type Obj=Record<string,unknown>;
type Row={id:string;workspace_id:string;workspace_revision:number;publication_id:string;publisher_id:string;proposer_id:string;track_title:string;object_key:string;byte_size:number;status:string;review_state:string;created_at:string;sender_name:string;sender_handle:string;owner_name:string;owner_handle:string};
const fail=(status:number,code:string):never=>{throw new InputError(status,code);};
const select="SELECT q.*,a.display_name AS sender_name,a.handle AS sender_handle,b.display_name AS owner_name,b.handle AS owner_handle FROM net_music_proposals q JOIN net_identity_profiles a ON a.id=q.proposer_id JOIN net_identity_profiles b ON b.id=q.publisher_id WHERE (q.publisher_id=? OR q.proposer_id=?)";
const project=(r:Row)=>({id:r.id,workspaceId:r.workspace_id,trackPublicationId:r.publication_id,trackTitle:r.track_title,status:r.status,reviewState:r.review_state,canArchive:false,description:'',createdAt:r.created_at.replace(' ','T')+'Z',mimeType:'audio/wav',proposer:{id:r.proposer_id,displayName:r.sender_name,handle:r.sender_handle},publisher:{id:r.publisher_id,displayName:r.owner_name,handle:r.owner_handle}});
const audioPath=(id:string)=>'/api/music-proposals/'+id+'/audio';
const array=(x:unknown):Obj[]=>Array.isArray(x)?x.filter((v):v is Obj=>!!v&&typeof v==='object'&&!Array.isArray(v)):[];
function hasContribution(document:Obj,workspaceId:string){
 const state=document.musicNext as Obj|undefined;
 const version=array(state?.versions).find(v=>v.id===state?.activeVersionId);
 const files=array(document.files);
 return array(version?.tracks).some(t=>t.muted!==true&&files.some(f=>f.id===t.sourceFileId&&['audio','track'].includes(String(f.kind))&&typeof f.localFileId==='string'&&f.localFileId.startsWith('r2:'+workspaceId+':')&&typeof f.durationSeconds==='number'&&Number.isFinite(f.durationSeconds)&&f.durationSeconds>0&&Math.min(f.durationSeconds,typeof t.trimEndSeconds==='number'?t.trimEndSeconds:f.durationSeconds)>Math.max(0,typeof t.trimStartSeconds==='number'?t.trimStartSeconds:0)));
}
async function isWav(body:ReadableStream<Uint8Array>){
 const reader=body.getReader(),head=new Uint8Array(12);let size=0;
 try{while(size<head.length){const {done,value}=await reader.read();if(done)break;const chunk=value.subarray(0,head.length-size);head.set(chunk,size);size+=chunk.length;}
 return size===12&&String.fromCharCode(...head.subarray(0,4))==='RIFF'&&String.fromCharCode(...head.subarray(8,12))==='WAVE';
 }finally{await reader.cancel().catch(()=>{});}
}
export async function handleMusicProposals(request:Request,db:ProfileDatabase,security:Security,requestId:string,bucket?:MediaBucket):Promise<Response>{
 try{
  const identity=await authenticate(request,security),viewer=identity.profile_id;
  const active=await db.prepare("SELECT n.id FROM net_identity_profiles n JOIN product_profiles p ON p.id=n.id AND p.user_id=n.user_id JOIN users u ON u.id=n.user_id WHERE n.id=? AND n.user_id=? AND p.product='network' AND p.status='active' AND u.account_status='active'").bind(viewer,identity.id).first();
  if(!active)return fail(403,'network_identity_required');
  const url=new URL(request.url),path=url.pathname,method=request.method;
  const byTrack=trackRoute.exec(path),byItem=itemRoute.exec(path);
  const get=(id:string)=>db.prepare(select+' AND q.id=?').bind(viewer,viewer,id).first<Row>();
  if(path==='/api/me/music-proposals'||byTrack&&method==='GET'){
   if(method!=='GET')return fail(405,'method_not_allowed');
   const role=url.searchParams.get('role');
   const filter=byTrack?' AND q.publication_id=?':role==='received'?' AND q.publisher_id=?':role==='sent'?' AND q.proposer_id=?':'';
   const rows=await db.prepare(select+filter+' ORDER BY q.created_at DESC LIMIT 200').bind(viewer,viewer,...(filter?[byTrack?byTrack[1]:viewer]:[])).all<Row>();
   return Response.json({items:rows.results.map(project)});
  }
  if(byTrack&&method==='POST'){
   if(!bucket)return fail(503,'music_storage_unavailable');
   const source=await findPublication(db,viewer,byTrack[1]);
   if(!source||source.kind!=='music'||!source.audio_object_key||source.owner_profile_id===viewer)return fail(403,'invalid_music_source');
   const workspace=url.searchParams.get('workspaceId')||'',revision=Number(url.searchParams.get('revision'));
   if(!/^music-[a-z0-9-]{1,80}$/.test(workspace)||!Number.isInteger(revision)||revision<1)return fail(400,'invalid_music_proposal');
   const previous=await db.prepare(select+' AND q.workspace_id=?').bind(viewer,viewer,workspace).first<Row>();
   if(previous){if(previous.proposer_id!==viewer||previous.publication_id!==source.id||previous.workspace_revision!==revision)return fail(409,'music_proposal_already_sent');return Response.json({proposal:project(previous)});}
   const draft=await db.prepare("SELECT document,revision FROM net_music_workspaces WHERE id=? AND owner_profile_id=?").bind(workspace,viewer).first<{document:string;revision:number}>();
   if(!draft||draft.revision!==revision)return fail(409,'music_revision_conflict');
   const document=JSON.parse(draft.document) as Obj;
   if(document.collaborationSourceId!==source.id||!hasContribution(document,workspace))return fail(422,'invalid_music_proposal');
   const transferId=url.searchParams.get('transferId');
   const transfer=transferId?await readyMusicTransfer(db,viewer,transferId,'proposal',source.id):null;
   const mime=transfer?.mime_type||(request.headers.get('content-type')||'').split(';')[0],length=transfer?.byte_size??Number(request.headers.get('content-length'));
   if(mime!=='audio/wav'||(!transfer&&!request.body)||!Number.isSafeInteger(length)||length<=44)return fail(400,'invalid_music_mix');
   if(!transfer&&length>100_000_000)return fail(413,'music_mix_too_large');
   const id=crypto.randomUUID(),key=transfer?.object_key||'music-proposal/'+id;
   // A multipart transfer already holds the reviewed bytes. Only legacy small
   // requests write the body here. Attachment is atomic with the proposal row.
   if(!transfer)await bucket.put(key,request.body!,{httpMetadata:{contentType:'audio/wav'}});
   try{
    const object=await bucket.get(key);
    if(!object||object.size!==length||!await isWav(object.body))return fail(400,'invalid_music_mix');
    const verified=await findPublication(db,viewer,source.id);
    if(!verified||verified.audio_object_key!==source.audio_object_key||verified.owner_profile_id!==source.owner_profile_id)return fail(403,'invalid_music_source');
    // Revision predicate and uniqueness prevent stale and duplicate submissions.
    const write=await db.prepare("INSERT INTO net_music_proposals(id,workspace_id,workspace_revision,publication_id,publisher_id,proposer_id,track_title,object_key,byte_size) SELECT ?,?,?,?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM net_music_workspaces w WHERE w.id=? AND w.owner_profile_id=? AND w.revision=?) AND EXISTS(SELECT 1 FROM net_publications p WHERE p.id=? AND p.owner_profile_id=? AND p.kind='music' AND p.audio_object_key=?) ON CONFLICT(workspace_id) DO NOTHING").bind(id,workspace,revision,source.id,source.owner_profile_id,viewer,source.title,key,length,workspace,viewer,revision,source.id,source.owner_profile_id,source.audio_object_key).run();
    if(!write.success)return fail(503,'music_proposals_unavailable');
    const saved=await db.prepare(select+' AND q.workspace_id=?').bind(viewer,viewer,workspace).first<Row>();
    if(!saved||saved.proposer_id!==viewer||saved.workspace_revision!==revision)return fail(409,'music_revision_conflict');
    if(saved.id!==id&&!transfer)await bucket.delete(key).catch(()=>{});
    return Response.json({proposal:project(saved)},{status:saved.id===id?201:200});
   }catch(e){
    // A confirmed row is authoritative even when the response was interrupted.
    const committed=await get(id).catch(()=>undefined);
    if(committed===null&&!transfer)await bucket.delete(key).catch(()=>{});
    throw e;
   }
  }
  if(!byItem)return fail(405,'method_not_allowed');
  const row=await get(byItem[1]);if(!row)return fail(404,'music_proposal_not_found');
  const action=byItem[2];
  if(action==='audio'||action==='playback'){
   if(method!=='GET')return fail(405,'method_not_allowed');
   if(action==='playback')return Response.json({url:'https://api-network.jenlow.net'+audioPath(row.id)});
   if(!bucket)return fail(503,'music_storage_unavailable');
   const object=await bucket.get(row.object_key);
   if(!object||object.size!==row.byte_size)return fail(404,'music_mix_not_found');
   return new Response(object.body,{headers:{'Content-Type':'audio/wav','Content-Length':String(object.size),'Content-Disposition':'attachment','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});
  }
  if(method!=='POST')return fail(405,'method_not_allowed');
  if(row.publisher_id!==viewer)return fail(403,'music_proposal_forbidden');
  if(row.status!=='submitted')return fail(409,'music_proposal_closed');
  if(action==='review'){
   const body=await readJson(request,512) as Obj;
   if(body?.action!=='test')return fail(400,'invalid_music_review');
   await db.prepare("UPDATE net_music_proposals SET review_state='testing' WHERE id=? AND publisher_id=? AND status='submitted'").bind(row.id,viewer).run();
  }else await db.prepare("UPDATE net_music_proposals SET status=? WHERE id=? AND publisher_id=? AND status='submitted'").bind(action==='accept'?'accepted':'rejected',row.id,viewer).run();
  const saved=await get(row.id);if(!saved)return fail(404,'music_proposal_not_found');
  return Response.json({proposal:project(saved)});
 }catch(e){const problem=e instanceof InputError?e:new InputError(503,'music_proposals_unavailable');return Response.json({error:{code:problem.code,requestId}},{status:problem.status});}
}
