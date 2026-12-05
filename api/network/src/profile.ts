import {readyMusicTransfer,maxMusicFileBytes} from './musicTransfers';
import {mediaRoute,mediaRef,mediaKey,isMediaRef,isMediaKind,mediaKindForMime,hasMedia,mediaBlocks,validateMediaChanges,validMediaPreview,validateUpload,readStoredMedia,type MediaBucket} from './semenceMedia';
import {readFinishedMusic,uploadRights,publishableAudioTypes,validateMusicPassage} from './musicUploads';
/** Network-owned profile presentation. Shared identity is verified by Core first. */
type Value=string|number|null;
type Statement={bind(...values:Value[]):Statement;first<T>():Promise<T|null>;all<T>():Promise<{results:T[]}>;run():Promise<{success:boolean;meta?:{changes?:number}}>};
export type ProfileDatabase={prepare(sql:string):Statement};
type Security={fetch(request:Request):Promise<Response>};
type Identity={id:string;profile_id:string;product:string;account_status:string;email:string};
type Profile={id:string;user_id:string;handle:string;display_name:string;bio:string;church_name:string|null;profile_visibility:string;show_church:number;discoverable:number};
export class InputError extends Error{constructor(readonly status:number,readonly code:string){super(code);}}
const error=(status:number,code:string)=>new InputError(status,code);
const allowedFields:Record<string,{column:string;max?:number;kind:'text'|'name'|'visibility'|'boolean'}>={
 displayName:{column:'display_name',max:100,kind:'name'},bio:{column:'bio',max:2000,kind:'text'},
 church:{column:'church_name',max:160,kind:'text'},
 profileVisibility:{column:'profile_visibility',kind:'visibility'},
 showChurch:{column:'show_church',kind:'boolean'},discoverable:{column:'discoverable',kind:'boolean'},
};
export async function readJson(request:Request,maxBytes:number):Promise<unknown>{
 if(request.headers.get('content-type')?.split(';')[0].trim().toLowerCase()!=='application/json')throw error(400,'json_required');
 if(Number(request.headers.get('content-length')||0)>maxBytes)throw error(413,'body_too_large');
 const reader=request.body?.getReader();if(!reader)throw error(400,'json_required');
 let length=0;const chunks:Uint8Array[]=[];
 try{while(true){const {done,value}=await reader.read();if(done)break;length+=value.byteLength;if(length>maxBytes){await reader.cancel();throw error(413,'body_too_large');}chunks.push(value);}}finally{reader.releaseLock();}
 const bytes=new Uint8Array(length);let offset=0;for(const c of chunks){bytes.set(c,offset);offset+=c.length;}
 let body:unknown;try{body=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));}catch{throw error(400,'invalid_json');}
 return body;
}
async function patch(request:Request):Promise<[string,Value][]>{
 const body=await readJson(request,16_384);
 if(!body||typeof body!=='object'||Array.isArray(body))throw error(400,'invalid_profile');
 const entries=Object.entries(body);
 if(!entries.length||entries.length>Object.keys(allowedFields).length)throw error(400,'invalid_profile');
 return entries.map(([key,value])=>{
   if(!Object.prototype.hasOwnProperty.call(allowedFields,key))throw error(400,'unknown_profile_field');
   const field=allowedFields[key];
   if(field.kind==='boolean'){if(typeof value!=='boolean')throw error(400,'invalid_profile_field');return [field.column,value?1:0];}
   if(typeof value!=='string')throw error(400,'invalid_profile_field');
   if(field.kind==='visibility'){if(!['public','members','private'].includes(value))throw error(400,'invalid_profile_field');return [field.column,value];}
   const normalized=value.trim();
   if(normalized.length>(field.max||0)||normalized.includes('\u0000')||(field.kind==='name'&&(normalized.length<2||/[\r\n\t]/.test(normalized))))throw error(400,'invalid_profile_field');
   return [field.column,normalized];
 });
}
export async function authenticate(request:Request,security:Security):Promise<Identity>{
 const bearer=request.headers.get('authorization');
 if(!bearer)throw error(401,'not_authenticated');
 const res=await security.fetch(new Request('https://middleware.internal/v1/auth/me',{headers:{authorization:bearer,accept:'application/json'}}));
 if(res.status===401||res.status===403)throw error(res.status,'not_authenticated');
 if(!res.ok)throw error(503,'security_service_unavailable');
 const {user}=await res.json() as {user?:Partial<Identity>};
 if(!user||user.product!=='network'||user.account_status!=='active'||typeof user.id!=='string'||!user.id||typeof user.profile_id!=='string'||!user.profile_id||typeof user.email!=='string'||!user.email)throw error(403,'network_identity_required');
 return user as Identity;
}
const activeJoin="JOIN product_profiles p ON p.id=n.id AND p.user_id=n.user_id AND p.product=n.product JOIN users u ON u.id=p.user_id";
const activeWhere="n.id=? AND n.user_id=? AND p.product='network' AND p.status='active' AND u.account_status='active'";
const load=(db:ProfileDatabase,id:Identity)=>db.prepare("SELECT n.id,n.user_id,n.handle,n.display_name,n.bio,n.church_name,n.profile_visibility,n.show_church,n.discoverable FROM net_identity_profiles n "+activeJoin+" WHERE "+activeWhere).bind(id.profile_id,id.id).first<Profile>();
export async function handleOwnProfile(request:Request,db:ProfileDatabase,security:Security,canonical:boolean,requestId:string):Promise<Response>{
 try{
   const identity=await authenticate(request,security);
   const fields=request.method==='PATCH'?await patch(request):null;
   // Provision only the requesting, active Network profile; never copy private
   // fields from another product. Existing records were backfilled by migration.
   await db.prepare(`INSERT INTO net_identity_profiles(id,user_id,handle,display_name)
     SELECT p.id,u.id,u.handle,u.display_name FROM product_profiles p JOIN users u ON u.id=p.user_id
     WHERE p.id=? AND p.user_id=? AND p.product='network' AND p.status='active' AND u.account_status='active'
     ON CONFLICT(id) DO NOTHING`).bind(identity.profile_id,identity.id).run();
   if(fields){
     const result=await db.prepare("UPDATE net_identity_profiles AS n SET "+fields.map(([column])=>column+'=?').join(',')+",updated_at=CURRENT_TIMESTAMP WHERE EXISTS (SELECT 1 FROM product_profiles p JOIN users u ON u.id=p.user_id WHERE p.id=n.id AND p.user_id=n.user_id AND "+activeWhere+")").bind(...fields.map(([,value])=>value),identity.profile_id,identity.id).run();
     if(!result.success||result.meta?.changes!==1)throw error(403,'network_identity_required');
   }
   const row=await load(db,identity);
   if(!row)throw error(403,'network_identity_required');
   const user={id:row.user_id,profileId:row.id,email:identity.email,handle:row.handle,displayName:row.display_name,bio:row.bio,church:row.church_name,profileVisibility:row.profile_visibility,showChurch:!!row.show_church,discoverable:!!row.discoverable};
   return Response.json(canonical?{data:{user}}:{user});
 }catch(e){const failure=e instanceof InputError?e:error(503,'profile_service_unavailable');return Response.json({error:{code:failure.code,requestId}},{status:failure.status});}
}

const avatarLimit=96*1024;

function validateAvatar(value:unknown):asserts value is string{
 if(typeof value!=='string')throw error(400,'invalid_avatar');
 const match=/^data:image\/jpeg;base64,([A-Za-z0-9+/]+={0,2})$/.exec(value);
 if(!match)throw error(400,'invalid_avatar');
 let bytes:string;
 try{bytes=atob(match[1]);}
 catch{throw error(400,'invalid_avatar');}
 if(bytes.length>avatarLimit)throw error(413,'avatar_too_large');
 if(!bytes.startsWith('\xff\xd8\xff')||!bytes.endsWith('\xff\xd9'))throw error(400,'invalid_avatar');
}

export async function handleOwnAvatar(request:Request,db:ProfileDatabase,security:Security,requestId:string):Promise<Response>{
 try{
   const identity=await authenticate(request,security);
   if(request.method==='PATCH'){
     const image=await readJson(request,Math.ceil(avatarLimit/3)*4+64);
     validateAvatar(image);
     const result=await db.prepare(`INSERT INTO net_profile_avatars(profile_id,image)
       SELECT n.id,? FROM net_identity_profiles n ${activeJoin} WHERE ${activeWhere}
       ON CONFLICT(profile_id) DO UPDATE SET image=excluded.image`)
       .bind(image,identity.profile_id,identity.id).run();
     if(!result.success||result.meta?.changes!==1)throw error(403,'network_identity_required');
     return Response.json({avatar:image});
   }
   const row=await db.prepare(`SELECT a.image FROM net_identity_profiles n ${activeJoin}
     LEFT JOIN net_profile_avatars a ON a.profile_id=n.id WHERE ${activeWhere}`)
     .bind(identity.profile_id,identity.id).first<{image:string|null}>();
   if(!row)throw error(403,'network_identity_required');
   return Response.json({avatar:row.image});
 }catch(e){
   const failure=e instanceof InputError?e:error(503,'avatar_service_unavailable');
   return Response.json({error:{code:failure.code,requestId}},{status:failure.status});
 }
}


// Existing approved UI choices are reference catalogue data, not member records.
const talentNames=['Batterie','Chant','Piano','Guitariste','Guitariste électrique','Batteur','Chanteur','Pianiste','Bassiste','Photographe','Violoniste','Violoncelliste','Trompettiste','Saxophoniste','Contrebassiste','Ukuléliste','Cavaquinhiste','Traducteur'];
const talentKey=(name:string)=>name.normalize('NFKC').trim().replace(/\s+/gu,' ').toLocaleLowerCase('fr');
const catalogue=talentNames.map(name=>({id:'catalogue:'+talentKey(name),name}));
type TalentRow={id:string;name:string;level:number;description:string;can_teach:number;wants_to_learn:number;wants_tandem:number;visibility:string;source_language:string|null;target_language:string|null};
const ownTalentList=async(db:ProfileDatabase,id:Identity)=>{
 const rows=await db.prepare(`SELECT t.id,t.name,t.level,t.description,t.can_teach,t.wants_to_learn,t.wants_tandem,t.visibility,t.source_language,t.target_language
 FROM net_profile_talents t JOIN net_identity_profiles n ON n.id=t.profile_id ${activeJoin}
 WHERE ${activeWhere} ORDER BY t.created_at,t.id`).bind(id.profile_id,id.id).all<TalentRow>();
 return {items:rows.results.map(t=>({talentId:t.id,name:t.name,level:t.level,description:t.description,canTeach:!!t.can_teach,wantsToLearn:!!t.wants_to_learn,wantsTandem:!!t.wants_tandem,visibility:t.visibility,sourceLanguage:t.source_language,targetLanguage:t.target_language}))};
};
function readTalentBody(body:unknown,creating:boolean){
 if(!body||typeof body!=='object'||Array.isArray(body))throw error(400,'invalid_talent');
 const v=body as Record<string,unknown>;
 const keys=['level','description','canTeach','wantsToLearn','wantsTandem','sourceLanguage','targetLanguage',...(creating?['talentId','name']:[])];
 if(Object.keys(v).some(k=>!keys.includes(k)))throw error(400,'unknown_talent_field');
 if(typeof v.level!=='number'||!Number.isInteger(v.level)||v.level<1||v.level>5)throw error(400,'invalid_talent_level');
 const text=(x:unknown,max:number,allowEmpty=false)=>{
   if(typeof x!=='string')throw error(400,'invalid_talent_field');
   const result=x.trim();if((!allowEmpty&&!result)||result.length>max||result.includes('\u0000'))throw error(400,'invalid_talent_field');return result;
 };
 const flag=(x:unknown)=>{if(typeof x!=='boolean')throw error(400,'invalid_talent_field');return x?1:0;};
 const language=(x:unknown)=>x===undefined||x===null||x===''?null:text(x,80);
 const sourceLanguage=language(v.sourceLanguage),targetLanguage=language(v.targetLanguage);
 if((sourceLanguage===null)!==(targetLanguage===null))throw error(400,'translation_languages_required');
 let name:string|undefined;
 if(creating){
   if((v.talentId===undefined)===(v.name===undefined))throw error(400,'invalid_talent_name');
   if(v.talentId!==undefined){name=catalogue.find(c=>c.id===v.talentId)?.name;if(!name)throw error(400,'unknown_talent');}
   else name=text(v.name,70).replace(/\s+/gu,' ');
   if(/[\u0000-\u001f\u007f]/u.test(name!))throw error(400,'invalid_talent_name');
   if(talentKey(name!).length>140)throw error(400,'invalid_talent_name');
 }
 return {name,level:v.level,description:text(v.description??'',2000,true),canTeach:flag(v.canTeach),wantsToLearn:flag(v.wantsToLearn),wantsTandem:flag(v.wantsTandem),sourceLanguage,targetLanguage};
}
export async function handleOwnTalents(request:Request,db:ProfileDatabase,security:Security,requestId:string):Promise<Response>{
 try{
  const identity=await authenticate(request,security);
  const url=new URL(request.url),path=url.pathname;
  if(path==='/api/talents'){
   const q=talentKey(url.searchParams.get('q')||'');
   if(q.length>140)throw error(400,'invalid_query');
   return Response.json({items:catalogue.filter(c=>!q||talentKey(c.name).includes(q)).slice(0,100)});
  }
  if(!await load(db,identity))throw error(403,'network_identity_required');
  const target=path.startsWith('/api/me/talents/')?path.slice('/api/me/talents/'.length):null;
  if(target&&!/^[a-f0-9-]{36}$/i.test(target))throw error(404,'talent_not_found');
  if(request.method==='GET')return Response.json(await ownTalentList(db,identity));
  if(request.method==='POST'){
    const draft=readTalentBody(await readJson(request,16384),true),name=draft.name!;
    if(talentKey(name)==='traducteur'&&(!draft.sourceLanguage||!draft.targetLanguage))throw error(400,'translation_languages_required');
    if(talentKey(name)!=='traducteur'&&(draft.sourceLanguage||draft.targetLanguage))throw error(400,'invalid_talent_field');
    const result=await db.prepare(`INSERT INTO net_profile_talents(id,profile_id,name,name_key,level,description,can_teach,wants_to_learn,wants_tandem,source_language,target_language)
      SELECT ?,n.id,?,?,?,?,?,?,?,?,? FROM net_identity_profiles n ${activeJoin} WHERE ${activeWhere}
      AND (SELECT COUNT(*) FROM net_profile_talents t WHERE t.profile_id=n.id)<100 ON CONFLICT(profile_id,name_key) DO NOTHING`)
      .bind(crypto.randomUUID(),name,talentKey(name),draft.level,draft.description,draft.canTeach,draft.wantsToLearn,draft.wantsTandem,draft.sourceLanguage,draft.targetLanguage,identity.profile_id,identity.id).run();
    if(!result.success)throw error(503,'talent_service_unavailable');
    if(result.meta?.changes!==1)throw error(409,'talent_duplicate_or_limit');
    return Response.json(await ownTalentList(db,identity),{status:201});
  }
  if(!target)throw error(404,'talent_not_found');
  const where=`id=? AND profile_id IN (SELECT n.id FROM net_identity_profiles n ${activeJoin} WHERE ${activeWhere})`;
  if(request.method==='DELETE'){
    const result=await db.prepare('DELETE FROM net_profile_talents WHERE '+where).bind(target,identity.profile_id,identity.id).run();
    if(!result.success)throw error(503,'talent_service_unavailable');
    if(result.meta?.changes!==1)throw error(404,'talent_not_found');
  }else if(request.method==='PATCH'){
    const existing=await db.prepare('SELECT name,source_language,target_language FROM net_profile_talents WHERE '+where).bind(target,identity.profile_id,identity.id).first<{name:string;source_language:string|null;target_language:string|null}>();
    if(!existing)throw error(404,'talent_not_found');
    const draft=readTalentBody(await readJson(request,16384),false);
    const source=draft.sourceLanguage??existing.source_language,targetLanguage=draft.targetLanguage??existing.target_language;
    if(talentKey(existing.name)==='traducteur'&&(!source||!targetLanguage))throw error(400,'translation_languages_required');
    if(talentKey(existing.name)!=='traducteur'&&(source||targetLanguage))throw error(400,'invalid_talent_field');
    const result=await db.prepare('UPDATE net_profile_talents SET level=?,description=?,can_teach=?,wants_to_learn=?,wants_tandem=?,source_language=?,target_language=?,updated_at=CURRENT_TIMESTAMP WHERE '+where)
      .bind(draft.level,draft.description,draft.canTeach,draft.wantsToLearn,draft.wantsTandem,source,targetLanguage,target,identity.profile_id,identity.id).run();
    if(!result.success)throw error(503,'talent_service_unavailable');
    if(result.meta?.changes!==1)throw error(404,'talent_not_found');
  }else throw error(405,'method_not_allowed');
  return Response.json(await ownTalentList(db,identity));
 }catch(e){const failure=e instanceof InputError?e:error(503,'talent_service_unavailable');return Response.json({error:{code:failure.code,requestId}},{status:failure.status});}
}


