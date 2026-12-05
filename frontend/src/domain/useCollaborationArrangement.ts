import {useEffect,useMemo,useState} from 'react';
import {Platform} from 'react-native';
import {usePublication} from '@/lib/api/hooks';
import {arrangementClip,getArrangementAudio,publicationSource} from '@/domain/musicArrangementAudio';
import {musicNextState} from '@/domain/musicNext';
import type {WorkingMusicVersion,WorkingMusicTrack} from '@/domain/musicNext';
import type {MusicProject,MusicProjectFile} from '@/domain/musicWorkspace';

export const ORIGINAL_TRACK='collaboration-original';
export function useCollaborationArrangement(project:MusicProject){
 const remote=usePublication(project.collaborationSourceId);
 const source=remote.item?.type==='music'&&!remote.item.isOwner&&remote.item.audioUrl?remote.item:undefined;
 const [duration,setDuration]=useState(0),[failure,setFailure]=useState('');
 useEffect(()=>{
  let live=true;setDuration(0);setFailure('');
  if(!source)return;
  if(Platform.OS!=='web'||typeof AudioContext==='undefined'){setFailure('Le studio multipiste est disponible dans le navigateur web.');return;}
  void (async()=>{
   const blob=await getArrangementAudio(publicationSource(source.id));
   if(!blob)throw Error('Enregistrement original indisponible.');
   const context=new AudioContext();
   try{const buffer=await context.decodeAudioData(await blob.arrayBuffer());if(live)setDuration(buffer.duration);}
   finally{await context.close();}
  })().catch(()=>{if(live)setFailure('Impossible de charger l’enregistrement original.');});
  return()=>{live=false;};
 },[source?.id,source?.audioUrl]);
 const state=musicNextState(project);
 const draft=state.versions.find(v=>v.id===state.activeVersionId)||{id:project.id+'-adaptation',title:project.title,createdAt:project.createdAt,updatedAt:project.updatedAt,tracks:[]};
 const files=useMemo<MusicProjectFile[]>(()=>source&&duration>0?[{id:ORIGINAL_TRACK,kind:'audio',title:source.title,localFileId:publicationSource(source.id),durationSeconds:duration,sectionIds:[],createdAt:project.createdAt},...project.files]:project.files,[source?.id,source?.title,duration,project.files,project.createdAt]);
 const original:WorkingMusicTrack={id:ORIGINAL_TRACK,sourceFileId:ORIGINAL_TRACK,title:source?.title||project.title,muted:false,solo:false,offsetSeconds:0};
 const version:WorkingMusicVersion={...draft,tracks:[original,...draft.tracks]};
 const hasContribution=draft.tracks.some(t=>!t.muted&&project.files.some(f=>f.id===t.sourceFileId&&!!f.localFileId&&arrangementClip(t,f.durationSeconds||0).length>0));
 return {source,files,version,draft,state,hasContribution,ready:!!source&&duration>0&&!failure,error:failure||(remote.state!=='loading'&&!source?'Enregistrement original inaccessible.':'')};
}
