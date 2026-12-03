import type {ProfileDatabase} from './profile';

type Doc=Record<string,unknown>;
type Workspace={id:string;owner_profile_id:string;document:string};
type Member={id:string;handle:string;display_name:string};
type PublicAspiration={id:string;ownerId:string;phase:string};
type Helpers={
 fail:(status:number,code:string)=>never;
 read:(request:Request,max:number)=>Promise<unknown>;
 member:(handle:string)=>Promise<Member|null>;
 circle:(ownerId:string)=>Promise<Member[]>;
 publication:(id:string)=>Promise<PublicAspiration|null>;
};
export type Invitation={
 id:string;aspiration_id:string;need_id:string;owner_id:string;member_id:string;
 requested_by:string;last_actor_id:string;need_title:string;need_category:string;
 message:string;status:string;created_at:string;updated_at:string;
 handle:string;display_name:string;
};
const base='/api/aspirations/';
const select='SELECT i.*,n.handle,n.display_name FROM net_aspiration_need_invitations i JOIN net_identity_profiles n ON n.id=i.member_id';
const record=(v:unknown):v is Doc=>!!v&&typeof v==='object'&&!Array.isArray(v);
const idPattern=/^[A-Za-z0-9_-]{1,120}$/;
const active=(d:Doc)=>['Initiation','Croissance'].includes(String(d.phase))&&
 !(d.paused===true&&typeof d.pauseUntil==='string'&&d.pauseUntil>=new Date().toISOString().slice(0,10));
const responseItem=(r:Invitation)=>({id:r.id,needId:r.need_id,need:r.need_title,status:r.status,
 recipient:{handle:r.handle,displayName:r.display_name},createdAt:r.created_at.replace(' ','T')+'Z'});
const byId=(db:ProfileDatabase,id:string)=>db.prepare(select+' WHERE i.id=?').bind(id).first<Invitation>();
const workspace=(db:ProfileDatabase,id:string)=>db.prepare('SELECT id,owner_profile_id,document FROM net_aspiration_workspaces WHERE id=?').bind(id).first<Workspace>();

/** Derive human confirmation from consent records, never from a client-supplied identity. */
export async function normalizeAspirationResources(db:ProfileDatabase,id:string,next:Doc,fail:Helpers['fail']){
 if(next.resources===undefined)return;
 if(!Array.isArray(next.resources)||next.resources.length>100)fail(400,'invalid_aspiration_resources');
 const confirmed=await db.prepare('SELECT need_id,member_id,display_name FROM net_aspiration_confirmed_people WHERE aspiration_id=?').bind(id).all<{need_id:string;member_id:string;display_name:string}>();
 const activeInvites=await db.prepare("SELECT DISTINCT need_id,need_title,need_category FROM net_aspiration_need_invitations WHERE aspiration_id=? AND status IN ('pending','accepted')").bind(id).all<{need_id:string;need_title:string;need_category:string}>();
 const people=new Map(confirmed.results.map(r=>[r.need_id,r]));
 const ids=new Set<string>();
 const resources=next.resources as unknown[];
 for(const value of resources){
  if(!record(value)||typeof value.id!=='string'||!idPattern.test(value.id)||ids.has(value.id)||
   typeof value.title!=='string'||!value.title.trim()||value.title.length>200||
   !['person','practical','financial'].includes(String(value.category))||typeof value.confirmed!=='boolean')fail(400,'invalid_aspiration_resources');
  const r=value as Doc;const key=String(r.id);ids.add(key);
  if(r.category==='financial'&&r.amount!==undefined&&(typeof r.amount!=='number'||!Number.isFinite(r.amount)||r.amount<=0))fail(400,'invalid_aspiration_resources');
  if(r.category==='person'){
   const accepted=people.get(key);r.confirmed=!!accepted;
   delete r.serverNeedId;delete r.personId;delete r.acceptedPersonName;
   if(accepted){r.serverNeedId=key;r.personId=accepted.member_id;r.acceptedPersonName=accepted.display_name;}
  }
 }
 for(const i of activeInvites.results)if(!resources.some(v=>record(v)&&v.id===i.need_id&&v.title===i.need_title&&v.category===i.need_category))
  fail(409,'active_aspiration_need_invitation');
}

