import {useCallback,useEffect,useRef,useState} from 'react';
import {AppState,Platform} from 'react-native';
import {api} from '@/lib/api/client';
import {isRetiredFixture} from '@/lib/api/realRecords';

export type ContactMember={id:string;handle:string;displayName:string;avatarUrl?:string|null;isDemo?:boolean};
export type ContactRelation={id:string;member:ContactMember;status:string;direction:'incoming'|'outgoing'};
type Snapshot={items:ContactRelation[];requests:ContactRelation[]};
type ContactResponse=Snapshot&{viewerProfileId?:string};
/** One account-scoped source for the sheet and both notification badges. */
export function useContactInbox(profileId:string|null){
 const [snapshot,setSnapshot]=useState<Snapshot>({items:[],requests:[]});
 const [state,setState]=useState<'loading'|'ready'|'error'>('loading');
 const [refreshing,setRefreshing]=useState(false);
 const epoch=useRef(0);
 const controller=useRef<AbortController|null>(null);
 const refresh=useCallback(async()=>{
   if(!profileId)return;
   const ticket=++epoch.current;
   controller.current?.abort();
   const abort=new AbortController();controller.current=abort;
   setRefreshing(true);
   try{
     const r=await api<ContactResponse>('/api/contacts',{auth:'required',signal:abort.signal});
     if(ticket!==epoch.current||abort.signal.aborted)return;
     if(!Array.isArray(r.items)||!Array.isArray(r.requests)||
       (r.viewerProfileId!==undefined&&r.viewerProfileId!==profileId))throw Error('contact_identity_mismatch');
     const valid=(x:ContactRelation)=>!!x.member?.id&&!!x.member.handle&&!isRetiredFixture(x.member);
     const items=r.items.filter(valid),requests=r.requests.filter(valid);
     if(items.length!==r.items.length||requests.length!==r.requests.length)throw Error('invalid_contact_snapshot');
     setSnapshot({items,requests});setState('ready');
   }catch{if(ticket===epoch.current&&!abort.signal.aborted){setSnapshot({items:[],requests:[]});setState('error');}}
   finally{if(ticket===epoch.current)setRefreshing(false);}
 },[profileId]);
 useEffect(()=>{
   setSnapshot({items:[],requests:[]});setState('loading');setRefreshing(false);
   if(!profileId)return;
   void refresh();
   const foreground=()=>AppState.currentState!=='background'&&AppState.currentState!=='inactive'&&
     (Platform.OS!=='web'||typeof document==='undefined'||!document.hidden);
   const timer=setInterval(()=>{if(foreground())void refresh();},30000);
   const sub=AppState.addEventListener('change',next=>{if(next==='active')void refresh();});
   const onVisible=()=>{if(foreground())void refresh();};
   if(Platform.OS==='web'&&typeof document!=='undefined')document.addEventListener('visibilitychange',onVisible);
   return()=>{epoch.current++;controller.current?.abort();clearInterval(timer);sub.remove();if(Platform.OS==='web'&&typeof document!=='undefined')document.removeEventListener('visibilitychange',onVisible);};
 },[profileId,refresh]);
 return {...snapshot,state,refreshing,refresh,incoming:snapshot.requests.filter(x=>x.direction==='incoming'&&x.status==='pending')};
}
