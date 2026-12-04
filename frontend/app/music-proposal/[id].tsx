import React,{useEffect,useRef,useState} from 'react';
import {ActivityIndicator,Pressable,Text,View,useWindowDimensions} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {router,useLocalSearchParams} from 'expo-router';
import {usePublication} from '@/lib/api/hooks';
import {useMusicWorkspaces} from '@/domain/musicWorkspace';
import {useAppTheme} from '@/theme/AppTheme';
import {PageHeader} from '@/components/navigation/PageHeader';
import {workspaceCanvas} from '@/theme/workspaceLayout';
import {api} from '@/lib/api/client';
import {Nav} from '@/components/navigation/Nav';

/** Resolve the original from the API, then resume or create the contributor's private draft. */
export default function MusicProposal(){
 const {id}=useLocalSearchParams<{id:string}>();
 const remote=usePublication(id),store=useMusicWorkspaces(),theme=useAppTheme();
 const {width}=useWindowDimensions();
 const started=useRef(false),[error,setError]=useState(''),[attempt,setAttempt]=useState(0);
 const song=remote.item?.type==='music'?remote.item:undefined;
 useEffect(()=>{
  if(!store.ready||remote.state==='loading'||started.current)return;
  if(!song||song.isOwner||!song.audioUrl){setError('Aucun enregistrement accessible pour cette collaboration.');return;}
  started.current=true;
  const existing=store.items.find(p=>p.collaborationSourceId===song.id&&store.roles[p.id]==='owner');
  const open=(workspaceId:string)=>router.replace({pathname:'/music-workspace/[id]',params:{id:workspaceId,tab:'create'}});
  void (async()=>{
   try{
    const sent=await api<{items:{trackPublicationId:string;workspaceId?:string}[]}>('/api/me/music-proposals?role=sent',{auth:'required'});
    if(sent.items.some(p=>p.trackPublicationId===song.id&&p.workspaceId===existing?.id)){
     router.replace({pathname:'/music-proposal-inbox/[id]',params:{id:song.id}});return;
    }
    if(existing){open(existing.id);return;}
    const result=await store.create({title:song.title,originalLanguage:'Non renseignée',collaborationSourceId:song.id,biblePassage:song.biblePassage});
    if(!result)throw Error('Le brouillon n’a pas pu être enregistré.');
    open(result);
   }catch{started.current=false;setError('Le brouillon n’a pas pu être enregistré.');}
  })();
 },[id,store.ready,remote.state,song?.id,attempt]);
 return <SafeAreaView style={{flex:1,backgroundColor:theme.background}}>
  <View style={{...workspaceCanvas(width),paddingTop:12,gap:16}}>
   <PageHeader title="Proposer une collaboration"/>
   {error?<><Text accessibilityRole="alert" style={{color:theme.muted}}>{error}</Text>
    <Pressable onPress={()=>{setError('');started.current=false;setAttempt(n=>n+1);}}><Text style={{color:theme.accent}}>Réessayer</Text></Pressable></>:<ActivityIndicator color={theme.accent}/>}
  </View><Nav/>
 </SafeAreaView>;
}
