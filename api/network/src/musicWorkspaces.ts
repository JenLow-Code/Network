import {handleMusicScoreScan,type MusicScanEngine} from './musicScoreScan';
import {handleMusicWorkspaceMessages} from './musicWorkspaceMessages';
import {albumTitleForWorkspace,handleMusicAlbums} from './musicAlbums';
import {authenticate,readJson,InputError,findPublication,type ProfileDatabase} from './profile';
import {readMusicBytes,validateMusicPassage,publishableAudioTypes} from './musicUploads';
type Security={fetch(request:Request):Promise<Response>};
export type {MediaBucket as MusicBucket} from './semenceMedia';
import type {MediaBucket as MusicBucket} from './semenceMedia';
import {workspaceQuota,expireMusicTransfers} from './musicTransfers';
const assetPattern=/^r2:(music-[a-z0-9-]{1,80}):([a-f0-9-]{36})$/;
const mediaTypes=new Set([...publishableAudioTypes,'audio/midi','application/pdf','application/vnd.openxmlformats-officedocument.wordprocessingml.document','application/msword','text/plain','application/xml','image/png','image/jpeg','image/webp']);
type Asset={id:string;uploader_id:string|null;byte_size:number;mime_type:string;state:string};
const assetKey=(workspace:string,id:string)=>workspace+'/'+id;
function assetRefs(value:unknown,ids=new Set<string>()):Set<string>{
 if(Array.isArray(value)){for(const v of value)assetRefs(v,ids);}
 else if(value&&typeof value==='object'){
  for(const [k,v] of Object.entries(value)){
   if(['localFileId','instrumentSampleLocalId','scoreLocalId','localAudioId','coverLocalId'].includes(k)&&v!==undefined&&v!==null&&v!==''){
    if(typeof v!=='string'||!assetPattern.test(v))fail(422,'music_media_unavailable');
    ids.add(v as string);
   }else if(v&&typeof v==='object')assetRefs(v,ids);
  }
 }
 return ids;
}
async function validateAssetRefs(db:ProfileDatabase,project:Obj,id:string){
 const refs=assetRefs(project);
 if(!refs.size)return;
 if(refs.size>500)return fail(413,'music_too_many_assets');
 const rows=await db.prepare("SELECT id,mime_type FROM net_music_assets WHERE workspace_id=? AND state='ready'").bind(id).all<{id:string;mime_type:string}>();
 const allowed=new Set(rows.results.map(r=>'r2:'+id+':'+r.id));
 if([...refs].some(key=>!allowed.has(key)))return fail(422,'music_asset_not_found');
 if(project.coverLocalId&&!rows.results.some(r=>'r2:'+id+':'+r.id===project.coverLocalId&&['image/png','image/jpeg','image/webp'].includes(r.mime_type)))return fail(422,'invalid_music_cover');
}
async function drainAssetCleanup(db:ProfileDatabase,bucket:MusicBucket){
 // Only tombstones from deleted asset rows; no active workspace can reference these keys.
 const rows=await db.prepare("SELECT object_key FROM net_music_asset_cleanup ORDER BY created_at LIMIT 20").bind().all<{object_key:string}>();
 for(const row of rows.results){
  try{await bucket.delete(row.object_key);await db.prepare("DELETE FROM net_music_asset_cleanup WHERE object_key=?").bind(row.object_key).run();}
  catch{/* Keep tombstone for a later retry; never report physical deletion as confirmed. */}
 }
}

