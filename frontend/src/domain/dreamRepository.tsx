import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import {Alert,Platform} from 'react-native';
import {useAuth} from '@/context/AuthProvider';
import {api} from '@/lib/api/client';
import {growthResourceEvents} from './growthTimeline';
import {rememberFoundNeeds} from './dreamResourceRecovery';
import {habitDayKey} from './habitProgress';
import {flowerPublicationSnapshot} from './flowerMoments';
import type { DreamEntry, DreamBlock, DreamResource, DreamHabit, DreamMilestone, FlowerDraft } from './dreamWorkspace';

type Repo = {
  items: DreamEntry[];
  /** True when the availability state is known. */
  ready: boolean;
  storageError: string | null;
  /** Durable, confirmed creation for screens that immediately navigate away. */
  createPersisted: (data: { title: string; summary: string; image: string; needs: string[] }) => Promise<string>;
  /** Saves a new cover only if the account workspace confirms the write. */
  setCoverImage: (dreamId: string, image: string) => Promise<void>;
  flush: () => Promise<boolean>;
  refreshAspiration: (id:string) => Promise<void>;
  personalHabits: DreamHabit[];
  setPersonalHabits: (habits: DreamHabit[]) => void;
  detachHabit: (dreamId: string, habitId: string) => void;
  create: (data: { title: string; summary: string; image: string; needs: string[] }) => string;
  update: (
    id: string,
    field: 'summary' | 'image' | 'needs' | 'motivation' | 'goalDate' | 'resolvedNeeds' | 'paused',
    value: string | string[] | boolean,
  ) => void;
  add: (id: string, text: string, kind: 'notes' | 'additions') => void;
  setFlowerDraft: (id: string, draft: FlowerDraft) => void;
  /** Add only server-verified accepted names to the current unpublished draft. */
  setFlowerVerifiedTalentNames: (id: string, names: Record<string, string>) => void;
  /** Irreversible transition; achievement can precede the public testimony. */
  confirmFlower: (id: string, achievedOn: string) => Promise<void>;
  advance: (id: string) => Promise<void>;
  complete: (
    id: string,
    comment: string,
    mediaType: 'audio' | 'photo' | 'video' | 'text',
    mediaUrl?: string,
  ) => Promise<void>;
  patch: (id: string, changes: Partial<DreamEntry>) => void;
  appendBlock: (id: string, block: DreamBlock) => void;
  saveInspiration: (id: string, block: DreamBlock) => Promise<void>;
  setResources: (id: string, resources: DreamResource[]) => void;
  setHabits: (id: string, habits: DreamHabit[]) => void;
  saveGrowthLog: (dreamId: string, log: DreamMilestone) => Promise<void>;
  freeze: (dreamId: string, until: string) => Promise<void>;
  resume: (dreamId: string) => Promise<void>;
  transitionToGrowth: (id: string) => void;
  /** Explicit calendar confirmation records the date and starts Growth atomically. */
  setGoalAndGrow: (id: string, date: string) => Promise<void>;
  remove: (id: string) => Promise<void>;
};
const Context = createContext<Repo | null>(null);
// The server owns every aspiration; private documents never enter the publication feed.
type Saved={dream:DreamEntry;revision:number};
const endpoint='/api/aspirations';
const message=(e:unknown)=>{const code=(e as {code?:string})?.code;return code==='revision_conflict'?'Cette aspiration a changé sur un autre appareil. Recharge avant de modifier.':code==='active_aspiration_need_invitation'?'Retire ou annule les invitations actives avant de modifier ce besoin.':code==='invalid_aspiration_resources'?'Les ressources ne sont pas valides.':code==='unresolved_resources'?'Confirme toutes les ressources nécessaires avant de passer à la Croissance.':code==='invalid_visibility'?'La Germination et la Croissance restent publiques.':code==='invalid_goal_date'?'Choisis une date d’objectif future.':code==='profile_private'?'Rends ton profil visible avant de publier.':code==='aspiration_frozen'?'Cette aspiration est congelée. Reprends-la avant de la modifier.':code==='growth_log_locked'?'Cette feuille ne peut plus être modifiée après 24 heures.':code==='pause_limit'?'Cette aspiration a déjà été congelée trois fois.':code==='invalid_pause'?'Cette date de congélation n’est pas valide.':code==='body_too_large'||code==='aspiration_too_large'?'Cette aspiration contient trop de données ou de médias.':code==='invalid_publication_link'||code==='invalid_publication'?'Le contenu ou le média ne peut pas être enregistré.':'Enregistrement non confirmé. Réessaie avant de quitter.';};
export const dreamStorageKey = (email: string) => 'jenlow.network.demo.dream.workspace.v1.' + (email || 'guest').toLowerCase();
export function DreamProvider({children}:{children:React.ReactNode}){
 const {user}=useAuth();
 return <AccountDreams key={user?.id||'signed-out'} enabled={!!user}>{children}</AccountDreams>;
}
function AccountDreams({children,enabled}:{children:React.ReactNode;enabled:boolean}){
 const [items,setItems]=useState<DreamEntry[]>([]),[ready,setReady]=useState(false),[storageError,setError]=useState<string|null>(null);
 const live=useRef(false),current=useRef<DreamEntry[]>([]),revisions=useRef(new Map<string,number>()),dirty=useRef(new Set<string>()),queue=useRef<Promise<void>>(Promise.resolve());
 const sync=(next:DreamEntry[])=>{current.current=next;if(live.current)setItems(next);};
 const notify=(e:unknown)=>{const m=message(e);if(live.current){setError(m);if(Platform.OS==='web'&&typeof window!=='undefined')window.alert(m);else Alert.alert('Aspiration',m);}return new Error(m);};
 useEffect(()=>{live.current=true;let active=true;
  if(!enabled){setReady(true);return()=>{active=false;live.current=false;};}
  void api<{items:Saved[]}>(endpoint,{auth:'required'}).then(r=>{if(active){revisions.current=new Map(r.items.map(x=>[x.dream.id,x.revision]));sync(r.items.map(x=>x.dream));}}).catch(()=>{if(active)setError('Le serveur des aspirations est indisponible.');}).finally(()=>{if(active)setReady(true);});
  return()=>{active=false;live.current=false;};
 },[enabled]);
 const get=(id:string)=>{const d=current.current.find(x=>x.id===id);if(!d||!live.current)throw Error('Aspiration indisponible.');return d;};
 const write=()=>{queue.current=queue.current.catch(()=>{}).then(async()=>{
  for(const id of Array.from(dirty.current)){
   if(!live.current)return;
   const d=current.current.find(x=>x.id===id),revision=revisions.current.get(id);if(!d||revision===undefined)continue;
   try{const r=await api<Saved>(endpoint+'/'+encodeURIComponent(id),{method:'PATCH',auth:'required',body:{revision,dream:d}});if(!live.current)return;revisions.current.set(id,r.revision);
    if(current.current.find(x=>x.id===id)===d){dirty.current.delete(id);sync(current.current.map(x=>x.id===id?r.dream:x));}
   }catch(e){if(live.current)setError(message(e));return;}
  }
  if(live.current&&!dirty.current.size)setError(null);
 });};
 const flush=async()=>{if(dirty.current.size)write();await queue.current;return live.current&&!dirty.current.size;};
 const patch:Repo['patch']=(id,changes)=>{const d=get(id);sync(current.current.map(x=>x.id===id?{...d,...changes,id:d.id}:x));dirty.current.add(id);write();};
 // Phase changes and deletion only update the UI after the server confirms the transaction.
 const critical=async(id:string,change:(d:DreamEntry)=>Partial<DreamEntry>)=>{
  if(!await flush())throw notify(new Error('save_failed'));
  const d=get(id),revision=revisions.current.get(id);if(revision===undefined)throw notify(new Error('save_failed'));
  try{const r=await api<Saved>(endpoint+'/'+encodeURIComponent(id),{method:'PATCH',auth:'required',body:{revision,dream:{...d,...change(d)}}});if(!live.current)throw Error('Compte modifié.');revisions.current.set(id,r.revision);sync(current.current.map(x=>x.id===id?r.dream:x));setError(null);}
  catch(e){throw notify(e);}
 };
 const refreshAspiration:Repo['refreshAspiration']=async id=>{
  if(!await flush())throw Error('Enregistrement non confirmé.');
  const before=revisions.current.get(id);if(before===undefined)return;
  const r=await api<Saved>(endpoint+'/'+encodeURIComponent(id),{auth:'required'});
  if(!live.current||dirty.current.has(id)||revisions.current.get(id)!==before)return;
  revisions.current.set(id,r.revision);
  if(JSON.stringify(get(id))!==JSON.stringify(r.dream))sync(current.current.map(x=>x.id===id?r.dream:x));
 };
 const createPersisted:Repo['createPersisted']=async data=>{try{const r=await api<Saved>(endpoint,{method:'POST',auth:'required',body:data});if(!live.current)throw Error('Compte modifié.');revisions.current.set(r.dream.id,r.revision);sync([r.dream,...current.current]);setError(null);return r.dream.id;}catch(e){throw new Error(message(e));}};
 const setResources:Repo['setResources']=(id,resources)=>{const d=get(id);const now=new Date().toISOString();const next=resources.map(r=>({...r,addedAt:r.addedAt||now,...(r.category==='person'?(()=>{const old=d.resources?.find(x=>x.id===r.id);return {confirmed:!!old?.confirmed,acceptedPersonName:old?.acceptedPersonName,personId:old?.personId,serverNeedId:old?.serverNeedId};})():{})}));const events=d.phase==='Croissance'?growthResourceEvents(d.resources||[],next).map((e,i)=>({...e,id:'event-'+now+'-'+i})):[];patch(id,{resources:next,needs:next.filter(r=>!r.confirmed).map(r=>r.title),foundNeedHistory:rememberFoundNeeds(d.foundNeedHistory,next),growthEvents:[...(d.growthEvents||[]),...events]});};
 const store:Repo={
  items,ready,storageError,flush,refreshAspiration,personalHabits:[],
  createPersisted,create:()=>{throw Error('Utilise createPersisted pour créer une aspiration.');},
  setCoverImage:(id,image)=>critical(id,()=>({image})),
  setPersonalHabits:()=>{throw Error('Les habitudes personnelles ne sont pas connectées.');},
  detachHabit:(id,habitId)=>patch(id,{habits:(get(id).habits||[]).filter(h=>h.id!==habitId)}),
  update:(id,field,value)=>patch(id,{[field]:value}),
  add:(id,text,kind)=>patch(id,{[kind]:[...(get(id)[kind]||[]),text]}),
  setFlowerDraft:(id,draft)=>patch(id,{flowerDraft:draft}),
  setFlowerVerifiedTalentNames:()=>{/* participant identities require their dedicated verified membership service */},
  confirmFlower:(id,achievedOn)=>critical(id,d=>{if(d.phase!=='Croissance')throw Error('Phase invalide');return {phase:'Témoignage',flowerStartedAt:new Date().toISOString(),flowerDraft:{...(d.flowerDraft||{story:'',attachments:[]}),achievedOn},visibility:'private'};}),
  advance:(id)=>critical(id,d=>{if(d.phase!=='Rêve')throw Error('Phase invalide');return {phase:'Initiation',visibility:'public'};}),
  complete:(id,comment,mediaType,mediaUrl)=>critical(id,d=>{
   const f=d.flowerDraft,photo=f?.attachments.find(x=>x.kind==='photo');if(!f?.achievedOn||!photo||!comment.trim())throw Error('Date, photographie et histoire requises.');
   const highlights=flowerPublicationSnapshot(d);
   return {visibility:'public',fruitAt:new Date().toISOString(),resultImage:photo.uri,testimony:{comment,mediaType,mediaUrl,mediaItems:f.attachments,highlights,inspirationHighlights:(d.blocks||[]).filter(b=>f.inspirationIds?.includes(b.id)),date:f.achievedOn,publishedAt:new Date().toISOString()}};
  }),
  saveInspiration:(id,block)=>critical(id,d=>{const blocks=d.blocks||[];return {blocks:blocks.some(b=>b.id===block.id)?blocks.map(b=>b.id===block.id?block:b):[...blocks,block]};}),
  patch,appendBlock:(id,block)=>patch(id,{blocks:[...(get(id).blocks||[]),block]}),setResources,
  setHabits:(id,habits)=>patch(id,{habits}),
  saveGrowthLog:(id,log)=>critical(id,d=>{const logs=d.milestones||[];const saved={...log,shareRequested:!!log.shareRequested,publicationState:log.shareRequested?'published' as const:undefined};return {milestones:logs.some(l=>l.id===log.id)?logs.map(l=>l.id===log.id?saved:l):[...logs,saved]};}),
  freeze:(id,until)=>critical(id,d=>({paused:true,pauseUntil:until,pauseCount:(d.pauseCount||0)+1})),
  resume:(id)=>critical(id,()=>({paused:false,pauseUntil:undefined})),
  transitionToGrowth:(id)=>{const date=get(id).goalDate;if(date)void store.setGoalAndGrow(id,date).catch(()=>{});},
  setGoalAndGrow:(id,date)=>critical(id,d=>{if(d.phase!=='Initiation')throw Error('Phase invalide');return {phase:'Croissance',goalDate:date,growthStartedAt:habitDayKey(new Date()),visibility:'public'};}),
  remove:async id=>{if(!await flush())throw notify(new Error('save_failed'));try{const revision=revisions.current.get(id);await api(endpoint+'/'+encodeURIComponent(id),{method:'DELETE',auth:'required',body:{revision}});if(live.current){revisions.current.delete(id);sync(current.current.filter(d=>d.id!==id));setError(null);}}catch(e){throw notify(e);}}
 };
 return <Context.Provider value={store}>{children}</Context.Provider>;
}
export function useDreams(){const ctx=useContext(Context);if(!ctx)throw new Error('DreamProvider is required');return ctx;}
