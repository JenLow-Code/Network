import {useCallback,useEffect,useRef,useState} from 'react';
import {AppState,Platform} from 'react-native';
import {api} from '@/lib/api/client';
import {defaultShortcuts,isShortcutPair,type ShortcutPair,type NotificationCategory} from '@/domain/personalShortcuts';
export type NetworkNotification={id:string;type:string;category:NotificationCategory;sourceId:string;title:string;body:string;createdAt:string;read:boolean;actionable:boolean;relationStatus?:string|null;actor?:{name:string;handle?:string|null;avatarUrl?:string|null}};
type Preferences={shortcuts:ShortcutPair;alerts:Record<NotificationCategory,boolean>};
type Feed={items:NetworkNotification[];unread:number};
type PreferencePatch={shortcuts:ShortcutPair}|{alert:{category:NotificationCategory;enabled:boolean}};
/** Server-owned preferences and feed; the enclosing AccountProvider is keyed by verified user ID. */
export function useCommunication(email:string,ready:boolean){
 const [preferences,setPreferences]=useState<Preferences|null>(null);
 const [preferenceError,setPreferenceError]=useState('');
 const [saving,setSaving]=useState(false);
 const [feed,setFeed]=useState<Feed>({items:[],unread:0});
 const [feedState,setFeedState]=useState<'loading'|'ready'|'error'>('loading');
 const alive=useRef(false),writeLock=useRef(false),prefEpoch=useRef(0),feedEpoch=useRef(0);
 const feedAbort=useRef<AbortController|null>(null);
 const loadPreferences=useCallback(async()=>{
   if(!email||!ready||writeLock.current)return;
   const ticket=++prefEpoch.current;
   try{
     const result=await api<Preferences>('/api/me/preferences',{auth:'required'});
     if(!isShortcutPair(result.shortcuts)||!result.alerts)throw Error('invalid_preferences');
     if(alive.current&&ticket===prefEpoch.current){setPreferences(result);setPreferenceError('');}
   }catch{if(alive.current&&ticket===prefEpoch.current)setPreferenceError('Préférences indisponibles. Réessaie.');}
 },[email,ready]);
 const savePreferences=useCallback(async(patch:PreferencePatch)=>{
   if(!email||!ready||writeLock.current||!preferences)return false;
   writeLock.current=true;const ticket=++prefEpoch.current;setSaving(true);setPreferenceError('');
   try{
     const result=await api<Preferences>('/api/me/preferences',{auth:'required',method:'PATCH',body:patch});
     if(!isShortcutPair(result.shortcuts)||!result.alerts)throw Error('invalid_preferences');
     if(!alive.current||ticket!==prefEpoch.current)return false;
     setPreferences(result);return true;
   }catch{if(alive.current&&ticket===prefEpoch.current)setPreferenceError('Modification non confirmée. Réessaie.');return false;}
   finally{writeLock.current=false;if(alive.current&&ticket===prefEpoch.current)setSaving(false);}
 },[email,ready,preferences]);
 const refreshFeed=useCallback(async()=>{
   if(!email||!ready)return;
   const ticket=++feedEpoch.current;feedAbort.current?.abort();
   const controller=new AbortController();feedAbort.current=controller;
   try{
     const result=await api<Feed>('/api/notifications',{auth:'required',signal:controller.signal});
     if(!Array.isArray(result.items)||!Number.isInteger(result.unread))throw Error('invalid_feed');
     if(alive.current&&ticket===feedEpoch.current&&!controller.signal.aborted){setFeed(result);setFeedState('ready');}
   }catch{if(alive.current&&ticket===feedEpoch.current&&!controller.signal.aborted)setFeedState('error');}
 },[email,ready]);
 const markRead=useCallback(async(id:string)=>{
   const response=await api<{read:boolean}>('/api/notifications/'+encodeURIComponent(id)+'/read',{auth:'required',method:'POST'});
   if(!response.read)throw Error('not_confirmed');
   await refreshFeed();
 },[refreshFeed]);
 useEffect(()=>{
   alive.current=true;
   if(!email||!ready)return()=>{alive.current=false;};
   void loadPreferences();void refreshFeed();
   const foreground=()=>AppState.currentState!=='background'&&AppState.currentState!=='inactive'&&(Platform.OS!=='web'||typeof document==='undefined'||!document.hidden);
   const timer=setInterval(()=>{if(foreground())void refreshFeed();},30000);
   const sub=AppState.addEventListener('change',next=>{if(next==='active'){void loadPreferences();void refreshFeed();}});
   const visible=()=>{if(foreground()){void loadPreferences();void refreshFeed();}};
   if(Platform.OS==='web'&&typeof document!=='undefined')document.addEventListener('visibilitychange',visible);
   return()=>{alive.current=false;prefEpoch.current++;feedEpoch.current++;feedAbort.current?.abort();clearInterval(timer);sub.remove();if(Platform.OS==='web'&&typeof document!=='undefined')document.removeEventListener('visibilitychange',visible);};
 },[email,ready,loadPreferences,refreshFeed]);
 return {preferences,shortcuts:preferences?.shortcuts||defaultShortcuts,preferenceError,saving,loadPreferences,savePreferences,feed,feedState,refreshFeed,markRead};
}