type Obj=Record<string,unknown>;
type Role='owner'|'co-owner'|'active'|'passive';
type Row={id:string;document:string;revision:number;owner_profile_id:string;role:Role};
const canEdit=(role:Role)=>role!=='passive';
const canManage=(role:Role)=>role==='owner'||role==='co-owner';
const memberRole=(role:unknown):role is Exclude<Role,'owner'>=>role==='co-owner'||role==='active'||role==='passive';
const limit=700_000;
const arrayFields=['instruments','versions','files','sections','lyrics','layers','needs','suggestions','messages'];
const object=(x:unknown):x is Obj=>!!x&&typeof x==='object'&&!Array.isArray(x);
const fail=(status:number,code:string):never=>{throw new InputError(status,code);};
const validKey=(key:unknown):key is {tonic:number;mode:'major'|'minor'}=>object(key)&&
 typeof key.tonic==='number'&&Number.isInteger(key.tonic)&&key.tonic>=0&&key.tonic<12&&
 (key.mode==='major'||key.mode==='minor');
const validTonality=(value:unknown)=>object(value)&&validKey(value.key)&&validKey(value.originalKey)&&
 typeof value.semitones==='number'&&Number.isInteger(value.semitones)&&Math.abs(value.semitones)<=127&&
 value.key.mode===value.originalKey.mode&&((value.originalKey.tonic+value.semitones)%12+12)%12===value.key.tonic;