export async function aspirationSocial(db:ProfileDatabase,id:string){
 const rows=await db.prepare("SELECT date(created_at) AS date,COUNT(*) AS count FROM net_aspiration_encouragements WHERE aspiration_id=? GROUP BY date(created_at) ORDER BY date").bind(id).all<{date:string;count:number}>();
 let total=0;const socialDailyActivity=rows.results.map(r=>({date:r.date,encouragements:r.count,encouragementTotal:total+=r.count}));
 return {encouragementCount:total,socialDailyActivity};
}
export async function invitationNotification(db:ProfileDatabase,id:string,viewer:string){
 return db.prepare(select+' WHERE i.id=? AND (i.owner_id=? OR i.member_id=?)').bind(id,viewer,viewer).first<Invitation>();
}

export async function recommendationNotification(db:ProfileDatabase,id:string,viewer:string){
 return db.prepare("SELECT r.aspiration_id,r.need_title,r.message,CASE WHEN n.discoverable=1 AND n.profile_visibility IN ('public','members') AND p.status='active' AND u.account_status='active' THEN n.handle END AS handle,CASE WHEN n.discoverable=1 AND n.profile_visibility IN ('public','members') AND p.status='active' AND u.account_status='active' THEN n.display_name END AS display_name FROM net_aspiration_need_recommendations r JOIN net_identity_profiles n ON n.id=r.recommended_id JOIN product_profiles p ON p.id=n.id AND p.user_id=n.user_id AND p.product='network' JOIN users u ON u.id=p.user_id WHERE r.id=? AND r.owner_id=?").bind(id,viewer).first<{aspiration_id:string;need_title:string;message:string;handle:string|null;display_name:string|null}>();
}
export async function handleAspirationParticipation(request:Request,db:ProfileDatabase,viewer:string,h:Helpers):Promise<Response|null>{
 const path=new URL(request.url).pathname,method=request.method;
 const list=/^\/api\/aspirations\/(aspiration-[a-f0-9-]{36})\/(need-invitations|participants)$/.exec(path);
 if(list){
  if(method!=='GET')h.fail(405,'method_not_allowed');
  const w=await workspace(db,list[1]);if(!w||w.owner_profile_id!==viewer)h.fail(404,'aspiration_not_found');
  const rows=await db.prepare(select+' WHERE i.aspiration_id=? ORDER BY i.created_at,i.id').bind(list[1]).all<Invitation>();
  if(list[2]==='need-invitations')return Response.json({items:rows.results.map(responseItem)});
  const people=new Map(rows.results.filter(x=>x.status==='accepted').map(x=>[x.member_id,{id:x.member_id,handle:x.handle,displayName:x.display_name}]));
  return Response.json({sameDream:[...people.values()],sameDreamCount:people.size});
 }
 const direct=/^\/api\/aspirations\/(aspiration-[a-f0-9-]{36})\/needs\/([A-Za-z0-9_-]{1,120})\/invitations$/.exec(path);
 const offer=/^\/api\/publications\/(dream-[a-f0-9-]{36})\/help$/.exec(path);
 if(direct||offer){
  if(method!=='POST')h.fail(405,'method_not_allowed');
  const body=await h.read(request,4096);if(!record(body))h.fail(400,'invalid_aspiration_invitation');
  const b=body as Doc;
  if(Object.keys(b).some(k=>!['message',direct?'handle':'needId'].includes(k))||typeof b.message!=='string'||b.message.trim().length>500||b.message.includes('\u0000'))h.fail(400,'invalid_aspiration_invitation');
  let aspirationId:string,needId:string,ownerId:string,memberId:string;
  if(direct){
   aspirationId=direct[1];needId=direct[2];ownerId=viewer;
   if(typeof b.handle!=='string'||!b.handle.trim()||b.handle.length>160)h.fail(400,'invalid_aspiration_invitation');
   const member=await h.member(String(b.handle).trim());if(!member||member.id===viewer)h.fail(404,'profile_not_found');memberId=member!.id;
  }else{
   const publication=await h.publication(offer![1]);if(!publication||publication.ownerId===viewer||!['germination','croissance'].includes(publication.phase))h.fail(404,'publication_not_found');
   aspirationId=publication!.id;ownerId=publication!.ownerId;memberId=viewer;
   if(typeof b.needId!=='string'||!idPattern.test(b.needId))h.fail(400,'invalid_aspiration_invitation');needId=String(b.needId);
  }
  const w=await workspace(db,aspirationId);if(!w||w.owner_profile_id!==ownerId)h.fail(404,'aspiration_not_found');
  const d=JSON.parse(w!.document) as Doc;if(!active(d))h.fail(409,'aspiration_frozen');
  const need=Array.isArray(d.resources)?d.resources.find(x=>record(x)&&x.id===needId):null;
  if(!record(need)||!['person','practical'].includes(String(need.category))||(direct&&need.category!=='person')||need.confirmed===true)h.fail(409,'aspiration_need_unavailable');
  const find=()=>db.prepare(select+" WHERE i.aspiration_id=? AND i.need_id=? AND i.member_id=? AND i.status IN ('pending','accepted')").bind(aspirationId,needId,memberId).first<Invitation>();
  const existing=await find();if(existing)return Response.json({request:responseItem(existing)});
  const result=await db.prepare("INSERT INTO net_aspiration_need_invitations(id,aspiration_id,need_id,owner_id,member_id,requested_by,last_actor_id,need_title,need_category,message) SELECT ?,?,?,?,?,?,?,?,?,? WHERE (SELECT COUNT(*) FROM net_aspiration_need_invitations WHERE requested_by=? AND created_at>=datetime('now','-1 day'))<20 ON CONFLICT DO NOTHING")
   .bind(crypto.randomUUID(),aspirationId,needId,ownerId,memberId,viewer,viewer,String(need.title),String(need.category),String(b.message).trim(),viewer).run();
  const saved=await find();if(!result.success||!saved)h.fail(429,'invitation_unavailable');
  return Response.json({request:responseItem(saved!)},{status:result.meta?.changes===1?201:200});
 }
 const recommend=/^\/api\/publications\/(dream-[a-f0-9-]{36})\/(recommendation-candidates|recommendation)$/.exec(path);
 if(recommend){
  const candidatesOnly=recommend[2]==='recommendation-candidates';
  if(method!==(candidatesOnly?'GET':'POST'))h.fail(405,'method_not_allowed');
  const p=await h.publication(recommend[1]);if(!p||p.ownerId===viewer||!['germination','croissance'].includes(p.phase))h.fail(404,'publication_not_found');
  const w=await workspace(db,p!.id);if(!w||!active(JSON.parse(w.document)))h.fail(409,'aspiration_frozen');
  const candidates=await h.circle(p!.ownerId);
  if(candidatesOnly)return Response.json({items:candidates.map(m=>({id:m.id,handle:m.handle,displayName:m.display_name}))});
  const body=await h.read(request,4096);if(!record(body)||Object.keys(body).some(k=>!['needId','handle','message'].includes(k))||typeof body.needId!=='string'||!idPattern.test(body.needId)||typeof body.handle!=='string'||typeof body.message!=='string'||body.message.trim().length>500||body.message.includes('\u0000'))h.fail(400,'invalid_aspiration_recommendation');
  const b=body as Doc,member=candidates.find(c=>c.handle===b.handle);
  if(!member)h.fail(404,'profile_not_found');
  const doc=JSON.parse(w!.document) as Doc;
  const need=Array.isArray(doc.resources)?doc.resources.find(x=>record(x)&&x.id===b.needId):null;
  if(!record(need)||need.category!=='person'||need.confirmed===true)h.fail(409,'aspiration_need_unavailable');
  const result=await db.prepare("INSERT INTO net_aspiration_need_recommendations(id,aspiration_id,need_id,owner_id,recommender_id,recommended_id,need_title,message) SELECT ?,?,?,?,?,?,?,? WHERE (SELECT COUNT(*) FROM net_aspiration_need_recommendations WHERE recommender_id=? AND created_at>=datetime('now','-1 day'))<20 ON CONFLICT DO NOTHING").bind(crypto.randomUUID(),p!.id,String(b.needId),p!.ownerId,viewer,member!.id,String(need.title),String(b.message).trim(),viewer).run();
  const saved=await db.prepare('SELECT id FROM net_aspiration_need_recommendations WHERE aspiration_id=? AND need_id=? AND recommender_id=? AND recommended_id=?').bind(p!.id,String(b.needId),viewer,member!.id).first<{id:string}>();
  if(!result.success||!saved)h.fail(429,'recommendation_unavailable');
  return Response.json({recommendation:saved},{status:result.meta?.changes===1?201:200});
 }
 const decision=/^\/api\/aspiration-invitations\/([a-f0-9-]{36})$/.exec(path);
 if(decision){
  if(!['PATCH','DELETE'].includes(method))h.fail(405,'method_not_allowed');
  const current=await byId(db,decision[1]);if(!current||![current.owner_id,current.member_id].includes(viewer))h.fail(404,'invitation_not_found');
  let status='removed';
  if(method==='PATCH'){
   if(current!.requested_by===viewer)h.fail(403,'invitation_recipient_required');
   const body=await h.read(request,1024);if(!record(body)||Object.keys(body).length!==1||!['accept','decline'].includes(String(body.decision)))h.fail(400,'invalid_decision');
   status=(body as Doc).decision==='accept'?'accepted':'declined';
  }
  if(current!.status===status)return Response.json({request:responseItem(current!)});
  if(!(current!.status==='pending'||(status==='removed'&&current!.status==='accepted')))h.fail(409,'invitation_closed');
  if(status==='accepted'){
   const w=await workspace(db,current!.aspiration_id);if(!w||!active(JSON.parse(w.document)))h.fail(409,'aspiration_frozen');
   const enabled=await db.prepare("SELECT COUNT(*) AS n FROM net_identity_profiles n JOIN product_profiles p ON p.id=n.id AND p.user_id=n.user_id JOIN users u ON u.id=p.user_id WHERE n.id IN (?,?) AND p.product='network' AND p.status='active' AND u.account_status='active'").bind(current!.owner_id,current!.member_id).first<{n:number}>();
   if(enabled?.n!==2)h.fail(409,'invitation_unavailable');
  }
  const result=await db.prepare('UPDATE net_aspiration_need_invitations SET status=?,last_actor_id=?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND status=?').bind(status,viewer,current!.id,current!.status).run();
  const saved=await byId(db,current!.id);if(!result.success||saved?.status!==status)h.fail(409,'invitation_closed');
  return Response.json({request:responseItem(saved!)});
 }
 const encouragement=/^\/api\/publications\/(dream-[a-f0-9-]{36})\/encouragement$/.exec(path);
 if(encouragement){
  if(!['GET','POST'].includes(method))h.fail(405,'method_not_allowed');
  const p=await h.publication(encouragement[1]);if(!p||p.ownerId===viewer||p.phase!=='croissance')h.fail(404,'publication_not_found');
  if(method==='POST'){
   const result=await db.prepare('INSERT INTO net_aspiration_encouragements(aspiration_id,actor_id) VALUES(?,?) ON CONFLICT DO NOTHING').bind(p!.id,viewer).run();
   if(!result.success)h.fail(503,'encouragement_unavailable');
  }
  const existing=await db.prepare('SELECT 1 AS yes FROM net_aspiration_encouragements WHERE aspiration_id=? AND actor_id=?').bind(p!.id,viewer).first<{yes:number}>();
  return Response.json({encouraged:!!existing});
 }
 return null;
}