// Contact creation remains deliberate: exact shareable code, never a name-based request.
const activeNetwork="p.product='network' AND p.status='active' AND u.account_status='active'";
const codePattern=/^[0-9]{4}[A-HJ-NP-Z]{4}$/;
const formatCode=(code:string)=>code.slice(0,4)+'-'+code.slice(4);
const sample=(alphabet:string)=>{const byte=new Uint8Array(1),limit=256-256%alphabet.length;do{crypto.getRandomValues(byte);}while(byte[0]>=limit);return alphabet[byte[0]%alphabet.length];};
const makeCode=()=>Array.from({length:4},()=>sample('0123456789')).join('')+Array.from({length:4},()=>sample('ABCDEFGHJKLMNPQRSTUVWXYZ')).join('');
async function ensureContactCode(db:ProfileDatabase,id:string){
 let row=await db.prepare("SELECT code FROM net_contact_codes WHERE profile_id=?").bind(id).first<{code:string}>();
 for(let attempt=0;attempt<5&&!row;attempt++){
   const result=await db.prepare("INSERT INTO net_contact_codes(profile_id,code) VALUES(?,?) ON CONFLICT DO NOTHING").bind(id,makeCode()).run();
   if(!result.success)throw error(503,'contacts_unavailable');
   row=await db.prepare("SELECT code FROM net_contact_codes WHERE profile_id=?").bind(id).first<{code:string}>();
 }
 if(!row)throw error(503,'contacts_unavailable');
 return row.code;
}
async function limitContactAttempt(db:ProfileDatabase,id:string){
 await ensureContactCode(db,id);
 const bucket=Math.floor(Date.now()/900000);
 const result=await db.prepare("UPDATE net_contact_codes SET attempts=CASE WHEN attempt_bucket=? THEN attempts+1 ELSE 1 END,attempt_bucket=? WHERE profile_id=? AND (attempt_bucket<>? OR attempts<10)").bind(bucket,bucket,id,bucket).run();
 if(!result.success)throw error(503,'contacts_unavailable');
 if(result.meta?.changes!==1)throw error(429,'contact_attempt_limit');
}
type ContactPeer={id:string;handle:string;display_name:string;profile_visibility:string;image:string|null};
const contactPeer=(r:ContactPeer)=>({id:r.id,handle:r.handle,displayName:r.display_name,avatarUrl:r.profile_visibility==='private'?null:r.image,isDemo:false});
const peerColumns="n.id,n.handle,n.display_name,n.profile_visibility,a.image";
const peerJoin=activeJoin+" LEFT JOIN net_profile_avatars a ON a.profile_id=n.id";
const codePeer=(db:ProfileDatabase,code:string)=>db.prepare("SELECT "+peerColumns+" FROM net_contact_codes k JOIN net_identity_profiles n ON n.id=k.profile_id "+peerJoin+" WHERE k.code=? AND "+activeNetwork).bind(code).first<ContactPeer>();
const parseCode=(value:unknown)=>{if(typeof value!=='string'||value.length>40)throw error(400,'invalid_contact_code');const c=value.replace(/[\s-]/g,'').toUpperCase();if(!codePattern.test(c))throw error(400,'invalid_contact_code');return c;};
type Relation={id:string;requested_by:string;status:string;profile_a:string;profile_b:string};
const relation=(db:ProfileDatabase,a:string,b:string)=>db.prepare("SELECT id,requested_by,status,profile_a,profile_b FROM net_contacts WHERE profile_a=? AND profile_b=?").bind(...[a,b].sort()).first<Relation>();
export async function handleContacts(request:Request,db:ProfileDatabase,security:Security,requestId:string):Promise<Response>{
 try{
  const identity=await authenticate(request,security);
  const own=await load(db,identity);if(!own)throw error(403,'network_identity_required');
  const id=own.id,path=new URL(request.url).pathname,method=request.method;
  if(path==='/api/me/contact-code'){
    return Response.json({code:formatCode(await ensureContactCode(db,id))});
  }
  if(path==='/api/contacts'&&method==='GET'){
    const rows=await db.prepare("SELECT "+peerColumns+",c.id AS relation_id,c.status,c.requested_by FROM net_contacts c JOIN net_identity_profiles n ON n.id=CASE WHEN c.profile_a=? THEN c.profile_b ELSE c.profile_a END "+peerJoin+" WHERE (c.profile_a=? OR c.profile_b=?) AND "+activeNetwork+" AND c.status IN ('accepted','pending') ORDER BY c.updated_at DESC LIMIT 200").bind(id,id,id).all<ContactPeer&{relation_id:string;status:string;requested_by:string}>();
    const items=rows.results.map(r=>({id:r.relation_id,member:contactPeer(r),status:r.status,direction:r.requested_by===id?'outgoing':'incoming'}));
    return Response.json({viewerProfileId:id,requestId,items:items.filter(x=>x.status==='accepted'),requests:items.filter(x=>x.status==='pending')});
  }
  if(path==='/api/contacts/requests'){
    const body=await readJson(request,512) as {code?:unknown};
    if(!body||typeof body!=='object'||Array.isArray(body)||Object.keys(body).some(k=>k!=='code'))throw error(400,'invalid_contact_code');
    const code=parseCode(body.code);
    await limitContactAttempt(db,id);
    const peer=await codePeer(db,code);
    if(!peer)throw error(404,'contact_not_found');
    if(peer.id===id)throw error(400,'self_contact');
    const existing=await relation(db,id,peer.id);
    if(existing&&(existing.status!=='declined'||existing.requested_by===id))throw error(409,existing.status==='accepted'?'already_contact':existing.status==='pending'?'request_pending':'request_closed');
    const [a,b]=[id,peer.id].sort(),rid=crypto.randomUUID();
    // Only the person who declined may initiate a new invitation. A fresh ID keeps
    // prior notifications historical and prevents stale decisions on the new request.
    // The guarded single statement rechecks consent and the pending limit atomically.
    // Declined rows cannot have chats; guard explicitly against deleting any chat.
    const result=await db.prepare("INSERT OR REPLACE INTO net_contacts(id,profile_a,profile_b,requested_by,status) SELECT ?,?,?,?,'pending' WHERE (SELECT COUNT(*) FROM net_contacts WHERE requested_by=? AND status='pending')<50 AND NOT EXISTS (SELECT 1 FROM net_contacts c WHERE c.profile_a=? AND c.profile_b=? AND (c.status<>'declined' OR c.requested_by=? OR EXISTS (SELECT 1 FROM net_conversations v WHERE v.contact_id=c.id))) AND NOT EXISTS (SELECT 1 FROM net_contacts WHERE id=?)").bind(rid,a,b,id,id,a,b,id,rid).run();
    if(!result.success||result.meta?.changes!==1)throw error(409,'request_pending_or_limit');
    return Response.json({request:{id:rid,status:'pending'}},{status:201});
  }
  const match=/^\/api\/contacts\/requests\/([0-9a-f-]{36})$/.exec(path);
  if(match){
    const body=await readJson(request,256) as {decision?:unknown};
    if(!body||typeof body!=='object'||Array.isArray(body)||Object.keys(body).length!==1||!['accept','decline'].includes(String(body.decision)))throw error(400,'invalid_contact_decision');
    const status=body.decision==='accept'?'accepted':'declined';
    const result=await db.prepare("UPDATE net_contacts SET status=?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND status='pending' AND requested_by<>? AND (profile_a=? OR profile_b=?) AND EXISTS (SELECT 1 FROM net_identity_profiles n "+activeJoin+" WHERE n.id=net_contacts.requested_by AND "+activeNetwork+")").bind(status,match[1],id,id,id).run();
    if(!result.success||result.meta?.changes!==1)throw error(404,'request_not_found');
    return Response.json({request:{id:match[1],status}});
  }
  throw error(404,'route_not_found');
 }catch(e){const failure=e instanceof InputError?e:error(503,'contacts_unavailable');return Response.json({error:{code:failure.code,requestId}},{status:failure.status});}
}

// Public profile projection: private fields stay private even after contact consent.
const levelLabels=['','Débutant','Notions','Intermédiaire','Avancé','Professionnel'];
function talentIllustration(name:string){const s=talentKey(name);return s==='traducteur'?'translator':/piano/.test(s)?'piano':/chant/.test(s)?'singing':/batt/.test(s)?'drums':/bass/.test(s)?'bass':/guit/.test(s)?'guitar':/violoncell/.test(s)?'cello':/violon/.test(s)?'violin':/tromp/.test(s)?'trumpet':/saxo/.test(s)?'saxophone':/photo/.test(s)?'camera':null;}
/** Name search follows profile visibility, independently of talent discovery. */
async function searchMemberProfiles(db:ProfileDatabase,viewer:string,url:URL){
 const query=(url.searchParams.get('q')||'').trim().replace(/^@/,'');
 const cursor=url.searchParams.get('cursor')||'';
 if(!query||query.length>160||query.includes('\u0000'))throw error(400,'invalid_query');
 if(cursor.length>160||cursor.includes('\u0000'))throw error(400,'invalid_cursor');
 const limit=30;
 const rows=await db.prepare("SELECT "+peerColumns+" FROM net_identity_profiles n "+peerJoin+
   " WHERE "+activeNetwork+" AND n.id>? AND (instr(lower(n.display_name),lower(?))>0 OR instr(lower(n.handle),lower(?))>0)"+
   " AND (n.profile_visibility IN ('public','members') OR EXISTS(SELECT 1 FROM net_contacts c WHERE c.status='accepted' AND ((c.profile_a=n.id AND c.profile_b=?) OR (c.profile_b=n.id AND c.profile_a=?))))"+
   " ORDER BY n.id LIMIT ?").bind(cursor,query,query,viewer,viewer,limit+1).all<ContactPeer>();
 const page=rows.results.slice(0,limit);
 return Response.json({items:page.map(contactPeer),nextCursor:rows.results.length>limit?page[page.length-1].id:null,viewerProfileId:viewer});
}

