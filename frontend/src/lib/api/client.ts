/**
 * JenLow API client. Supabase verifies the login; our own Worker exchanges
 * that trusted identity for a short-lived JenLow API token. Neither the
 * Worker token nor a second Worker refresh credential is stored on disk.
 */
import {API_BASE} from '@/lib/authApi';
import {supabase} from '@/lib/supabaseClient';
import {currentAccessToken,setAccessToken} from './session';

/** Error raised for non-2xx API responses; `code` is the stable machine code from the server. */
export class ApiRequestError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message?: string,
    public readonly requestId?: string,
  ) {
    super(message || code);
  }
}

let refreshing: Promise<string | null> | null = null;
type Listener = (signedIn: boolean) => void;
const listeners = new Set<Listener>();
export const onSessionChange = (fn: Listener) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};

/**
 * Auth exchange diagnostics contain only a stable error code and HTTP status,
 * NEVER the Supabase token or member identity. Safe to show in Login.
 */
export type AuthBridgeFailure={code:string;status:number};
let lastBridgeFailure:AuthBridgeFailure|null=null;
export const latestAuthBridgeFailure=()=>lastBridgeFailure;

/**
 * Exchange an explicit Supabase bearer after AuthProvider has verified its
 * owner with Supabase Auth /user. Do not depend on getSession() again here:
 * a fresh Google PKCE session can race with the initial app restoration and
 * with the background shared refresh promise.
 *
 * This only mints a Worker bearer. Private navigation still requires
 * AuthProvider to check /v1/auth/me and match active user + email.
 */
export async function exchangeSupabaseBearer(supabaseBearer:string,isCurrent:()=>boolean=()=>true):Promise<string|null>{
  if(!isCurrent())return null;
  if(!supabaseBearer){
    lastBridgeFailure={code:'supabase_session_missing',status:0};
    return null;
  }
  lastBridgeFailure=null;
  try{
    const response=await fetch(API_BASE+'/v1/auth/supabase/exchange',{
      method:'POST',
      headers:{Accept:'application/json',Authorization:'Bearer '+supabaseBearer},
    });
    if(!isCurrent())return null;
    if(!response.ok){
      const body=await response.json().catch(()=>null) as {
        error?:string|{code?:string};
      }|null;
      if(!isCurrent())return null;
      const rawCode=typeof body?.error==='string'?body.error:
        body?.error?.code||'exchange_http_'+response.status;
      // Do not render arbitrary server error bodies on the login screen.
      const code=/^[a-z][a-z0-9_]{0,63}$/.test(rawCode)?
        rawCode:'exchange_http_'+response.status;
      lastBridgeFailure={code,status:response.status};
      setAccessToken(null);
      if(response.status===401||response.status===403)
        listeners.forEach(fn=>fn(false));
      return null;
    }
    const exchanged=await response.json() as {
      accessToken?:string;expiresIn?:number;
    };
    if(!isCurrent())return null;
    if(!exchanged.accessToken){
      lastBridgeFailure={code:'exchange_response_invalid',status:response.status};
      return null;
    }
    setAccessToken(exchanged.accessToken,exchanged.expiresIn||900);
    listeners.forEach(fn=>fn(true));
    return exchanged.accessToken;
  }catch{
    if(!isCurrent())return null;
    lastBridgeFailure={code:'exchange_network_unreachable',status:0};
    return null;
  }
}

/** Transparently restore the API token from a validated Supabase login. */
export function refreshAccessToken():Promise<string|null>{
  if(refreshing)return refreshing;
  refreshing=(async()=>{
    try{
      if(!supabase)return null;
      const {data,error}=await supabase.auth.getSession();
      if(error||!data.session?.access_token){
        lastBridgeFailure={code:'supabase_session_missing',status:0};
        setAccessToken(null);
        listeners.forEach(fn=>fn(false));
        return null;
      }
      // The Worker revalidates this bearer against Supabase Auth /user.
      return await exchangeSupabaseBearer(data.session.access_token);
    }catch{
      lastBridgeFailure={code:'supabase_session_read_failed',status:0};
      return null;
    }finally{refreshing=null;}
  })();
  return refreshing;
}

type Options = { method?: string; body?: unknown; auth?: 'optional' | 'required' | 'none'; idempotencyKey?: string; signal?: AbortSignal };

