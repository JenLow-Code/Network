import React,{useEffect,useRef,useState} from 'react';
import {ActivityIndicator,ScrollView,Text,useWindowDimensions,View} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {router,useLocalSearchParams} from 'expo-router';
import {useMusicWorkspaces,type MusicProject} from '@/domain/musicWorkspace';
import {useCollaborationArrangement} from '@/domain/useCollaborationArrangement';
import {renderReviewedMix} from '@/domain/musicArrangementAudio';
import {api,apiBinary} from '@/lib/api/client';
import {transferMusicFile} from '@/domain/musicTransfers';
import {PageHeader} from '@/components/navigation/PageHeader';
import {Nav} from '@/components/navigation/Nav';
import {useAppTheme} from '@/theme/AppTheme';
import {workspaceCanvas} from '@/theme/workspaceLayout';
import {MusicAudioPreview} from '@/components/music/MusicAudioPreview';
import {CollaborationAction} from '@/components/music/CollaborationAction';

export default function MusicProposalReview(){
 const {id}=useLocalSearchParams<{id:string}>();
 const store=useMusicWorkspaces(),theme=useAppTheme();
 const project=store.items.find(p=>p.id===id&&p.collaborationSourceId&&store.roles[p.id]==='owner');
 if(project)return <Review key={project.id} project={project}/>;
 return <SafeAreaView style={{flex:1,backgroundColor:theme.background}}><View style={{padding:20,gap:12}}><PageHeader onBack={()=>router.replace('/music-hub')}/>{store.ready?<Text style={{color:theme.muted}}>Brouillon inaccessible.</Text>:<ActivityIndicator color={theme.accent}/>}</View><Nav/></SafeAreaView>;
}
function Review({project}:{project:MusicProject}){
 const theme=useAppTheme(),{width}=useWindowDimensions(),store=useMusicWorkspaces(),arrangement=useCollaborationArrangement(project);
 const [mix,setMix]=useState<{blob:Blob;uri:string;revision:number}|null>(null);
 const [error,setError]=useState(''),[busy,setBusy]=useState(false),[attempt,setAttempt]=useState(0);
 const lock=useRef(false);
 const revision=store.confirmedRevision(project.id);
 useEffect(()=>{
  if(!arrangement.ready||!arrangement.hasContribution||!revision)return;
  let live=true,uri:string|undefined;
  setMix(null);setError('');
  void renderReviewedMix(arrangement.version,arrangement.files).then(blob=>{
   if(!live)return;
   uri=URL.createObjectURL(blob);setMix({blob,uri,revision});
  }).catch(e=>{if(live)setError(e instanceof Error?e.message:'Mix indisponible.');});
  return()=>{live=false;if(uri)URL.revokeObjectURL(uri);};
 },[arrangement.ready,arrangement.hasContribution,revision,attempt]);
 const back=()=>router.replace({pathname:'/music-workspace/[id]',params:{id:project.id,tab:'create'}});
 const send=async()=>{
  if(!mix||lock.current||!project.collaborationSourceId)return;
  lock.current=true;setBusy(true);setError('');
  try{
   if(!await store.flush()||store.confirmedRevision(project.id)!==mix.revision)throw Error('Le brouillon a changé. Réécoute la dernière version.');
   const query=new URLSearchParams({workspaceId:project.id,revision:String(mix.revision)});
   let result:{proposal?:{id:string;status:string}};
   if(mix.blob.size>100_000_000){
    const uploaded=await transferMusicFile(mix.blob,'audio/wav','proposal',project.collaborationSourceId);
    query.set('transferId',uploaded.uploadId);
    result=await api('/api/music/'+project.collaborationSourceId+'/proposals?'+query,{method:'POST',auth:'required',body:{}});
   }else{
    const response=await apiBinary('/api/music/'+project.collaborationSourceId+'/proposals?'+query,{method:'POST',body:mix.blob,contentType:'audio/wav'});
    result=await response.json();
   }
   if(!result.proposal?.id||!['submitted','accepted','rejected'].includes(result.proposal.status))throw Error('Envoi non confirmé.');
   router.replace('/music-hub');
  }catch(e){setError(e instanceof Error?e.message:'Envoi non confirmé.');}
  finally{lock.current=false;setBusy(false);}
 };
 return <SafeAreaView style={{flex:1,backgroundColor:theme.background}}>
  <ScrollView contentContainerStyle={{...workspaceCanvas(width),flexGrow:1,paddingTop:12,paddingBottom:110,gap:18}}>
   <PageHeader title={project.title} onBack={back}/>
   {mix?<MusicAudioPreview source={{audioUrl:mix.uri}} captureStyle/>:!error&&!arrangement.error&&arrangement.hasContribution?<ActivityIndicator color={theme.accent}/>:null}
   {error||arrangement.error?<><Text accessibilityRole="alert" style={{color:theme.accent}}>{error||arrangement.error}</Text>{!mix&&arrangement.ready?<CollaborationAction title="Réessayer" outline onPress={()=>setAttempt(n=>n+1)}/>:null}</>:null}
   {!arrangement.hasContribution?<Text accessibilityRole="alert" style={{color:theme.muted}}>Ajoute une prise avant d’envoyer ta proposition.</Text>:null}
   <View style={{flex:1,minHeight:20}}/>
   <CollaborationAction title="Revenir à ma création" outline disabled={busy} onPress={back}/>
   <CollaborationAction title="Envoyer ma proposition" disabled={!mix||busy||mix.revision!==revision} busy={busy} onPress={()=>void send()}/>
  </ScrollView><Nav/>
 </SafeAreaView>;
}