export async function handleMemberProfile(request:Request,db:ProfileDatabase,security:Security,requestId:string):Promise<Response>{
 try{
  const identity=await authenticate(request,security);if(!await load(db,identity))throw error(403,'network_identity_required');
  const url=new URL(request.url);
  if(url.pathname==='/api/users')return await searchMemberProfiles(db,identity.profile_id,url);
  const match=/^\/api\/users\/([^/]+)$/.exec(url.pathname);
  if(!match)throw error(404,'profile_not_found');
  let handle:string;try{handle=decodeURIComponent(match[1]);}catch{throw error(404,'profile_not_found');}
  if(!handle||handle.length>160)throw error(404,'profile_not_found');
  const row=await db.prepare("SELECT "+peerColumns+",n.bio,n.church_name,n.show_church,n.discoverable FROM net_identity_profiles n "+peerJoin+" WHERE n.handle=? COLLATE NOCASE AND "+activeNetwork).bind(handle).first<ContactPeer&{bio:string;church_name:string|null;show_church:number;discoverable:number}>();
  if(!row)throw error(404,'profile_not_found');
  const self=row.id===identity.profile_id;
  const contact=self?null:await relation(db,identity.profile_id,row.id);
  // A pending counterpart may open only the same limited identity already visible in the contact list.
  if(!self&&row.profile_visibility==='private'&&contact?.status!=='accepted'&&contact?.status!=='pending'){
   // An incoming collaboration already discloses the sender's name and handle.
   // Only its authenticated recipient can inspect that same minimal identity,
   // through the actual notification. Never grant public visibility or contact rights.
   const notification=url.searchParams.get('notification')||'';
   const related=notification&&notification.length<=160?await db.prepare(
    "SELECT e.id FROM net_notifications e JOIN net_talent_collaboration_requests c ON c.id=e.source_id AND c.owner_id=e.recipient_id AND c.requester_id=e.actor_id WHERE e.id=? AND e.recipient_id=? AND e.actor_id=? AND e.category='collaboration' AND e.event_type='talent_collaboration_requested'"
   ).bind(notification,identity.profile_id,row.id).first<{id:string}>():null;
   if(!related)throw error(404,'profile_not_found');
  }
  const visible=row.profile_visibility!=='private';
  const talents=visible?(await db.prepare("SELECT id,name,level,description,can_teach,wants_to_learn,wants_tandem,source_language,target_language FROM net_profile_talents WHERE profile_id=? AND visibility IN ('public','members') ORDER BY created_at,id LIMIT 100").bind(row.id).all<TalentRow>()).results:[];
  return Response.json({profile:{id:row.id,handle:row.handle,displayName:row.display_name,avatarUrl:visible?row.image:null,bio:visible?row.bio:'',church:visible&&row.show_church?row.church_name:null,city:null,isSelf:self,isDemo:false,featured:null,visibility:row.profile_visibility,discoverable:visible&&!!row.discoverable,contactStatus:contact?.status||'none',talents:talents.map(t=>({talentId:t.id,showcaseId:null,name:t.name,level:t.level,levelLabel:levelLabels[t.level]||null,illustration:talentIllustration(t.name),sourceLanguage:t.source_language,targetLanguage:t.target_language,description:t.description,experience:null,seeking:[t.can_teach?'Enseigner':null,t.wants_to_learn?'Apprendre':null,t.wants_tandem?'Tandem':null].filter(Boolean)}))}});
 }catch(e){const failure=e instanceof InputError?e:error(503,'profile_service_unavailable');return Response.json({error:{code:failure.code,requestId}},{status:failure.status});}
}


// Discovery projects only actual talents of active, discoverable Network profiles.
type DiscoverTalent=TalentRow&{profile_id:string;handle:string;display_name:string;image:string|null;church_name:string|null;show_church:number;created_at:string;profile_visibility:string};
const discoveryTalentFrom=" FROM net_profile_talents t JOIN net_identity_profiles n ON n.id=t.profile_id "+peerJoin+" WHERE "+activeNetwork+" AND n.discoverable=1 AND n.profile_visibility IN ('public','members') AND t.visibility IN ('public','members')";
const discoveryTalentSelect="SELECT t.id,t.name,t.level,t.description,t.can_teach,t.wants_to_learn,t.wants_tandem,t.visibility,t.source_language,t.target_language,t.created_at,n.id AS profile_id,n.handle,n.display_name,n.profile_visibility,n.church_name,n.show_church,a.image";
const discoveryTalent=(t:DiscoverTalent,viewer:string)=>({id:'talent-'+t.id,type:'talent',title:t.name,author:{id:t.profile_id,handle:t.handle,displayName:t.display_name,avatarUrl:t.image,church:t.show_church?t.church_name:null,isDemo:false},createdAt:t.created_at.replace(' ','T')+'Z',visibility:t.profile_visibility==='members'||t.visibility==='members'?'members':'public',locked:false,talent:{name:t.name},sourceLanguage:t.source_language,targetLanguage:t.target_language,levelLabel:levelLabels[t.level]||null,illustration:talentIllustration(t.name),description:t.description,seeking:[t.can_teach?'Enseigner':null,t.wants_to_learn?'Apprendre':null,t.wants_tandem?'Tandem':null].filter(Boolean),viewer:{actions:[],fire:false,prayer:false,isOwner:t.profile_id===viewer}});
export async function handleTalentDiscovery(request:Request,db:ProfileDatabase,security:Security,requestId:string):Promise<Response>{
 try{
  const identity=await authenticate(request,security);
  const own=await load(db,identity);if(!own)throw error(403,'network_identity_required');
  const url=new URL(request.url);
  if(url.pathname!=='/api/discovery'){
   const match=/^\/api\/publications\/(talent-[a-f0-9-]{36})$/i.exec(url.pathname);
   if(!match)throw error(404,'publication_not_found');
   const item=await findTalentPublication(db,own.id,match[1]);if(!item)throw error(404,'publication_not_found');
   return Response.json({item});
  }
  const type=url.searchParams.get('type');
  if(type&&!['talent','bible','music','dream'].includes(type))return Response.json({items:[],nextCursor:null});
  const q=(url.searchParams.get('q')||'').trim();if(q.length>140)throw error(400,'invalid_query');
  let cursor=url.searchParams.get('cursor')||'';
  if(/^[a-f0-9-]{36}$/i.test(cursor))cursor='talent-'+cursor;
  if(cursor&&!publicationIdPattern.test(cursor))throw error(400,'invalid_cursor');
  const raw=Number(url.searchParams.get('limit')||40);
  const limit=Number.isInteger(raw)?Math.max(1,Math.min(40,raw)):40;
  const includeMine=url.searchParams.get('includeMine')==='1';
  const items:Array<{id:string;[key:string]:unknown}>=[];
  if(!type||type==='talent'){
   const rows=await db.prepare(discoveryTalentSelect+discoveryTalentFrom+" AND (?=1 OR n.id<>?) AND ('talent-'||t.id)>? AND (?='' OR instr(lower(t.name),lower(?))>0 OR instr(lower(n.display_name),lower(?))>0 OR instr(lower(t.description),lower(?))>0 OR instr(lower(COALESCE(t.source_language,'')),lower(?))>0 OR instr(lower(COALESCE(t.target_language,'')),lower(?))>0) ORDER BY t.id LIMIT ?").bind(includeMine?1:0,own.id,cursor,q,q,q,q,q,q,limit+1).all<DiscoverTalent>();
   items.push(...rows.results.map(t=>discoveryTalent(t,own.id)));
  }
  if(type!=='talent'&&await db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='net_publications'").bind().first<{name:string}>()){
   const rows=await db.prepare(pubSelect+pubJoin+pubAccess+" AND s.kind IN ('bible','music','dream') AND (n.discoverable=1 OR (?=1 AND n.id=?)) AND s.visibility IN ('public','members') AND (?=1 OR n.id<>?) AND (?='' OR s.kind=?) AND s.id>? AND (?='' OR instr(lower(s.title),lower(?))>0 OR instr(lower(s.search_text),lower(?))>0 OR instr(lower(n.display_name),lower(?))>0) ORDER BY s.id LIMIT ?").bind(own.id,own.id,own.id,includeMine?1:0,own.id,includeMine?1:0,own.id,type||'',type||'',cursor,q,q,q,q,limit+1).all<PubRecord>();
   items.push(...rows.results.map(r=>projectPublication(r,own.id)));
  }
  items.sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0);const page=items.slice(0,limit);
  return Response.json({items:page,nextCursor:items.length>limit?page[page.length-1].id:null});
 }catch(e){const failure=e instanceof InputError?e:error(503,'discovery_unavailable');return Response.json({error:{code:failure.code,requestId}},{status:failure.status});}
}


