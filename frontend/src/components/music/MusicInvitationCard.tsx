import React,{useCallback,useRef,useState} from 'react';
import {Pressable,Text,View} from 'react-native';
import {router,useFocusEffect} from 'expo-router';
import {useAppTheme} from '@/theme/AppTheme';
import {useApp} from '@/context/AppContext';
import {useMusicWorkspaces} from '@/domain/musicWorkspace';
import {readMusicInvitation,respondMusicInvitation,musicRoleLabels,type MusicInvitation} from '@/domain/musicInvitation';
import {MusicCassetteDraft} from './MusicCassetteDraft';

export function MusicInvitationCard({id}:{id:string}){
 const theme=useAppTheme(),{communication}=useApp(),{refresh}=useMusicWorkspaces();
 const [item,setItem]=useState<MusicInvitation|null>(null),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 const lock=useRef(false);
 useFocusEffect(useCallback(()=>{let active=true;setItem(null);setError('');void readMusicInvitation(id).then(r=>{if(active)setItem(r);}).catch(()=>{if(active)setError('Invitation indisponible.');});return()=>{active=false;};},[id]));
 const open=async(workspaceId:string)=>{if(!await refresh())throw Error('workspace_refresh_failed');router.push({pathname:'/music-workspace/[id]',params:{id:workspaceId}});};
 const act=async(decision?:'accept'|'decline')=>{
  if(!item||lock.current)return;lock.current=true;setBusy(true);setError('');
  try{
   if(decision){await respondMusicInvitation(id,decision);const current=await readMusicInvitation(id);setItem(current);void communication.refreshFeed();if(decision==='accept'&&current.canOpen)await open(current.workspaceId);}
   else{const current=await readMusicInvitation(id);setItem(current);if(!current.canOpen)throw Error('workspace_access_lost');await open(current.workspaceId);}
  }catch{setError('Action non confirmée. Réessaie.');}
  finally{lock.current=false;setBusy(false);}
 };
 return <View style={{gap:10,padding:10,borderWidth:1,borderColor:theme.border,borderRadius:12,backgroundColor:theme.surface}}>
  {item?<><View style={{flexDirection:'row',alignItems:'center',gap:10,flexWrap:'wrap'}}>
   <MusicCassetteDraft width={108} variant="standard"/>
   <View style={{flex:1,minWidth:95,gap:5}}><Text style={{color:theme.foreground,fontWeight:'700'}}>{item.title||'Invitation musicale'}</Text><Text style={{color:theme.muted,fontSize:12}}>{musicRoleLabels[item.role]}</Text></View>
  </View>
  {item.status==='pending'&&item.incoming&&item.title?<><Pressable disabled={busy} onPress={()=>void act('accept')} accessibilityRole="button" style={{padding:11,borderRadius:9,backgroundColor:theme.accent,alignItems:'center'}}><Text style={{color:'#fff',fontWeight:'700'}}>Rejoindre le morceau</Text></Pressable><Pressable disabled={busy} onPress={()=>void act('decline')} accessibilityRole="button" style={{padding:8,alignItems:'center'}}><Text style={{color:theme.muted}}>Refuser</Text></Pressable></>:item.status==='accepted'&&item.canOpen?<Pressable disabled={busy} onPress={()=>void act()} accessibilityRole="button" style={{padding:11,borderRadius:9,backgroundColor:theme.accent,alignItems:'center'}}><Text style={{color:'#fff',fontWeight:'700'}}>Ouvrir le morceau</Text></Pressable>:<Text style={{color:theme.muted,fontSize:12}}>{item.status==='pending'?'Invitation en attente':item.status==='declined'?'Invitation refusée':'Accès indisponible'}</Text>}</>:null}
  {error?<Text accessibilityRole="alert" style={{color:theme.accent,fontSize:12}}>{error}</Text>:null}
 </View>;
}
