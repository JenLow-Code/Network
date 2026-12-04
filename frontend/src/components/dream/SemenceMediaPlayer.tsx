import React,{useEffect,useRef,useState} from 'react';
import {ActivityIndicator,Platform,Pressable,Text,View} from 'react-native';
import {useAppTheme} from '@/theme/AppTheme';
import {fetchSemenceMedia} from '@/domain/semenceMedia';

export function SemenceMediaPlayer({reference,kind,shareId,title}:{reference:string;kind:string;shareId?:string;title?:string}){
 const theme=useAppTheme();
 const [uri,setUri]=useState<string|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const generation=useRef(0),blob=useRef<string|null>(null),loading=useRef(false);
 useEffect(()=>()=>{generation.current++;if(blob.current)URL.revokeObjectURL(blob.current);blob.current=null;},[reference,shareId]);
 const load=async()=>{
  if(loading.current)return;
  if(Platform.OS!=='web'){setError('La lecture de ce média importé est disponible depuis le navigateur web.');return;}
  loading.current=true;const g=generation.current;setBusy(true);setError('');
  try{
   const response=await fetchSemenceMedia(reference,shareId);
   const url=URL.createObjectURL(await response.blob());
   if(g!==generation.current){URL.revokeObjectURL(url);return;}
   if(blob.current)URL.revokeObjectURL(blob.current);
   blob.current=url;setUri(url);
  }catch{if(g===generation.current)setError('Impossible de charger ce média.');}
  finally{loading.current=false;if(g===generation.current)setBusy(false);}
 };
 return <View style={{gap:10}}>
  {uri&&Platform.OS==='web'?React.createElement(kind==='video'?'video':'audio',{src:uri,controls:true,preload:'metadata',style:{width:'100%',maxHeight:400},'aria-label':title||'Média',onError:()=>setError('Ce format ne peut pas être lu par ce navigateur.')}):<Pressable onPress={()=>void load()} disabled={busy} accessibilityRole="button" style={{alignItems:'center',borderRadius:10,borderWidth:1,borderColor:'#B88962',padding:12}}>
   {busy?<ActivityIndicator color={theme.accent}/>:<Text style={{fontSize:13,fontWeight:'700',color:'#B88962'}}>Ouvrir la référence</Text>}
  </Pressable>}
  {uri&&Platform.OS==='web'?React.createElement('a',{href:uri,download:title||'media',style:{color:theme.foreground,fontSize:13,textAlign:'center'}},'Télécharger'):null}
  {!!error?<Text accessibilityRole="alert" style={{fontSize:12,color:theme.accent}}>{error}</Text>:null}
 </View>;
}
