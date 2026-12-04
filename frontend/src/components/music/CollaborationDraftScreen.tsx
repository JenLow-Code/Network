import React,{useRef,useState} from 'react';
import {ActivityIndicator,Platform,ScrollView,Text,View,useWindowDimensions} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {router} from 'expo-router';
import {PageHeader} from '@/components/navigation/PageHeader';
import {Nav} from '@/components/navigation/Nav';
import {useAppTheme} from '@/theme/AppTheme';
import {workspaceCanvas} from '@/theme/workspaceLayout';
import {newMusicId,useMusicWorkspaces,type MusicProject,type MusicProjectFile,type MusicAudioMarker} from '@/domain/musicWorkspace';
import {makeWorkingTrack,type WorkingMusicTrack,type WorkingMusicVersion} from '@/domain/musicNext';
import {chooseMusicFile} from '@/domain/musicMedia';
import {saveDraftAudio} from '@/domain/musicLocalStorage';
import {fileAudioDuration} from '@/domain/musicProjectSelectors';
import {validateFinishedMusicFile} from '@/domain/musicPublishing';
import {MusicStudioTransport} from './MusicStudioTransportNext';
import {MusicAudioCapture} from './MusicAudioCapture';
import {CollaborationAction} from './CollaborationAction';
import {ORIGINAL_TRACK,useCollaborationArrangement} from '@/domain/useCollaborationArrangement';

export function CollaborationDraftScreen({project}:{project:MusicProject}){
 const theme=useAppTheme(),{width}=useWindowDimensions(),store=useMusicWorkspaces();
 const arrangement=useCollaborationArrangement(project);
 const [record,setRecord]=useState(false),[unsaved,setUnsaved]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const [position,setPosition]=useState(0),[playback,setPlayback]=useState<{at:number;serial:number}|null>(null),[pause,setPause]=useState(0);
 const startAt=useRef(0),serial=useRef(0),lock=useRef(false);
 const saveVersion=(version:WorkingMusicVersion,files=project.files)=>{
  const old=arrangement.state.versions;
  store.patch(project.id,{files,musicNext:{...arrangement.state,activeVersionId:version.id,versions:old.some(v=>v.id===version.id)?old.map(v=>v.id===version.id?version:v):[...old,version]}});
 };
 const addTake=(localFileId:string,filename:string,durationSeconds?:number,offset=0,markers?:MusicAudioMarker[],title?:string)=>{
  const file:MusicProjectFile={id:newMusicId(),kind:'audio',title:title||filename,sectionIds:[],localFileId,originalFilename:filename,durationSeconds,markers,createdAt:new Date().toISOString()};
  const track={...makeWorkingTrack(file),offsetSeconds:Math.max(0,offset)};
  saveVersion({...arrangement.draft,tracks:[...arrangement.draft.tracks,track]},[...project.files,file]);
 };
 const change=(id:string,value:Partial<WorkingMusicTrack>)=>{
  if(id===ORIGINAL_TRACK||busy||record)return;
  saveVersion({...arrangement.draft,tracks:arrangement.draft.tracks.map(t=>t.id===id?{...t,...value}:t)});
 };
 const remove=(id:string)=>{
  if(id===ORIGINAL_TRACK||busy||record)return;
  saveVersion({...arrangement.draft,tracks:arrangement.draft.tracks.filter(t=>t.id!==id)});
 };
 const importTake=()=>{
  if(Platform.OS!=='web'){setError('L’import audio est disponible dans le navigateur web.');return;}
  chooseMusicFile(file=>{
   const invalid=validateFinishedMusicFile(file);if(invalid){setError(invalid);return;}
   if(lock.current)return;lock.current=true;setBusy(true);setError('');setPause(n=>n+1);
   void (async()=>{
    const duration=await fileAudioDuration(file);
    if(!duration)throw Error('Ce fichier audio ne peut pas être lu.');
    const ref=await saveDraftAudio(file,project.id);
    addTake(ref,file.name,duration,position);
   })().catch(e=>setError(e instanceof Error?e.message:'Import impossible.')).finally(()=>{lock.current=false;setBusy(false);});
  });
 };
 const finish=async(review:boolean)=>{
  if(lock.current||record||unsaved||review&&!arrangement.hasContribution)return;
  lock.current=true;setBusy(true);setError('');setPause(n=>n+1);
  try{
   if(!await store.flush())throw Error('Enregistrement non confirmé. Réessaie.');
   if(review)router.replace({pathname:'/music-proposal-review/[id]',params:{id:project.id}});
   else router.replace('/music-hub');
  }catch(e){setError(e instanceof Error?e.message:'Enregistrement impossible.');}
  finally{lock.current=false;setBusy(false);}
 };
 return <SafeAreaView style={{flex:1,backgroundColor:theme.background}}>
  <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{...workspaceCanvas(width),flexGrow:1,paddingTop:12,paddingBottom:110,gap:12}}>
   <PageHeader title={project.title} onBack={()=>{if(!record&&!unsaved&&!busy)void finish(false);}}/>
   <CollaborationAction title="Enregistrer une prise" disabled={!arrangement.ready||busy||record} onPress={()=>{startAt.current=position;setRecord(true);setError('');}}/>
   <CollaborationAction title="Importer une prise" outline disabled={!arrangement.ready||busy||record} onPress={importTake}/>
   {record?<View style={{gap:10}}>
    <MusicAudioCapture projectId={project.id} timelineStartSeconds={startAt.current} backingPositionSeconds={position}
     onStarted={at=>setPlayback({at:startAt.current+at,serial:++serial.current})} onPaused={()=>setPause(n=>n+1)}
     onDraftChange={setUnsaved} onSaved={(id,name,length,offset,markers,title)=>{addTake(id,name,length,offset,markers,title);setPause(n=>n+1);setUnsaved(false);setRecord(false);}}/>
    <CollaborationAction title="Fermer" outline disabled={unsaved} onPress={()=>{setPause(n=>n+1);setRecord(false);}}/>
   </View>:null}
   {arrangement.ready?<MusicStudioTransport version={arrangement.version} files={arrangement.files} lockedTrackIds={[ORIGINAL_TRACK]}
    onPositionChange={setPosition} onTrackChange={change} onRemoveTrack={remove} onRenameTrack={(id,title)=>change(id,{title})} onEmojiTrack={(id,emoji)=>change(id,{emoji})}
    playbackRequest={playback} pauseRequest={pause}/>:arrangement.error?null:<ActivityIndicator color={theme.accent}/>}
   {error||arrangement.error||store.error?<Text accessibilityRole="alert" style={{color:theme.accent,fontSize:12}}>{error||arrangement.error||store.error}</Text>:null}
   <View style={{flex:1,minHeight:12}}/>
   <CollaborationAction title="Enregistrer comme brouillon" outline disabled={busy||record||unsaved} onPress={()=>void finish(false)}/>
   <CollaborationAction title="Je suis prêt à publier" disabled={!arrangement.ready||!arrangement.hasContribution||busy||record||unsaved} busy={busy} onPress={()=>void finish(true)}/>
  </ScrollView><Nav/>
 </SafeAreaView>;
}
