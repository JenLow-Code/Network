/**
 * Network public API entry point. Shared security is reached through a private
 * Worker service binding, not by calling a public middleware URL.
 * No functional endpoint is forwarded until the Network backend is installed
 * and its resource authorization contract is verified.
 */
import {handleOwnAvatar,handleOwnProfile,handleOwnTalents,handleContacts,handleMemberProfile,handleCommunication,handleConversations,handleTalentDiscovery,handleTalentCollaboration,handlePublications,type ProfileDatabase} from './profile';
import {handleMusicWorkspaces,type MusicBucket} from './musicWorkspaces';
import {mediaRoute} from './semenceMedia';
import {musicProposalRoute,handleMusicProposals} from './musicProposals';
import {musicTransferRoute,handleMusicTransfers} from './musicTransfers';
import {deliverPushJobs,handlePushDevice} from './pushDelivery';
type Fetcher={fetch(request:Request):Promise<Response>};
type Env={SECURITY?:Fetcher;ALLOWED_ORIGIN?:string;PROFILE_DB?:ProfileDatabase;MUSIC_MEDIA?:MusicBucket;MUSIC_OMR?:Fetcher;MUSIC_OMR_TOKEN?:string;EXPO_PUSH_ENABLED?:string;EXPO_PUSH_ACCESS_TOKEN?:string};
const routes=new Map<string,{method:string;path:string}>([
  ['/core/identity',{method:'GET',path:'/v1/auth/me'}],
  ['/core/auth/supabase/exchange',{method:'POST',path:'/v1/auth/supabase/exchange'}],
  ['/v1/auth/me',{method:'GET',path:'/v1/auth/me'}],
  ['/v1/auth/supabase/exchange',{method:'POST',path:'/v1/auth/supabase/exchange'}],
  ['/core/session/activity',{method:'POST',path:'/v1/auth/session/activity'}],
  ['/core/session/revoke',{method:'POST',path:'/v1/auth/session/revoke'}],
  ['/v1/auth/session/activity',{method:'POST',path:'/v1/auth/session/activity'}],
  ['/v1/auth/session/revoke',{method:'POST',path:'/v1/auth/session/revoke'}],
  ['/api/health/ready',{method:'GET',path:'/api/health/ready'}],
]);
export async function handle(request:Request,env:Env):Promise<Response>{
  const url=new URL(request.url);
  const origin=request.headers.get('origin');
  const allowed=!!origin&&(env.ALLOWED_ORIGIN||'').split(',').map(s=>s.trim()).includes(origin);
  const requestId=crypto.randomUUID();
  const finish=(response:Response)=>{
    const h=new Headers(response.headers);
    for(const k of ['access-control-allow-origin','access-control-allow-credentials','access-control-allow-methods','access-control-allow-headers','access-control-expose-headers','access-control-max-age'])h.delete(k);
    if(allowed&&origin){
      h.set('Access-Control-Allow-Origin',origin);h.set('Vary','Origin');
      h.set('Access-Control-Allow-Methods','GET,POST,PUT,PATCH,DELETE,OPTIONS');
      h.set('Access-Control-Allow-Headers',mediaRoute.test(url.pathname)?'Authorization,Content-Type,Range':'Authorization,Content-Type');
      h.set('Access-Control-Expose-Headers',mediaRoute.test(url.pathname)?'X-Request-Id,Content-Range,Accept-Ranges,Content-Length':'X-Request-Id');
    }
    h.set('Cache-Control','no-store');h.set('X-Content-Type-Options','nosniff');h.set('X-Request-Id',requestId);
    return new Response(response.body,{status:response.status,headers:h});
  };
  const json=(data:unknown,status=200)=>finish(Response.json(data,{status}));
  const error=(code:string,status:number)=>json({error:{code,requestId}},status);
  if(origin&&!allowed)return error('origin_not_allowed',403);
  const pushDeviceRoute=url.pathname==='/api/me/push-device';
  const profileRoute=url.pathname==='/api/me'||(url.pathname==='/network/profile'&&!!env.PROFILE_DB);
  const avatarRoute=url.pathname==='/api/me/avatar';
  const talentCollection=url.pathname==='/api/me/talents';
  const talentDetail=/^\/api\/me\/talents\/[^/]+$/.test(url.pathname);
  const talentCatalogue=url.pathname==='/api/talents';
  const talentRoute=talentCollection||talentDetail||talentCatalogue;
  const contactMethod=url.pathname==='/api/me/contact-code'||url.pathname==='/api/contacts/requests'?'POST':url.pathname==='/api/contacts'?'GET':/^\/api\/contacts\/requests\/[0-9a-f-]{36}$/.test(url.pathname)?'PATCH':null;
  const memberRoute=/^\/api\/users\/[^/]+$/.test(url.pathname)||(url.pathname==='/api/users'&&url.searchParams.has('q'));
  const communicationMethods=url.pathname==='/api/me/preferences'?['GET','PATCH']:url.pathname==='/api/notifications'?['GET']:/^\/api\/notifications\/[^/]+\/read$/.test(url.pathname)?['POST']:null;
  const conversationMethods=url.pathname==='/api/conversations'?['GET','POST']:/^\/api\/conversations\/[0-9a-f-]{36}\/messages$/.test(url.pathname)?['GET','POST']:/^\/api\/conversations\/[0-9a-f-]{36}\/read$/.test(url.pathname)?['POST']:/^\/api\/conversations\/[0-9a-f-]{36}$/.test(url.pathname)?['GET']:null;
  const collaborationMethods=/^\/api\/publications\/talent-[a-f0-9-]{36}\/collaboration$/i.test(url.pathname)?['GET','POST']:/^\/api\/talent-collaborations\/[a-f0-9-]{36}$/i.test(url.pathname)?['PATCH']:null;
  const discoveryRoute=!!env.PROFILE_DB&&(url.pathname==='/api/discovery'||/^\/api\/publications\/talent-[a-f0-9-]{36}$/i.test(url.pathname));
  const publicationRoute=mediaRoute.test(url.pathname)||/^\/api\/(?:bible\/(?:books|posts)|music\/(?:posts|reposts)|me\/(?:publications(?:\/[^/]+)?|featured-post|semence-shares|bible-bookmarks|bible-prayer-verses|bible-fire-verses)|users\/[^/]+\/(?:publications|semence-shares)|semence-shares(?:\/[^/]+)?|aspirations(?:\/[^/]+)?|publications\/(?:bible|music|dream)-[a-f0-9-]{36}(?:\/audio)?)$/.test(url.pathname);
  const workspaceRoute=/^\/api\/music-workspaces(?:\/music-[a-z0-9-]{1,80}(?:\/(?:(?:members|assets|messages)(?:\/[a-f0-9-]{36})?|scan))?|\/(?:invitations|albums)(?:\/[a-f0-9-]{36})?)?$/.test(url.pathname);
  const proposalRoute=musicProposalRoute.test(url.pathname);
  const transferRoute=musicTransferRoute.test(url.pathname);
  const route=routes.get(url.pathname);
  if(request.method==='OPTIONS'){
    if(!route&&!pushDeviceRoute&&!profileRoute&&!avatarRoute&&!talentRoute&&!contactMethod&&!memberRoute&&!communicationMethods&&!conversationMethods&&!discoveryRoute&&!workspaceRoute&&!collaborationMethods&&!publicationRoute&&!proposalRoute&&!transferRoute)return error('route_not_found',404);
    return finish(new Response(null,{status:204}));
  }
  if(url.pathname==='/health'&&request.method==='GET')return json({status:'ok',product:'network',security:env.SECURITY?'bound':'not_configured',functionalBackend:'not_connected'});
  if(pushDeviceRoute){
    if(request.method!=='POST'&&request.method!=='DELETE')return error('method_not_allowed',405);
    if(!env.SECURITY||!env.PROFILE_DB)return error('push_device_unavailable',503);
    return finish(await handlePushDevice(request,env.PROFILE_DB,env.SECURITY,{enabled:env.EXPO_PUSH_ENABLED,accessToken:env.EXPO_PUSH_ACCESS_TOKEN},requestId));
  }
  if(transferRoute){
    if(!env.SECURITY||!env.PROFILE_DB)return error('music_transfer_unavailable',503);
    return finish(await handleMusicTransfers(request,env.PROFILE_DB,env.SECURITY,requestId,env.MUSIC_MEDIA));
  }
  if(proposalRoute){
    if(!env.SECURITY||!env.PROFILE_DB)return error('music_proposals_unavailable',503);
    return finish(await handleMusicProposals(request,env.PROFILE_DB,env.SECURITY,requestId,env.MUSIC_MEDIA));
  }
  if(workspaceRoute){
    if(!env.SECURITY||!env.PROFILE_DB)return error('music_workspace_unavailable',503);
    return finish(await handleMusicWorkspaces(request,env.PROFILE_DB,env.SECURITY,requestId,env.MUSIC_MEDIA,{service:env.MUSIC_OMR,token:env.MUSIC_OMR_TOKEN}));
  }
  if(collaborationMethods){
    if(!collaborationMethods.includes(request.method))return error('method_not_allowed',405);
    if(!env.SECURITY||!env.PROFILE_DB)return error('collaboration_unavailable',503);
    return finish(await handleTalentCollaboration(request,env.PROFILE_DB,env.SECURITY,requestId));
  }
  if(publicationRoute){
    if(!env.SECURITY||!env.PROFILE_DB)return error('publication_unavailable',503);
    return finish(await handlePublications(request,env.PROFILE_DB,env.SECURITY,requestId,env.MUSIC_MEDIA));
  }
  if(discoveryRoute){
    if(request.method!=='GET')return error('method_not_allowed',405);
    if(!env.SECURITY||!env.PROFILE_DB)return error('discovery_unavailable',503);
    return finish(await handleTalentDiscovery(request,env.PROFILE_DB,env.SECURITY,requestId));
  }
  if(conversationMethods){
    if(!conversationMethods.includes(request.method))return error('method_not_allowed',405);
    if(!env.SECURITY||!env.PROFILE_DB)return error('conversation_unavailable',503);
    return finish(await handleConversations(request,env.PROFILE_DB,env.SECURITY,requestId));
  }
  if(communicationMethods){
    if(!communicationMethods.includes(request.method))return error('method_not_allowed',405);
    if(!env.SECURITY||!env.PROFILE_DB)return error('communication_unavailable',503);
    return finish(await handleCommunication(request,env.PROFILE_DB,env.SECURITY,requestId));
  }
  if(contactMethod||memberRoute){
    if(request.method!==(contactMethod||'GET'))return error('method_not_allowed',405);
    if(!env.SECURITY||!env.PROFILE_DB)return error('contacts_unavailable',503);
    return finish(await (memberRoute?handleMemberProfile:handleContacts)(request,env.PROFILE_DB,env.SECURITY,requestId));
  }
  if(talentRoute){
    const allowedMethod=talentCatalogue?request.method==='GET':talentCollection?['GET','POST'].includes(request.method):['PATCH','DELETE'].includes(request.method);
    if(!allowedMethod)return error('method_not_allowed',405);
    if(!env.SECURITY||!env.PROFILE_DB)return error('talent_service_unavailable',503);
    return finish(await handleOwnTalents(request,env.PROFILE_DB,env.SECURITY,requestId));
  }
  if(avatarRoute){
    if(request.method!=='GET'&&request.method!=='PATCH')return error('method_not_allowed',405);
    if(!env.SECURITY||!env.PROFILE_DB)return error('avatar_service_unavailable',503);
    return finish(await handleOwnAvatar(request,env.PROFILE_DB,env.SECURITY,requestId));
  }
  if(profileRoute){
    if(request.method!=='GET'&&request.method!=='PATCH')return error('method_not_allowed',405);
    if(!env.SECURITY||!env.PROFILE_DB)return error('profile_service_unavailable',503);
    return finish(await handleOwnProfile(request,env.PROFILE_DB,env.SECURITY,url.pathname==='/network/profile',requestId));
  }
  if(!route)return error('route_not_found',404);
  if(request.method!==route.method)return error('method_not_allowed',405);
  if(!env.SECURITY)return error('security_service_unavailable',503);
  // No arbitrary target, query, identity, role or product headers are passed.
  const headers=new Headers();
  for(const k of ['authorization','content-type','accept']){
    const v=request.headers.get(k);if(v)headers.set(k,v);
  }
  const clientIp=request.headers.get('CF-Connecting-IP');
  if(clientIp)headers.set('X-JenLow-Client-IP',clientIp);
  try{
    const upstream=await env.SECURITY.fetch(new Request('https://middleware.internal'+route.path,{method:route.method,headers}));
    return finish(upstream);
  }catch{return error('security_service_unavailable',503);}
}
export default {
 fetch:handle,
 scheduled(_event:unknown,env:Env,ctx:{waitUntil(work:Promise<unknown>):void}){
  if(env.PROFILE_DB)ctx.waitUntil(deliverPushJobs(env.PROFILE_DB,{enabled:env.EXPO_PUSH_ENABLED,accessToken:env.EXPO_PUSH_ACCESS_TOKEN}));
 },
};
