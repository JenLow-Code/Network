/** Network-owned profile presentation. Shared identity is verified by Core first. */
type Value=string|number|null;
type Statement={bind(...values:Value[]):Statement;first<T>():Promise<T|null>;all<T>():Promise<{results:T[]}>;run():Promise<{success:boolean;meta?:{changes?:number}}>};
export type ProfileDatabase={prepare(sql:string):Statement};
type Security={fetch(request:Request):Promise<Response>};
type Identity={id:string;profile_id:string;product:string;account_status:string;email:string};
type Profile={id:string;user_id:string;handle:string;display_name:string;bio:string;church_name:string|null;profile_visibility:string;show_church:number;discoverable:number};
class InputError extends Error{constructor(readonly status:number,readonly code:string){super(code);}}
const error=(status:number,code:string)=>new InputError(status,code);
const allowedFields:Record<string,{column:string;max?:number;kind:'text'|'name'|'visibility'|'boolean'}>={
 displayName:{column:'display_name',max:100,kind:'name'},bio:{column:'bio',max:2000,kind:'text'},
 church:{column:'church_name',max:160,kind:'text'},
 profileVisibility:{column:'profile_visibility',kind:'visibility'},
 showChurch:{column:'show_church',kind:'boolean'},discoverable:{column:'discoverable',kind:'boolean'},
};
async function readJson(request:Request,maxBytes:number):Promise<unknown>{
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
async function authenticate(request:Request,security:Security):Promise<Identity>{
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
type TalentRow={id:string;name:string;level:number;description:string;can_teach:number;wants_to_learn:number;wants_tandem:number;tandem_talents:string;visibility:string;source_language:string|null;target_language:string|null};
const ownTalentList=async(db:ProfileDatabase,id:Identity)=>{
 const rows=await db.prepare(`SELECT t.id,t.name,t.level,t.description,t.can_teach,t.wants_to_learn,t.wants_tandem,t.tandem_talents,t.visibility,t.source_language,t.target_language
 FROM net_profile_talents t JOIN net_identity_profiles n ON n.id=t.profile_id ${activeJoin}
 WHERE ${activeWhere} ORDER BY t.created_at,t.id`).bind(id.profile_id,id.id).all<TalentRow>();
 return {items:rows.results.map(t=>({talentId:t.id,name:t.name,level:t.level,description:t.description,canTeach:!!t.can_teach,wantsToLearn:!!t.wants_to_learn,wantsTandem:!!t.wants_tandem,tandemTalents:JSON.parse(t.tandem_talents),visibility:t.visibility,sourceLanguage:t.source_language,targetLanguage:t.target_language}))};
};
function readTalentBody(body:unknown,creating:boolean){
 if(!body||typeof body!=='object'||Array.isArray(body))throw error(400,'invalid_talent');
 const v=body as Record<string,unknown>;
 const keys=['level','description','canTeach','wantsToLearn','wantsTandem','tandemTalents','sourceLanguage','targetLanguage',...(creating?['talentId','name']:[])];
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
 const wantsTandem=flag(v.wantsTandem);
 let tandemTalents:string|undefined;
 if(v.tandemTalents!==undefined){
   if(!Array.isArray(v.tandemTalents)||v.tandemTalents.length>talentNames.length||v.tandemTalents.some(x=>typeof x!=='string'||!talentNames.includes(x)))throw error(400,'invalid_tandem_talents');
   if(!wantsTandem&&v.tandemTalents.length)throw error(400,'invalid_tandem_talents');
   tandemTalents=JSON.stringify([...new Set(v.tandemTalents)]);
 }
 return {name,level:v.level,description:text(v.description??'',2000,true),canTeach:flag(v.canTeach),wantsToLearn:flag(v.wantsToLearn),wantsTandem,tandemTalents,sourceLanguage,targetLanguage};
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
    const result=await db.prepare(`INSERT INTO net_profile_talents(id,profile_id,name,name_key,level,description,can_teach,wants_to_learn,wants_tandem,tandem_talents,source_language,target_language)
      SELECT ?,n.id,?,?,?,?,?,?,?,?,?,? FROM net_identity_profiles n ${activeJoin} WHERE ${activeWhere}
      AND (SELECT COUNT(*) FROM net_profile_talents t WHERE t.profile_id=n.id)<100 ON CONFLICT(profile_id,name_key) DO NOTHING`)
      .bind(crypto.randomUUID(),name,talentKey(name),draft.level,draft.description,draft.canTeach,draft.wantsToLearn,draft.wantsTandem,draft.tandemTalents??'[]',draft.sourceLanguage,draft.targetLanguage,identity.profile_id,identity.id).run();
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
    const existing=await db.prepare('SELECT name,source_language,target_language,tandem_talents FROM net_profile_talents WHERE '+where).bind(target,identity.profile_id,identity.id).first<{name:string;source_language:string|null;target_language:string|null;tandem_talents:string}>();
    if(!existing)throw error(404,'talent_not_found');
    const draft=readTalentBody(await readJson(request,16384),false);
    const source=draft.sourceLanguage??existing.source_language,targetLanguage=draft.targetLanguage??existing.target_language;
    if(talentKey(existing.name)==='traducteur'&&(!source||!targetLanguage))throw error(400,'translation_languages_required');
    if(talentKey(existing.name)!=='traducteur'&&(source||targetLanguage))throw error(400,'invalid_talent_field');
    const result=await db.prepare('UPDATE net_profile_talents SET level=?,description=?,can_teach=?,wants_to_learn=?,wants_tandem=?,tandem_talents=?,source_language=?,target_language=?,updated_at=CURRENT_TIMESTAMP WHERE '+where)
      .bind(draft.level,draft.description,draft.canTeach,draft.wantsToLearn,draft.wantsTandem,draft.wantsTandem?(draft.tandemTalents??existing.tandem_talents):'[]',source,targetLanguage,target,identity.profile_id,identity.id).run();
    if(!result.success)throw error(503,'talent_service_unavailable');
    if(result.meta?.changes!==1)throw error(404,'talent_not_found');
  }else throw error(405,'method_not_allowed');
  return Response.json(await ownTalentList(db,identity));
 }catch(e){const failure=e instanceof InputError?e:error(503,'talent_service_unavailable');return Response.json({error:{code:failure.code,requestId}},{status:failure.status});}
}