function validate(value:unknown,id:string,email:string):Obj{
 if(!object(value))return fail(400,'invalid_music_project');
 if(value.id!==id||typeof value.ownerEmail!=='string'||value.ownerEmail.toLowerCase()!==email.toLowerCase())return fail(403,'music_owner_mismatch');
 if(typeof value.title!=='string'||!value.title.trim()||value.title.length>200||
   typeof value.description!=='string'||value.description.length>10000||
   typeof value.originalLanguage!=='string'||!value.originalLanguage.trim()||value.originalLanguage.length>100||
   typeof value.createdAt!=='string'||!Number.isFinite(Date.parse(value.createdAt)))return fail(400,'invalid_music_project');
 if(arrayFields.some(key=>!Array.isArray(value[key])))return fail(400,'invalid_music_project');
 validateMusicPassage(value.biblePassage);
 // This release supports real written resources, not fake binary uploads or shared invitations.
 if(value.publishedId||value.masterMediaId||value.masterUrl||value.coverMediaId||
    (Array.isArray(value.shareInvitations)&&value.shareInvitations.length))return fail(422,'music_media_or_sharing_unavailable');
 const projectFiles=value.files as unknown[];
 if(projectFiles.length>300)return fail(413,'music_too_many_files');
 for(const f of projectFiles){
   if(!object(f)||typeof f.id!=='string'||typeof f.title!=='string'||!Array.isArray(f.sectionIds)||
      !['lyrics','note','idea','score','audio','track','document'].includes(String(f.kind))||
      (f.externalUrl!==undefined&&(f.kind!=='idea'||typeof f.externalUrl!=='string'||!/^https:\/\/(?:www\.youtube\.com\/watch\?v=[a-zA-Z0-9_-]{11}|open\.spotify\.com\/track\/[a-zA-Z0-9]{22}|soundcloud\.com\/[a-zA-Z0-9_-]+\/[a-zA-Z0-9_-]+)$/.test(f.externalUrl)||f.localFileId||f.musicEvents)))return fail(422,'music_media_unavailable');
   if(f.scoreTonality!==undefined&&(f.kind!=='score'||!validTonality(f.scoreTonality)))return fail(400,'invalid_music_tonality');
   if(f.musicEvents!==undefined){
     if(!Array.isArray(f.musicEvents)||f.musicEvents.length>16000)return fail(400,'invalid_music_notes');
     for(const n of f.musicEvents){
       if(!object(n)||typeof n.midi!=='number'||!Number.isInteger(n.midi)||n.midi<0||n.midi>127||
        typeof n.startBeats!=='number'||!Number.isFinite(n.startBeats)||n.startBeats<0||
        typeof n.lengthBeats!=='number'||!Number.isFinite(n.lengthBeats)||n.lengthBeats<=0)return fail(400,'invalid_music_notes');
     }
   }
 }
 const references=new Set(projectFiles.filter(f=>object(f)&&typeof f.externalUrl==='string').map(f=>(f as Obj).id));
 const state=value.musicNext;
 if(object(state)&&Array.isArray(state.versions))for(const version of state.versions){
   if(!object(version))continue;
   if(version.tonality!==undefined&&!validTonality(version.tonality))return fail(400,'invalid_music_tonality');
   if(Array.isArray(version.tracks))for(const track of version.tracks){
     if(!object(track)||track.pitchShiftSemitones===undefined)continue;
     const shift=track.pitchShiftSemitones;
     if(typeof shift!=='number'||!Number.isInteger(shift)||Math.abs(shift)>127)return fail(400,'invalid_music_tonality');
     if(shift!==0){
       const source=projectFiles.find(f=>object(f)&&f.id===track.sourceFileId);
       if(!object(source)||!Array.isArray(source.musicEvents)||!source.musicEvents.length||source.musicEvents.some(n=>object(n)&&n.instrument==='piano'&&typeof n.midi==='number'&&(n.midi+shift<0||n.midi+shift>127)))return fail(400,'invalid_music_tonality');
     }
   }
 }
 if(object(state)&&Array.isArray(state.versions)&&state.versions.some(v=>object(v)&&Array.isArray(v.tracks)&&v.tracks.some(t=>object(t)&&references.has(t.sourceFileId))))return fail(422,'music_reference_not_track');
 assetRefs(value);
 return value;
}
const encode=(value:Obj,ownerName:string,createdAt?:unknown)=>{
 const document=JSON.stringify({...value,ownerName,createdAt:createdAt||new Date().toISOString(),updatedAt:new Date().toISOString()});
 if(new TextEncoder().encode(document).length>limit)return fail(413,'music_project_too_large');
 return document;
};
const projection=(doc:string,role:Role)=>{
 const project=JSON.parse(doc);
 return role==='owner'?project:{...project,ownerEmail:''};
};
const decode=(row:Row)=>({project:projection(row.document,row.role),revision:row.revision,role:row.role});
const accessSql="SELECT w.id,w.document,w.revision,w.owner_profile_id,CASE WHEN w.owner_profile_id=? THEN 'owner' ELSE m.role END AS role FROM net_music_workspaces w LEFT JOIN net_music_memberships m ON m.workspace_id=w.id AND m.profile_id=? AND m.status='accepted' WHERE (w.owner_profile_id=? OR m.id IS NOT NULL) AND EXISTS (SELECT 1 FROM net_identity_profiles n JOIN product_profiles p ON p.id=n.id AND p.user_id=n.user_id JOIN users u ON u.id=n.user_id WHERE n.id=w.owner_profile_id AND p.status='active' AND p.product='network' AND u.account_status='active')";
const editCondition="(owner_profile_id=? OR EXISTS (SELECT 1 FROM net_music_memberships m WHERE m.workspace_id=net_music_workspaces.id AND m.profile_id=? AND m.status='accepted' AND m.role IN ('co-owner','active')))";
type Membership={id:string;profile_id:string;invited_by:string;role:Exclude<Role,'owner'>;status:string};