type PubKind='bible'|'music'|'dream'|'semence';
type PubRecord={id:string;owner_profile_id:string;source_key:string|null;kind:PubKind;visibility:string;title:string;payload:string;created_at:string;handle:string;display_name:string;image:string|null;church_name:string|null;show_church:number;profile_visibility:string;audio_object_key:string|null;audio_mime:string|null;original_id:string|null;original_owner:string|null;original_handle:string|null;original_name:string|null;original_image:string|null;original_church:string|null;original_show_church:number|null;original_audio_key:string|null;original_audio_mime:string|null};
type JsonObject=Record<string,unknown>;
type PublicationBucket=MediaBucket;
// A repost is only a pointer. Its title, payload, audio and creator are read from the current original.
const pubJoin=" FROM net_publications s JOIN net_identity_profiles n ON n.id=s.owner_profile_id "+peerJoin+" LEFT JOIN net_publications o ON s.kind='music' AND s.source_key='repost:'||o.id LEFT JOIN net_identity_profiles creator ON creator.id=o.owner_profile_id LEFT JOIN net_profile_avatars oa ON oa.profile_id=creator.id WHERE "+activeNetwork+" AND (COALESCE(s.source_key,'') NOT LIKE 'repost:%' OR (o.kind='music' AND o.visibility='public' AND o.audio_object_key IS NOT NULL AND COALESCE(o.source_key,'') NOT LIKE 'repost:%' AND creator.profile_visibility IN ('public','members') AND EXISTS(SELECT 1 FROM product_profiles op JOIN users ou ON ou.id=op.user_id WHERE op.id=creator.id AND op.user_id=creator.user_id AND op.product='network' AND op.status='active' AND ou.account_status='active')))";
const pubSelect="SELECT s.id,s.owner_profile_id,s.source_key,s.kind,s.visibility,COALESCE(o.title,s.title) AS title,COALESCE(o.payload,s.payload) AS payload,s.created_at,s.audio_object_key,s.audio_mime,n.handle,n.display_name,a.image,n.church_name,n.show_church,n.profile_visibility,o.id AS original_id,o.owner_profile_id AS original_owner,creator.handle AS original_handle,creator.display_name AS original_name,oa.image AS original_image,creator.church_name AS original_church,creator.show_church AS original_show_church,o.audio_object_key AS original_audio_key,o.audio_mime AS original_audio_mime";
const acceptedCircle="EXISTS(SELECT 1 FROM net_contacts c WHERE c.status='accepted' AND ((c.profile_a=n.id AND c.profile_b=?) OR (c.profile_b=n.id AND c.profile_a=?)))";
const pubAccess=" AND (s.owner_profile_id=? OR (n.profile_visibility IN ('public','members') AND (s.visibility IN ('public','members') OR (s.visibility='friends' AND "+acceptedCircle+"))))";
const uuid="[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}";
const publicationIdPattern=new RegExp("^(bible|music|dream|semence|talent)-"+uuid+"$");
const aspirationIdPattern=new RegExp("^aspiration-"+uuid+"$");
const obj=(x:unknown):JsonObject=>{if(!x||typeof x!=='object'||Array.isArray(x))throw error(400,'invalid_publication');return x as JsonObject;};
const str=(x:unknown,max:number,min=0)=>{if(typeof x!=='string'||x.includes('\u0000')||x.trim().length<min||x.trim().length>max)throw error(400,'invalid_publication');return x.trim();};
const keys=(b:JsonObject,allowed:string[])=>{if(Object.keys(b).some(k=>!allowed.includes(k)))throw error(400,'invalid_publication_field');};
const safeLink=(x:unknown)=>{const s=str(x,2048,1);let u:URL;try{u=new URL(s);}catch{throw error(400,'invalid_publication_link');}if(u.protocol!=='https:'||u.username||u.password||!u.hostname.includes('.')||/^(localhost|127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.)/.test(u.hostname)||/^\d+\.\d+\.\d+\.\d+$/.test(u.hostname))throw error(400,'invalid_publication_link');return u.href;};
const safeImage=(x:unknown)=>{if(x===undefined||x===null||x==='')return '';const s=str(x,140000);if(/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(s))return s;return safeLink(s);};
const publicAuthor=(r:PubRecord)=>({id:r.owner_profile_id,handle:r.handle,displayName:r.display_name,avatarUrl:r.profile_visibility==='private'?null:r.image,church:r.profile_visibility!=='private'&&r.show_church?r.church_name:null,isDemo:false});
const pubPayload=(r:PubRecord)=>JSON.parse(r.payload) as JsonObject;
function projectPublication(r:PubRecord,viewer:string){
 const b=pubPayload(r);
 const common={id:r.id,type:r.kind,author:publicAuthor(r),title:r.title,createdAt:r.created_at.replace(' ','T')+'Z',visibility:r.visibility,locked:false,viewer:{actions:[],fire:false,prayer:false,isOwner:r.owner_profile_id===viewer}};
 if(r.kind==='bible')return {...common,reference:b.reference,excerpt:b.excerpt,caption:b.caption??null,image:null};
 if(r.kind==='music')return {...common,...(r.original_id?{author:{id:r.original_owner,handle:r.original_handle,displayName:r.original_name,avatarUrl:r.original_image,church:r.original_show_church?r.original_church:null,isDemo:false},repostedBy:publicAuthor(r),originalPublicationId:r.original_id}:{}),description:b.description,biblePassage:b.biblePassage,songAuthor:b.songAuthor,sourceUrl:b.sourceUrl,rights:b.rights,credits:b.credits,requestedTalents:b.requestedTalents??[],cover:null,playback:{url:r.audio_object_key||r.original_audio_key?'https://api-network.jenlow.net/api/publications/'+(r.original_id||r.id)+'/audio':null,appAsset:null}};
 return {...common,dreamId:b.dreamId,phase:b.phase,summary:b.summary,cover:b.cover,needs:b.needs??[],motivation:b.motivation,goalDate:b.goalDate,startedAt:b.startedAt,growingAt:b.growingAt,completedAt:b.completedAt,result:b.result,journalPreview:b.journalPreview};
}
// The source is the persisted aspiration, not a random publication attempt.
const semenceSource=(alias:string)=>"substr("+alias+".source_key,1,instr("+alias+".source_key,':')-1)";
const semenceOrder=(alias:string)=>"CASE WHEN "+alias+".source_key="+semenceSource(alias)+"||':published' THEN 0 ELSE 1 END,"+alias+".created_at DESC,"+alias+".id DESC";
const canonicalSemence=" AND (s.kind<>'semence' OR s.id=(SELECT c.id FROM net_publications c WHERE c.owner_profile_id=s.owner_profile_id AND c.kind='semence' AND "+semenceSource('c')+"="+semenceSource('s')+" ORDER BY "+semenceOrder('c')+" LIMIT 1))";
function projectSemence(r:PubRecord,full:boolean){
 const b=pubPayload(r);
 return {id:r.id,title:r.title,summary:b.summary,visibility:r.visibility,coverUrl:b.coverUrl||null,createdAt:r.created_at.replace(' ','T')+'Z',author:publicAuthor(r),previewImages:b.previewImages??[],previewBlocks:Array.isArray(b.blocks)?b.blocks.slice(0,3):[],...(full?{blocks:b.blocks}: {})};
}
export const findPublication=(db:ProfileDatabase,viewer:string,id:string)=>db.prepare(pubSelect+pubJoin+pubAccess+canonicalSemence+" AND s.id=?").bind(viewer,viewer,viewer,id).first<PubRecord>();
const ownerTalentFrom=" FROM net_profile_talents t JOIN net_identity_profiles n ON n.id=t.profile_id "+peerJoin+" WHERE "+activeNetwork+" AND t.visibility IN ('public','members')";
async function findTalentPublication(db:ProfileDatabase,viewer:string,id:string,ownerOnly=false){
 if(!id.startsWith('talent-'))return null;
 const row=await db.prepare(discoveryTalentSelect+ownerTalentFrom+" AND t.id=? AND "+(ownerOnly?"n.id=?":"(n.id=? OR (n.discoverable=1 AND n.profile_visibility IN ('public','members')))")).bind(id.slice(7),viewer).first<DiscoverTalent>();
 return row?discoveryTalent(row,viewer):null;
}
async function resolveFeatured(db:ProfileDatabase,viewer:string,owner:string){
 const f=await db.prepare("SELECT publication_id FROM net_featured_publications WHERE profile_id=?").bind(owner).first<{publication_id:string}>();
 if(!f)return null;
 if(f.publication_id.startsWith('talent-')){
  const talent=await findTalentPublication(db,viewer,f.publication_id);
  return talent?.author.id===owner?talent:null;
 }
 const r=await findPublication(db,viewer,f.publication_id);
 return r&&r.owner_profile_id===owner&&r.kind!=='semence'&&r.visibility!=='private'?projectPublication(r,viewer):null;
}
async function writePublication(db:ProfileDatabase,owner:string,kind:PubKind,visibility:string,title:string,payload:JsonObject,sourceKey:string|null,searchText:string,audio?:{key:string;mime:string},fixedId?:string){
 const id=fixedId||kind+'-'+crypto.randomUUID();
 const data=JSON.stringify(payload);if(new TextEncoder().encode(data).length>850000)throw error(413,'snapshot_too_large');
 const result=await db.prepare("INSERT INTO net_publications(id,owner_profile_id,kind,visibility,title,payload,source_key,search_text,audio_object_key,audio_mime) VALUES(?,?,?,?,?,?,?,?,?,?) ON CONFLICT(owner_profile_id,kind,source_key) DO NOTHING").bind(id,owner,kind,visibility,title,data,sourceKey,searchText,audio?.key??null,audio?.mime??null).run();
 if(!result.success)throw error(503,'publication_unavailable');
 const r=sourceKey?await db.prepare(pubSelect+pubJoin+" AND s.owner_profile_id=? AND s.kind=? AND s.source_key=?").bind(owner,kind,sourceKey).first<PubRecord>():await findPublication(db,owner,id);
 if(!r)throw error(503,'publication_unavailable');
 return {row:r,created:result.meta?.changes===1};
}
const BIBLE_BOOKS_SERVER=[{"code":"Gen","name":"Genèse"},{"code":"Exod","name":"Exode"},{"code":"Lev","name":"Lévitique"},{"code":"Num","name":"Nombres"},{"code":"Deut","name":"Deutéronome"},{"code":"Josh","name":"Josué"},{"code":"Judg","name":"Juges"},{"code":"Ruth","name":"Ruth"},{"code":"1Sam","name":"1 Samuel"},{"code":"2Sam","name":"2 Samuel"},{"code":"1Kgs","name":"1 Rois"},{"code":"2Kgs","name":"2 Rois"},{"code":"1Chr","name":"1 Chroniques"},{"code":"2Chr","name":"2 Chroniques"},{"code":"Ezra","name":"Esdras"},{"code":"Neh","name":"Néhémie"},{"code":"Esth","name":"Esther"},{"code":"Job","name":"Job"},{"code":"Ps","name":"Psaumes"},{"code":"Prov","name":"Proverbes"},{"code":"Eccl","name":"Ecclésiaste"},{"code":"Song","name":"Cantique des cantiques"},{"code":"Isa","name":"Ésaïe"},{"code":"Jer","name":"Jérémie"},{"code":"Lam","name":"Lamentations"},{"code":"Ezek","name":"Ézéchiel"},{"code":"Dan","name":"Daniel"},{"code":"Hos","name":"Osée"},{"code":"Joel","name":"Joël"},{"code":"Amos","name":"Amos"},{"code":"Obad","name":"Abdias"},{"code":"Jonah","name":"Jonas"},{"code":"Mic","name":"Michée"},{"code":"Nah","name":"Nahum"},{"code":"Hab","name":"Habacuc"},{"code":"Zeph","name":"Sophonie"},{"code":"Hag","name":"Aggée"},{"code":"Zech","name":"Zacharie"},{"code":"Mal","name":"Malachie"},{"code":"Matt","name":"Matthieu"},{"code":"Mark","name":"Marc"},{"code":"Luke","name":"Luc"},{"code":"John","name":"Jean"},{"code":"Acts","name":"Actes"},{"code":"Rom","name":"Romains"},{"code":"1Cor","name":"1 Corinthiens"},{"code":"2Cor","name":"2 Corinthiens"},{"code":"Gal","name":"Galates"},{"code":"Eph","name":"Éphésiens"},{"code":"Phil","name":"Philippiens"},{"code":"Col","name":"Colossiens"},{"code":"1Thess","name":"1 Thessaloniciens"},{"code":"2Thess","name":"2 Thessaloniciens"},{"code":"1Tim","name":"1 Timothée"},{"code":"2Tim","name":"2 Timothée"},{"code":"Titus","name":"Tite"},{"code":"Phlm","name":"Philémon"},{"code":"Heb","name":"Hébreux"},{"code":"Jas","name":"Jacques"},{"code":"1Pet","name":"1 Pierre"},{"code":"2Pet","name":"2 Pierre"},{"code":"1John","name":"1 Jean"},{"code":"2John","name":"2 Jean"},{"code":"3John","name":"3 Jean"},{"code":"Jude","name":"Jude"},{"code":"Rev","name":"Apocalypse"}];
async function canonicalChapter(book:string,chapter:number){
 // The same public-domain Louis Segond 1910 source used by the existing offline reader.
 const entry=BIBLE_BOOKS_SERVER.find(x=>x.code===book);
 if(!entry||!Number.isInteger(chapter)||chapter<1||chapter>150)throw error(400,'invalid_bible_reference');
 const response=await fetch('https://raw.githubusercontent.com/midvash/bible-data/main/versions/fr/lsg/books/'+entry.code+'.json',{signal:AbortSignal.timeout(12000)});
 if(!response.ok)throw error(503,'bible_source_unavailable');
 const data=await response.json() as {book:string;chapters:{chapter:number;verses:{number:number;text:string}[]}[]};
 if(data.book!==entry.code||!Array.isArray(data.chapters))throw error(503,'bible_source_unavailable');
 const selected=data.chapters.find(c=>c.chapter===chapter);
 if(!selected||!Array.isArray(selected.verses))throw error(404,'chapter_not_available');
 const verses=selected.verses.filter(v=>Number.isInteger(v.number)&&v.number>0&&v.number<=200&&typeof v.text==='string').map(v=>({number:v.number,text:v.text.replace(/''/g,"'").trim()}));
 if(!verses.length)throw error(404,'chapter_not_available');
 return {entry,verses};
}
const blockKinds=new Set(['text','heading1','heading2','heading3','quote','callout','bullet','numbered','todo','toggle','accordion','divider','spacer','image','gallery','audio','music','video','document','pdf','bookmark','link','embed','code','equation','table','toc','date','columns','collection','bible-verse','publication-ref','profile-ref','poem','note']);
function sharedBlock(input:unknown,allowStoredMedia=false):JsonObject{
 const b=obj(input);const id=str(b.id,120,1),kind=str(b.kind,40,1);
 if(!blockKinds.has(kind))throw error(400,'invalid_inspiration');
 const out:JsonObject={id,kind,size:['small','wide','featured'].includes(String(b.size))?b.size:'small',tone:['neutral','pink','sage','sand','lavender','blue','peach','charcoal','clear'].includes(String(b.tone))?b.tone:'clear'};
 const content=str(b.content??'',kind==='image'||kind==='gallery'?140000:16000);
 if(kind==='image'||kind==='gallery'){out.content=safeImage(content);out.media=[out.content].filter(Boolean);}
 else if(['audio','music','video','document','pdf','bookmark','link','embed'].includes(kind)){out.content=allowStoredMedia&&isMediaKind(kind)&&isMediaRef(content)?content:content?safeLink(content):'';out.media=[];}
 else {out.content=content;out.media=[];}
 for(const field of ['title','caption','icon','font','align','frame','ink','tileSize','masonryLane'])if(typeof b[field]==='string')out[field]=str(b[field],field==='caption'?2000:160);
 if(typeof b.height==='number'&&Number.isFinite(b.height)&&b.height>=40&&b.height<=1000)out.height=b.height;
 if(b.span===1||b.span===2)out.span=b.span;
 if(allowStoredMedia&&isMediaRef(out.content)&&validMediaPreview(b.mediaPreview,kind))out.mediaPreview=b.mediaPreview;
 if(kind==='note'&&Array.isArray(b.noteBlocks)){
  out.noteBlocks=b.noteBlocks.slice(0,100).map(input=>{const n=obj(input);const type=str(n.type,20,1);if(!['text','heading','bullet','numbered','checklist','toggle','quote'].includes(type))throw error(400,'invalid_inspiration');return {id:str(n.id,120,1),type,text:str(n.text??'',8000),...(typeof n.title==='string'?{title:str(n.title,400)}:{}),bold:n.bold===true,italic:n.italic===true,checked:n.checked===true,collapsed:n.collapsed===true,...(n.checkShape==='square'||n.checkShape==='circle'?{checkShape:n.checkShape}:{}),color:['default','pink','blue','green','sand'].includes(String(n.color))?n.color:'default'};});
 }
 return out;
}
type AspirationRecord={id:string;owner_profile_id:string;document:string;revision:number;created_at:string;updated_at:string};
const aspirationSelect="SELECT id,owner_profile_id,document,revision,created_at,updated_at FROM net_aspiration_workspaces WHERE owner_profile_id=?";
const aspirationRow=(db:ProfileDatabase,viewer:string,id:string)=>db.prepare(aspirationSelect+" AND id=?").bind(viewer,id).first<AspirationRecord>();
const aspirationProjection=(r:AspirationRecord)=>({dream:JSON.parse(r.document),revision:r.revision});
const phases=['Rêve','Initiation','Croissance','Témoignage'];
const validDay=(v:unknown)=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v+'T00:00:00Z'))&&new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v;
async function buildAspirationPublication(db:ProfileDatabase,r:AspirationRecord,d:Record<string,unknown>):Promise<{payload:string|null;visibility:string;searchText:string}>{
 const phase=String(d.phase);
 if(phase==='Rêve')return {payload:null,visibility:'private',searchText:''};
 const testimony=d.testimony&&typeof d.testimony==='object'?obj(d.testimony):null;
 if(phase==='Témoignage'&&!testimony){
   // An achieved aspiration is not yet a published Floraison.
   return {payload:null,visibility:'private',searchText:''};
 }
 const needs=Array.isArray(d.resources)?d.resources.slice(0,100).map(input=>{const x=obj(input);return {label:str(x.title??'',200),category:['person','practical','financial'].includes(String(x.category))?x.category:'practical',confirmed:x.category==='person'?false:x.confirmed===true,requiredLevelLabel:typeof x.requiredLevel==='string'?str(x.requiredLevel,60):null,illustration:typeof x.illustration==='string'?str(x.illustration,60):null,description:typeof x.description==='string'?str(x.description,1000):null,isRequired:true};}):[];
 const history=await db.prepare("SELECT phase,entered_at FROM net_aspiration_phase_history WHERE aspiration_id=?").bind(r.id).all<{phase:string;entered_at:string}>();
 const date=(target:string)=>{const found=history.results.find(x=>x.phase===target)?.entered_at;return found?found.replace(' ','T')+'Z':phase===target?new Date().toISOString():null;};
 const summary=str(d.summary??'',4000);
 const cover=safeImage(d.image);
 const payload={dreamId:r.id,phase:['semence','germination','croissance','floraison'][phases.indexOf(phase)],summary,cover:cover?{url:cover}:null,needs,motivation:typeof d.motivation==='string'?str(d.motivation,4000):null,goalDate:validDay(d.goalDate)?d.goalDate:null,startedAt:date('Initiation'),growingAt:date('Croissance'),completedAt:phase==='Témoignage'&&testimony?testimony.date:null,...(testimony?{result:{text:str(testimony.comment??'',12000),media:{url:safeImage(d.resultImage)}}}: {})};
 const visibility=d.visibility==='public'?'public':'private';
 return {payload:JSON.stringify(payload),visibility,searchText:summary};
}
export async function handlePublications(request:Request,db:ProfileDatabase,security:Security,requestId:string,bucket?:PublicationBucket):Promise<Response>{
 try{
  const url=new URL(request.url),path=url.pathname,method=request.method;
  if(path==='/api/bible/books'&&method==='GET')return Response.json({items:BIBLE_BOOKS_SERVER});
  const identity=await authenticate(request,security);
  const own=await load(db,identity);if(!own)throw error(403,'network_identity_required');
  const viewer=own.id;
  const requireVisibleProfile=()=>{if(own.profile_visibility==='private')throw error(409,'profile_private');};
  if(path==='/api/me/publications'||/^\/api\/users\/[^/]+\/publications$/.test(path)){
   if(method!=='GET')throw error(405,'method_not_allowed');
   const mine=path==='/api/me/publications';
   const handle=mine?own.handle:decodeURIComponent(path.split('/')[3]);
   const owner=mine?own:await db.prepare("SELECT n.id,n.handle,n.profile_visibility,n.discoverable FROM net_identity_profiles n "+activeJoin+" WHERE "+activeNetwork+" AND n.handle=? COLLATE NOCASE").bind(handle).first<{id:string;profile_visibility:string;discoverable:number}>();
   if(!owner)throw error(404,'profile_not_found');
   const limit=Math.max(1,Math.min(100,Math.floor(Number(url.searchParams.get('limit'))||50)));
   const rows=await db.prepare(pubSelect+pubJoin+pubAccess+" AND s.owner_profile_id=? AND s.kind<>'semence' AND s.visibility IN ('public','members','friends') ORDER BY s.created_at DESC,s.id LIMIT ?").bind(viewer,viewer,viewer,owner.id,limit).all<PubRecord>();
   const items:unknown[]=rows.results.map(r=>projectPublication(r,viewer));
   const featured=await resolveFeatured(db,viewer,owner.id);
   if(mine){
    const talent=await db.prepare(discoveryTalentSelect+ownerTalentFrom+" AND n.id=? ORDER BY t.created_at DESC LIMIT ?").bind(viewer,limit).all<DiscoverTalent>();
    items.push(...talent.results.map(t=>discoveryTalent(t,viewer)));
   }else if(featured?.type==='talent')items.unshift(featured);
   return Response.json({items,featuredId:featured?.id??null,nextCursor:null});
  }
  if(path==='/api/me/featured-post'){
   if(method==='GET')return Response.json({item:await resolveFeatured(db,viewer,viewer)});
   if(method==='DELETE'){await db.prepare("DELETE FROM net_featured_publications WHERE profile_id=?").bind(viewer).run();return Response.json({item:null});}
   if(method!=='PUT')throw error(405,'method_not_allowed');
   const b=obj(await readJson(request,512));keys(b,['publicationId']);const id=str(b.publicationId,100,1);
   if(!publicationIdPattern.test(id))throw error(400,'invalid_publication');
   const talent=id.startsWith('talent-')?await findTalentPublication(db,viewer,id,true):null;
   const r=talent?null:await findPublication(db,viewer,id);
   if(!talent&&(!r||r.owner_profile_id!==viewer||r.kind==='semence'||r.visibility==='private'))throw error(404,'publication_not_found');
   const result=await db.prepare("INSERT INTO net_featured_publications(profile_id,publication_id) VALUES(?,?) ON CONFLICT(profile_id) DO UPDATE SET publication_id=excluded.publication_id").bind(viewer,id).run();
   if(!result.success)throw error(503,'publication_unavailable');
   return Response.json({item:await resolveFeatured(db,viewer,viewer)});
  }
  if(path==='/api/me/bible-bookmarks'||path==='/api/me/bible-prayer-verses'||path==='/api/me/bible-fire-verses'){
   const table=path==='/api/me/bible-bookmarks'?'net_bible_bookmarks':path==='/api/me/bible-fire-verses'?'net_bible_fire_verses':'net_bible_prayer_verses';
   const projection=(r:{id:string;reference:string;edition:string;text:string;added_at:string})=>({id:r.id,reference:r.reference,edition:r.edition,text:r.text,addedAt:r.added_at.replace(' ','T')+'Z'});
   const list=async()=>{const r=await db.prepare(`SELECT id,reference,edition,text,added_at FROM ${table} WHERE profile_id=? ORDER BY added_at DESC,id LIMIT 1000`).bind(viewer).all<{id:string;reference:string;edition:string;text:string;added_at:string}>();return Response.json({items:r.results.map(projection)});};
   if(method==='GET')return list();
   const b=obj(await readJson(request,1024));
   if(method==='DELETE'){keys(b,['id']);const id=str(b.id,100,1);await db.prepare(`DELETE FROM ${table} WHERE profile_id=? AND id=?`).bind(viewer,id).run();return list();}
   if(method!=='POST')throw error(405,'method_not_allowed');
   keys(b,['bookCode','chapter','verse']);const code=str(b.bookCode,20,1),chapter=b.chapter,verse=b.verse;
   if(typeof chapter!=='number'||typeof verse!=='number'||!Number.isInteger(verse)||verse<1||verse>200)throw error(400,'invalid_bible_reference');
   const id='bible:LSG1910:'+code+':'+chapter+':'+verse;
   const existing=await db.prepare(`SELECT id FROM ${table} WHERE profile_id=? AND id=?`).bind(viewer,id).first<{id:string}>();
   if(existing)return list();
   const {entry,verses}=await canonicalChapter(code,chapter);const v=verses.find(x=>x.number===verse);if(!v)throw error(404,'verses_not_available');
   const result=await db.prepare(`INSERT INTO ${table}(profile_id,id,reference,edition,text) SELECT ?,?,?,?,? WHERE (SELECT COUNT(*) FROM ${table} WHERE profile_id=?)<1000 ON CONFLICT(profile_id,id) DO NOTHING`).bind(viewer,id,entry.name+' '+chapter+':'+verse,'Louis Segond 1910',v.text,viewer).run();
   if(!result.success)throw error(503,'bookmark_unavailable');if(result.meta?.changes!==1)throw error(409,'bookmark_limit');return list();
  }
  if(path==='/api/bible/posts'){
   if(method!=='POST')throw error(405,'method_not_allowed');requireVisibleProfile();
   const b=obj(await readJson(request,4096));keys(b,['editionCode','bookCode','chapter','startVerse','endVerse','visibility']);
   if(b.editionCode!=='LSG1910'||b.visibility!=='public'||typeof b.chapter!=='number'||typeof b.startVerse!=='number'||b.endVerse!==b.startVerse||!Number.isInteger(b.startVerse)||b.startVerse<1)throw error(400,'invalid_bible_reference');
   const code=str(b.bookCode,20,1);const sourceKey='LSG1910:'+code+':'+b.chapter+':'+b.startVerse;
   const old=await db.prepare(pubSelect+pubJoin+" AND s.owner_profile_id=? AND s.kind='bible' AND s.source_key=?").bind(viewer,sourceKey).first<PubRecord>();
   if(old)return Response.json({item:projectPublication(old,viewer)});
   const {entry,verses}=await canonicalChapter(code,b.chapter);
   const v=verses.find(v=>v.number===b.startVerse);if(!v)throw error(404,'verses_not_available');
   const label=entry.name+' '+b.chapter+':'+b.startVerse;
   const result=await writePublication(db,viewer,'bible','public',label,{reference:{label,book:entry,chapter:b.chapter,startVerse:b.startVerse,endVerse:b.endVerse},excerpt:v.text,chapter:{verses}},sourceKey,v.text);
   return Response.json({item:projectPublication(result.row,viewer)},{status:result.created?201:200});
  }
  if(path==='/api/music/reposts'){
   if(!['GET','POST','DELETE'].includes(method))throw error(405,'method_not_allowed');
   const b=method==='GET'?{publicationId:url.searchParams.get('publicationId')}:obj(await readJson(request,512));
   keys(b,['publicationId']);const id=str(b.publicationId,100,1);
   if(!/^music-[a-f0-9-]{36}$/.test(id))throw error(400,'invalid_publication');
   const selected=await findPublication(db,viewer,id);
   // A deleted/private original cannot be read or republished. Undo may still
   // remove the caller's own stale pointer without granting access to the original.
   if(!selected&&method!=='DELETE')throw error(404,'publication_not_found');
   const originalId=selected?.original_id||id;
   const sourceKey='repost:'+originalId;
   const existing=await db.prepare("SELECT id FROM net_publications WHERE owner_profile_id=? AND kind='music' AND source_key=?").bind(viewer,sourceKey).first<{id:string}>();
   if(method==='DELETE'){
    if(existing)await db.prepare("DELETE FROM net_publications WHERE id=? AND owner_profile_id=?").bind(existing.id,viewer).run();
    return Response.json({active:false});
   }
   const original=selected?.original_id?await findPublication(db,viewer,originalId):selected;
   const eligible=!!original&&original.kind==='music'&&original.visibility==='public'&&!!original.audio_object_key&&original.owner_profile_id!==viewer&&original.profile_visibility!=='private'&&own.profile_visibility!=='private';
   if(method==='GET')return Response.json({active:!!existing,eligible});
   if(!eligible||!original)throw error(403,'music_repost_forbidden');
   if(existing)return Response.json({active:true,id:existing.id});
   const repostId='music-'+crypto.randomUUID();
   // Atomically recheck that the original remains public and the sharer is visible.
   const result=await db.prepare("INSERT INTO net_publications(id,owner_profile_id,kind,visibility,title,payload,source_key,search_text) SELECT ?,?,'music','public',o.title,'{}',?,o.search_text FROM net_publications o JOIN net_identity_profiles creator ON creator.id=o.owner_profile_id JOIN product_profiles op ON op.id=creator.id AND op.user_id=creator.user_id JOIN users ou ON ou.id=op.user_id JOIN net_identity_profiles reposter ON reposter.id=? WHERE o.id=? AND o.kind='music' AND o.visibility='public' AND o.audio_object_key IS NOT NULL AND creator.profile_visibility IN ('public','members') AND reposter.profile_visibility IN ('public','members') AND op.product='network' AND op.status='active' AND ou.account_status='active' AND COALESCE(o.source_key,'') NOT LIKE 'repost:%' AND o.owner_profile_id<>? ON CONFLICT(owner_profile_id,kind,source_key) DO NOTHING").bind(repostId,viewer,sourceKey,viewer,originalId,viewer).run();
   if(!result.success)throw error(503,'publication_unavailable');
   const saved=await db.prepare("SELECT id FROM net_publications WHERE owner_profile_id=? AND kind='music' AND source_key=?").bind(viewer,sourceKey).first<{id:string}>();
   if(!saved)throw error(403,'music_repost_forbidden');
   return Response.json({active:true,id:saved.id},{status:result.meta?.changes===1?201:200});
  }
  if(path==='/api/music/posts'){
   if(method!=='POST')throw error(405,'method_not_allowed');requireVisibleProfile();
   if(/^multipart\/form-data\s*;/i.test(request.headers.get('content-type')||'')){
    if(!bucket)throw error(503,'music_media_unavailable');
    const upload=await readFinishedMusic(request);
    const creator=upload.creator??own.display_name,sourceUrl=upload.source?safeLink(upload.source):null;
    const old=await db.prepare(pubSelect+pubJoin+" AND s.owner_profile_id=? AND s.kind='music' AND s.source_key=?").bind(viewer,upload.sourceKey).first<PubRecord>();
    if(old)return Response.json({item:projectPublication(old,viewer)});
    const key='publication-audio/'+crypto.randomUUID();
    try{
     await bucket.put(key,upload.bytes,{httpMetadata:{contentType:upload.mime}});
     const result=await writePublication(db,viewer,'music','public',upload.title,{songAuthor:creator,sourceUrl,rights:uploadRights,biblePassage:upload.biblePassage,description:'',requestedTalents:[]},upload.sourceKey,upload.title+' '+creator,{key,mime:upload.mime});
     if(!result.created)await bucket.delete(key).catch(()=>{});
     return Response.json({item:projectPublication(result.row,viewer)},{status:result.created?201:200});
    }catch(e){await bucket.delete(key).catch(()=>{});throw e;}
   }
   const b=obj(await readJson(request,24000));keys(b,['title','creator','source','rights','credits','workspaceId','assetId','rightsConfirmed','biblePassage','transferId']);
   const title=str(b.title,200,1),creator=str(b.creator,200,1);
   const rights=b.rightsConfirmed===true?uploadRights:str(b.rights,2000,3),credits=str(b.credits??'',2000);
   const biblePassage=validateMusicPassage(b.biblePassage);
   let sourceUrl:string|null=null,sourceKey:string|null=null,audio:{key:string;mime:string}|undefined,requestedTalents:string[]=[],description='';
   if(b.transferId!==undefined){
    if(!bucket)throw error(503,'music_media_unavailable');
    if(b.workspaceId||b.assetId||b.rightsConfirmed!==true||typeof b.transferId!=='string'||!new RegExp('^'+uuid+'$').test(b.transferId))throw error(400,'invalid_music_transfer');
    const key='transfer:'+b.transferId;
    const old=await db.prepare(pubSelect+pubJoin+" AND s.owner_profile_id=? AND s.kind='music' AND s.source_key=?").bind(viewer,key).first<PubRecord>();
    if(old)return Response.json({item:projectPublication(old,viewer)});
    const transfer=await readyMusicTransfer(db,viewer,b.transferId,'publication');
    const sourceUrl=b.source?safeLink(b.source):null;
    const result=await writePublication(db,viewer,'music','public',title,{songAuthor:creator,sourceUrl,rights,credits,biblePassage,description:'',requestedTalents:[]},key,title+' '+creator,{key:transfer.object_key,mime:transfer.mime_type});
    return Response.json({item:projectPublication(result.row,viewer)},{status:result.created?201:200});
   }
   if(b.workspaceId||b.assetId){
    if(!bucket)throw error(503,'music_media_unavailable');
    const workspace=str(b.workspaceId,100,1),asset=str(b.assetId,100,1);
    if(!/^music-[a-z0-9-]{1,80}$/.test(workspace)||!new RegExp('^'+uuid+'$').test(asset))throw error(400,'invalid_music_asset');
    const w=await db.prepare("SELECT document FROM net_music_workspaces WHERE id=? AND owner_profile_id=?").bind(workspace,viewer).first<{document:string}>();
    if(!w)throw error(404,'music_workspace_not_found');
    const document=obj(JSON.parse(w.document));if(document.collaborationSourceId)throw error(403,'music_collaboration_draft');const reference='r2:'+workspace+':'+asset;
    const file=Array.isArray(document.files)?document.files.map(obj).find(f=>f.localFileId===reference&&['audio','track'].includes(String(f.kind))):null;
    if(!file)throw error(404,'music_asset_not_found');
    const a=await db.prepare("SELECT mime_type,byte_size FROM net_music_assets WHERE id=? AND workspace_id=? AND state='ready' AND attached=1").bind(asset,workspace).first<{mime_type:string;byte_size:number}>();
    if(!a||!(publishableAudioTypes as readonly string[]).includes(a.mime_type)||a.byte_size>maxMusicFileBytes)throw error(422,'music_asset_not_playable');
    sourceKey=workspace+':'+asset;
    const old=await db.prepare(pubSelect+pubJoin+" AND s.owner_profile_id=? AND s.kind='music' AND s.source_key=?").bind(viewer,sourceKey).first<PubRecord>();
    if(old)return Response.json({item:projectPublication(old,viewer)});
    const stored=await bucket.get(workspace+'/'+asset);if(!stored||stored.size!==a.byte_size)throw error(404,'music_asset_not_found');
    const key='publication-audio/'+crypto.randomUUID();
    await bucket.put(key,stored.body,{httpMetadata:{contentType:a.mime_type}});audio={key,mime:a.mime_type};
    description=typeof document.description==='string'?str(document.description,4000):'';
    if(Array.isArray(document.needs))requestedTalents=document.needs.slice(0,30).map(obj).map(n=>n.audience==='public'&&typeof n.label==='string'?str(n.label,100):'').filter(Boolean);
   }else{sourceUrl=safeLink(b.source);sourceKey='external:'+sourceUrl;}
   try{
    const result=await writePublication(db,viewer,'music','public',title,{songAuthor:creator,sourceUrl,rights,credits,biblePassage,description,requestedTalents},sourceKey,title+' '+creator+' '+description+' '+requestedTalents.join(' '),audio);
    if(audio&&!result.created)await bucket?.delete(audio.key).catch(()=>{});
    return Response.json({item:projectPublication(result.row,viewer)},{status:result.created?201:200});
   }catch(e){if(audio)await bucket?.delete(audio.key).catch(()=>{});throw e;}
  }
  if(path==='/api/semence-shares'&&method==='POST'){
   const b=obj(await readJson(request,900000));keys(b,['title','summary','sourceLocalId','coverUrl','visibility','blocks']);
   const source=str(b.sourceLocalId,100,1);
   const original=await aspirationRow(db,viewer,source);if(!original)throw error(404,'aspiration_not_found');
   const dream=obj(JSON.parse(original.document));if(dream.phase!=='Rêve')throw error(409,'invalid_aspiration_phase');
   if(b.visibility!=='public'&&b.visibility!=='friends')throw error(400,'invalid_visibility');requireVisibleProfile();
   if(!Array.isArray(b.blocks)||!b.blocks.length||b.blocks.length>50)throw error(400,'invalid_inspiration');
   const originalBlocks=mediaBlocks(dream.blocks);
   const blocks=b.blocks.map(input=>{
    const block=obj(input),original=originalBlocks.find(x=>x.id===block.id);
    if(!original)throw error(400,'invalid_inspiration');
    if(isMediaRef(block.content)&&(!isMediaKind(block.kind)||original.content!==block.content||original.kind!==block.kind))throw error(400,'invalid_aspiration_media');
    return sharedBlock(block,isMediaRef(block.content));
   });
   const title=str(dream.title,200,1),summary=str(dream.summary??'',4000),coverUrl=safeImage(b.coverUrl);
   const payload={summary,coverUrl,blocks,previewImages:blocks.filter(x=>['image','gallery'].includes(String(x.kind))).map(x=>x.content).filter(Boolean).slice(0,3)};
   const data=JSON.stringify(payload);if(new TextEncoder().encode(data).length>850000)throw error(413,'snapshot_too_large');
   const key=source+':published';
   const existing=await db.prepare("SELECT c.id FROM net_publications c WHERE c.owner_profile_id=? AND c.kind='semence' AND "+semenceSource('c')+"=? ORDER BY "+semenceOrder('c')+" LIMIT 1").bind(viewer,source).first<{id:string}>();
   // SELECT and UPSERT are one SQLite write. Concurrent confirmations choose the
   // same row; an existing legacy identifier and creation date are preserved.
   const result=await db.prepare("INSERT INTO net_publications(id,owner_profile_id,kind,visibility,title,payload,source_key,search_text) SELECT COALESCE((SELECT c.id FROM net_publications c WHERE c.owner_profile_id=? AND c.kind='semence' AND "+semenceSource('c')+"=? ORDER BY "+semenceOrder('c')+" LIMIT 1),?),?,'semence',?,?,?,?,? WHERE 1 ON CONFLICT(id) DO UPDATE SET visibility=excluded.visibility,title=excluded.title,payload=excluded.payload,source_key=excluded.source_key,search_text=excluded.search_text").bind(viewer,source,'semence-'+crypto.randomUUID(),viewer,b.visibility,title,data,key,summary).run();
   if(!result.success)throw error(503,'publication_unavailable');
   const row=await db.prepare(pubSelect+pubJoin+" AND s.owner_profile_id=? AND s.kind='semence' AND s.source_key=?").bind(viewer,key).first<PubRecord>();
   if(!row)throw error(503,'publication_unavailable');
   return Response.json({item:projectSemence(row,true)},{status:existing?200:201});
  }
  if(path==='/api/me/semence-shares'||/^\/api\/users\/[^/]+\/semence-shares$/.test(path)){
   if(method!=='GET')throw error(405,'method_not_allowed');
   const mine=path==='/api/me/semence-shares';
   const handle=mine?own.handle:decodeURIComponent(path.split('/')[3]);
   const source=url.searchParams.get('sourceLocalId');
   if(source!==null){
    if(!mine||!aspirationIdPattern.test(source))throw error(400,'invalid_aspiration');
    const row=await db.prepare(pubSelect+pubJoin+canonicalSemence+" AND s.kind='semence' AND s.owner_profile_id=? AND "+semenceSource('s')+"=?").bind(viewer,source).first<PubRecord>();
    return Response.json({items:row?[projectSemence(row,true)]:[]});
   }
   const rows=await db.prepare(pubSelect+pubJoin+pubAccess+canonicalSemence+" AND s.kind='semence' AND s.visibility<>'private' AND n.handle=? COLLATE NOCASE ORDER BY s.created_at DESC LIMIT 50").bind(viewer,viewer,viewer,handle).all<PubRecord>();
   return Response.json({items:rows.results.map(r=>projectSemence(r,false))});
  }
  const semence=/^\/api\/semence-shares\/([^/]+)$/.exec(path);
  if(semence){
   if(method!=='GET')throw error(405,'method_not_allowed');
   const r=await findPublication(db,viewer,semence[1]);if(!r||r.kind!=='semence')throw error(404,'publication_not_found');
   return Response.json({item:projectSemence(r,true)});
  }
  const media=mediaRoute.exec(path);
  if(media){
   if(!bucket)throw error(503,'aspiration_media_unavailable');
   const [,id,asset]=media;
   const row=await aspirationRow(db,viewer,id);
   if(asset){
    if(method!=='GET')throw error(405,'method_not_allowed');
    const ref=mediaRef(id,asset);
    let allowed=!!row&&hasMedia(obj(JSON.parse(row.document)).blocks,ref);
    if(!allowed){
     const shareId=url.searchParams.get('share')||'';
     if(shareId.startsWith('semence-')){
      const publication=await findPublication(db,viewer,shareId);
      allowed=!!publication&&publication.kind==='semence'&&!!publication.source_key?.startsWith(id+':')&&hasMedia(obj(JSON.parse(publication.payload)).blocks,ref);
     }
    }
    if(!allowed)throw error(404,'aspiration_media_not_found');
    return await readStoredMedia(bucket,mediaKey(id,asset),request.headers.get('range'));
   }
   if(method!=='POST')throw error(405,'method_not_allowed');
   if(!row)throw error(404,'aspiration_not_found');
   const dream=obj(JSON.parse(row.document));
   if(dream.phase!=='Rêve')throw error(409,'invalid_aspiration_phase');
   const revision=Number(url.searchParams.get('revision'));
   if(!Number.isInteger(revision)||revision!==row.revision)throw error(409,'revision_conflict');
   const raw=url.searchParams.get('block')||'';
   if(!raw||raw.length>3000)throw error(400,'invalid_inspiration');
   let draft:JsonObject;
   try{draft=obj(JSON.parse(raw));}catch{throw error(400,'invalid_inspiration');}
   const upload=validateUpload(request);
   const kind=mediaKindForMime(upload.mime);
   if(!isMediaKind(draft.kind)||(kind==='document')!==['document','pdf'].includes(String(draft.kind)))throw error(400,'invalid_inspiration');
   const block=sharedBlock({...draft,kind,content:''});
   const assetId=crypto.randomUUID(),ref=mediaRef(id,assetId),key=mediaKey(id,assetId);
   block.content=ref;block.media=[];
   const blocks=mediaBlocks(dream.blocks);
   dream.blocks=blocks.some(x=>x.id===block.id)?blocks.map(x=>x.id===block.id?block:x):[...blocks,block];
   const document=JSON.stringify(dream);
   if(new TextEncoder().encode(document).length>850000)throw error(413,'aspiration_too_large');
   // Stream unchanged bytes to R2, then atomically attach the reference at the
   // expected revision. No base64 payload in the aspiration document.
   await bucket.put(key,upload.body,{httpMetadata:{contentType:upload.mime}});
   let changed=false;
   try{
    const result=await db.prepare("UPDATE net_aspiration_workspaces SET document=?,revision=revision+1,updated_at=CURRENT_TIMESTAMP WHERE id=? AND owner_profile_id=? AND revision=?").bind(document,id,viewer,revision).run();
    if(!result.success)throw error(503,'aspiration_unavailable');
    if(result.meta?.changes===0)throw error(409,'revision_conflict');
    changed=true;
    const saved=await aspirationRow(db,viewer,id);
    if(!saved||!hasMedia(obj(JSON.parse(saved.document)).blocks,ref))throw error(409,'revision_conflict');
    return Response.json(aspirationProjection(saved),{status:201});
   }catch(e){
    // If the commit outcome is ambiguous, preserve bytes until a later audit.
    if(!changed){
     const latest=await aspirationRow(db,viewer,id).catch(()=>null);
     if(latest&&!hasMedia(obj(JSON.parse(latest.document)).blocks,ref))await bucket.delete(key).catch(()=>{});
    }
    throw e;
   }
  }
  if(path==='/api/aspirations'){
   if(method==='GET'){const rows=await db.prepare(aspirationSelect+" ORDER BY updated_at DESC LIMIT 100").bind(viewer).all<AspirationRecord>();return Response.json({items:rows.results.map(aspirationProjection)});}
   if(method!=='POST')throw error(405,'method_not_allowed');
   const b=obj(await readJson(request,850000));keys(b,['title','summary','image','needs']);
   const id='aspiration-'+crypto.randomUUID(),title=str(b.title,200,3),summary=str(b.summary??'',4000),image=safeImage(b.image);
   const now=new Date().toISOString();
   const dream={id,serverDreamId:id,viewerRole:'creator',title,summary,image,phase:'Rêve',visibility:'private',needs:[],notes:[],additions:[],blocks:[],createdAt:now,ownerIds:[viewer]};
   const result=await db.prepare("INSERT INTO net_aspiration_workspaces(id,owner_profile_id,document) SELECT ?,?,? WHERE (SELECT COUNT(*) FROM net_aspiration_workspaces WHERE owner_profile_id=?)<100").bind(id,viewer,JSON.stringify(dream),viewer).run();
   if(!result.success)throw error(503,'aspiration_unavailable');
   // D1 may count writes from the initial phase-history trigger as well.
   // Confirm the owner-scoped persisted row instead of requiring exactly one change.
   const saved=await aspirationRow(db,viewer,id);
   if(saved)return Response.json(aspirationProjection(saved),{status:201});
   const count=await db.prepare("SELECT COUNT(*) AS count FROM net_aspiration_workspaces WHERE owner_profile_id=?").bind(viewer).first<{count:number}>();
   if(count&&count.count>=100)throw error(409,'aspiration_limit');
   throw error(503,'aspiration_unavailable');
  }
  const aspiration=/^\/api\/aspirations\/([^/]+)$/.exec(path);
  if(aspiration){
   const id=aspiration[1];if(!aspirationIdPattern.test(id))throw error(404,'aspiration_not_found');
   const r=await aspirationRow(db,viewer,id);if(!r)throw error(404,'aspiration_not_found');
   if(method==='GET')return Response.json(aspirationProjection(r));
   if(method==='DELETE'){
    const b=obj(await readJson(request,512));keys(b,['revision']);if(b.revision!==r.revision)throw error(409,'revision_conflict');
    const result=await db.prepare("DELETE FROM net_aspiration_workspaces WHERE id=? AND owner_profile_id=? AND revision=?").bind(id,viewer,r.revision).run();
    if(!result.success)throw error(503,'aspiration_unavailable');
    if(await aspirationRow(db,viewer,id))throw error(409,'revision_conflict');
    return Response.json({deleted:true});
   }
   if(method!=='PATCH')throw error(405,'method_not_allowed');
   const b=obj(await readJson(request,900000));keys(b,['revision','dream']);if(b.revision!==r.revision)throw error(409,'revision_conflict');
   const previous=obj(JSON.parse(r.document)),next=obj(b.dream);
   validateMediaChanges(previous.blocks,next.blocks);
   const allowed=['id','serverDreamId','viewerRole','title','phase','summary','image','needs','notes','additions','visibility','blocks','documents','resources','foundNeedHistory','financialNeeded','habits','milestones','growthEvents','thoughts','privateDiary','privateNotesTitle','privateNotesBlocks','privateNotebooks','sharedNotebook','growthStartedAt','motivation','goalDate','paused','pauseUntil','pauseCount','resolvedNeeds','flowerStartedAt','flowerDraft','testimony','fruitAt','resultImage','createdAt','ownerIds'];
   keys(next,allowed);
   if(next.id!==id||next.title!==previous.title||next.createdAt!==previous.createdAt||!phases.includes(String(next.phase)))throw error(400,'invalid_aspiration');
   const before=phases.indexOf(String(previous.phase)),after=phases.indexOf(String(next.phase));
   if(after<before||after>before+1)throw error(409,'invalid_aspiration_phase');
   if(after===2&&before===1&&!validDay(next.goalDate))throw error(400,'invalid_goal_date');
   if(after===3&&before===2&&(!next.flowerDraft||!validDay(obj(next.flowerDraft).achievedOn)||String(obj(next.flowerDraft).achievedOn)>new Date().toISOString().slice(0,10)))throw error(400,'invalid_achievement_date');
   if(next.visibility!=='public'&&next.visibility!=='private')throw error(400,'invalid_visibility');
   if(after===0)next.visibility='private';
   if(next.visibility==='public')requireVisibleProfile();
   if(next.testimony){
    if(after!==3)throw error(409,'invalid_aspiration_phase');
    const t=obj(next.testimony);
    if(!validDay(t.date)||!str(t.comment,12000,1)||!safeImage(next.resultImage))throw error(400,'invalid_testimony');
   }
   next.image=safeImage(next.image);str(next.summary??'',4000);
   if(next.resultImage)next.resultImage=safeImage(next.resultImage);
   if(Array.isArray(next.resources))for(const item of next.resources.slice(0,101)){const v=obj(item);str(v.title,200,1);if(v.category==='person'){v.confirmed=false;delete v.acceptedPersonName;delete v.personId;delete v.serverNeedId;}}
   next.id=id;next.serverDreamId=id;next.viewerRole='creator';next.ownerIds=[viewer];
   const document=JSON.stringify(next);if(new TextEncoder().encode(document).length>850000)throw error(413,'aspiration_too_large');
   const projection=await buildAspirationPublication(db,r,next);
   const result=await db.prepare("UPDATE net_aspiration_workspaces SET document=?,public_payload=?,public_visibility=?,public_search_text=?,revision=revision+1,updated_at=CURRENT_TIMESTAMP WHERE id=? AND owner_profile_id=? AND revision=?").bind(document,projection.payload,projection.visibility,projection.searchText,id,viewer,r.revision).run();
   if(!result.success)throw error(503,'aspiration_unavailable');
   const saved=await aspirationRow(db,viewer,id);if(!saved)throw error(503,'aspiration_unavailable');
   // Zero direct writes means the optimistic revision predicate did not match.
   // For successful writes, D1 may report multiple changes due to triggers.
   if(result.meta?.changes===0||saved.revision!==r.revision+1)throw error(409,'revision_conflict');
   return Response.json(aspirationProjection(saved));
  }
  const deletion=/^\/api\/me\/publications\/([^/]+)$/.exec(path);
  if(deletion){
   if(method!=='DELETE')throw error(405,'method_not_allowed');
   const r=await findPublication(db,viewer,deletion[1]);if(!r||r.owner_profile_id!==viewer||r.kind==='dream')throw error(404,'publication_not_found');
   // Explicitly deleting the current Semence must not resurrect old snapshots.
   const result=r.kind==='semence'&&r.source_key
    ?await db.prepare("DELETE FROM net_publications WHERE owner_profile_id=? AND kind='semence' AND "+semenceSource('net_publications')+"=?").bind(viewer,r.source_key.split(':')[0]).run()
    :await db.prepare("DELETE FROM net_publications WHERE (id=? AND owner_profile_id=?) OR (kind='music' AND source_key=?)").bind(r.id,viewer,'repost:'+r.id).run();
   if(!result.success||!result.meta?.changes)throw error(404,'publication_not_found');
   if(r.audio_object_key)await bucket?.delete(r.audio_object_key).catch(()=>{});
   return Response.json({deleted:true});
  }
  const detail=/^\/api\/publications\/([^/]+)(\/audio)?$/.exec(path);
  if(detail){
   if(method!=='GET')throw error(405,'method_not_allowed');
   const r=await findPublication(db,viewer,detail[1]);if(!r||r.kind==='semence')throw error(404,'publication_not_found');
   if(detail[2]){
    const audioKey=r.original_audio_key||r.audio_object_key,mime=r.original_audio_mime||r.audio_mime;
    if(r.kind!=='music'||!audioKey||!mime||!bucket)throw error(404,'audio_unavailable');
    const media=await bucket.get(audioKey);if(!media)throw error(404,'audio_unavailable');
    return new Response(media.body,{headers:{'Content-Type':mime,'Content-Length':String(media.size),'Cache-Control':'private, no-store','Content-Disposition':'inline'}});
   }
   return Response.json({item:projectPublication(r,viewer),...(r.kind==='bible'?{chapter:pubPayload(r).chapter}:{})});
  }
  throw error(404,'route_not_found');
 }catch(e){const failure=e instanceof InputError?e:error(503,'publication_unavailable');return Response.json({error:{code:failure.code,requestId}},{status:failure.status});}
}

