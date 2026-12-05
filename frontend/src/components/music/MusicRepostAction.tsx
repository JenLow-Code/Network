import React,{useEffect,useRef,useState} from 'react';
import {Pressable,Text,View} from 'react-native';
import {Ionicons} from '@expo/vector-icons';
import {useAppTheme} from '@/theme/AppTheme';
import {api} from '@/lib/api/client';
import type {MusicPublication} from '@/domain/publication';

type Status={eligible:boolean;active:boolean};
const endpoint='/api/music/reposts';
/** Both publication rails use the same confirmed, reversible server action. */
export function MusicRepostAction({item,labeled=false}:{item:MusicPublication;labeled?:boolean}){
 const theme=useAppTheme(),id=item.originalPublicationId||item.id;
 const [status,setStatus]=useState<Status|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(false);
 const lock=useRef(false);
 useEffect(()=>{let alive=true;setStatus(null);setError(false);void api<Status>(endpoint+'?publicationId='+encodeURIComponent(id),{auth:'required'}).then(s=>{if(alive)setStatus(s);}).catch(()=>{if(alive)setError(true);});return()=>{alive=false;};},[id]);
 const change=async()=>{
  if(lock.current||!status||(status.active===false&&!status.eligible))return;
  lock.current=true;setBusy(true);setError(false);
  try{const r=await api<{active:boolean}>(endpoint,{auth:'required',method:status.active?'DELETE':'POST',body:{publicationId:id}});if(typeof r.active!=='boolean')throw Error('repost_not_confirmed');setStatus({...status,active:r.active});}
  catch{setError(true);}
  finally{lock.current=false;setBusy(false);}
 };
 if(status&&!status.eligible&&!status.active)return null;
 const active=status?.active===true,label=active?'Retirer la republication':'Republier';
 return <View style={{alignItems:'center',flex:labeled?1:undefined,minWidth:0}}>
  <Pressable disabled={busy||!status} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{selected:active,disabled:busy||!status}} onPress={()=>void change()} style={{minWidth:40,minHeight:labeled?44:32,flexDirection:labeled?'row':'column',alignItems:'center',justifyContent:'center',gap:6,opacity:busy||!status?.eligible&&!active?.5:1}}>
   <Ionicons name="repeat-outline" size={20} color={active?theme.accent:theme.muted}/>
   {labeled?<Text style={{fontSize:11,color:active?theme.accent:theme.foreground}}>{active?'Republié':'Republier'}</Text>:null}
  </Pressable>
  {error?<Text accessibilityRole="alert" style={{color:theme.accent,fontSize:10}}>{labeled?'Non confirmé':'!'}</Text>:null}
 </View>;
}
