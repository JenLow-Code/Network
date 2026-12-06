import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import {useAuth} from '@/context/AuthProvider';
import {useApp} from '@/context/AppContext';
import {api} from '@/lib/api/client';
import type { MusicNextState } from './musicNext';
import {mergeMusicRevision} from './musicRevisionMerge';
import type {BiblePassage} from './bibleLibrary';
import type { MusicNotationEvent } from './musicNotation';
import type {MusicTempoStatus,MusicScoreInstrument,MusicDrumSamples} from './musicComposition';
import type {MusicTonality} from './musicTonality';

/** Music workspace contracts. Persistence must be provided by an authenticated API. */
export type MusicSection = {
  id: string;
  title: string;
  startSeconds?: number;
  endSeconds?: number;
  notes?: string;
  scoreUrl?: string;
  scoreLocalId?: string;
  scoreFileName?: string;
  instruments?: string[];
};
export type MusicLyric = {
  id: string;
  language: string;
  text: string;
  updatedAt: string;
  origin: 'written' | 'translated';
  sectionId?: string;
};
export type MusicLayer = {
  id: string;
  title: string;
  role: string;
  audioUrl?: string;
  audioMediaId?: string;
  localAudioId?: string;
  contributor: string;
  sectionId?: string;
  createdAt: string;
  /** Actual file length, not an invented timeline. */
  durationSeconds?: number;
};
export type MusicNeed = {
  id: string;
  kind: 'talent' | 'style';
  label: string;
  level?: string;
  sourceLanguage?: string;
  targetLanguage?: string;
  /** Optional local lyric document for a requested translation. */
  sourceFileId?: string;
  /** Empty for the whole song; otherwise the exact requested section. */
  sectionId?: string;
  /** Request brief editable before and after the local selection of audience. */
  description?: string;
  audience?: 'private'|'public'|'contacts'|'direct';
  targetHandle?: string;
  /** References to existing private Capture items, not copies. */
  referenceFileIds?: string[];
};
export type MusicSuggestion = {
  id: string;
  title: string;
  kind: 'track' | 'section' | 'lyrics' | 'style';
  sectionId?: string;
  note: string;
  audioUrl?: string;
  status: 'pending' | 'integrated' | 'archived';
  createdAt: string;
};
export type MusicMessage = { id: string; text: string; createdAt: string; author: string; sectionId?: string };
/** Several arrangements/mixes can coexist without replacing the original song. */
export type MusicVersion = {
  id: string;
  title: string;
  createdAt: string;
  localAudioId?: string;
  audioMediaId?: string;
  audioUrl?: string;
  selectedForPublication: boolean;
  publishedId?: string;
  durationSeconds?: number;
};

