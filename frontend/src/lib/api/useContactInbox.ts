import {useCallback,useEffect,useRef,useState} from 'react';
import {AppState,Platform} from 'react-native';
import {api,ApiRequestError} from '@/lib/api/client';
import {isRetiredFixture} from '@/lib/api/realRecords';

export type ContactMember={id:string;handle:string;displayName:string;avatarUrl?:string|null;isDemo?:boolean};
export type ContactRelation={id:string;member:ContactMember;status:string;direction:'incoming'|'outgoing'};
type Snapshot={items:ContactRelation[];requests:ContactRelation[]};
type ContactResponse=Snapshot&{viewerProfileId?:string;requestId?:string};
type ContactFailure={code:string;status:number;requestId?:string};
const safeCode=(value:string)=>/^[a-z][a-z0-9_]{0,63}$/.test(value)?value:'contacts_unavailable';
const safeRequestId=(value?:string)=>value&&/^[a-f0-9-]{36}$/i.test(value)?value:undefined;
/** One account-scoped source for the sheet and both notification badges. */
export function useContactInbox(profileId:string|null){
 const [snapshot,setSnapshot]=useState<Snapshot>({items:[],requests:[]});
 const [state,setState]=useState<'loading'|'ready'|'error'>('loading');
 const [refreshing,setRefreshing]=useState(false);
 const [failure,setFailure]=useState<ContactFailure|null>(null);
 const epoch=useRef(0);
 const controller=useRef<AbortController|null>(null);
 const queued=useRef(false);
 const refresh=useCallback(async()=>{
   if(!profileId)return;
   // Focus, drawer opening and manual refresh may overlap. Serialize them
   // instead of repeatedly aborting an authenticated request in progress.
   if(controller.current){queued.current=true;return;}
   const ticket=++epoch.current;
   const abort=new AbortController();controller.current=abort;
   setRefreshing(true);
   try{
     do{
       queued.current=false;
       try{
         const r=await api<ContactResponse>('/api/contacts',{auth:'required',signal:abort.signal});
         if(ticket!==epoch.current||abort.signal.aborted)return;
         if(!r||!Array.isArray(r.items)||!Array.isArray(r.requests))
           throw new ApiRequestError(200,'invalid_contact_response',undefined,r?.requestId);
         if(r.viewerProfileId!==profileId)
           throw new ApiRequestError(200,'contact_identity_mismatch',undefined,r.requestId);
         const valid=(x:ContactRelation)=>!!x?.member?.id&&!!x.member.handle;
         if(!r.items.every(valid)||!r.requests.every(valid))
           throw new ApiRequestError(200,'invalid_contact_snapshot',undefined,r.requestId);
         const items=r.items.filter(x=>!isRetiredFixture(x.member));
         const requests=r.requests.filter(x=>!isRetiredFixture(x.member));
         setSnapshot({items,requests});setFailure(null);setState('ready');
       }catch(e){
         if(ticket!==epoch.current||abort.signal.aborted)return;
         const failure=e instanceof ApiRequestError
           ? {code:safeCode(e.code),status:e.status,requestId:safeRequestId(e.requestId)}
           : {code:'contacts_unavailable',status:0};
         // A transient transport failure does not invalidate a previously
         // confirmed snapshot. An identity or authorization failure does.
         if(failure.status!==0&&failure.status<500)setSnapshot({items:[],requests:[]});
         setFailure(failure);setState('error');
       }
     }while(queued.current&&!abort.signal.aborted&&ticket===epoch.current);
   }finally{
     if(ticket===epoch.current){controller.current=null;setRefreshing(false);}
   }
 },[profileId]);
 useEffect(()=>{
   setSnapshot({items:[],requests:[]});setFailure(null);setState('loading');setRefreshing(false);
   if(!profileId)return;
   void refresh();
   const foreground=()=>AppState.currentState!=='background'&&AppState.currentState!=='inactive'&&
     (Platform.OS!=='web'||typeof document==='undefined'||!document.hidden);
   const timer=setInterval(()=>{if(foreground())void refresh();},30000);
   const sub=AppState.addEventListener('change',next=>{if(next==='active')void refresh();});
   const onVisible=()=>{if(foreground())void refresh();};
   if(Platform.OS==='web'&&typeof document!=='undefined')document.addEventListener('visibilitychange',onVisible);
   return()=>{epoch.current++;controller.current?.abort();controller.current=null;queued.current=false;clearInterval(timer);sub.remove();if(Platform.OS==='web'&&typeof document!=='undefined')document.removeEventListener('visibilitychange',onVisible);};
 },[profileId,refresh]);
 return {...snapshot,state,failure,refreshing,refresh,incoming:snapshot.requests.filter(x=>x.direction==='incoming'&&x.status==='pending')};
}
