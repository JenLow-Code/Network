import React from 'react';
import {Modal,Pressable,ScrollView,Text,View} from 'react-native';
import {Ionicons} from '@expo/vector-icons';
import {useAppTheme} from '@/theme/AppTheme';
import {PAGE_TITLE_FONT_SIZE,PAGE_TITLE_LINE_HEIGHT} from '@/theme/workspaceLayout';
import {MemberAvatar,MemberProfileLink} from '@/components/profile/MemberProfileLink';
import type {NetworkNotification} from '@/lib/api/useCommunication';

export function canRespondToNotification(n:NetworkNotification){
 return n.actionable&&(n.category==='contacts'||n.type==='talent_collaboration_requested');
}

/** Read-only inspection until the recipient explicitly chooses a decision. */
export function NotificationDetail({notification:n,busy,error,onClose,onDecision}:{
 notification:NetworkNotification;busy:boolean;error:string;
 onClose:()=>void;onDecision:(decision:'accept'|'decline')=>void;
}){
 const theme=useAppTheme();
 return <Modal visible transparent animationType="slide" onRequestClose={()=>{if(!busy)onClose();}}>
  <View style={{flex:1,justifyContent:'flex-end'}}>
   <Pressable accessibilityRole="button" accessibilityLabel="Fermer" disabled={busy} onPress={onClose} style={{flex:1,backgroundColor:'rgba(0,0,0,.4)'}}/>
   <View style={{maxHeight:'88%',padding:19,paddingBottom:25,borderTopLeftRadius:22,borderTopRightRadius:22,backgroundColor:theme.background,gap:16}}>
    <View style={{flexDirection:'row',alignItems:'center',gap:12}}>
     <Text style={{fontSize:PAGE_TITLE_FONT_SIZE,lineHeight:PAGE_TITLE_LINE_HEIGHT,fontWeight:'700',color:theme.foreground,flex:1}}>{n.title}</Text>
     <Pressable accessibilityRole="button" accessibilityLabel="Fermer" disabled={busy} onPress={onClose} style={{padding:8}}><Ionicons name="close" size={22} color={theme.foreground}/></Pressable>
    </View>
    <ScrollView contentContainerStyle={{gap:15,paddingBottom:8}}>
     {n.actor?<MemberProfileLink handle={n.actor.handle} name={n.actor.name} disabled={busy} onBeforeNavigate={onClose} notificationId={n.type==='talent_collaboration_requested'?n.id:undefined} style={{flexDirection:'row',alignItems:'center',gap:12}}>
      <MemberAvatar uri={n.actor.avatarUrl} size={48}/>
      <View style={{flex:1,gap:4}}>
       <Text style={{fontSize:15,fontWeight:'700',color:theme.foreground}}>{n.actor.name}</Text>
       <Text style={{fontSize:12,color:theme.muted}}>{new Date(n.createdAt).toLocaleString('fr-FR',{dateStyle:'long',timeStyle:'short'})}</Text>
      </View>
      {n.actor.handle?<Ionicons name="chevron-forward" size={18} color={theme.muted}/>:null}
     </MemberProfileLink>:null}
     <Text style={{fontSize:14,lineHeight:22,color:theme.foreground}}>{n.body}</Text>
     {!!n.message?<Text selectable style={{fontSize:14,lineHeight:22,color:theme.foreground}}>{n.message}</Text>:null}
     {canRespondToNotification(n)?<View style={{flexDirection:'row',gap:10}}>
      <Pressable accessibilityRole="button" disabled={busy} onPress={()=>onDecision('decline')} style={{flex:1,minHeight:44,borderRadius:8,borderWidth:1,borderColor:theme.border,alignItems:'center',justifyContent:'center'}}>
       <Text style={{fontSize:13,color:theme.foreground}}>Refuser</Text>
      </Pressable>
      <Pressable accessibilityRole="button" disabled={busy} onPress={()=>onDecision('accept')} style={{flex:1,minHeight:44,borderRadius:8,backgroundColor:'#225D42',alignItems:'center',justifyContent:'center'}}>
       <Text style={{fontSize:13,fontWeight:'600',color:'#fff'}}>Accepter</Text>
      </Pressable>
     </View>:n.relationStatus==='accepted'||n.relationStatus==='declined'?<Text style={{fontSize:12,color:theme.muted}}>{n.relationStatus==='accepted'?'Demande acceptée':'Demande refusée'}</Text>:null}
     {!!error?<Text accessibilityRole="alert" style={{fontSize:12,color:theme.accent}}>{error}</Text>:null}
    </ScrollView>
   </View>
  </View>
 </Modal>;
}