/** A document or creative resource, optionally mapped to one or more song sections. */
export type MusicAudioMarker = {
  id: string;
  /** Position relative to the original recording, in seconds. */
  startSeconds: number;
  /** When present and greater than startSeconds, annotates a time range. */
  endSeconds?: number;
  note: string;
  /** Optional pointer to an existing source in Capture; never copies its contents. */
  linkedFileId?: string;
  linkedSectionId?: string;
  /** Exact already-marked lyric excerpt when chosen, not just the parent file. */
  linkedLyricReferenceId?: string;
};
export type MusicLyricReference = {
  id: string;
  sectionId: string;
  /** Text offsets refer to the source lyrics. No generated lyrics or rewrite. */
  start: number;
  end: number;
  text: string;
};
/** Editorial comment pinned to an exact selected lyric range, private in Capture. */
export type MusicLyricComment = {
  id:string;start:number;end:number;text:string;
  comment:string;createdAt:string;
};
export type MusicLyricSegment = { id: string; text: string; sectionIds: string[] };
export type MusicFileRegion = { id: string; sectionId: string; startSeconds: number; endSeconds: number };
export type MusicProjectFile = {
  id: string;
  title: string;
  kind: 'lyrics' | 'audio' | 'track' | 'score' | 'note' | 'idea' | 'document';
  sectionIds: string[];
  /** Original full text; mapped excerpts live in sectionContent. */
  text?: string;
  sectionContent?: Record<string, string>;
  /** Independent editable lyric stanzas. Associating a stanza is optional. */
  lyricSegments?: MusicLyricSegment[];
  /** Optional ranges for audio tracks; segment <-> section mapping without cutting the source file. */
  regions?: MusicFileRegion[];
  markers?: MusicAudioMarker[];
  lyricReferences?: MusicLyricReference[];
  lyricComments?: MusicLyricComment[];
  originalFilename?: string;
  mimeType?: string;
  conversionWarning?: string;
  language?: string;
  /** Links a human translation to its source lyric document without replacing it. */
  translationOfFileId?: string;
  /** A generated WAV associated with, but never replacing, its MIDI source. */
  renderedFromMidiId?:string;
  /** Original musical idea, stored as structured notation, not rendered audio. */
  musicEvents?: MusicNotationEvent[];
  /** Original Audiveris MusicXML to allow faithful later editing/reexport. */
  musicXml?:string;
  /** Independent playable OMR voices/staves; distinct from drum/piano pads. */
  scoreParts?:{id:string;name:string;originalPart:string;
    staff:number;voice:string;clef:'treble'|'bass'|'alto';noteCount:number}[];
  scoreMeasureCount?:number;
  tempoBpm?: number;
  /** Distinguishes a provisional timing coordinate from a musical tempo. */
  scoreTempoStatus?: MusicTempoStatus;
  /** Written-pitch preference; stored MIDI events remain in concert pitch. */
  scoreInstrument?: MusicScoreInstrument;
  scoreTonality?: MusicTonality;
  /** Explicit metre: no measure lines are inferred from the tempo. */
  timeSignatureNumerator?: number;
  timeSignatureDenominator?: number;
  /** What to do when an imported instrument sample ends before a held note. */
  instrumentSampleEndMode?: 'fade'|'repeat'|'slow';
  /** Local monitoring preset, independent from the exported MIDI notes. */
  instrumentTone?: string;
  /** Private audio sample attached to a musical sketch on this device. */
  instrumentSampleLocalId?: string;
  instrumentSampleName?: string;
  instrumentSampleRootMidi?: number;
  /** Exact fundamental in Hz, enabling microtuning correction of transposed samples. */
  instrumentSampleRootHz?: number;
  /** Drum pads use individual one-shot recordings (MIDI percussion key -> local audio).
   * These are sound assignments, not separate tracks; the original MIDI notes
   * retain their standard channel-10 values for portability. */
  drumSamples?: MusicDrumSamples;
  scoreClef?: 'treble'|'bass';
  instrument?: string;
  localFileId?: string;
  externalUrl?: string;
  /** Isolated demo fixture audio key; never used for real user recordings. */
  demoAudioAsset?: string;
  durationSeconds?: number;
  createdAt: string;
  /** Human attribution for a Capture resource, never inferred from a public byline. */
  editedBy?: string;
  editedByHandle?:string;
  editedByAvatarUrl?:string;
  editedByDemo?:boolean;
  editedAt?: string;
};
export type MusicProject = {
  /** New Music UI state, retained alongside legacy versions and files. */
  musicNext?: MusicNextState;
  id: string;
  ownerEmail: string;
  ownerName: string;
  title: string;
  description: string;
  biblePassage?:BiblePassage;
  originalLanguage: string;
  bpm?: number;
  musicalKey?: string;
  musicalMode?: 'majeur' | 'mineur';
  timeSignature?: string;
  instruments: string[];
  musicStyles?: string[];
  versions: MusicVersion[];
  files: MusicProjectFile[];
  coverUrl?: string;
  coverLocalId?: string;
  coverMediaId?: string;
  masterUrl?: string;
  masterMediaId?: string;
  publishedId?: string;
  collaborationSourceId?: string;
  createdAt: string;
  updatedAt: string;
  sections: MusicSection[];
  lyrics: MusicLyric[];
  layers: MusicLayer[];
  needs: MusicNeed[];
  suggestions: MusicSuggestion[];
  messages: MusicMessage[];
  archivedRemoteProposals?: string[];
  /** Private invitation drafts; no invitation is delivered until server integration. */
  shareInvitations?: {
    id:string;targetHandle:string;role:'participant'|'co-owner';
    createdAt:string;status:'local-draft';
  }[];
};

export const newMusicId = () => 'music-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 9);
export const musicStorageKey = (email: string) => 'jenlow.network.music.workspaces.v1.' + (email || 'guest').trim().toLowerCase();
export const LYRIC_TEMPLATE = 'Couplet 1\n\nRefrain\n\nCouplet 2\n\nRefrain\n\nPont\n\nRefrain';

