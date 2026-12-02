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


// Contact discovery is deliberate: exact shareable code, never a member directory.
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
    return Response.json({items:items.filter(x=>x.status==='accepted'),requests:items.filter(x=>x.status==='pending')});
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
export async function handleMemberProfile(request:Request,db:ProfileDatabase,security:Security,requestId:string):Promise<Response>{
 try{
  const identity=await authenticate(request,security);if(!await load(db,identity))throw error(403,'network_identity_required');
  const match=/^\/api\/users\/([^/]+)$/.exec(new URL(request.url).pathname);
  if(!match)throw error(404,'profile_not_found');
  let handle:string;try{handle=decodeURIComponent(match[1]);}catch{throw error(404,'profile_not_found');}
  if(!handle||handle.length>160)throw error(404,'profile_not_found');
  const row=await db.prepare("SELECT "+peerColumns+",n.bio,n.church_name,n.show_church,n.discoverable FROM net_identity_profiles n "+peerJoin+" WHERE n.handle=? COLLATE NOCASE AND "+activeNetwork).bind(handle).first<ContactPeer&{bio:string;church_name:string|null;show_church:number;discoverable:number}>();
  if(!row)throw error(404,'profile_not_found');
  const self=row.id===identity.profile_id;
  const contact=self?null:await relation(db,identity.profile_id,row.id);
  // A pending counterpart may open only the same limited identity already visible in the contact list.
  if(!self&&row.profile_visibility==='private'&&contact?.status!=='accepted'&&contact?.status!=='pending')throw error(404,'profile_not_found');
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
   const match=/^\/api\/publications\/talent-([a-f0-9-]{36})$/i.exec(url.pathname);
   if(!match)throw error(404,'publication_not_found');
   const row=await db.prepare(discoveryTalentSelect+discoveryTalentFrom+" AND t.id=?").bind(match[1]).first<DiscoverTalent>();
   if(!row)throw error(404,'publication_not_found');
   return Response.json({item:discoveryTalent(row,own.id)});
  }
  const type=url.searchParams.get('type');
  if(type&&type!=='talent')return Response.json({items:[],nextCursor:null});
  const q=(url.searchParams.get('q')||'').trim();
  if(q.length>140)throw error(400,'invalid_query');
  const cursor=url.searchParams.get('cursor')||'';
  if(cursor&&!/^[a-f0-9-]{36}$/i.test(cursor))throw error(400,'invalid_cursor');
  const raw=Number(url.searchParams.get('limit')||40);
  const limit=Number.isInteger(raw)?Math.max(1,Math.min(40,raw)):40;
  const rows=await db.prepare(discoveryTalentSelect+discoveryTalentFrom+" AND n.id<>? AND t.id>? AND (?='' OR instr(lower(t.name),lower(?))>0 OR instr(lower(n.display_name),lower(?))>0 OR instr(lower(t.description),lower(?))>0 OR instr(lower(COALESCE(t.source_language,'')),lower(?))>0 OR instr(lower(COALESCE(t.target_language,'')),lower(?))>0) ORDER BY t.id LIMIT ?").bind(own.id,cursor,q,q,q,q,q,q,limit+1).all<DiscoverTalent>();
  const page=rows.results.slice(0,limit);
  return Response.json({items:page.map(t=>discoveryTalent(t,own.id)),nextCursor:rows.results.length>limit?page[page.length-1].id:null});
 }catch(e){const failure=e instanceof InputError?e:error(503,'discovery_unavailable');return Response.json({error:{code:failure.code,requestId}},{status:failure.status});}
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
   const rows=await db.prepare("SELECT e.id,e.category,e.event_type,e.source_id,e.created_at,e.read_at,n.display_name AS actor_name,n.handle AS actor_handle,CASE WHEN n.profile_visibility<>'private' THEN a.image ELSE NULL END AS actor_image,COALESCE(c.status,CASE WHEN e.category='contacts' AND e.event_type='contact_requested' AND EXISTS (SELECT 1 FROM net_notifications old_response WHERE old_response.source_id=e.source_id AND old_response.category='contacts' AND old_response.event_type='contact_declined') THEN 'declined' END) AS relation_status,tc.status AS talent_status,CASE WHEN tc.owner_id=e.recipient_id THEN t.name ELSE NULL END AS talent_name,CASE WHEN tc.owner_id=e.recipient_id THEN tc.message ELSE NULL END AS talent_message,CASE WHEN tn.discoverable=1 AND tn.profile_visibility IN ('public','members') AND t.visibility IN ('public','members') THEN t.id ELSE NULL END AS talent_id,rm.conversation_id AS recommendation_conversation_id FROM net_notifications e LEFT JOIN net_identity_profiles n ON n.id=e.actor_id LEFT JOIN net_profile_avatars a ON a.profile_id=n.id LEFT JOIN net_contacts c ON e.category='contacts' AND c.id=e.source_id AND (c.profile_a=e.recipient_id OR c.profile_b=e.recipient_id) LEFT JOIN net_talent_collaboration_requests tc ON e.category='collaboration' AND tc.id=e.source_id AND (tc.owner_id=e.recipient_id OR tc.requester_id=e.recipient_id) LEFT JOIN net_profile_talents t ON t.id=tc.talent_id LEFT JOIN net_identity_profiles tn ON tn.id=t.profile_id LEFT JOIN net_messages rm ON e.event_type='talent_recommended' AND rm.id=e.source_id AND EXISTS (SELECT 1 FROM net_conversation_members cm WHERE cm.conversation_id=rm.conversation_id AND cm.profile_id=e.recipient_id) WHERE e.recipient_id=? ORDER BY e.created_at DESC,e.id DESC LIMIT 200").bind(id).all<Event>();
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
    const musicInvite=e.event_type==='music_invited';
    return {id:e.id,type:e.event_type,category:e.category,sourceId:e.source_id,title:musicInvite?'Invitation musicale':requested?'Demande de contact':accepted?'Demande acceptée':declined?'Demande refusée':'Notification',body:musicInvite?actor+' t’invite à collaborer sur un morceau.':requested?actor+' souhaite t’ajouter à ses contacts.':accepted?actor+' a accepté ta demande.':declined?actor+' a refusé ta demande.':'Un événement concerne ton espace.',actor:{name:actor,handle:e.actor_handle,avatarUrl:e.actor_image},createdAt:e.created_at.replace(' ','T')+'Z',read:!!e.read_at,actionable:requested&&e.relation_status==='pending',relationStatus:e.relation_status};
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
 const items=rows.results.map(row=>({...directProjection(row),lastMessage:row.preview!==null?{preview:row.preview.slice(0,160),sentAt:row.sent_at?.replace(' ','T')+'Z'}:null,lastActivityAt:(row.sent_at||row.created_at).replace(' ','T')+'Z',unread:row.unread}));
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
