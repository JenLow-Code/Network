import {authenticate,InputError,readJson,type ProfileDatabase} from './profile';

type Security={fetch(request:Request):Promise<Response>};
export type PushConfig={enabled?:string;accessToken?:string};
type Job={id:number;token:string;recipient_id:string;session_id:string;kind:'notification'|'message';event_id:string;created_at:number;attempts:number;phase:'pending'|'ticket';ticket_id:string|null};
type Receipt={status?:string;id?:string;details?:{error?:string}};
const endpoint='https://exp.host/--/api/v2/push/';
const tokenPattern=/^(ExpoPushToken|ExponentPushToken)\[[A-Za-z0-9_-]{10,180}\]$/;
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;

export function pushReady(config:PushConfig):boolean{
 return config.enabled==='true'&&!!config.accessToken;
}

/** Read the session claim only AFTER Core has authenticated the exact bearer. */
function sessionClaim(request:Request):string{
 try{
  const payload=request.headers.get('authorization')?.replace(/^Bearer /i,'').split('.')[1]||'';
  if(!payload||payload.length>16384)throw Error();
  const normalized=payload.replace(/-/g,'+').replace(/_/g,'/');
  const claims=JSON.parse(atob(normalized.padEnd(Math.ceil(normalized.length/4)*4,'=')));
  if(typeof claims.sid==='string'&&uuid.test(claims.sid))return claims.sid;
 }catch{}
 throw new InputError(401,'push_session_required');
}

/** No public recipient or send endpoint: only authenticated installation registration. */
export async function handlePushDevice(request:Request,db:ProfileDatabase,security:Security,config:PushConfig,requestId:string):Promise<Response>{
 try{
  const identity=await authenticate(request,security);
  const sid=sessionClaim(request);
  const session=await db.prepare("SELECT id FROM provider_sessions WHERE id=? AND user_id=? AND profile_id=? AND product='network' AND revoked_at IS NULL AND last_activity_at>unixepoch()-604800 AND verified_at>unixepoch()-7200").bind(sid,identity.id,identity.profile_id).first<{id:string}>();
  if(!session)throw new InputError(401,'push_session_required');
  const body=await readJson(request,512) as {profileId?:unknown;token?:unknown}|null;
  if(!body||Object.keys(body).length!==2||typeof body.token!=='string'||!tokenPattern.test(body.token)||typeof body.profileId!=='string')throw new InputError(400,'invalid_push_device');
  if(body.profileId!==identity.profile_id)throw new InputError(409,'push_identity_mismatch');
  if(request.method==='DELETE'){
   // The authenticated profile may opt out after reauthentication of the same installation.
   // A token belonging to another profile is never removed.
   const removed=await db.prepare("DELETE FROM net_push_devices WHERE token=? AND profile_id=?").bind(body.token,identity.profile_id).run();
   if(!removed.success)throw Error('revocation_failed');
   return Response.json({registered:false});
  }
  if(!pushReady(config))throw new InputError(503,'push_not_configured');
  const result=await db.prepare("INSERT INTO net_push_devices(token,profile_id,session_id) VALUES(?,?,?) ON CONFLICT(token) DO UPDATE SET profile_id=excluded.profile_id,session_id=excluded.session_id,registered_at=unixepoch()").bind(body.token,identity.profile_id,sid).run();
  if(!result.success)throw Error('registration_failed');
  return Response.json({registered:true});
 }catch(e){
  const failure=e instanceof InputError?e:new InputError(503,'push_device_unavailable');
  return Response.json({error:{code:failure.code,requestId}},{status:failure.status});
 }
}