/** JSON request to the JenLow API with transparent access-token refresh. */
export async function api<T>(path: string, options: Options = {}): Promise<T> {
  // Private API data is never fetched as an anonymous fallback. The beta
  // mock catalog uses a separate, explicitly fictional endpoint.
  const auth = options.auth ?? (path.startsWith('/api/')?'required':'optional');
  const send = async (token: string | null) => {
    const headers: Record<string, string> = { Accept: 'application/json' };
    if (options.body !== undefined) headers['Content-Type'] = 'application/json';
    if (token) headers.Authorization = 'Bearer ' + token;
    if (options.idempotencyKey) headers['Idempotency-Key'] = options.idempotencyKey;
    return fetch(API_BASE + path, {
      method: options.method || 'GET',
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      signal: options.signal,
    });
  };
  let token=auth==='none'?null:currentAccessToken()??await refreshAccessToken();
  if (auth === 'required' && !token) throw new ApiRequestError(401, 'not_authenticated');
  let res: Response;
  try {
    res = await send(token);
    if (res.status === 401 && token) {
      token = await refreshAccessToken();
      if (token) res = await send(token);
    }
  } catch (e) {
    if (e instanceof Error && e.name === 'AbortError') throw e;
    throw new ApiRequestError(0, 'network_unreachable', 'Unable to reach the JenLow server.');
  }
  const text = await res.text();
  let data: any = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = null;
  }
  if (!res.ok) {
    const err = data?.error;
    const code = typeof err === 'string' ? err : err?.code || 'request_failed';
    // A revoked or expired JenLow API identity closes the entire protected
    // application. Refresh attempts are handled above; do not keep rendering
    // Discovery or private workspaces after a second 401.
    if (auth!=='none' && res.status===401){
      setAccessToken(null);
      listeners.forEach(fn=>fn(false));
    }
    throw new ApiRequestError(res.status, code, typeof err === 'object' ? err?.message : undefined, err?.requestId);
  }
  return data as T;
}


/** Same authenticated identity bridge for private binary media. No bearer in URLs. */
export async function apiBinary(path:string,options:{method?:'GET'|'POST'|'PUT';body?:Blob|FormData;contentType?:string;range?:string;signal?:AbortSignal}={}):Promise<Response>{
 const semenceMedia=/^\/api\/aspirations\/aspiration-[a-f0-9-]{36}\/media(?:\/[a-f0-9-]{36})?$/.test(path.split('?')[0]);
 const proposalMedia=(options.method==='POST'&&/^\/api\/music\/music-[a-f0-9-]{36}\/proposals$/.test(path.split('?')[0]))||((!options.method||options.method==='GET')&&/^\/api\/music-proposals\/[a-f0-9-]{36}\/audio$/.test(path));
 const transferPart=options.method==='PUT'&&/^\/api\/music-transfers\/[a-f0-9-]{36}\/parts\/[1-9][0-9]*$/.test(path);
 if(!transferPart&&!proposalMedia&&!semenceMedia&&!(options.method==='POST'&&path==='/api/music/posts'&&typeof FormData!=='undefined'&&options.body instanceof FormData)&&!/^\/api\/music-workspaces\/music-[a-z0-9-]{1,80}\/assets(?:\/[a-f0-9-]{36})?$/.test(path)&&!((!options.method||options.method==='GET')&&/^\/api\/publications\/music-[a-f0-9-]{36}\/audio$/.test(path)))throw new ApiRequestError(400,'invalid_music_asset_path');
 let token=currentAccessToken()??await refreshAccessToken();
 if(!token)throw new ApiRequestError(401,'not_authenticated');
 const send=(bearer:string)=>fetch(API_BASE+path,{method:options.method||'GET',headers:{Authorization:'Bearer '+bearer,...(options.body&&!(typeof FormData!=='undefined'&&options.body instanceof FormData)?{'Content-Type':options.contentType||'application/octet-stream'}:{}),...(semenceMedia&&options.range?{Range:options.range}:{})},body:options.body,signal:options.signal});
 let response=await send(token);
 if(response.status===401){token=await refreshAccessToken();if(token)response=await send(token);}
 if(response.status===401){setAccessToken(null);listeners.forEach(fn=>fn(false));}
 if(!response.ok&&!(semenceMedia&&options.range&&response.status===416)){const data=await response.json().catch(()=>null);throw new ApiRequestError(response.status,data?.error?.code||(semenceMedia?'aspiration_media_unavailable':'music_asset_unavailable'));}
 return response;
}