// Read-only projection for authenticated Network visitors and the owner's preview.
// Never return account email, private profile fields, private talents or hidden church.
export async function handlePublicProfile(request:Request,db:ProfileDatabase,security:Security,requestId:string):Promise<Response>{
 try{
  const identity=await authenticate(request,security);
  let handle:string;try{handle=decodeURIComponent(new URL(request.url).pathname.split('/').pop()||'');}catch{throw error(404,'profile_not_found');}
  if(!handle||handle.length>160||/[\u0000-\u001f\/]/u.test(handle))throw error(404,'profile_not_found');
  const row=await db.prepare(`SELECT n.id,n.user_id,n.handle,n.display_name,n.bio,n.church_name,n.profile_visibility,n.show_church,n.discoverable,a.image
   FROM net_identity_profiles n ${activeJoin} LEFT JOIN net_profile_avatars a ON a.profile_id=n.id
   WHERE n.handle=? COLLATE NOCASE AND p.product='network' AND p.status='active' AND u.account_status='active'
   AND n.profile_visibility IN ('public','members')`).bind(handle).first<Profile&{image:string|null}>();
  if(!row)throw error(404,'profile_not_found');
  const rows=await db.prepare("SELECT id,name,level,description,can_teach,wants_to_learn,wants_tandem,tandem_talents FROM net_profile_talents WHERE profile_id=? AND visibility IN ('public','members') ORDER BY created_at,id").bind(row.id).all<TalentRow>();
  const levels=['Grand débutant','Quelques notions','Intermédiaire','Avancé','Professionnel'];
  return Response.json({profile:{id:row.id,handle:row.handle,displayName:row.display_name,avatarUrl:row.image,church:row.show_church?row.church_name:null,bio:row.bio,city:null,isSelf:row.user_id===identity.id,isDemo:false,featured:null,talents:rows.results.map(t=>({talentId:t.id,showcaseId:null,name:t.name,level:t.level,levelLabel:levels[t.level-1]??null,illustration:null,description:t.description,experience:null,seeking:[...(t.wants_tandem?['Tandem',...(JSON.parse(t.tandem_talents) as string[]).map(name=>'Tandem : '+name)]:[]),...(t.can_teach?['Enseigner']:[]),...(t.wants_to_learn?['Apprendre']:[])]}))}});
 }catch(e){const failure=e instanceof InputError?e:error(503,'profile_service_unavailable');return Response.json({error:{code:failure.code,requestId}},{status:failure.status});}
}