export type NewMusicDraft = { title: string; description?: string; biblePassage?:BiblePassage; originalLanguage: string; collaborationSourceId?:string };
export function makeMusicProject(draft: NewMusicDraft, email: string, name: string): MusicProject {
  const now = new Date().toISOString();
  return {
    id: newMusicId(), title: draft.title.trim(), ownerEmail: email, ownerName: name,
    description: draft.description?.trim() || '', originalLanguage: draft.originalLanguage.trim() || 'Français',
    ...(draft.biblePassage?{biblePassage:draft.biblePassage}:{}),
    ...(draft.collaborationSourceId?{collaborationSourceId:draft.collaborationSourceId}:{}),
    instruments: [], musicStyles: [], versions: [], files: [],
    createdAt: now, updatedAt: now,
    // An idea begins without an imposed structure or invented duration.
    sections: [],
    lyrics: [], layers: [], needs: [], suggestions: [], messages: [],
  };
}
type EditableProject = Partial<Omit<MusicProject, 'id' | 'ownerEmail' | 'ownerName' | 'createdAt'>>;
export type PrivateMusicRole='owner'|'co-owner'|'active'|'passive';
type MusicWorkspaceStore = {
  roles:Record<string,PrivateMusicRole>;
  refresh:()=>Promise<boolean>;
  items: MusicProject[];
  ready: boolean;
  error: string | null;
  create: (draft: NewMusicDraft) => Promise<string | null>;
  flush: () => Promise<boolean>;
  confirmedRevision:(id:string)=>number|undefined;
  pending: boolean;
  patch: (id: string, changes: EditableProject) => void;
  remove: (id: string) => void;
  say: (id: string, text: string) => void;
};

const MusicContext = createContext<MusicWorkspaceStore | null>(null);

