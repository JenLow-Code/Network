import {useCallback,useEffect,useRef,useState} from 'react';
import {AppState,Platform} from 'react-native';
import {api} from '@/lib/api/client';
import {isRetiredFixture} from '@/lib/api/realRecords';
import {defaultShortcuts,isShortcutPair,type ShortcutPair,type NotificationCategory} from '@/domain/personalShortcuts';
export type NetworkNotification={id:string;type:string;category:NotificationCategory;sourceId:string;title:string;body:string;createdAt:string;read:boolean;actionable:boolean;relationStatus?:string|null;message?:string|null;talentPublicationId?:string|null;conversationId?:string|null;aspirationId?:string|null;aspirationPublicationId?:string|null;recommendedProfileHandle?:string|null;actor?:{name:string;handle?:string|null;avatarUrl?:string|null}};
type Preferences={shortcuts:ShortcutPair;alerts:Record<NotificationCategory,boolean>};
type Feed={items:NetworkNotification[];unread:number};
export type NetworkConversation={id:string;type:string;title?:string|null;members?:{id:string;displayName?:string;avatarUrl?:string|null;isDemo?:boolean}[];lastMessage?:{preview?:string|null;sentAt?:string|null}|null;lastActivityAt?:string|null;unread:number};
type MessageFeed={items:NetworkConversation[];unread:number};
type PreferencePatch={shortcuts:ShortcutPair}|{alert:{category:NotificationCategory;enabled:boolean}};
/** Server-owned preferences and feed; the enclosing AccountProvider is keyed by verified user ID. */
export function useCommunication(email:string,ready:boolean){
 const [preferences,setPreferences]=useState<Preferences|null>(null);
 const [preferenceError,setPreferenceError]=useState('');
 const [saving,setSaving]=useState(false);
 const [feed,setFeed]=useState<Feed>({items:[],unread:0});
 const [messages,setMessages]=useState<MessageFeed>({items:[],unread:0});
 const [messagesState,setMessagesState]=useState<'loading'|'ready'|'error'>('loading');
 const [feedState,setFeedState]=useState<'loading'|'ready'|'error'>('loading');
 const alive=useRef(false),writeLock=useRef(false),prefEpoch=useRef(0),feedEpoch=useRef(0);
 const feedAbort=useRef<AbortController|null>(null);
 const messageAbort=useRef<AbortController|null>(null),messageEpoch=useRef(0);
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
 const refreshMessages=useCallback(async()=>{
   if(!email||!ready)return;
   const ticket=++messageEpoch.current;messageAbort.current?.abort();
   const controller=new AbortController();messageAbort.current=controller;
   try{
     const result=await api<MessageFeed>('/api/conversations',{auth:'required',signal:controller.signal});
     if(!Array.isArray(result.items)||!Number.isInteger(result.unread))throw Error('invalid_conversations');
     const items=result.items.filter(c=>!isRetiredFixture(c)&&!(c.members||[]).some(isRetiredFixture));
     if(alive.current&&ticket===messageEpoch.current&&!controller.signal.aborted){setMessages({items,unread:items.length===result.items.length?result.unread:items.reduce((sum,c)=>sum+c.unread,0)});setMessagesState('ready');}
   }catch{if(alive.current&&ticket===messageEpoch.current&&!controller.signal.aborted)setMessagesState('error');}
 },[email,ready]);
 const markRead=useCallback(async(id:string)=>{
   const response=await api<{read:boolean}>('/api/notifications/'+encodeURIComponent(id)+'/read',{auth:'required',method:'POST'});
   if(!response.read)throw Error('not_confirmed');
   await refreshFeed();
 },[refreshFeed]);
 useEffect(()=>{
   alive.current=true;
   if(!email||!ready)return()=>{alive.current=false;};
   void loadPreferences();void refreshFeed();void refreshMessages();
   const foreground=()=>AppState.currentState!=='background'&&AppState.currentState!=='inactive'&&(Platform.OS!=='web'||typeof document==='undefined'||!document.hidden);
   const timer=setInterval(()=>{if(foreground()){void refreshFeed();void refreshMessages();}},30000);
   const sub=AppState.addEventListener('change',next=>{if(next==='active'){void loadPreferences();void refreshFeed();void refreshMessages();}});
   const visible=()=>{if(foreground()){void loadPreferences();void refreshFeed();void refreshMessages();}};
   if(Platform.OS==='web'&&typeof document!=='undefined')document.addEventListener('visibilitychange',visible);
   return()=>{alive.current=false;prefEpoch.current++;feedEpoch.current++;feedAbort.current?.abort();messageEpoch.current++;messageAbort.current?.abort();clearInterval(timer);sub.remove();if(Platform.OS==='web'&&typeof document!=='undefined')document.removeEventListener('visibilitychange',visible);};
 },[email,ready,loadPreferences,refreshFeed,refreshMessages]);
 return {preferences,shortcuts:preferences?.shortcuts||defaultShortcuts,preferenceError,saving,loadPreferences,savePreferences,feed,feedState,refreshFeed,markRead,messages,messagesState,refreshMessages};
}