export async function handleMusicWorkspaces(request:Request,db:ProfileDatabase,security:Security,requestId:string,bucket?:MusicBucket,scanEngine:MusicScanEngine={}):Promise<Response>{
 try{
  const identity=await authenticate(request,security);
  const owner=await db.prepare("SELECT n.display_name,n.handle FROM net_identity_profiles n JOIN product_profiles p ON p.id=n.id AND p.user_id=n.user_id JOIN users u ON u.id=p.user_id WHERE n.id=? AND n.user_id=? AND p.product='network' AND p.status='active' AND u.account_status='active'").bind(identity.profile_id,identity.id).first<{display_name:string;handle:string}>();
  if(!owner)return fail(403,'network_identity_required');
  const path=new URL(request.url).pathname;
  const collection=path==='/api/music-workspaces';
  const segments=path.split('/');
  const id=collection?'':segments[3];
  const method=request.method;
  const viewer=identity.profile_id;
  if(id==='albums')return await handleMusicAlbums(request,db,viewer,segments);
  if(id==='invitations'){
    if(segments.length===5&&method==='GET'){
      const invite=await db.prepare("SELECT m.id,m.workspace_id AS workspaceId,m.role,m.status,json_extract(w.document,'$.title') AS title,CASE WHEN m.profile_id=? THEN 1 ELSE 0 END AS incoming,CASE WHEN w.owner_profile_id=? OR EXISTS (SELECT 1 FROM net_music_memberships a WHERE a.workspace_id=w.id AND a.profile_id=? AND a.status='accepted') THEN 1 ELSE 0 END AS canOpen FROM net_music_memberships m JOIN net_music_workspaces w ON w.id=m.workspace_id WHERE m.id=? AND (m.profile_id=? OR m.invited_by=?)").bind(viewer,viewer,viewer,segments[4],viewer,viewer).first<Obj>();
      if(!invite)return fail(404,'music_invitation_not_found');
      const accessible=await db.prepare(accessSql+' AND w.id=?').bind(viewer,viewer,viewer,String(invite.workspaceId)).first<Row>();
      const pending=invite.status==='pending'&&await db.prepare("SELECT m.id FROM net_music_memberships m JOIN net_contacts c ON c.status='accepted' AND ((c.profile_a=m.profile_id AND c.profile_b=m.invited_by) OR (c.profile_b=m.profile_id AND c.profile_a=m.invited_by)) JOIN net_music_workspaces w ON w.id=m.workspace_id JOIN net_identity_profiles n ON n.id=m.invited_by JOIN product_profiles p ON p.id=n.id AND p.user_id=n.user_id JOIN users u ON u.id=n.user_id WHERE m.id=? AND p.status='active' AND p.product='network' AND u.account_status='active' AND (w.owner_profile_id=m.invited_by OR EXISTS(SELECT 1 FROM net_music_memberships a WHERE a.workspace_id=w.id AND a.profile_id=m.invited_by AND a.status='accepted' AND a.role='co-owner'))").bind(segments[4]).first<{id:string}>();
      return Response.json({...invite,title:accessible||pending?invite.title:null,incoming:!!invite.incoming,canOpen:!!accessible});
    }
    if(segments.length===4&&method==='GET'){
      const rows=await db.prepare("SELECT m.id,m.workspace_id AS workspaceId,m.role,n.display_name AS inviter,json_extract(w.document,'$.title') AS title FROM net_music_memberships m JOIN net_music_workspaces w ON w.id=m.workspace_id JOIN net_identity_profiles n ON n.id=m.invited_by JOIN users u ON u.id=n.user_id JOIN product_profiles p ON p.id=n.id AND p.user_id=n.user_id WHERE m.profile_id=? AND m.status='pending' AND NOT EXISTS(SELECT 1 FROM net_messages x WHERE x.id=m.id) AND u.account_status='active' AND p.status='active' AND p.product='network' ORDER BY m.created_at DESC LIMIT 100").bind(viewer).all<Obj>();
      return Response.json({items:rows.results});
    }
    if(segments.length===5&&method==='PATCH'){
      const input=await readJson(request,512);
      if(!object(input)||!['accept','decline'].includes(String(input.decision)))return fail(400,'invalid_music_invitation');
      const status=input.decision==='accept'?'accepted':'declined';
      const result=await db.prepare("UPDATE net_music_memberships SET status=?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND profile_id=? AND status='pending' AND ( ?='declined' OR EXISTS (SELECT 1 FROM net_contacts c WHERE c.status='accepted' AND ((c.profile_a=net_music_memberships.profile_id AND c.profile_b=net_music_memberships.invited_by) OR (c.profile_b=net_music_memberships.profile_id AND c.profile_a=net_music_memberships.invited_by))) ) AND (?='declined' OR EXISTS (SELECT 1 FROM net_identity_profiles n JOIN product_profiles p ON p.id=n.id AND p.user_id=n.user_id JOIN users u ON u.id=n.user_id WHERE n.id=net_music_memberships.invited_by AND p.status='active' AND p.product='network' AND u.account_status='active')) AND (?='declined' OR EXISTS (SELECT 1 FROM net_music_workspaces w WHERE w.id=net_music_memberships.workspace_id AND (w.owner_profile_id=net_music_memberships.invited_by OR EXISTS (SELECT 1 FROM net_music_memberships a WHERE a.workspace_id=w.id AND a.profile_id=net_music_memberships.invited_by AND a.status='accepted' AND a.role='co-owner'))))").bind(status,segments[4],viewer,status,status,status).run();
      if(!result.success||result.meta?.changes!==1)return fail(404,'music_invitation_not_found');
      return Response.json({status});
    }
    return fail(405,'method_not_allowed');
  }

  if(collection&&method==='GET'){
    const rows=await db.prepare(accessSql+' ORDER BY w.updated_at DESC LIMIT 200').bind(viewer,viewer,viewer).all<Row>();
    return Response.json({items:rows.results.map(decode)});
  }
  if(collection&&method==='POST'){
    const input=await readJson(request,limit);
    if(!object(input)||!object(input.project)||typeof input.project.id!=='string'||!/^music-[a-z0-9-]{1,80}$/.test(input.project.id))return fail(400,'invalid_music_project');
    const project=validate(input.project,input.project.id,identity.email);
    if(assetRefs(project).size)return fail(422,'music_asset_not_found');
    if(project.collaborationSourceId!==undefined){
     if(typeof project.collaborationSourceId!=='string')return fail(400,'invalid_music_source');
     const source=await findPublication(db,viewer,project.collaborationSourceId);
     if(!source||source.kind!=='music'||!source.audio_object_key||source.owner_profile_id===viewer)return fail(403,'invalid_music_source');
     // A private draft is linked to a verified publication, not its editable workspace.
     project.title=source.title;
    }
    const count=await db.prepare('SELECT COUNT(*) AS count FROM net_music_workspaces WHERE owner_profile_id=?').bind(identity.profile_id).first<{count:number}>();
    if((count?.count||0)>=100)return fail(409,'music_workspace_limit');
    const doc=encode(project,owner.display_name);
    const result=await db.prepare('INSERT INTO net_music_workspaces(id,owner_profile_id,document) VALUES(?,?,?) ON CONFLICT(id) DO NOTHING').bind(project.id as string,identity.profile_id,doc).run();
    if(!result.success||result.meta?.changes!==1)return fail(409,'music_workspace_exists');
    return Response.json({project:JSON.parse(doc),revision:1,role:'owner'},{status:201});
  }
  if(collection)return fail(405,'method_not_allowed');
  const row=await db.prepare(accessSql+' AND w.id=?').bind(viewer,viewer,viewer,id).first<Row>();
  if(!row)return fail(404,'music_workspace_not_found');
  if(segments[4]==='scan'&&segments.length===5){
    if(!canEdit(row.role))return fail(403,'music_edit_forbidden');
    const result=await handleMusicScoreScan(request,scanEngine);
    // Do not return private recognition results to a member revoked during recognition.
    if(request.method==='POST'){
      const current=await db.prepare(accessSql+' AND w.id=?').bind(viewer,viewer,viewer,id).first<Row>();
      if(!current||!canEdit(current.role))return fail(403,'music_edit_forbidden');
    }
    return result;
  }
  if(segments[4]==='assets'){
    if(!bucket)return fail(503,'music_storage_unavailable');

    if(method==='GET'&&segments.length===6){
      const asset=await db.prepare("SELECT id,uploader_id,byte_size,mime_type,state FROM net_music_assets WHERE id=? AND workspace_id=? AND state='ready'").bind(segments[5],id).first<Asset>();
      if(!asset)return fail(404,'music_asset_not_found');
      const reference='r2:'+id+':'+asset.id;
      // Unattached uploads remain visible only to their uploader.
      if(asset.uploader_id!==viewer&&!assetRefs(JSON.parse(row.document)).has(reference))return fail(404,'music_asset_not_found');
      const stored=await bucket.get(assetKey(id,asset.id));
      if(!stored)return fail(404,'music_asset_not_found');
      return new Response(stored.body,{headers:{'Content-Type':asset.mime_type,'Content-Length':String(stored.size),'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Content-Disposition':'attachment'}});
    }
    if(method!=='POST'||segments.length!==5)return fail(405,'method_not_allowed');
    if(!canEdit(row.role))return fail(403,'music_edit_forbidden');
    const transfers=await db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='net_music_transfers'").bind().first();
    if(transfers)await expireMusicTransfers(db,bucket,viewer);
    await db.prepare("DELETE FROM net_music_assets WHERE workspace_id=? AND attached=0 AND created_at<datetime('now','-24 hours')"+(transfers?" AND NOT EXISTS(SELECT 1 FROM net_music_transfers t WHERE t.id=net_music_assets.id AND t.state<>'consumed')":"")).bind(id).run();
    await drainAssetCleanup(db,bucket);
    const mime=(request.headers.get('content-type')||'').split(';')[0].trim().toLowerCase();
    if(!mediaTypes.has(mime))return fail(415,'music_media_type_unsupported');
    const bytes=await readMusicBytes(request),assetId=crypto.randomUUID();
    const reservation=await db.prepare("INSERT INTO net_music_assets(id,workspace_id,uploader_id,byte_size,mime_type) SELECT ?,?,?,?,? WHERE EXISTS (SELECT 1 FROM net_music_workspaces WHERE id=? AND "+editCondition+") AND (SELECT COALESCE(SUM(byte_size),0) FROM net_music_assets WHERE workspace_id=?)+?<=? AND (SELECT COUNT(*) FROM net_music_assets WHERE workspace_id=?)<500").bind(assetId,id,viewer,bytes.byteLength,mime,id,viewer,viewer,id,bytes.byteLength,workspaceQuota,id).run();
    if(!reservation.success||reservation.meta?.changes!==1)return fail(409,'music_asset_quota_or_permission');
    try{
      await bucket.put(assetKey(id,assetId),bytes,{httpMetadata:{contentType:mime}});
      const saved=await db.prepare("UPDATE net_music_assets SET state='ready' WHERE id=? AND workspace_id=? AND EXISTS (SELECT 1 FROM net_music_workspaces WHERE id=? AND "+editCondition+")").bind(assetId,id,id,viewer,viewer).run();
      if(!saved.success||saved.meta?.changes!==1)throw Error('asset permission changed');
    }catch{
      // Retain the quota reservation if object cleanup itself fails.
      try{await db.prepare("DELETE FROM net_music_assets WHERE id=? AND workspace_id=?").bind(assetId,id).run();await bucket.delete(assetKey(id,assetId));await db.prepare("DELETE FROM net_music_asset_cleanup WHERE object_key=?").bind(assetKey(id,assetId)).run();}catch{}
      return fail(503,'music_asset_save_failed');
    }
    return Response.json({id:'r2:'+id+':'+assetId},{status:201});
  }
  if(segments[4]==='messages'&&segments.length===5)return await handleMusicWorkspaceMessages(request,db,id,viewer,canEdit(row.role));
  if(segments[4]==='members'){
    if(JSON.parse(row.document).collaborationSourceId)return fail(403,'music_collaboration_draft');
    if(method==='GET'&&segments.length===5){
      const members=await db.prepare("SELECT n.id AS profileId,n.display_name AS displayName,n.handle,CASE WHEN n.id=? OR n.profile_visibility<>'private' THEN a.image ELSE NULL END AS avatarUrl,'owner' AS role,'accepted' AS status,'' AS id FROM net_music_workspaces w JOIN net_identity_profiles n ON n.id=w.owner_profile_id LEFT JOIN net_profile_avatars a ON a.profile_id=n.id WHERE w.id=? UNION ALL SELECT n.id AS profileId,n.display_name AS displayName,n.handle,CASE WHEN n.id=? OR n.profile_visibility<>'private' THEN a.image ELSE NULL END AS avatarUrl,m.role,m.status,m.id FROM net_music_memberships m JOIN net_identity_profiles n ON n.id=m.profile_id LEFT JOIN net_profile_avatars a ON a.profile_id=n.id WHERE m.workspace_id=? AND (m.status='accepted' OR (?=1 AND m.status='pending')) ORDER BY role").bind(viewer,id,viewer,id,canManage(row.role)?1:0).all<Obj>();
      return Response.json({members:members.results.map(m=>({...m,self:m.profileId===viewer})),role:row.role,albumTitle:await albumTitleForWorkspace(db,id)});
    }
    if(!canManage(row.role))return fail(403,'music_manage_forbidden');
    if(method==='POST'&&segments.length===5){
      const input=await readJson(request,1024);
      if(!object(input)||typeof input.profileId!=='string'||!memberRole(input.role))return fail(400,'invalid_music_invitation');
      if(input.profileId===viewer||input.profileId===row.owner_profile_id)return fail(400,'invalid_music_invitation');
      if(row.role!=='owner'&&input.role==='co-owner')return fail(403,'music_manage_forbidden');
      const inviteId=crypto.randomUUID();
      const result=await db.prepare("INSERT INTO net_music_memberships(id,workspace_id,profile_id,invited_by,role) SELECT ?,?,?,?,? WHERE EXISTS (SELECT 1 FROM net_contacts c JOIN net_identity_profiles n ON n.id=? JOIN product_profiles p ON p.id=n.id AND p.user_id=n.user_id JOIN users u ON u.id=n.user_id WHERE c.status='accepted' AND ((c.profile_a=? AND c.profile_b=n.id) OR (c.profile_b=? AND c.profile_a=n.id)) AND p.status='active' AND p.product='network' AND u.account_status='active') AND EXISTS (SELECT 1 FROM net_music_workspaces w WHERE w.id=? AND (w.owner_profile_id=? OR (?<>'co-owner' AND EXISTS (SELECT 1 FROM net_music_memberships a WHERE a.workspace_id=w.id AND a.profile_id=? AND a.status='accepted' AND a.role='co-owner')))) AND (SELECT COUNT(*) FROM net_music_memberships WHERE workspace_id=? AND status IN ('pending','accepted'))<50 ON CONFLICT(workspace_id,profile_id) DO NOTHING").bind(inviteId,id,input.profileId,viewer,input.role,input.profileId,viewer,viewer,id,viewer,input.role,viewer,id).run();
      if(!result.success||result.meta?.changes!==1)return fail(409,'music_invitation_not_created');
      return Response.json({id:inviteId,status:'pending'},{status:201});
    }
    if(method==='PATCH'&&segments.length===6){
      const input=await readJson(request,1024);
      if(!object(input)||(!memberRole(input.role)&&input.revoke!==true))return fail(400,'invalid_music_membership');
      const member=await db.prepare("SELECT id,profile_id,invited_by,role,status FROM net_music_memberships WHERE id=? AND workspace_id=? AND status IN ('pending','accepted')").bind(segments[5],id).first<Membership>();
      if(!member)return fail(404,'music_member_not_found');
      if(member.profile_id===viewer||(row.role!=='owner'&&(member.role==='co-owner'||input.role==='co-owner')))return fail(403,'music_manage_forbidden');
      const nextRole=memberRole(input.role)?input.role:member.role;
      const nextStatus=input.revoke===true?'revoked':member.status;
      const result=await db.prepare("UPDATE net_music_memberships SET role=?,status=?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND workspace_id=? AND role=? AND status=? AND EXISTS (SELECT 1 FROM net_music_workspaces w WHERE w.id=net_music_memberships.workspace_id AND (w.owner_profile_id=? OR (?<>'co-owner' AND net_music_memberships.role<>'co-owner' AND EXISTS (SELECT 1 FROM net_music_memberships a WHERE a.workspace_id=w.id AND a.profile_id=? AND a.status='accepted' AND a.role='co-owner'))))").bind(nextRole,nextStatus,member.id,id,member.role,member.status,viewer,nextRole,viewer).run();
      if(!result.success||result.meta?.changes!==1)return fail(409,'music_membership_changed');
      return Response.json({status:nextStatus,role:nextRole});
    }
    return fail(405,'method_not_allowed');
  }
  if(segments.length!==4||!['PATCH','DELETE'].includes(method))return fail(405,'method_not_allowed');
  if(!canEdit(row.role)||method==='DELETE'&&row.role!=='owner')return fail(403,'music_edit_forbidden');
  const input=await readJson(request,limit);
  if(!object(input)||!Number.isInteger(input.revision)||input.revision!==row.revision)return fail(409,'music_revision_conflict');
  if(method==='DELETE'){
    const result=await db.prepare('DELETE FROM net_music_workspaces WHERE id=? AND owner_profile_id=? AND revision=?').bind(id,identity.profile_id,row.revision).run();
    if(!result.success||result.meta?.changes!==1)return fail(409,'music_revision_conflict');
    if(bucket)await drainAssetCleanup(db,bucket).catch(()=>{});
    return Response.json({ok:true});
  }
  const original=JSON.parse(row.document);
  if(!object(input.project))return fail(400,'invalid_music_project');
  const project=validate({...input.project,ownerEmail:original.ownerEmail},id,original.ownerEmail);
  if(project.collaborationSourceId!==original.collaborationSourceId)return fail(403,'invalid_music_source');
  await validateAssetRefs(db,project,id);
  // Client-supplied authorship is never trusted; unchanged files keep their last verified editor.
  const comparable=(f:Obj)=>{const {editedBy,editedByHandle,editedByAvatarUrl,editedByDemo,editedAt,...rest}=f;return JSON.stringify(rest);};
  const oldFiles=(original.files||[]) as Obj[];
  project.files=(project.files as Obj[]).map(f=>{
    const prior=oldFiles.find(x=>x.id===f.id);
    if(prior&&comparable(prior)===comparable(f))return prior;
    const {editedBy,editedByHandle,editedByAvatarUrl,editedByDemo,editedAt,...rest}=f;
    return {...rest,editedBy:owner.display_name,editedByHandle:owner.handle,editedAt:new Date().toISOString()};
  });
  const doc=encode(project,original.ownerName,original.createdAt);
  const result=await db.prepare('UPDATE net_music_workspaces SET document=?,revision=revision+1,updated_at=CURRENT_TIMESTAMP WHERE id=? AND revision=? AND '+editCondition).bind(doc,id,row.revision,viewer,viewer).run();
  if(!result.success||result.meta?.changes!==1)return fail(409,'music_revision_conflict');
  const remaining=assetRefs(project);
  if(bucket&&[...assetRefs(original)].some(key=>!remaining.has(key)))await drainAssetCleanup(db,bucket).catch(()=>{});
  return Response.json({project:projection(doc,row.role),revision:row.revision+1,role:row.role});
 }catch(e){const problem=e instanceof InputError?e:new InputError(503,'music_workspace_unavailable');return Response.json({error:{code:problem.code,requestId}},{status:problem.status});}
}
