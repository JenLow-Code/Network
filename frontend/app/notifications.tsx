import React,{useCallback,useRef,useState} from 'react';
import {ActivityIndicator,Image,Pressable,ScrollView,Text,View,useWindowDimensions} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {Ionicons} from '@expo/vector-icons';
import {router,useFocusEffect} from 'expo-router';
import {PageHeader} from '@/components/navigation/PageHeader';
import {Nav} from '@/components/navigation/Nav';
import {api} from '@/lib/api/client';
import type {NetworkNotification} from '@/lib/api/useCommunication';
import {useApp} from '@/context/AppContext';
import {useAppTheme} from '@/theme/AppTheme';
import {workspaceCanvas} from '@/theme/workspaceLayout';

function dayLabel(date:Date){
 const today=new Date(),yesterday=new Date();yesterday.setDate(today.getDate()-1);
 if(date.toDateString()===today.toDateString())return "Aujourd’hui";
 if(date.toDateString()===yesterday.toDateString())return 'Hier';
 return date.toLocaleDateString('fr-FR',{day:'numeric',month:'long',year:'numeric'});
}
export default function Notifications(){
 const theme=useAppTheme(),{communication,contactInbox}=useApp();
 const {width}=useWindowDimensions();
 const {feed,feedState,refreshFeed,markRead}=communication;
 const [busy,setBusy]=useState<string|null>(null),[error,setError]=useState('');
 const lock=useRef(false);
 useFocusEffect(useCallback(()=>{void refreshFeed();},[refreshFeed]));
 const act=async(n:NetworkNotification,decision?:'accept'|'decline')=>{
   if(lock.current)return;lock.current=true;setBusy(n.id);setError('');
   try{
     if(decision){
       const result=await api<{request:{status:string}}>((n.type==='aspiration_need_requested'?'/api/aspiration-invitations/':n.category==='collaboration'?'/api/talent-collaborations/':'/api/contacts/requests/')+encodeURIComponent(n.sourceId),{auth:'required',method:'PATCH',body:{decision}});
       if(result.request.status!==(decision==='accept'?'accepted':'declined'))throw Error('not confirmed');
       await Promise.all([contactInbox.refresh(),refreshFeed()]);
     }else{
       if(!n.read)await markRead(n.id);
       if(n.category==='contacts'&&n.actionable)router.push({pathname:'/space',params:{contacts:'1'}});
       else if(n.category==='contacts'&&n.actor?.handle&&n.relationStatus==='accepted')router.push({pathname:'/member/[name]',params:{name:n.actor.handle}});
       else if(n.type==='talent_collaboration_accepted'&&n.talentPublicationId)router.push({pathname:'/person/[name]',params:{name:n.talentPublicationId}});
       else if(n.type==='talent_recommended'&&n.conversationId)router.push({pathname:'/chat/[id]',params:{id:n.conversationId}});
       else if(n.type==='music_invited')router.push('/music-hub');
       else if(n.type==='aspiration_need_recommended'&&n.recommendedProfileHandle)router.push({pathname:'/member/[name]',params:{name:n.recommendedProfileHandle}});
       else if(n.category==='aspirations'&&n.aspirationId)router.push({pathname:'/my-dream/[id]',params:{id:n.aspirationId}});
       else if(n.category==='aspirations'&&n.aspirationPublicationId)router.push({pathname:'/dream/[id]',params:{id:n.aspirationPublicationId}});
     }
   }catch{setError('Action non confirmée. Réessaie.');void refreshFeed();}
   finally{lock.current=false;setBusy(null);}
 };
 const items=[...feed.items].sort((a,b)=>Date.parse(b.createdAt)-Date.parse(a.createdAt)||b.id.localeCompare(a.id));
 return <SafeAreaView style={{flex:1,backgroundColor:theme.background}}>
   <ScrollView contentContainerStyle={{...workspaceCanvas(width),paddingTop:12,paddingBottom:94,gap:12}}>
     <PageHeader title="Notifications"/>
     <View style={{flexDirection:'row',justifyContent:'flex-end',gap:12,alignItems:'center'}}>
       <Pressable onPress={()=>void refreshFeed()} accessibilityLabel="Actualiser les notifications" accessibilityRole="button" style={{padding:8}}><Ionicons name="refresh-outline" size={20} color={theme.muted}/></Pressable>
       <Pressable onPress={()=>router.push({pathname:'/profile',params:{section:'settings'}})} accessibilityLabel="Paramètres des notifications" accessibilityRole="button" style={{padding:8}}><Ionicons name="settings-outline" size={20} color={theme.muted}/></Pressable>
     </View>
     {feedState==='loading'?<ActivityIndicator color={theme.accent}/>:null}
     {feedState==='error'?<Pressable onPress={()=>void refreshFeed()} accessibilityRole="button"><Text style={{fontSize:12,color:theme.muted}}>Notifications indisponibles. Réessayer</Text></Pressable>:null}
     {!!error&&<Text accessibilityRole="alert" style={{fontSize:12,color:theme.accent}}>{error}</Text>}
     {feedState==='ready'&&!items.length?<Text style={{fontSize:13,color:theme.muted,paddingVertical:20}}>Aucune notification pour le moment.</Text>:null}
     {items.map((n,index)=>{
       const date=new Date(n.createdAt),day=dayLabel(date);
       const newDay=index===0||new Date(items[index-1].createdAt).toDateString()!==date.toDateString();
       return <View key={n.id} style={{gap:12}}>
         {newDay?<Text accessibilityRole="header" style={{fontSize:12,fontWeight:'600',color:theme.muted,marginTop:16}}>{day}</Text>:null}
         <View style={{flexDirection:'row',alignItems:'flex-start',gap:12,paddingVertical:12}}>
           <Pressable disabled={!!busy} onPress={()=>void act(n)} accessibilityRole="button" accessibilityLabel={n.title} style={{width:42,height:42,borderRadius:21,backgroundColor:theme.surface,alignItems:'center',justifyContent:'center'}}>
             {n.actor?.avatarUrl?<Image source={{uri:n.actor.avatarUrl}} style={{width:42,height:42,borderRadius:21}}/>:<Ionicons name={n.category==='contacts'?'person-add-outline':n.category==='agenda'?'calendar-outline':'notifications-outline'} size={21} color={theme.accent}/>}
           </Pressable>
           <View style={{flex:1,gap:7}}>
             <Pressable onPress={()=>void act(n)} disabled={!!busy} accessibilityRole="button" style={{gap:5}}>
               <View style={{flexDirection:'row',alignItems:'center',gap:7,flexWrap:'wrap'}}>
                 <Text style={{fontWeight:'700',fontSize:14,color:theme.foreground}}>{n.actor?.name||n.title}</Text>
                 <Text style={{fontSize:11,color:theme.muted}}>{date.toLocaleTimeString('fr-FR',{hour:'2-digit',minute:'2-digit'})}</Text>
                 {!n.read?<View style={{width:7,height:7,borderRadius:4,backgroundColor:theme.accent}}/>:null}
               </View>
               <Text style={{fontSize:13,lineHeight:20,color:theme.foreground}}>{n.body}</Text>
             </Pressable>
             {!!n.message?<Text style={{color:theme.muted,fontSize:13,lineHeight:20}}>{n.message}</Text>:null}
             {n.actionable&&(n.category==='contacts'||n.type==='talent_collaboration_requested'||n.type==='aspiration_need_requested')?<View style={{flexDirection:'row',gap:10,flexWrap:'wrap'}}>
               <Pressable disabled={!!busy} onPress={()=>void act(n,'decline')} accessibilityRole="button" style={{paddingHorizontal:13,paddingVertical:9,borderRadius:7,backgroundColor:theme.surface,borderWidth:1,borderColor:theme.border}}><Text style={{fontSize:12,color:theme.foreground}}>Refuser</Text></Pressable>
               <Pressable disabled={!!busy} onPress={()=>void act(n,'accept')} accessibilityRole="button" style={{paddingHorizontal:13,paddingVertical:9,borderRadius:7,backgroundColor:'#225D42'}}><Text style={{fontSize:12,fontWeight:'600',color:'#fff'}}>Accepter</Text></Pressable>
             </View>:(n.type==='contact_requested'||n.type==='talent_collaboration_requested'||n.type==='aspiration_need_requested')&&n.relationStatus?<Text style={{fontSize:11,color:theme.muted}}>{n.relationStatus==='accepted'?'Demande acceptée':n.relationStatus==='declined'?'Demande refusée':''}</Text>:null}
           </View>
         </View>
       </View>;
     })}
     <Pressable accessibilityRole="button" onPress={()=>router.push('/talent-invitations')} style={{alignSelf:'flex-start',paddingVertical:12,flexDirection:'row',alignItems:'center',gap:8}}>
       <Ionicons name="people-outline" size={17} color={theme.muted}/><Text style={{fontSize:12,color:theme.muted}}>Invitations de talents</Text><Ionicons name="chevron-forward" size={14} color={theme.muted}/>
     </Pressable>
   </ScrollView><Nav/>
 </SafeAreaView>;
}