// An explicit talent request is separate from personal contact consent.
export async function handleTalentCollaboration(request:Request,db:ProfileDatabase,security:Security,requestId:string):Promise<Response>{
 try{
  const identity=await authenticate(request,security);
  const own=await load(db,identity);if(!own)throw error(403,'network_identity_required');
  const path=new URL(request.url).pathname;
  const talent=/^\/api\/publications\/talent-([a-f0-9-]{36})\/collaboration$/i.exec(path);
  type RequestRow={id:string;status:string};
  if(talent){
   const row=await db.prepare(discoveryTalentSelect+discoveryTalentFrom+" AND t.id=?").bind(talent[1]).first<DiscoverTalent>();
   if(!row)throw error(404,'publication_not_found');
   if(row.profile_id===own.id)throw error(403,'own_talent');
   const find=()=>db.prepare("SELECT id,status FROM net_talent_collaboration_requests WHERE talent_id=? AND requester_id=?").bind(row.id,own.id).first<RequestRow>();
   if(request.method==='GET')return Response.json({request:await find()});
   const b=await readJson(request,4096) as {message?:unknown};
   if(!b||typeof b!=='object'||Array.isArray(b)||Object.keys(b).length!==1||typeof b.message!=='string'||b.message.trim().length>500||b.message.includes('\u0000'))throw error(400,'invalid_collaboration');
   const existing=await find();if(existing)return Response.json({request:existing});
   const result=await db.prepare("INSERT INTO net_talent_collaboration_requests(id,talent_id,requester_id,owner_id,message) SELECT ?,t.id,?,t.profile_id,?"+discoveryTalentFrom+" AND t.id=? AND n.id<>? AND (SELECT COUNT(*) FROM net_talent_collaboration_requests WHERE requester_id=? AND created_at>=datetime('now','-1 day'))<20 ON CONFLICT(talent_id,requester_id) DO NOTHING").bind(crypto.randomUUID(),own.id,b.message.trim(),row.id,own.id,own.id).run();
   if(!result.success)throw error(503,'collaboration_unavailable');
   const saved=await find();if(!saved)throw error(429,'collaboration_unavailable');
   return Response.json({request:saved},{status:result.meta?.changes===1?201:200});
  }
  const decision=/^\/api\/talent-collaborations\/([a-f0-9-]{36})$/i.exec(path);
  if(!decision)throw error(404,'collaboration_not_found');
  const b=await readJson(request,1024) as {decision?:unknown};
  if(!b||typeof b!=='object'||Array.isArray(b)||Object.keys(b).length!==1||(b.decision!=='accept'&&b.decision!=='decline'))throw error(400,'invalid_decision');
  const status=b.decision==='accept'?'accepted':'declined';
  const find=()=>db.prepare("SELECT id,status FROM net_talent_collaboration_requests WHERE id=? AND owner_id=?").bind(decision[1],own.id).first<RequestRow>();
  const current=await find();if(!current)throw error(404,'collaboration_not_found');
  if(current.status===status)return Response.json({request:current});
  if(current.status!=='pending')throw error(409,'collaboration_closed');
  const result=await db.prepare("UPDATE net_talent_collaboration_requests SET status=?,decided_at=CURRENT_TIMESTAMP WHERE id=? AND owner_id=? AND status='pending' AND EXISTS (SELECT 1 FROM net_identity_profiles n "+activeJoin+" WHERE n.id=net_talent_collaboration_requests.requester_id AND "+activeNetwork+")").bind(status,decision[1],own.id).run();
  if(!result.success)throw error(503,'collaboration_unavailable');
  const saved=await find();if(saved?.status!==status)throw error(409,'collaboration_closed');
  return Response.json({request:saved});
 }catch(e){const failure=e instanceof InputError?e:error(503,'collaboration_unavailable');return Response.json({error:{code:failure.code,requestId}},{status:failure.status});}
}

