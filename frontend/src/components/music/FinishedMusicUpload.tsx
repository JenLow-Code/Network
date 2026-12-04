import React,{useRef,useState} from 'react';
import {ActivityIndicator,Platform,Pressable,ScrollView,Text,useWindowDimensions} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {router} from 'expo-router';
import {Ionicons} from '@expo/vector-icons';
import {PageHeader} from '@/components/navigation/PageHeader';
import {Nav} from '@/components/navigation/Nav';
import {useAppTheme} from '@/theme/AppTheme';
import {workspaceCanvas} from '@/theme/workspaceLayout';
import {MusicBibleReference} from './MusicBibleReference';
import {MusicAudioImportField} from './MusicAudioImportField';
import {chooseMusicFile} from '@/domain/musicMedia';
import {newMusicId} from '@/domain/musicWorkspace';
import {validateFinishedMusicFile} from '@/domain/musicPublishing';
import type {BiblePassage} from '@/domain/bibleLibrary';
import {apiBinary,ApiRequestError} from '@/lib/api/client';

/** Ma musique is a publication, not a new composition workspace. */
export function FinishedMusicUpload(){
 const theme=useAppTheme(),{width}=useWindowDimensions();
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
 const publish=async()=>{
  if(!audio||submitting.current)return;
  // Consent is required only when publishing; it is not an extra metadata field.
  if(typeof window==='undefined'||!window.confirm('Confirme que tu disposes des droits nécessaires pour publier cet audio et que les crédits requis sont respectés.'))return;
  submitting.current=true;setBusy(true);setError('');
  try{
   const form=new FormData();
   form.append('audio',audio,audio.name);
   form.append('uploadId',requestId.current);
   form.append('rightsConfirmed','true');
   if(passage)form.append('biblePassage',JSON.stringify(passage));
   const response=await apiBinary('/api/music/posts',{method:'POST',body:form});
   const result=await response.json() as {item?:{id?:string}};
   if(!result.item?.id)throw Error('Publication non confirmée.');
   router.replace('/music-hub');
  }catch(e){
   setError(e instanceof ApiRequestError?(e.code==='profile_private'?'Rends ton profil visible pour publier.':'La publication n’a pas été confirmée ('+e.code+').'):e instanceof Error?e.message:'Publication non confirmée.');
  }finally{submitting.current=false;setBusy(false);}
 };
 const canPublish=!!audio&&!busy;
 return <SafeAreaView style={{flex:1,backgroundColor:theme.background}}>
  <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{...workspaceCanvas(width),paddingTop:12,paddingBottom:95,gap:17}}>
   <PageHeader onBack={()=>router.replace('/music-hub')} title="Un nouveau morceau"/>
   <MusicAudioImportField busy={busy} onChoose={choose} filename={audio?.name}/>
   <MusicBibleReference passage={passage} onChange={busy?undefined:setPassage}/>
   {!!error&&<Text accessibilityRole="alert" style={{fontSize:12,color:theme.accent}}>{error}</Text>}
   <Pressable onPress={()=>void publish()} disabled={!canPublish} accessibilityRole="button" accessibilityState={{disabled:!canPublish}}
    style={{borderRadius:11,minHeight:48,alignItems:'center',justifyContent:'center',backgroundColor:canPublish?theme.accent:theme.border,flexDirection:'row',gap:8}}>
    {busy?<ActivityIndicator color="#fff"/>:<><Text style={{fontSize:13,fontWeight:'700',color:'#fff'}}>Publier la musique</Text><Ionicons name="arrow-forward" size={16} color="#fff"/></>}
   </Pressable>
  </ScrollView><Nav/>
 </SafeAreaView>;
}
