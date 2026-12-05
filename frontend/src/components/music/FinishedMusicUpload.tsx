import React,{useRef,useState} from 'react';
import {ActivityIndicator,Alert,Platform,Pressable,ScrollView,Text,View,useWindowDimensions} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {router} from 'expo-router';
import {Ionicons} from '@expo/vector-icons';
import {PageHeader} from '@/components/navigation/PageHeader';
import {Nav} from '@/components/navigation/Nav';
import {useAppTheme} from '@/theme/AppTheme';
import {workspaceCanvas} from '@/theme/workspaceLayout';
import {MusicBibleReference} from './MusicBibleReference';
import {MusicAudioImportField} from './MusicAudioImportField';
import {MusicPublicationField} from './MusicPublicationField';
import {chooseMusicFile} from '@/domain/musicMedia';
import {LEGACY_AUDIO_BYTES,musicAudioMime,transferMusicFile} from '@/domain/musicTransfers';
import {newMusicId} from '@/domain/musicWorkspace';
import {canPublishFinishedMusic,validateFinishedMusicFile} from '@/domain/musicPublishing';
import type {BiblePassage} from '@/domain/bibleLibrary';
import {api,apiBinary,ApiRequestError} from '@/lib/api/client';
import {useApp} from '@/context/AppContext';

/** One publication form for completed recordings and official external links. */
export function FinishedMusicUpload(){
 const theme=useAppTheme(),{width}=useWindowDimensions(),app=useApp();
 const [title,setTitle]=useState(''),[creator,setCreator]=useState(app.name),[source,setSource]=useState('');
 const [audio,setAudio]=useState<File|null>(null);
 const [passage,setPassage]=useState<BiblePassage>();
 const [busy,setBusy]=useState(false),[error,setError]=useState('');
 const requestId=useRef(newMusicId());
 const submitting=useRef(false);
 const choose=()=>{
  if(Platform.OS!=='web'||typeof document==='undefined'){setError('L’import nécessite actuellement le navigateur web.');return;}
  chooseMusicFile(file=>{
   const invalid=validateFinishedMusicFile(file);
   if(invalid){setError(invalid);return;}
   requestId.current=newMusicId();setAudio(file);setError('');
  });
 };
 const canPublish=canPublishFinishedMusic({title,creator,source,hasAudio:!!audio,busy});
 const submit=async()=>{
  if(!canPublish||submitting.current)return;
  submitting.current=true;setBusy(true);setError('');
  try{
   const metadata={title:title.trim(),creator:creator.trim(),source:source.trim(),rightsConfirmed:true,biblePassage:passage};
   let result:{item?:{id?:string}};
   if(audio&&audio.size>LEGACY_AUDIO_BYTES){
    const uploaded=await transferMusicFile(audio,musicAudioMime(audio),'publication');
    result=await api('/api/music/posts',{method:'POST',auth:'required',body:{...metadata,transferId:uploaded.uploadId}});
   }else if(audio){
    const form=new FormData();
    form.append('audio',audio,audio.name);
    form.append('uploadId',requestId.current);
    form.append('title',metadata.title);
    form.append('creator',metadata.creator);
    if(metadata.source)form.append('source',metadata.source);
    form.append('rightsConfirmed','true');
    if(passage)form.append('biblePassage',JSON.stringify(passage));
    const response=await apiBinary('/api/music/posts',{method:'POST',body:form});
    result=await response.json();
   }else result=await api('/api/music/posts',{method:'POST',auth:'required',body:metadata});
   if(!result.item?.id)throw Error('Publication non confirmée.');
   router.replace('/music-hub');
  }catch(e){
   setError(e instanceof ApiRequestError?(e.code==='profile_private'?'Rends ton profil visible pour publier.':'La publication n’a pas été confirmée ('+e.code+').'):e instanceof Error?e.message:'Publication non confirmée.');
  }finally{submitting.current=false;setBusy(false);}
 };
 const publish=()=>{
  if(!canPublish||submitting.current)return;
  const notice='Confirme que tu disposes des droits nécessaires pour publier cette musique et que les crédits requis sont respectés.';
  if(Platform.OS==='web'&&typeof window!=='undefined'){if(window.confirm(notice))void submit();}
  else Alert.alert('Publier la musique',notice,[{text:'Annuler',style:'cancel'},{text:'Confirmer',onPress:()=>void submit()}]);
 };
 return <SafeAreaView style={{flex:1,backgroundColor:theme.background}}>
  <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{...workspaceCanvas(width),paddingTop:12,paddingBottom:95,gap:17}}>
   <PageHeader onBack={()=>router.replace('/music-hub')} title="Un nouveau morceau"/>
   <View style={{gap:15}}>
    <MusicPublicationField label="Titre de la musique" value={title} onChange={setTitle} placeholder="Titre" maxLength={200} disabled={busy}/>
    <MusicPublicationField label="Créateur / titulaire des droits" value={creator} onChange={setCreator} placeholder="Nom réel ou artiste" maxLength={200} disabled={busy}/>
    <MusicPublicationField label="Lien vers la source officielle" value={source} onChange={setSource} placeholder="https://…" maxLength={2048} url disabled={busy}/>
   </View>
   <MusicBibleReference passage={passage} onChange={busy?undefined:setPassage}/>
   <MusicAudioImportField busy={busy} onChoose={choose} filename={audio?.name}/>
   {!!error&&<Text accessibilityRole="alert" style={{fontSize:12,color:theme.accent}}>{error}</Text>}
   <Pressable onPress={publish} disabled={!canPublish} accessibilityRole="button" accessibilityState={{disabled:!canPublish}}
    style={{borderRadius:11,minHeight:48,alignItems:'center',justifyContent:'center',backgroundColor:canPublish?theme.accent:theme.border,flexDirection:'row',gap:8}}>
    {busy?<ActivityIndicator color="#fff"/>:<><Text style={{fontSize:13,fontWeight:'700',color:'#fff'}}>Publier la musique</Text><Ionicons name="arrow-forward" size={16} color="#fff"/></>}
   </Pressable>
  </ScrollView><Nav/>
 </SafeAreaView>;
}