// Private Network preferences and event feed. Never accept client-created events.
const shortcutIds=['fire','messages','notifications','bible','prayers','settings'] as const;
const notificationCategories=['contacts','talents','agenda','collaboration','aspirations','system'] as const;
async function readPreferences(db:ProfileDatabase,id:string){
 const row=await db.prepare("SELECT shortcut_left,shortcut_right FROM net_profile_preferences WHERE profile_id=?").bind(id).first<{shortcut_left:string;shortcut_right:string}>();
 const alerts=await db.prepare("SELECT category,alerts_enabled FROM net_notification_preferences WHERE profile_id=?").bind(id).all<{category:string;alerts_enabled:number}>();
 return {shortcuts:row?[row.shortcut_left,row.shortcut_right]:['fire','messages'],alerts:Object.fromEntries(notificationCategories.map(c=>[c,alerts.results.find(a=>a.category===c)?.alerts_enabled!==0]))};
}
export async function handleCommunication(request:Request,db:ProfileDatabase,security:Security,requestId:string):Promise<Response>{
 try{
  const identity=await authenticate(request,security);
  const own=await load(db,identity);if(!own)throw error(403,'network_identity_required');
  const id=own.id,path=new URL(request.url).pathname;
  if(path==='/api/me/preferences'){
   if(request.method==='PATCH'){
    const body=await readJson(request,1024) as Record<string,unknown>;
    if(!body||typeof body!=='object'||Array.isArray(body)||Object.keys(body).length!==1)throw error(400,'invalid_preferences');
    if(Object.hasOwn(body,'shortcuts')){
     const pair=body.shortcuts;
     if(!Array.isArray(pair)||pair.length!==2||pair[0]===pair[1]||!pair.every(k=>typeof k==='string'&&(shortcutIds as readonly string[]).includes(k)))throw error(400,'invalid_shortcuts');
     const result=await db.prepare("INSERT INTO net_profile_preferences(profile_id,shortcut_left,shortcut_right) VALUES(?,?,?) ON CONFLICT(profile_id) DO UPDATE SET shortcut_left=excluded.shortcut_left,shortcut_right=excluded.shortcut_right,updated_at=CURRENT_TIMESTAMP").bind(id,pair[0],pair[1]).run();
     if(!result.success)throw error(503,'preferences_unavailable');
    }else if(Object.hasOwn(body,'alert')){
     const a=body.alert as {category?:unknown;enabled?:unknown};
     if(!a||typeof a!=='object'||Array.isArray(a)||Object.keys(a).length!==2||typeof a.category!=='string'||!(notificationCategories as readonly string[]).includes(a.category)||typeof a.enabled!=='boolean')throw error(400,'invalid_alert_preference');
     const result=await db.prepare("INSERT INTO net_notification_preferences(profile_id,category,alerts_enabled) VALUES(?,?,?) ON CONFLICT(profile_id,category) DO UPDATE SET alerts_enabled=excluded.alerts_enabled").bind(id,a.category,a.enabled?1:0).run();
     if(!result.success)throw error(503,'preferences_unavailable');
    }else throw error(400,'invalid_preferences');
   }
   return Response.json(await readPreferences(db,id));
  }
  if(path==='/api/notifications'){
   type Event={id:string;category:string;event_type:string;source_id:string;created_at:string;read_at:string|null;actor_name:string|null;actor_handle:string|null;actor_image:string|null;relation_status:string|null;talent_status:string|null;talent_name:string|null;talent_id:string|null;talent_message:string|null;recommendation_conversation_id:string|null};
   const rows=await db.prepare("SELECT e.id,e.category,e.event_type,e.source_id,e.created_at,e.read_at,n.display_name AS actor_name,n.handle AS actor_handle,CASE WHEN n.profile_visibility<>'private' THEN a.image ELSE NULL END AS actor_image,COALESCE(c.status,CASE WHEN e.category='contacts' AND e.event_type='contact_requested' AND EXISTS (SELECT 1 FROM net_notifications old_response WHERE old_response.source_id=e.source_id AND old_response.category='contacts' AND old_response.event_type='contact_declined') THEN 'declined' END) AS relation_status,tc.status AS talent_status,CASE WHEN tc.owner_id=e.recipient_id THEN t.name ELSE NULL END AS talent_name,CASE WHEN tc.owner_id=e.recipient_id THEN tc.message ELSE NULL END AS talent_message,CASE WHEN tn.discoverable=1 AND tn.profile_visibility IN ('public','members') AND t.visibility IN ('public','members') THEN t.id ELSE NULL END AS talent_id,rm.conversation_id AS recommendation_conversation_id FROM net_notifications e LEFT JOIN net_identity_profiles n ON n.id=e.actor_id LEFT JOIN net_profile_avatars a ON a.profile_id=n.id LEFT JOIN net_contacts c ON e.category='contacts' AND c.id=e.source_id AND (c.profile_a=e.recipient_id OR c.profile_b=e.recipient_id) LEFT JOIN net_talent_collaboration_requests tc ON e.category='collaboration' AND tc.id=e.source_id AND (tc.owner_id=e.recipient_id OR tc.requester_id=e.recipient_id) LEFT JOIN net_profile_talents t ON t.id=tc.talent_id LEFT JOIN net_identity_profiles tn ON tn.id=t.profile_id LEFT JOIN net_messages rm ON e.event_type IN ('talent_recommended','music_invited') AND rm.id=e.source_id AND EXISTS (SELECT 1 FROM net_conversation_members cm WHERE cm.conversation_id=rm.conversation_id AND cm.profile_id=e.recipient_id) WHERE e.recipient_id=? ORDER BY e.created_at DESC,e.id DESC LIMIT 200").bind(id).all<Event>();
   const unread=await db.prepare("SELECT COUNT(*) AS count FROM net_notifications WHERE recipient_id=? AND read_at IS NULL").bind(id).first<{count:number}>();
   const items=rows.results.map(e=>{
    const actor=e.actor_name||'Un membre';
    const requested=e.event_type==='contact_requested';
    const accepted=e.event_type==='contact_accepted';
    const declined=e.event_type==='contact_declined';
    if(e.event_type.startsWith('talent_collaboration_')){
     const incoming=e.event_type==='talent_collaboration_requested';
     const confirmed=e.event_type==='talent_collaboration_accepted';
     return {id:e.id,type:e.event_type,category:e.category,sourceId:e.source_id,title:incoming?'Proposition de collaboration':confirmed?'Collaboration acceptée':'Collaboration refusée',body:incoming?actor+' souhaite collaborer avec toi'+(e.talent_name?' autour de ton talent « '+e.talent_name+' »':'')+'.':actor+(confirmed?' a accepté ta proposition de collaboration.':' a refusé ta proposition de collaboration.'),message:incoming?e.talent_message:null,talentPublicationId:e.talent_id?'talent-'+e.talent_id:null,actor:{name:actor,handle:e.actor_handle,avatarUrl:e.actor_image},createdAt:e.created_at.replace(' ','T')+'Z',read:!!e.read_at,actionable:incoming&&e.talent_status==='pending',relationStatus:e.talent_status};
    }
    if(e.event_type==='talent_recommended')return {id:e.id,type:e.event_type,category:e.category,sourceId:e.source_id,title:'Talent recommandé',body:actor+' te recommande un talent.',conversationId:e.recommendation_conversation_id,actor:{name:actor,handle:e.actor_handle,avatarUrl:e.actor_image},createdAt:e.created_at.replace(' ','T')+'Z',read:!!e.read_at,actionable:false};
    if(e.event_type==='music_proposal_submitted'||e.event_type==='music_proposal_accepted'||e.event_type==='music_proposal_rejected'){
     const incoming=e.event_type==='music_proposal_submitted',accepted=e.event_type==='music_proposal_accepted';
     return {id:e.id,type:e.event_type,category:e.category,sourceId:e.source_id,title:incoming?'Proposition musicale':accepted?'Collaboration acceptée':'Collaboration refusée',body:incoming?actor+' t’a envoyé une proposition musicale.':actor+(accepted?' a accepté ta proposition.':' a refusé ta proposition.'),actor:{name:actor,handle:e.actor_handle,avatarUrl:e.actor_image},createdAt:e.created_at.replace(' ','T')+'Z',read:!!e.read_at,actionable:false};
    }
    const musicInvite=e.event_type==='music_invited';
    return {id:e.id,type:e.event_type,category:e.category,sourceId:e.source_id,conversationId:musicInvite?e.recommendation_conversation_id:null,title:musicInvite?'Invitation musicale':requested?'Demande de contact':accepted?'Demande acceptée':declined?'Demande refusée':'Notification',body:musicInvite?actor+' t’invite à collaborer sur un morceau.':requested?actor+' souhaite t’ajouter à ses contacts.':accepted?actor+' a accepté ta demande.':declined?actor+' a refusé ta demande.':'Un événement concerne ton espace.',actor:{name:actor,handle:e.actor_handle,avatarUrl:e.actor_image},createdAt:e.created_at.replace(' ','T')+'Z',read:!!e.read_at,actionable:requested&&e.relation_status==='pending',relationStatus:e.relation_status};
   });
   return Response.json({items,unread:unread?.count||0});
  }
  const match=/^\/api\/notifications\/([^/]+)\/read$/.exec(path);
  if(match){
   let notificationId:string;try{notificationId=decodeURIComponent(match[1]);}catch{throw error(404,'notification_not_found');}
   if(notificationId.length>160)throw error(404,'notification_not_found');
   const result=await db.prepare("UPDATE net_notifications SET read_at=COALESCE(read_at,CURRENT_TIMESTAMP) WHERE id=? AND recipient_id=?").bind(notificationId,id).run();
   if(!result.success||result.meta?.changes!==1)throw error(404,'notification_not_found');
   return Response.json({read:true});
  }
  throw error(404,'route_not_found');
 }catch(e){const failure=e instanceof InputError?e:error(503,'communication_unavailable');return Response.json({error:{code:failure.code,requestId}},{status:failure.status});}
}


