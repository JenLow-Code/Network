import React,{createContext,useCallback,useContext,useEffect,useMemo,useRef,useState} from 'react';
import {Alert,AppState,Platform} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type {User,Session} from '@supabase/supabase-js';
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import {authConfigured,supabase} from '@/lib/supabaseClient';
import {setAccessToken} from '@/lib/api/session';
import {API_BASE} from '@/lib/authApi';
import {createAuthEventHandoff,createSessionVerification} from '@/lib/api/sessionVerification';
import {sessionActivityKey,localActivityBaseline} from '@/lib/api/sessionActivity';
import {api,exchangeSupabaseBearer,latestAuthBridgeFailure,onSessionChange} from '@/lib/api/client';

WebBrowser.maybeCompleteAuthSession();

type Social='google'|'apple';
/** A two-hour validation cycle; access tokens are shorter and rotate silently. */
export const SESSION_VALIDATION_MS=2*60*60*1000;
/** The user must authenticate again only after a full week with no activity. */
export const INACTIVITY_TIMEOUT_MS=7*24*60*60*1000;
const ACTIVITY_WRITE_MS=30*1000;

type AuthContext={
  user:User|null;
  session:Session|null;
  initialized:boolean;
  configured:boolean;
  validationError:boolean;
  /** Supabase may be valid while JenLow API identity is unavailable.
   * This state is never sufficient to unlock private routes. */
  apiIssue:boolean;
  /** Safe machine-readable failure, never a secret or bearer token. */
  authFailure:string|null;
  revalidate:()=>Promise<void>;
  completeOAuthSession:(session:Session)=>Promise<boolean>;
  noteActivity:()=>void;
  signIn:(email:string,password:string)=>Promise<void>;
  signUp:(name:string,email:string,password:string)=>
    Promise<'confirmed'|'email_confirmation_required'>;
  signInWithSocial:(provider:Social)=>Promise<void>;
  resetPassword:(email:string)=>Promise<void>;
  signOut:()=>Promise<void>;
};
const Context=createContext<AuthContext|null>(null);
function client(){
  if(!supabase)throw new Error('auth_not_configured');
  return supabase;
}