type SavedProject={project:MusicProject;revision:number;role:PrivateMusicRole};
const endpoint='/api/music-workspaces';
const saveFailure='Enregistrement non confirmé par le serveur. Ne ferme pas cet éditeur ; réessaie.';
export function MusicWorkspaceProvider({children}:{children:React.ReactNode}){
 const {user}=useAuth();
 const {name}=useApp();
 return <AccountMusicWorkspace key={user?.id||'signed-out'} email={user?.email||''} name={name}>{children}</AccountMusicWorkspace>;
}
function AccountMusicWorkspace({children,email,name}:{children:React.ReactNode;email:string;name:string}){
 const [items,setItems]=useState<MusicProject[]>([]);
 const [ready,setReady]=useState(false);
 const [roles,setRoles]=useState<Record<string,PrivateMusicRole>>({});
 const rolesRef=useRef<Record<string,PrivateMusicRole>>({});
 const updateRoles=(value:Record<string,PrivateMusicRole>)=>{rolesRef.current=value;setRoles(value);};
 const [pending,setPending]=useState(false);
 const [error,setError]=useState<string|null>(null);
 const live=useRef(false);
 const current=useRef<MusicProject[]>([]);
 const revisions=useRef(new Map<string,number>());
 const confirmed=useRef(new Map<string,MusicProject>());
 const dirty=useRef(new Set<string>());
 const queue=useRef<Promise<void>>(Promise.resolve());
 const loadingGeneration=useRef(0);
 const sync=(next:MusicProject[])=>{current.current=next;if(live.current)setItems(next);};
 const refresh=async()=>{
   if(!email||!live.current||dirty.current.size)return false;
   const generation=++loadingGeneration.current;
   try{
     const result=await api<{items:SavedProject[]}>(endpoint,{auth:'required'});
     if(!live.current||generation!==loadingGeneration.current||dirty.current.size)return false;
     const own=result.items.filter(x=>['owner','co-owner','active','passive'].includes(x.role));
     revisions.current=new Map(own.map(x=>[x.project.id,x.revision]));
     confirmed.current=new Map(own.map(x=>[x.project.id,x.project]));
     updateRoles(Object.fromEntries(own.map(x=>[x.project.id,x.role])));
     sync(own.map(x=>x.project));setError(null);return true;
   }catch{if(live.current&&generation===loadingGeneration.current)setError('Le serveur musical est indisponible.');return false;}
   finally{if(live.current&&generation===loadingGeneration.current)setReady(true);}
 };
 useEffect(()=>{
   live.current=true;
   if(!email)setReady(true);
   else void refresh();
   return()=>{live.current=false;loadingGeneration.current++;};
 },[email]);
 const write=()=>{
   if(!live.current)return;
   setPending(true);
   queue.current=queue.current.catch(()=>{}).then(async()=>{
     if(!live.current)return;
     for(const id of Array.from(dirty.current)){
       if(!live.current)return;
       let project=current.current.find(x=>x.id===id);
       let revision=revisions.current.get(id);
       if(!project||revision===undefined)continue;
       try{
         const send=()=>api<SavedProject>(endpoint+'/'+encodeURIComponent(id),{method:'PATCH',auth:'required',body:{revision,project}});
         let saved:SavedProject;
         try{saved=await send();}
         catch(e){
           if((e as {code?:string})?.code!=='music_revision_conflict')throw e;
           const base=confirmed.current.get(id);
           const result=await api<{items:SavedProject[]}>(endpoint,{auth:'required'});
           if(!live.current)return;
           const remote=result.items.find(x=>x.project.id===id);
           const local=current.current.find(x=>x.id===id);
           const merged=base&&local&&remote&&remote.role!=='passive'?mergeMusicRevision(base,local,remote.project):null;
           if(!remote||!merged)throw e;
           project=merged;revision=remote.revision;
           revisions.current.set(id,revision);confirmed.current.set(id,remote.project);
           sync(current.current.map(x=>x.id===id?merged:x));
           // One retry on a verified, non-overlapping merge, never polling.
           saved=await send();
         }
         if(!live.current)return;
         revisions.current.set(id,saved.revision);confirmed.current.set(id,saved.project);
         if(current.current.find(x=>x.id===id)===project){dirty.current.delete(id);sync(current.current.map(x=>x.id===id?saved.project:x));}
       }catch(e){
         if(live.current)setError((e as {code?:string})?.code==='music_revision_conflict'?
           'Ce morceau a changé sur un autre appareil. Tes modifications ne sont pas enregistrées.':saveFailure);
         return;
       }
     }
     if(live.current&&!dirty.current.size)setError(null);
   }).finally(()=>{if(live.current)setPending(dirty.current.size>0);});
 };
 const flush=async()=>{
   if(dirty.current.size)write();
   await queue.current;
   return live.current&&!dirty.current.size;
 };
 const patch:MusicWorkspaceStore['patch']=(id,changes)=>{
   const prior=current.current.find(x=>x.id===id);
   if(!prior||!live.current||!['owner','co-owner','active'].includes(rolesRef.current[id]))return;
   const next={...prior,...changes,id:prior.id,ownerEmail:prior.ownerEmail,ownerName:prior.ownerName,createdAt:prior.createdAt,updatedAt:new Date().toISOString(),
     files:changes.files?changes.files.map(file=>{
       const old=prior.files.find(x=>x.id===file.id);
       return old&&JSON.stringify(old)===JSON.stringify(file)?file:{...file,editedBy:name||prior.ownerName,editedAt:new Date().toISOString()};
     }):prior.files};
   if(JSON.stringify({...next,updatedAt:prior.updatedAt})===JSON.stringify(prior))return;
   loadingGeneration.current++;
   sync(current.current.map(x=>x.id===id?next:x));dirty.current.add(id);write();
 };
 const store:MusicWorkspaceStore={items,ready,error,pending,flush,patch,roles,refresh,confirmedRevision:id=>revisions.current.get(id),
   create:async draft=>{
     if(!live.current||!ready||!email||!draft.title.trim())return null;
     try{
       const saved=await api<SavedProject>(endpoint,{method:'POST',auth:'required',body:{project:makeMusicProject(draft,email,name)}});
       if(!live.current)return null;
       loadingGeneration.current++;
       revisions.current.set(saved.project.id,saved.revision);confirmed.current.set(saved.project.id,saved.project);
       updateRoles({...rolesRef.current,[saved.project.id]:saved.role});
       sync([saved.project,...current.current]);return saved.project.id;
     }catch{if(live.current)setError('La création du morceau n’a pas été confirmée.');return null;}
   },
   remove:id=>{
     void (async()=>{
       if(rolesRef.current[id]!=='owner'||!await flush())return;
       const revision=revisions.current.get(id);if(revision===undefined)return;
       try{
         await api(endpoint+'/'+encodeURIComponent(id),{method:'DELETE',auth:'required',body:{revision}});
         if(live.current){loadingGeneration.current++;revisions.current.delete(id);confirmed.current.delete(id);sync(current.current.filter(x=>x.id!==id));}
       }catch{if(live.current)setError('La suppression du morceau n’a pas été confirmée.');}
     })();
   },
   say:(id,text)=>{
     const project=current.current.find(x=>x.id===id);
     if(project&&text.trim())patch(id,{messages:[...project.messages,{id:newMusicId(),text:text.trim(),author:name,createdAt:new Date().toISOString()}]});
   }
 };
 return <MusicContext.Provider value={store}>{children}</MusicContext.Provider>;
}
export function useMusicWorkspaces(): MusicWorkspaceStore {
  const context = useContext(MusicContext);
  if (!context) throw new Error('MusicWorkspaceProvider missing');
  return context;
}
