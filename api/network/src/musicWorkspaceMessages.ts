import {InputError,readJson,type ProfileDatabase} from './profile';
const fail=(status:number,code:string):never=>{throw new InputError(status,code);};
type Row={id:string;body:string;sender_id:string;sent_at:string;display_name:string;handle:string;avatarUrl:string|null};
export async function handleMusicWorkspaceMessages(request:Request,db:ProfileDatabase,workspaceId:string,viewer:string,canWrite:boolean){
 if(request.method==='GET'){
  const rows=await db.prepare("SELECT x.id,x.body,x.sender_id,x.sent_at,n.display_name,n.handle,CASE WHEN n.id=? OR n.profile_visibility<>'private' THEN a.image ELSE NULL END AS avatarUrl FROM net_music_workspace_messages x JOIN net_identity_profiles n ON n.id=x.sender_id LEFT JOIN net_profile_avatars a ON a.profile_id=n.id WHERE x.workspace_id=? ORDER BY x.seq DESC LIMIT 100").bind(viewer,workspaceId).all<Row>();
  return Response.json({items:rows.results.reverse().map(x=>({id:x.id,body:x.body,author:x.display_name,handle:x.handle,avatarUrl:x.avatarUrl,mine:x.sender_id===viewer,createdAt:x.sent_at.replace(' ','T')+'Z'}))});
 }
 if(request.method!=='POST')return fail(405,'method_not_allowed');
 if(!canWrite)return fail(403,'music_edit_forbidden');
 const input=await readJson(request,20000) as {body?:unknown;clientMessageId?:unknown}|null;
 if(!input||typeof input.body!=='string'||!input.body.trim()||input.body.trim().length>4000||typeof input.clientMessageId!=='string'||!input.clientMessageId||input.clientMessageId.length>100)return fail(400,'invalid_message');
 const body=input.body.trim(),clientId=input.clientMessageId;
 const result=await db.prepare("INSERT INTO net_music_workspace_messages(id,workspace_id,sender_id,client_message_id,body) SELECT ?,w.id,?,?,? FROM net_music_workspaces w WHERE w.id=? AND (w.owner_profile_id=? OR EXISTS(SELECT 1 FROM net_music_memberships m WHERE m.workspace_id=w.id AND m.profile_id=? AND m.status='accepted' AND m.role IN ('active','co-owner'))) ON CONFLICT(workspace_id,sender_id,client_message_id) DO NOTHING").bind(crypto.randomUUID(),viewer,clientId,body,workspaceId,viewer,viewer).run();
 if(!result.success)return fail(503,'message_unavailable');
 const saved=await db.prepare("SELECT id,body FROM net_music_workspace_messages WHERE workspace_id=? AND sender_id=? AND client_message_id=?").bind(workspaceId,viewer,clientId).first<{id:string;body:string}>();
 if(!saved)return fail(403,'music_edit_forbidden');
 if(saved.body!==body)return fail(409,'message_id_conflict');
 return Response.json({id:saved.id},{status:result.meta?.changes===1?201:200});
}