/** A trusted local activity timestamp controls convenience, never API access. */
export function AuthProvider({children}:{children:React.ReactNode}){
  const [session,setSession]=useState<Session|null>(null);
  const [initialized,setInitialized]=useState(false);
  const [validationError,setValidationError]=useState(false);
  const [apiIssue,setApiIssue]=useState(false);
  const [authFailure,setAuthFailure]=useState<string|null>(null);
  const verifiedAt=useRef(0);
  const activeAt=useRef(0);
  const lastWrite=useRef(0);
  const verifiedUser=useRef<string|null>(null);
  const verifiedActivityKey=useRef<string|null>(null);
  const verification=useRef(createSessionVerification());
  const validating=useRef<Promise<void>|null>(null);

  const clear=useCallback(()=>{
    verification.current.invalidate();
    verifiedAt.current=0;
    activeAt.current=0;
    verifiedUser.current=null;
    verifiedActivityKey.current=null;
    setSession(null);
    setAccessToken(null);
    setValidationError(false);
    setApiIssue(false);
    setAuthFailure(null);
    setInitialized(true);
  },[]);

  const signOut=useCallback(async()=>{
    const uid=verifiedUser.current;
    const activityKey=verifiedActivityKey.current;
    let revocationConfirmed=true;
    if(uid){
      const controller=new AbortController();
      const timeout=setTimeout(()=>controller.abort(),8000);
      try{const result=await api<{ok:boolean}>('/core/session/revoke',{method:'POST',auth:'required',signal:controller.signal});revocationConfirmed=result.ok===true;}
      catch{revocationConfirmed=false;}finally{clearTimeout(timeout);}
    }
    clear();
    if(activityKey)await AsyncStorage.removeItem(activityKey).catch(()=>{});
    if(supabase)await supabase.auth.signOut({scope:'local'});
    if(!revocationConfirmed)Alert.alert('Déconnexion locale','La session locale est fermée, mais le serveur n’a pas confirmé sa révocation.');
  },[clear]);

  const verify=useCallback((candidate:Session|null):Promise<boolean>=>{
    if(!candidate){clear();return Promise.resolve(false);}
    return verification.current.run(candidate.access_token,async isCurrent=>{
    try{
      const uid=candidate.user.id;
      if(!uid || candidate.user.is_anonymous){
        await client().auth.signOut({scope:'local'});
        if(isCurrent())clear();
        return false;
      }
      // Never let an old browser timestamp terminate a new provider session.
      // Core authoritatively rejects inactive or revoked provider sessions.
      const activityKey=sessionActivityKey(candidate.access_token,uid);
      // getSession() alone reads untrusted local storage. The Auth server
      // validates the session before any protected screen can be mounted.
      const {data,error}=await client().auth.getUser(candidate.access_token);
      if(error||!data.user||data.user.id!==uid){
        if(!isCurrent())return false;
        if(error && (error.status===0 || !error.status || error.status>=500)){
          verifiedAt.current=0;
          verifiedUser.current=null;
          setValidationError(true);
          setSession(null);
          setInitialized(true);
          return false; // Network outage: keep credentials for a later retry.
        }
        await client().auth.signOut({scope:'local'}).catch(()=>{});
        if(isCurrent())clear();
        return false;
      }
      if(!isCurrent())return false;
      // A valid Supabase login is NOT sufficient to open JenLow Network.
      // The Worker must independently verify and map this same user before
      // any protected screen, including Discovery, can render.
      let workerAccepted=false;
      let failure='jenlow_identity_not_verified';
      try{
        setAccessToken(null);
        // Unlike a generic background refresh, the OAuth callback has an
        // authoritative, freshly exchanged Supabase session. Avoid reading
        // an older getSession() or joining an in-flight startup refresh.
        const token=await exchangeSupabaseBearer(candidate.access_token,isCurrent);
        if(!isCurrent())return false;
        if(token){
          const response=await fetch(API_BASE+'/v1/auth/me',{
            method:'GET',headers:{Authorization:'Bearer '+token,Accept:'application/json'},
          });
          if(response.ok){
            const result=await response.json() as {
              user?:{email?:string;account_status?:string};
            };
            workerAccepted=Boolean(data.user.email&&
              result.user?.email?.toLowerCase()===data.user.email.toLowerCase()&&
              result.user?.account_status==='active');
            if(!workerAccepted)failure='jenlow_identity_mismatch';
          }else failure='jenlow_me_http_'+response.status;
        }else failure=latestAuthBridgeFailure()?.code||'jenlow_exchange_rejected';
      }catch{
        // Fail closed, never fall back to Supabase-only access.
        failure='jenlow_worker_network_unreachable';
      }
      if(!isCurrent())return false;
      if(!workerAccepted){
        if(failure==='session_revoked_or_inactive'){
          await client().auth.signOut({scope:'local'}).catch(()=>{});
          if(isCurrent())clear();
          return false;
        }
        verifiedAt.current=0;
        verifiedUser.current=null;
        setAccessToken(null);
        setSession(null);
        setApiIssue(true);
        setAuthFailure(failure);
        setValidationError(true);
        setInitialized(true);
        return false;
      }
      const raw=activityKey?await AsyncStorage.getItem(activityKey).catch(()=>null):null;
      if(!isCurrent())return false;
      const now=Date.now();
      verifiedAt.current=now;
      // Local storage is an advisory timer only, scoped to this verified session.
      // Do not call server activity on restoration or token refresh.
      activeAt.current=localActivityBaseline(raw,now,INACTIVITY_TIMEOUT_MS);
      lastWrite.current=now;
      verifiedUser.current=uid;
      verifiedActivityKey.current=activityKey;
      setSession(candidate);
      setApiIssue(false);
      setAuthFailure(null);
      setValidationError(false);
      setInitialized(true);
      if(activityKey&&raw===null)void AsyncStorage.setItem(activityKey,String(activeAt.current)).catch(()=>{});
      return true;
    }catch{
      if(isCurrent()){
        verifiedAt.current=0;
        verifiedUser.current=null;
        setAccessToken(null);
        setAuthFailure('session_verification_failed');
        setValidationError(true);
        setSession(null);
        setInitialized(true);
      }
      return false;
    }
    });
  },[clear]);

  const revalidate=useCallback(async()=>{
    if(validating.current)return validating.current;
    const work=(async()=>{
      if(!supabase){clear();return;}
      const revision=verification.current.revision();
      const {data,error}=await supabase.auth.getSession();
      if(revision!==verification.current.revision())return;
      if(error){setValidationError(true);setInitialized(true);return;}
      await verify(data.session);
    })();
    validating.current=work;
    try{await work;}finally{validating.current=null;}
  },[clear,verify]);

  const noteActivity=useCallback(()=>{
    const uid=verifiedUser.current;
    const activityKey=verifiedActivityKey.current;
    if(!uid || validationError)return;
    const now=Date.now();
    if(activeAt.current && now-activeAt.current>=INACTIVITY_TIMEOUT_MS){
      void signOut();
      return;
    }
    activeAt.current=now;
    if(now-lastWrite.current<ACTIVITY_WRITE_MS)return;
    lastWrite.current=now;
    if(activityKey)void AsyncStorage.setItem(activityKey,String(now)).catch(()=>{});
    // Explicit user input only; automatic exchange/refresh never touches server activity.
    void api('/core/session/activity',{method:'POST',auth:'required'}).catch(()=>{});
  },[signOut,validationError]);

  useEffect(()=>{
    // A previously verified account becomes locked immediately if the
    // API's token is later revoked; resource-specific 403 is not a logout.
    const unsubscribe=onSessionChange(authorized=>{
      if(!authorized&&verifiedUser.current){
        verifiedUser.current=null;
        verifiedAt.current=0;
        setAccessToken(null);
        setSession(null);
        setApiIssue(true);
        setValidationError(true);
        setInitialized(true);
      }
    });
    return ()=>{unsubscribe();};
  },[]);

  const checkSession=useCallback(()=>{
    if(!verifiedUser.current)return;
    const now=Date.now();
    if(now-activeAt.current>=INACTIVITY_TIMEOUT_MS){
      void signOut();
    }else if(now-verifiedAt.current>=SESSION_VALIDATION_MS){
      void revalidate();
    }
  },[signOut,revalidate]);

  useEffect(()=>{
    if(!supabase){setInitialized(true);return;}
    let mounted=true;
    const handoff=createAuthEventHandoff();
    const listener=supabase.auth.onAuthStateChange((event,next)=>{
      if(!mounted)return;
      if(event==='INITIAL_SESSION')return; // Explicit getSession + getUser below.
      handoff.cancel();
      if(event==='SIGNED_OUT'){clear();return;}
      if(event==='TOKEN_REFRESHED'&&next&&verifiedUser.current===next.user.id&&
        verifiedActivityKey.current!==null&&verifiedActivityKey.current===sessionActivityKey(next.access_token,next.user.id)){
        // Token rotation is not user activity, and must not reset inactivity.
        if(verifiedAt.current>0&&activeAt.current>0&&
          Date.now()-verifiedAt.current<SESSION_VALIDATION_MS&&
          Date.now()-activeAt.current<INACTIVITY_TIMEOUT_MS){
          setSession(next);
          return;
        }
      }
      if(next){
        // Supabase auth methods cannot be entered from its auth-event callback.
        // An explicit login or logout that supersedes this event wins.
        const revision=verification.current.revision();
        handoff.schedule(()=>{
          if(mounted&&revision===verification.current.revision())void verify(next);
        });
      }
    });
    void revalidate().catch(()=>{if(mounted){
      setValidationError(true);setInitialized(true);
    }});
    const timer=setInterval(checkSession,60*1000);
    const state=AppState.addEventListener('change',value=>{
      if(value==='active')checkSession();
    });
    return()=>{
      mounted=false;
      handoff.cancel();
      listener.data.subscription.unsubscribe();
      state.remove();
      clearInterval(timer);
    };
  },[clear,revalidate,verify,checkSession]);

  useEffect(()=>{
    if(Platform.OS!=='web'||typeof window==='undefined')return;
    // Only real input resets the inactivity clock; network refreshes do not.
    const activity=()=>noteActivity();
    window.addEventListener('pointerdown',activity,{passive:true});
    window.addEventListener('keydown',activity);
    window.addEventListener('touchstart',activity,{passive:true});
    const visible=()=>{if(document.visibilityState==='visible')checkSession();};
    document.addEventListener('visibilitychange',visible);
    window.addEventListener('focus',visible);
    window.addEventListener('pageshow',visible);
    return()=>{
      window.removeEventListener('pointerdown',activity);
      window.removeEventListener('keydown',activity);
      window.removeEventListener('touchstart',activity);
      document.removeEventListener('visibilitychange',visible);
      window.removeEventListener('focus',visible);
      window.removeEventListener('pageshow',visible);
    };
  },[noteActivity,checkSession]);

  const actions=useMemo<AuthContext>(()=>({
    user:session?.user??null,session,initialized,
    configured:authConfigured,validationError,apiIssue,authFailure,revalidate,
    completeOAuthSession:verify,noteActivity,
    async signIn(email,password){
      const {data,error}=await client().auth.signInWithPassword({
        email:email.trim().toLowerCase(),password,
      });
      if(error)throw error;
      if(!await verify(data.session))throw new Error('jenlow_api_unavailable');
    },
    async signUp(name,email,password){
      const {data,error}=await client().auth.signUp({
        email:email.trim().toLowerCase(),password,
        options:{data:{display_name:name.trim()}},
      });
      if(error)throw error;
      if(data.session&&!await verify(data.session))
        throw new Error('jenlow_api_unavailable');
      return data.session?'confirmed':'email_confirmation_required';
    },
    async signInWithSocial(provider){
      const auth=client();
      if(provider==='apple'&&Platform.OS!=='ios'&&Platform.OS!=='web')
        throw new Error('apple_sign_in_requires_ios');
      const callback=Platform.OS==='web'
        ?'https://network.jenlow.net/auth/callback':
          Linking.createURL('auth/callback',{scheme:'jenlownetwork'});
      const {data,error}=await auth.auth.signInWithOAuth({
        provider,options:{redirectTo:callback,skipBrowserRedirect:Platform.OS!=='web'},
      });
      if(error)throw error;
      if(Platform.OS==='web')return;
      if(!data.url)throw new Error('oauth_url_missing');
      const result=await WebBrowser.openAuthSessionAsync(data.url,callback);
      if(result.type!=='success')throw new Error('sign_in_cancelled');
      const returned=new URL(result.url);
      const oauthError=returned.searchParams.get('error_description')||
        returned.searchParams.get('error');
      if(oauthError)throw new Error(oauthError);
      const code=returned.searchParams.get('code');
      if(!code)throw new Error('oauth_authorization_code_missing');
      const {data:exchanged,error:exchangeError}=await auth.auth.exchangeCodeForSession(code);
      if(exchangeError)throw exchangeError;
      if(!await verify(exchanged.session))
        throw new Error('jenlow_api_unavailable');
    },
    async resetPassword(email){
      const callback=Linking.createURL('auth/callback',{scheme:'jenlownetwork'});
      const {error}=await client().auth.resetPasswordForEmail(
        email.trim().toLowerCase(),{redirectTo:callback});
      if(error)throw error;
    },
    signOut,
  }),[session,initialized,validationError,apiIssue,authFailure,revalidate,noteActivity,verify,signOut]);
  return <Context.Provider value={actions}>{children}</Context.Provider>;
}
export function useAuth(){
  const value=useContext(Context);
  if(!value)throw new Error('AuthProvider missing');
  return value;
}
