import React,{useEffect,useRef,useState} from 'react';
import {ActivityIndicator,Platform,Pressable,Text,View} from 'react-native';
import {useAppTheme} from '@/theme/AppTheme';
import {downloadSemenceFile,fetchSemenceMedia} from '@/domain/semenceMedia';
import {useDreams} from '@/domain/dreamRepository';
import {buildSemenceMediaPreview,videoFramePreview} from '@/domain/semenceMediaPreview';
import {openSemenceStream} from '@/domain/semenceMediaStream';
import type {DreamBlock} from '@/domain/dreamWorkspace';
import {MusicPeakBars} from '@/components/music/MusicAudioPeaksNext';

type Source={uri:string;stream:boolean};
export function SemenceMediaPlayer({reference,kind,shareId,title,preview,autoPlay=true}:{reference:string;kind:string;shareId?:string;title?:string;preview?:DreamBlock['mediaPreview'];autoPlay?:boolean}){
 const theme=useAppTheme(),dreams=useDreams();
 const [source,setSource]=useState<Source|null>(null),[busy,setBusy]=useState(true),[error,setError]=useState('');
 const [attempt,setAttempt]=useState(0),[generated,setGenerated]=useState<DreamBlock['mediaPreview']>();
 const [progress,setProgress]=useState(0);
 const previewRef=useRef(preview);previewRef.current=preview;
 const repo=useRef(dreams);repo.current=dreams;
 const localBlob=useRef<Blob|null>(null),previewStarted=useRef(false);
 const mounted=useRef(false),active=useRef<AbortController|null>(null);
 const video=kind==='video';
 const remember=(value:NonNullable<DreamBlock['mediaPreview']>)=>{
  if(!mounted.current)return;
  setGenerated(value);
  if(!shareId)repo.current.saveMediaPreview(reference,value);
 };
 useEffect(()=>{
  mounted.current=true;
  const controller=new AbortController();active.current=controller;
  let release:(()=>void)|undefined;
  setSource(null);setBusy(true);setError('');setProgress(0);localBlob.current=null;previewStarted.current=false;
  const run=async()=>{
   if(Platform.OS!=='web')throw Error('La lecture de ce média importé est disponible depuis le navigateur web.');
   const local=shareId?undefined:repo.current.localMedia(reference);
   if(local){localBlob.current=local;}
   else if(attempt===0){
    const stream=await openSemenceStream(reference,shareId,controller.signal);
    if(stream){
     if(controller.signal.aborted){stream.release();return;}
     release=stream.release;setSource({uri:stream.uri,stream:true});return;
    }
   }
   if(!localBlob.current){
    const response=await fetchSemenceMedia(reference,shareId,{signal:controller.signal});
    localBlob.current=await response.blob();
   }
   if(controller.signal.aborted)return;
   const uri=URL.createObjectURL(localBlob.current);
   release=()=>URL.revokeObjectURL(uri);
   setSource({uri,stream:false});
  };
  void run().catch(e=>{if(!controller.signal.aborted)setError(e instanceof Error&&Platform.OS!=='web'?e.message:'Impossible de charger ce média.');})
   .finally(()=>{if(!controller.signal.aborted)setBusy(false);});
  return()=>{mounted.current=false;controller.abort();release?.();};
 },[reference,shareId,attempt]);
 const currentPreview=preview||generated;
 const audioPreview=()=>{
  if(video||previewRef.current||generated||previewStarted.current)return;
  previewStarted.current=true;
  const signal=active.current?.signal;
  void (async()=>{
   // Existing imports without a saved waveform are enriched after playback starts.
   const blob=localBlob.current||await (await fetchSemenceMedia(reference,shareId,{signal})).blob();
   if(signal?.aborted)return;
   const result=await buildSemenceMediaPreview(blob,'audio');
   if(result&&!signal?.aborted)remember(result);
  })().catch(()=>{});
 };
 const mediaError=()=>{
  if(source?.stream){setAttempt(n=>n+1);return;}
  setError('Ce format ne peut pas être lu par ce navigateur.');
 };
 return <View style={{gap:10}}>
  {!video&&currentPreview?.peaks?.length?<MusicPeakBars levels={currentPreview.peaks} height={72} detailed progress={progress}/>:null}
  {source&&Platform.OS==='web'?React.createElement(video?'video':'audio',{
    src:source.uri,controls:true,autoPlay,playsInline:video,preload:'auto',
    ...(video&&currentPreview?.poster?{poster:currentPreview.poster}:{}),
    style:{width:'100%',maxHeight:400},'aria-label':title||'Média',onError:mediaError,
    onPlaying:audioPreview,
    onLoadedData:(event:React.SyntheticEvent<HTMLMediaElement>)=>{
     if(video&&!currentPreview?.poster){try{const value=videoFramePreview(event.currentTarget as HTMLVideoElement);if(value)remember(value);}catch{}}
    },
    onTimeUpdate:(event:React.SyntheticEvent<HTMLMediaElement>)=>{
     const player=event.currentTarget;if(Number.isFinite(player.duration)&&player.duration>0)setProgress(player.currentTime/player.duration);
    }
   }):busy?<ActivityIndicator color={theme.accent}/>:<Pressable onPress={()=>setAttempt(n=>n+1)} accessibilityRole="button" style={{alignItems:'center',borderRadius:10,borderWidth:1,borderColor:'#B88962',padding:12}}>
    <Text style={{fontSize:13,fontWeight:'700',color:'#B88962'}}>Réessayer</Text>
   </Pressable>}
  {source&&Platform.OS==='web'?<Pressable accessibilityRole="button" onPress={()=>void downloadSemenceFile(reference,title||'media',shareId).catch(()=>setError('Téléchargement impossible.'))} style={{alignItems:'center',padding:8}}>
    <Text style={{color:theme.foreground,fontSize:13}}>Télécharger</Text>
   </Pressable>:null}
  {!!error?<Text accessibilityRole="alert" style={{fontSize:12,color:theme.accent}}>{error}</Text>:null}
 </View>;
}
