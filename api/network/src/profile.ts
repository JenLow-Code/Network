/** Network-owned profile presentation. Shared identity is verified by Core first. */
type Value=string|number|null;
type Statement={bind(...values:Value[]):Statement;first<T>():Promise<T|null>;run():Promise<{success:boolean;meta?:{changes?:number}}>};
export type ProfileDatabase={prepare(sql:string):Statement};
type Security={fetch(request:Request):Promise<Response>};
type Identity={id:string;profile_id:string;product:string;account_status:string;email:string};
type Profile={id:string;user_id:string;handle:string;display_name:string;bio:string;city:string|null;country_code:string|null;church_name:string|null;profile_visibility:string;show_church:number;discoverable:number};
class InputError extends Error{constructor(readonly status:number,readonly code:string){super(code);}}
const error=(status:number,code:string)=>new InputError(status,code);
const allowedFields:Record<string,{column:string;max?:number;kind:'text'|'name'|'visibility'|'boolean'}>={
 displayName:{column:'display_name',max:100,kind:'name'},bio:{column:'bio',max:2000,kind:'text'},
 city:{column:'city',max:120,kind:'text'},church:{column:'church_name',max:160,kind:'text'},
 profileVisibility:{column:'profile_visibility',kind:'visibility'},
 showChurch:{column:'show_church',kind:'boolean'},discoverable:{column:'discoverable',kind:'boolean'},
};
async function patch(request:Request):Promise<[string,Value][]>{
 if(request.headers.get('content-type')?.split(';')[0].trim().toLowerCase()!=='application/json')throw error(400,'json_required');
 if(Number(request.headers.get('content-length')||0)>16384)throw error(413,'body_too_large');
 const reader=request.body?.getReader();if(!reader)throw error(400,'json_required');
 let length=0;const chunks:Uint8Array[]=[];
 try{while(true){const {done,value}=await reader.read();if(done)break;length+=value.byteLength;if(length>16384){await reader.cancel();throw error(413,'body_too_large');}chunks.push(value);}}finally{reader.releaseLock();}
 const bytes=new Uint8Array(length);let offset=0;for(const c of chunks){bytes.set(c,offset);offset+=c.length;}
 let body:unknown;try{body=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));}catch{throw error(400,'invalid_json');}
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
const load=(db:ProfileDatabase,id:Identity)=>db.prepare("SELECT n.id,n.user_id,n.handle,n.display_name,n.bio,n.city,n.country_code,n.church_name,n.profile_visibility,n.show_church,n.discoverable FROM net_identity_profiles n "+activeJoin+" WHERE "+activeWhere).bind(id.profile_id,id.id).first<Profile>();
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
   const user={id:row.user_id,profileId:row.id,email:identity.email,handle:row.handle,displayName:row.display_name,bio:row.bio,city:row.city,church:row.church_name,countryCode:row.country_code,profileVisibility:row.profile_visibility,showChurch:!!row.show_church,discoverable:!!row.discoverable};
   return Response.json(canonical?{data:{user}}:{user});
 }catch(e){const failure=e instanceof InputError?e:error(503,'profile_service_unavailable');return Response.json({error:{code:failure.code,requestId}},{status:failure.status});}
}