type ContactMember={id:string;handle:string;displayName:string;visibility:string};
const activeContact="p.product='network' AND p.status='active' AND u.account_status='active'";
const contactSelect="n.id,n.handle,n.display_name AS displayName,n.profile_visibility AS visibility";
export async function handleContacts(request:Request,db:ProfileDatabase,security:Security,requestId:string):Promise<Response>{
 try{
  const identity=await authenticate(request,security);
  if(!await load(db,identity))throw error(403,'network_identity_required');
  const self=identity.profile_id,path=new URL(request.url).pathname;
  const getCode=async()=>{
    await db.prepare("INSERT INTO net_contact_codes(profile_id,code) VALUES(?,?) ON CONFLICT(profile_id) DO NOTHING").bind(self,crypto.randomUUID().replace(/-/g,'')).run();
    const row=await db.prepare("SELECT code FROM net_contact_codes WHERE profile_id=?").bind(self).first<{code:string}>();
    if(!row)throw error(503,'contact_service_unavailable');return row.code;
  };
  const lookup=async(code:unknown)=>{
    if(typeof code!=='string')throw error(400,'invalid_contact_code');
    const key=code.trim().toLowerCase().replace(/[-\s]/g,'');
    if(!/^[a-f0-9]{32}$/.test(key))throw error(400,'invalid_contact_code');
    const member=await db.prepare(`SELECT ${contactSelect} FROM net_contact_codes c JOIN net_identity_profiles n ON n.id=c.profile_id ${activeJoin} WHERE c.code=? AND ${activeContact}`).bind(key).first<ContactMember>();
    if(!member)throw error(404,'contact_not_found');
    if(member.id===self)throw error(400,'self_contact');
    return member;
  };
  const summary=async()=>{
    const rows=await db.prepare(`SELECT r.id AS requestId,r.sender_id AS senderId,r.status,${contactSelect}
      FROM net_contact_requests r JOIN net_identity_profiles n ON n.id=CASE WHEN r.sender_id=? THEN r.recipient_id ELSE r.sender_id END
      ${activeJoin} WHERE (r.sender_id=? OR r.recipient_id=?) AND r.status IN ('accepted','pending') AND ${activeContact} ORDER BY r.created_at DESC`).bind(self,self,self).all<ContactMember&{requestId:string;senderId:string;status:string}>();
    const items=rows.results.map(row=>({id:row.requestId,status:row.status,direction:row.senderId===self?'sent':'received',member:{id:row.id,handle:row.handle,displayName:row.displayName}}));
    return {code:await getCode(),items:items.filter(i=>i.status==='accepted'),requests:items.filter(i=>i.status==='pending')};
  };
  if(path==='/api/contacts'&&request.method==='GET')return Response.json(await summary());
  if(path==='/api/contacts/lookup'&&request.method==='POST'){
    const body=await readJson(request,1024) as {code?:unknown}|null;
    const member=await lookup(body?.code);
    return Response.json({member:{displayName:member.displayName,...(member.visibility!=='private'?{handle:member.handle}:{})}});
  }
  if(path==='/api/contacts/requests'&&request.method==='POST'){
    const body=await readJson(request,1024) as {code?:unknown}|null;
    const member=await lookup(body?.code);
    const result=await db.prepare("INSERT INTO net_contact_requests(id,sender_id,recipient_id) VALUES(?,?,?) ON CONFLICT DO NOTHING").bind(crypto.randomUUID(),self,member.id).run();
    if(!result.success)throw error(503,'contact_service_unavailable');
    if(result.meta?.changes!==1)throw error(409,'contact_already_exists');
    return Response.json(await summary(),{status:201});
  }
  if(/^\/api\/contacts\/requests\/[a-f0-9-]{36}$/i.test(path)&&request.method==='PATCH'){
    const body=await readJson(request,1024) as {status?:unknown}|null;
    if(body?.status!=='accepted'&&body?.status!=='declined')throw error(400,'invalid_contact_status');
    const result=await db.prepare(`UPDATE net_contact_requests SET status=?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND recipient_id=? AND status='pending' AND sender_id IN (SELECT n.id FROM net_identity_profiles n ${activeJoin} WHERE ${activeContact})`).bind(body.status,path.split('/').pop()!,self).run();
    if(!result.success)throw error(503,'contact_service_unavailable');
    if(result.meta?.changes!==1)throw error(404,'contact_not_found');
    return Response.json(await summary());
  }
  throw error(405,'method_not_allowed');
 }catch(e){const failure=e instanceof InputError?e:error(503,'contact_service_unavailable');return Response.json({error:{code:failure.code,requestId}},{status:failure.status});}
}
