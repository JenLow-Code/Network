import {authenticate,readJson,InputError,type ProfileDatabase} from './profile';
type Security={fetch(request:Request):Promise<Response>};
type Obj=Record<string,unknown>;
type Row={id:string;document:string;revision:number};
const limit=700_000;
const arrayFields=['instruments','versions','files','sections','lyrics','layers','needs','suggestions','messages'];
const object=(x:unknown):x is Obj=>!!x&&typeof x==='object'&&!Array.isArray(x);
const fail=(status:number,code:string):never=>{throw new InputError(status,code);};
function validate(value:unknown,id:string,email:string):Obj{
 if(!object(value))return fail(400,'invalid_music_project');
 if(value.id!==id||typeof value.ownerEmail!=='string'||value.ownerEmail.toLowerCase()!==email.toLowerCase())return fail(403,'music_owner_mismatch');
 if(typeof value.title!=='string'||!value.title.trim()||value.title.length>200||
   typeof value.description!=='string'||value.description.length>10000||
   typeof value.originalLanguage!=='string'||!value.originalLanguage.trim()||value.originalLanguage.length>100||
   typeof value.createdAt!=='string'||!Number.isFinite(Date.parse(value.createdAt)))return fail(400,'invalid_music_project');
 if(arrayFields.some(key=>!Array.isArray(value[key])))return fail(400,'invalid_music_project');
 // This release supports real written resources, not fake binary uploads or shared invitations.
 if(value.publishedId||value.masterMediaId||value.masterUrl||value.coverMediaId||value.coverLocalId||
    (Array.isArray(value.shareInvitations)&&value.shareInvitations.length))return fail(422,'music_media_or_sharing_unavailable');
 const projectFiles=value.files as unknown[];
 if(projectFiles.length>300)return fail(413,'music_too_many_files');
 for(const f of projectFiles){
   if(!object(f)||typeof f.id!=='string'||typeof f.title!=='string'||!Array.isArray(f.sectionIds)||
      !['lyrics','note','idea','score'].includes(String(f.kind))||
      f.localFileId||f.externalUrl||f.instrumentSampleLocalId||f.renderedFromMidiId||
      (object(f.drumSamples)&&Object.keys(f.drumSamples).length))return fail(422,'music_media_unavailable');
   if(f.musicEvents!==undefined){
     if(!Array.isArray(f.musicEvents)||f.musicEvents.length>16000)return fail(400,'invalid_music_notes');
     for(const n of f.musicEvents){
       if(!object(n)||typeof n.midi!=='number'||!Number.isInteger(n.midi)||n.midi<0||n.midi>127||
        typeof n.startBeats!=='number'||!Number.isFinite(n.startBeats)||n.startBeats<0||
        typeof n.lengthBeats!=='number'||!Number.isFinite(n.lengthBeats)||n.lengthBeats<=0)return fail(400,'invalid_music_notes');
     }
   }
 }
 return value;
}
const encode=(value:Obj,ownerName:string,createdAt?:unknown)=>{
 const document=JSON.stringify({...value,ownerName,createdAt:createdAt||new Date().toISOString(),updatedAt:new Date().toISOString()});
 if(new TextEncoder().encode(document).length>limit)return fail(413,'music_project_too_large');
 return document;
};
const decode=(row:Row)=>({project:JSON.parse(row.document),revision:row.revision});
export async function handleMusicWorkspaces(request:Request,db:ProfileDatabase,security:Security,requestId:string):Promise<Response>{
 try{
  const identity=await authenticate(request,security);
  const owner=await db.prepare("SELECT n.display_name FROM net_identity_profiles n JOIN product_profiles p ON p.id=n.id AND p.user_id=n.user_id JOIN users u ON u.id=p.user_id WHERE n.id=? AND n.user_id=? AND p.product='network' AND p.status='active' AND u.account_status='active'").bind(identity.profile_id,identity.id).first<{display_name:string}>();
  if(!owner)return fail(403,'network_identity_required');
  const path=new URL(request.url).pathname;
  const collection=path==='/api/music-workspaces';
  const id=collection?'':path.split('/').pop()!;
  const method=request.method;
  if(collection&&method==='GET'){
    const rows=await db.prepare('SELECT id,document,revision FROM net_music_workspaces WHERE owner_profile_id=? ORDER BY updated_at DESC LIMIT 100').bind(identity.profile_id).all<Row>();
    return Response.json({items:rows.results.map(decode)});
  }
  if(collection&&method==='POST'){
    const input=await readJson(request,limit);
    if(!object(input)||!object(input.project)||typeof input.project.id!=='string'||!/^music-[a-z0-9-]{1,80}$/.test(input.project.id))return fail(400,'invalid_music_project');
    const project=validate(input.project,input.project.id,identity.email);
    const count=await db.prepare('SELECT COUNT(*) AS count FROM net_music_workspaces WHERE owner_profile_id=?').bind(identity.profile_id).first<{count:number}>();
    if((count?.count||0)>=100)return fail(409,'music_workspace_limit');
    const doc=encode(project,owner.display_name);
    const result=await db.prepare('INSERT INTO net_music_workspaces(id,owner_profile_id,document) VALUES(?,?,?) ON CONFLICT(id) DO NOTHING').bind(project.id as string,identity.profile_id,doc).run();
    if(!result.success||result.meta?.changes!==1)return fail(409,'music_workspace_exists');
    return Response.json({project:JSON.parse(doc),revision:1},{status:201});
  }
  if(collection||!['PATCH','DELETE'].includes(method))return fail(405,'method_not_allowed');
  const row=await db.prepare('SELECT id,document,revision FROM net_music_workspaces WHERE id=? AND owner_profile_id=?').bind(id,identity.profile_id).first<Row>();
  if(!row)return fail(404,'music_workspace_not_found');
  const input=await readJson(request,limit);
  if(!object(input)||!Number.isInteger(input.revision)||input.revision!==row.revision)return fail(409,'music_revision_conflict');
  if(method==='DELETE'){
    const result=await db.prepare('DELETE FROM net_music_workspaces WHERE id=? AND owner_profile_id=? AND revision=?').bind(id,identity.profile_id,row.revision).run();
    if(!result.success||result.meta?.changes!==1)return fail(409,'music_revision_conflict');
    return Response.json({ok:true});
  }
  const project=validate(input.project,id,identity.email);
  const doc=encode(project,owner.display_name,JSON.parse(row.document).createdAt);
  const result=await db.prepare('UPDATE net_music_workspaces SET document=?,revision=revision+1,updated_at=CURRENT_TIMESTAMP WHERE id=? AND owner_profile_id=? AND revision=?').bind(doc,id,identity.profile_id,row.revision).run();
  if(!result.success||result.meta?.changes!==1)return fail(409,'music_revision_conflict');
  return Response.json({project:JSON.parse(doc),revision:row.revision+1});
 }catch(e){const problem=e instanceof InputError?e:new InputError(503,'music_workspace_unavailable');return Response.json({error:{code:problem.code,requestId}},{status:problem.status});}
}