async function expoRequest(config:PushConfig,action:'send'|'getReceipts',body:unknown,fetcher:typeof fetch){
 const response=await fetcher(endpoint+action,{method:'POST',headers:{Authorization:'Bearer '+config.accessToken,'Content-Type':'application/json',Accept:'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(10000)});
 if(!response.ok)throw Error('push_provider_unavailable');
 const json=await response.json() as {data?:unknown};
 if(!json.data)throw Error('push_provider_response');
 return json.data;
}

async function finish(db:ProfileDatabase,job:Job,phase:'done'|'failed'){
 await db.prepare("UPDATE net_push_outbox SET phase=? WHERE id=?").bind(phase,job.id).run();
}

async function retireDevice(db:ProfileDatabase,job:Job){
 // A delayed receipt cannot revoke a token which has since changed accounts.
 await db.prepare("DELETE FROM net_push_devices WHERE token=? AND profile_id=? AND session_id=?").bind(job.token,job.recipient_id,job.session_id).run();
}

async function retry(db:ProfileDatabase,job:Job){
 if(job.attempts>=4||job.created_at<Math.floor(Date.now()/1000)-3600){await finish(db,job,'failed');return;}
 await db.prepare("UPDATE net_push_outbox SET next_attempt_at=unixepoch()+? WHERE id=? AND phase='pending'").bind(60*Math.pow(2,job.attempts),job.id).run();
}

async function destination(db:ProfileDatabase,job:Job):Promise<{kind:'message'|'notification';conversationId?:string}|null>{
 // Push remains possible after the two-hour validation window, but not after
 // logout, account suspension, device reassignment or seven days of inactivity.
 const active=await db.prepare("SELECT d.token FROM net_push_devices d JOIN provider_sessions s ON s.id=d.session_id AND s.profile_id=d.profile_id JOIN product_profiles p ON p.id=s.profile_id AND p.user_id=s.user_id AND p.product=s.product JOIN users u ON u.id=p.user_id WHERE d.token=? AND d.profile_id=? AND d.session_id=? AND p.product='network' AND p.status='active' AND u.account_status='active' AND s.revoked_at IS NULL AND s.last_activity_at>unixepoch()-604800").bind(job.token,job.recipient_id,job.session_id).first();
 if(!active)return null;
 if(job.kind==='notification'){
  const n=await db.prepare("SELECT n.id FROM net_notifications n WHERE n.id=? AND n.recipient_id=? AND n.read_at IS NULL AND NOT EXISTS(SELECT 1 FROM net_notification_preferences p WHERE p.profile_id=n.recipient_id AND p.category=n.category AND p.alerts_enabled=0)").bind(job.event_id,job.recipient_id).first();
  return n?{kind:'notification'}:null;
 }
 const m=await db.prepare("SELECT m.conversation_id FROM net_messages m JOIN net_conversations v ON v.id=m.conversation_id JOIN net_contacts c ON c.id=v.contact_id AND c.status='accepted' JOIN net_conversation_members cm ON cm.conversation_id=v.id AND cm.profile_id=? LEFT JOIN net_conversation_reads r ON r.conversation_id=v.id AND r.profile_id=cm.profile_id WHERE m.id=? AND m.sender_id<>cm.profile_id AND m.seq>COALESCE(r.last_seq,0)").bind(job.recipient_id,job.event_id).first<{conversation_id:string}>();
 return m&&uuid.test(m.conversation_id)?{kind:'message',conversationId:m.conversation_id}:null;
}

async function processJob(db:ProfileDatabase,config:PushConfig,job:Job,fetcher:typeof fetch){
 // Atomic lease avoids duplicate concurrent sends from overlapping scheduled runs.
 const lease=await db.prepare("UPDATE net_push_outbox SET next_attempt_at=unixepoch()+300,attempts=attempts+CASE WHEN phase='pending' THEN 1 ELSE 0 END WHERE id=? AND phase=? AND next_attempt_at<=unixepoch()").bind(job.id,job.phase).run();
 if(!lease.success||lease.meta?.changes!==1)return;
 if(job.phase==='ticket'){
  try{
   const receipts=await expoRequest(config,'getReceipts',{ids:[job.ticket_id]},fetcher) as Record<string,Receipt>;
   const receipt=receipts[job.ticket_id!];
   if(!receipt)return; // provider may not have processed the ticket yet
   if(receipt.details?.error==='DeviceNotRegistered')await retireDevice(db,job);
   else await finish(db,job,receipt.status==='ok'?'done':'failed');
  }catch{/* lease provides bounded later receipt retry */}
  return;
 }
 if(job.created_at<Math.floor(Date.now()/1000)-3600){await finish(db,job,'failed');return;}
 const target=await destination(db,job);
 if(!target){await finish(db,job,'done');return;}
 try{
  // Lock-screen text intentionally contains no message, member name or private content.
  const ticket=await expoRequest(config,'send',{to:job.token,title:'JenLow Network',body:target.kind==='message'?'Nouveau message':'Nouvelle notification',channelId:'network-activity',ttl:3600,sound:'default',data:{...target,recipientId:job.recipient_id}},fetcher) as Receipt;
  if(ticket.status==='ok'&&ticket.id){
   await db.prepare("UPDATE net_push_outbox SET phase='ticket',ticket_id=?,next_attempt_at=unixepoch()+900 WHERE id=?").bind(ticket.id,job.id).run();
  }else if(ticket.details?.error==='DeviceNotRegistered')await retireDevice(db,job);
  else if(ticket.details?.error==='MessageRateExceeded')await retry(db,job);
  else await finish(db,job,'failed');
 }catch{await retry(db,job);}
}

/** Scheduled delivery runs independently of an open browser or mobile session. */
export async function deliverPushJobs(db:ProfileDatabase,config:PushConfig,fetcher:typeof fetch=fetch){
 if(!pushReady(config))return;
 await db.prepare("DELETE FROM net_push_outbox WHERE created_at<unixepoch()-86400").bind().run();
 const rows=await db.prepare("SELECT j.id,j.token,j.recipient_id,j.kind,j.event_id,j.created_at,j.attempts,j.phase,j.ticket_id,d.session_id FROM net_push_outbox j JOIN net_push_devices d ON d.token=j.token AND d.profile_id=j.recipient_id WHERE j.phase IN ('pending','ticket') AND j.next_attempt_at<=unixepoch() ORDER BY j.next_attempt_at,j.id LIMIT 40").bind().all<Job>();
 for(let i=0;i<rows.results.length;i+=8){
  await Promise.all(rows.results.slice(i,i+8).map(job=>processJob(db,config,job,fetcher)));
 }
}