// Direct text chat, scoped to a mutually accepted personal-code relationship.
type DirectRow={id:string;contact_id:string;peer_id:string;peer_name:string;peer_handle:string;peer_image:string|null;created_at:string};
const directFrom=" FROM net_conversations v JOIN net_contacts c ON c.id=v.contact_id AND c.status='accepted' JOIN net_conversation_members m ON m.conversation_id=v.id AND m.profile_id=? JOIN net_identity_profiles n ON n.id=CASE WHEN c.profile_a=m.profile_id THEN c.profile_b ELSE c.profile_a END "+activeJoin+" LEFT JOIN net_profile_avatars a ON a.profile_id=n.id WHERE "+activeNetwork;
const directSelect="SELECT v.id,v.contact_id,v.created_at,n.id AS peer_id,n.display_name AS peer_name,n.handle AS peer_handle,CASE WHEN n.profile_visibility<>'private' THEN a.image ELSE NULL END AS peer_image";
const findDirect=(db:ProfileDatabase,profileId:string,conversationId:string)=>db.prepare(directSelect+directFrom+" AND v.id=?").bind(profileId,conversationId).first<DirectRow>();
const directProjection=(row:DirectRow)=>({id:row.id,type:'direct',title:row.peer_name,members:[{id:row.peer_id,handle:row.peer_handle,displayName:row.peer_name,avatarUrl:row.peer_image}],createdAt:row.created_at.replace(' ','T')+'Z'});
async function directList(db:ProfileDatabase,id:string){
 type ListRow=DirectRow&{preview:string|null;sent_at:string|null;unread:number;last_seq:number|null};
 const rows=await db.prepare(directSelect+",(SELECT body FROM net_messages WHERE conversation_id=v.id ORDER BY seq DESC LIMIT 1) AS preview,(SELECT sent_at FROM net_messages WHERE conversation_id=v.id ORDER BY seq DESC LIMIT 1) AS sent_at,(SELECT MAX(seq) FROM net_messages WHERE conversation_id=v.id) AS last_seq,(SELECT COUNT(*) FROM net_messages x WHERE x.conversation_id=v.id AND x.sender_id<>m.profile_id AND x.seq>COALESCE((SELECT last_seq FROM net_conversation_reads WHERE conversation_id=v.id AND profile_id=m.profile_id),0)) AS unread"+directFrom+" ORDER BY COALESCE(last_seq,0) DESC,v.created_at DESC LIMIT 200").bind(id).all<ListRow>();
 const items=rows.results.map(row=>({...directProjection(row),lastMessage:row.preview!==null?{preview:/https:\/\/network\.jenlow\.net\/person\/talent-[a-f0-9-]{36}(?:\s|$)/i.test(row.preview)?'Talent recommandé':/https:\/\/network\.jenlow\.net\/music-invitation\/[a-f0-9-]{36}$/.test(row.preview)?'Invitation musicale':row.preview.slice(0,160),sentAt:row.sent_at?.replace(' ','T')+'Z'}:null,lastActivityAt:(row.sent_at||row.created_at).replace(' ','T')+'Z',unread:row.unread}));
 return {items,unread:items.reduce((sum,row)=>sum+row.unread,0)};
}
export async function handleConversations(request:Request,db:ProfileDatabase,security:Security,requestId:string):Promise<Response>{
 try{
  const identity=await authenticate(request,security);
  const own=await load(db,identity);if(!own)throw error(403,'network_identity_required');
  const id=own.id,path=new URL(request.url).pathname,method=request.method;
  if(path==='/api/conversations'){
   if(method==='GET')return Response.json(await directList(db,id));
   const b=await readJson(request,512) as {handle?:unknown};
   if(!b||typeof b!=='object'||Array.isArray(b)||Object.keys(b).length!==1||typeof b.handle!=='string'||!b.handle||b.handle.length>160)throw error(400,'invalid_conversation');
   const peer=await db.prepare("SELECT n.id FROM net_identity_profiles n "+activeJoin+" WHERE n.handle=? COLLATE NOCASE AND "+activeNetwork).bind(b.handle).first<{id:string}>();
   if(!peer||peer.id===id)throw error(403,'contact_required');
   const contact=await relation(db,id,peer.id);
   if(contact?.status!=='accepted')throw error(403,'contact_required');
   const result=await db.prepare("INSERT INTO net_conversations(id,contact_id) SELECT ?,id FROM net_contacts WHERE id=? AND status='accepted' ON CONFLICT(contact_id) DO NOTHING").bind(crypto.randomUUID(),contact.id).run();
   if(!result.success)throw error(503,'conversation_unavailable');
   const v=await db.prepare("SELECT id FROM net_conversations WHERE contact_id=?").bind(contact.id).first<{id:string}>();
   if(!v||!await findDirect(db,id,v.id))throw error(403,'contact_required');
   return Response.json({conversationId:v.id});
  }
  const match=/^\/api\/conversations\/([0-9a-f-]{36})(?:\/(messages|read))?$/.exec(path);
  if(!match)throw error(404,'conversation_not_found');
  const v=await findDirect(db,id,match[1]);if(!v)throw error(404,'conversation_not_found');
  if(!match[2])return Response.json({conversation:directProjection(v)});
  if(match[2]==='read'){
   const b=await readJson(request,256) as {through?:unknown};
   if(!b||typeof b!=='object'||Array.isArray(b)||Object.keys(b).length!==1||typeof b.through!=='number'||!Number.isSafeInteger(b.through)||b.through<1)throw error(400,'invalid_read_position');
   const message=await db.prepare("SELECT seq FROM net_messages WHERE conversation_id=? AND seq=?").bind(v.id,b.through).first<{seq:number}>();
   if(!message)throw error(404,'message_not_found');
   const result=await db.prepare("INSERT INTO net_conversation_reads(conversation_id,profile_id,last_seq) VALUES(?,?,?) ON CONFLICT(conversation_id,profile_id) DO UPDATE SET last_seq=MAX(last_seq,excluded.last_seq),updated_at=CURRENT_TIMESTAMP").bind(v.id,id,message.seq).run();
   if(!result.success)throw error(503,'conversation_unavailable');
   return Response.json({read:true});
  }
  if(method==='POST'){
   const b=await readJson(request,20000) as {type?:unknown;body?:unknown;clientMessageId?:unknown};
   if(!b||typeof b!=='object'||Array.isArray(b)||Object.keys(b).some(k=>!['type','body','clientMessageId'].includes(k))||b.type!=='text'||typeof b.body!=='string'||!b.body.trim()||b.body.trim().length>4000||typeof b.clientMessageId!=='string'||!b.clientMessageId||b.clientMessageId.length>100)throw error(400,'invalid_message');
   const body=b.body.trim();
   const result=await db.prepare("INSERT INTO net_messages(id,conversation_id,sender_id,client_message_id,body) SELECT ?,v.id,?,?,? FROM net_conversations v JOIN net_contacts c ON c.id=v.contact_id AND c.status='accepted' JOIN net_conversation_members m ON m.conversation_id=v.id AND m.profile_id=? WHERE v.id=? ON CONFLICT(conversation_id,sender_id,client_message_id) DO NOTHING").bind(crypto.randomUUID(),id,b.clientMessageId,body,id,v.id).run();
   if(!result.success)throw error(503,'message_unavailable');
   const message=await db.prepare("SELECT id,body FROM net_messages WHERE conversation_id=? AND sender_id=? AND client_message_id=?").bind(v.id,id,b.clientMessageId).first<{id:string;body:string}>();
   if(!message)throw error(403,'contact_required');
   if(message.body!==body)throw error(409,'message_id_conflict');
   return Response.json({message:{id:message.id}},{status:result.meta?.changes===1?201:200});
  }
  const rawLimit=Number(new URL(request.url).searchParams.get('limit')||100);
  const limit=Number.isInteger(rawLimit)?Math.min(100,Math.max(1,rawLimit)):100;
  const rows=await db.prepare("SELECT x.seq,x.id,x.body,x.sender_id,x.sent_at,n.display_name FROM net_messages x JOIN net_identity_profiles n ON n.id=x.sender_id WHERE x.conversation_id=? ORDER BY x.seq DESC LIMIT ?").bind(v.id,limit).all<{seq:number;id:string;body:string;sender_id:string;sent_at:string;display_name:string}>();
  return Response.json({items:rows.results.map(x=>({id:x.id,seq:x.seq,body:x.body,sentAt:x.sent_at.replace(' ','T')+'Z',mine:x.sender_id===id,sender:{displayName:x.display_name}}))});
 }catch(e){const failure=e instanceof InputError?e:error(503,'conversation_unavailable');return Response.json({error:{code:failure.code,requestId}},{status:failure.status});}
}
