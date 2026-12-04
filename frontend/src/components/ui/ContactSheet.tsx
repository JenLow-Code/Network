import React, { useEffect, useRef, useState } from 'react';
import {api,ApiRequestError} from '@/lib/api/client';
import {openDirectConversation} from '@/lib/api/directConversation';
import {workspaceLayout} from '@/theme/workspaceLayout';
import type {ContactMember as Member} from '@/lib/api/useContactInbox';
import {
  Animated,
  Modal, ScrollView, TextInput,
  useWindowDimensions, Platform, ActivityIndicator,
  PanResponder,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import {useAppTheme} from '@/theme/AppTheme';
import { MemberAvatar, MemberProfileLink } from '@/components/profile/MemberProfileLink';
import { useApp } from '@/context/AppContext';
export function ContactSheet({initiallyOpen=false}:{initiallyOpen?:boolean}) {
  const {email,contactInbox,communication}=useApp();
  const {items:contacts,requests,state,failure,refresh,refreshing}=contactInbox;
  const {width,height:viewportHeight}=useWindowDimensions();
  const desktop=Platform.OS==='web'&&workspaceLayout(width).desktop;
  const theme=useAppTheme();
  const [add,setAdd]=useState(false),[code,setCode]=useState('');
  const [notice,setNotice]=useState('');
  const lock=useRef(false);
  const generation=useRef(0);
  useFocusEffect(React.useCallback(()=>{void refresh();},[refresh]));
  useEffect(()=>{generation.current++;setAdd(false);setCode('');setNotice('');lock.current=false;setBusy(false);return()=>{generation.current++;};},[email]);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const expandedHeight = Math.min(viewportHeight * 0.64, 490);
  const translate = useRef(new Animated.Value(0)).current;
  const [open, setOpen] = useState(false);
  useEffect(()=>{
    if(!add||notice!=='Demande envoyée.')return;
    const timeout=setTimeout(()=>{setAdd(false);setNotice('');},2200);
    return()=>clearTimeout(timeout);
  },[add,notice]);
  const act=async(work:()=>Promise<void>)=>{
    if(lock.current)return;const current=generation.current;lock.current=true;setBusy(true);setNotice('');setError('');
    try{await work();}catch(e){if(current===generation.current){
      const code=e instanceof ApiRequestError?e.code:'';
      const messages:Record<string,string>={invalid_contact_code:'Vérifie le code saisi.',contact_not_found:'Aucun contact trouvé avec ce code.',self_contact:'C’est ton propre code.',already_contact:'Cette personne est déjà dans tes contacts.',request_pending:'Une demande est déjà en attente.',request_closed:'Une demande précédente a été refusée.',contact_attempt_limit:'Trop de tentatives. Réessaie dans quelques minutes.'};
      setNotice(messages[code]||'Action non confirmée. Réessaie.');
      setError(messages[code]||'Action non confirmée. Réessaie.');
    }}finally{if(current===generation.current){lock.current=false;setBusy(false);}}
  };
  const send=()=>void act(async()=>{const current=generation.current;const r=await api<{request:{status:string}}>('/api/contacts/requests',{method:'POST',auth:'required',body:{code}});if(r.request.status!=='pending')throw Error('not confirmed');if(current===generation.current){setNotice('Demande envoyée.');setCode('');void refresh();}});
  const decide=(id:string,decision:'accept'|'decline')=>void act(async()=>{const current=generation.current;const result=await api<{request:{status:string}}>('/api/contacts/requests/'+encodeURIComponent(id),{method:'PATCH',auth:'required',body:{decision}});if(result.request.status!==(decision==='accept'?'accepted':'declined'))throw Error('not confirmed');if(current===generation.current){void refresh();void communication.refreshFeed();}});
  const startChat=(member:Member)=>void act(async()=>{
    const current=generation.current;
    const conversationId=await openDirectConversation(member.handle);
    if(current===generation.current){void communication.refreshMessages();router.push({pathname:'/chat/[id]',params:{id:conversationId}});}
  });
  const openRef = useRef(false);
  function go(next: boolean) {
    openRef.current = next;
    setOpen(next);
    if(next)void refresh();
    Animated.spring(translate, {
      toValue: next ? 1 : 0,
      useNativeDriver: false,
      tension: 65,
      friction: 12,
    }).start();
  }
  useEffect(()=>{if(initiallyOpen)go(true);},[initiallyOpen]);
  const pan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dy) > 6,
      onPanResponderRelease: (_, g) => {
        if (g.dy < -24) go(true);
        else if (g.dy > 24) go(false);
        else go(!openRef.current);
      },
    }),
  ).current;
  const height = translate.interpolate({ inputRange: [0, 1], outputRange: [54, expandedHeight] });
  return (
    <Animated.View style={[styles.shell, { height,backgroundColor:theme.surface,borderColor:theme.border }]}>
      <View style={styles.handleArea}>
        <View {...pan.panHandlers} style={{paddingVertical:5}}><View style={styles.handle}/></View>
        <View style={styles.titleRow}>
          <Pressable onPress={()=>go(!open)} accessibilityRole="button" accessibilityState={{expanded:open}} style={{flexDirection:'row',alignItems:'center',gap:8}}>
            <Text style={[styles.heading,{color:theme.foreground}]}>Mes contacts</Text>
          </Pressable>
          <Pressable onPress={()=>void refresh()} accessibilityRole="button" accessibilityLabel="Actualiser les contacts" disabled={refreshing} style={{flexDirection:'row',alignItems:'center',gap:5,paddingHorizontal:7,minHeight:30}}>
            {refreshing?<ActivityIndicator size="small" color={theme.muted}/>:<Ionicons name="refresh-outline" size={17} color={theme.muted}/>}
            {desktop?<Text style={{fontSize:12,color:theme.muted}}>Actualiser</Text>:null}
          </Pressable>
          <Pressable onPress={()=>go(!open)} accessibilityRole="button" accessibilityLabel={open?'Réduire les contacts':'Ouvrir les contacts'} style={{flex:1,alignItems:'flex-end',paddingVertical:5}}><Ionicons name={open?'chevron-down':'chevron-up'} size={16} color={theme.muted}/></Pressable>
        </View>
      </View>
      <View style={{ flex: 1, overflow: 'hidden' }}>
        {open?<ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{paddingBottom:15}}>
          <Pressable onPress={()=>{setAdd(true);setNotice('');setError('');setCode('');}} accessibilityRole="button" style={[styles.contact,{height:44}]}>
            <Ionicons name="person-add-outline" size={20} color={theme.accent}/><Text style={{color:theme.accent,fontSize:13,fontWeight:'600'}}>Ajouter un contact</Text>
          </Pressable>
          {state==='loading'?<Text style={{padding:12,color:theme.muted}}>Chargement…</Text>:state==='error'?<Text accessibilityRole="alert" selectable style={{padding:12,color:theme.muted}}>Contacts indisponibles.{failure?' '+failure.code+(failure.status?' (HTTP '+failure.status+')':'')+(failure.requestId?' · '+failure.requestId:''):''}</Text>:null}
          {!!error&&!add&&<Text accessibilityRole="alert" style={{padding:12,color:'#A51D4F'}}>{error}</Text>}
          {requests.map(({member,id,direction})=><View key={id} style={[styles.contact,{height:'auto',minHeight:61,paddingVertical:8,flexWrap:'wrap'}]}>
            <MemberProfileLink handle={member.handle} name={member.displayName} style={{flex:1,flexDirection:'row',alignItems:'center',gap:11,minWidth:100}}>
              <MemberAvatar uri={member.avatarUrl} size={32}/><View style={{flex:1}}><Text style={{color:theme.foreground,fontWeight:'600'}}>{member.displayName}</Text><Text style={{fontSize:11,color:theme.muted}}>{direction==='incoming'?'Demande reçue':'Demande envoyée'}</Text></View>
            </MemberProfileLink>
            {direction==='incoming'?<><Pressable disabled={busy} onPress={()=>decide(id,'accept')} accessibilityRole="button" style={{padding:8}}><Text style={{color:theme.accent,fontWeight:'600'}}>Accepter</Text></Pressable><Pressable disabled={busy} onPress={()=>decide(id,'decline')} accessibilityRole="button" style={{padding:8}}><Text style={{color:theme.muted}}>Refuser</Text></Pressable></>:null}
          </View>)}
          {contacts.map(({member})=><View key={member.id} style={[styles.contact,{borderBottomWidth:1,borderColor:theme.border}]}>
            <MemberProfileLink handle={member.handle} name={member.displayName} style={{flex:1,flexDirection:'row',alignItems:'center',gap:11,minHeight:44}}>
              <MemberAvatar uri={member.avatarUrl} size={32}/><View style={{flex:1}}><Text style={{fontWeight:'600',color:theme.foreground}}>{member.displayName}</Text></View>
            </MemberProfileLink>
            <Pressable disabled={busy} onPress={()=>startChat(member)} accessibilityRole="button" accessibilityLabel={'Écrire à '+member.displayName} style={{minHeight:44,justifyContent:'center',alignItems:'center'}}>
              <Ionicons name="chatbubble-outline" color={theme.accent} size={21}/>
            </Pressable>
            <MemberProfileLink handle={member.handle} name={member.displayName} style={{width:40,height:44,justifyContent:'center',alignItems:'center'}}><Ionicons name="person-outline" color={theme.muted} size={18}/></MemberProfileLink>
          </View>)}
        </ScrollView>:null}
      </View>
      <Modal visible={add} transparent animationType="fade" onRequestClose={()=>{if(!busy)setAdd(false);}}>
        <View style={{flex:1,justifyContent:'center',padding:20,backgroundColor:'rgba(0,0,0,.45)'}}>
          <View style={{maxWidth:460,width:'100%',alignSelf:'center',backgroundColor:theme.surface,borderRadius:15,padding:20,gap:12}}>
            <View style={{flexDirection:'row',alignItems:'center',justifyContent:'space-between'}}><Text style={{fontSize:18,fontWeight:'700',color:theme.foreground}}>Ajouter un contact</Text><Pressable disabled={busy} onPress={()=>setAdd(false)} accessibilityLabel="Fermer"><Ionicons name="close" size={24} color={theme.foreground}/></Pressable></View>
            <TextInput value={code} editable={!busy&&notice!=='Demande envoyée.'} onChangeText={value=>{const clean=value.toUpperCase().replace(/[^0-9A-Z]/g,'').slice(0,8);setCode(clean.length>4?clean.slice(0,4)+'-'+clean.slice(4):clean);setNotice('');}} autoCapitalize="characters" autoCorrect={false} maxLength={14} placeholder="1234-ABCD" placeholderTextColor={theme.muted} accessibilityLabel="Code Network du contact" style={{minHeight:48,borderWidth:1,borderColor:theme.border,borderRadius:8,padding:12,color:theme.foreground,fontSize:18,textAlign:'center',letterSpacing:2}}/>
            <Pressable disabled={busy||notice==='Demande envoyée.'||!/^\d{4}-[A-HJ-NP-Z]{4}$/.test(code)} accessibilityRole="button" onPress={send} style={{padding:12,alignItems:'center',backgroundColor:theme.accent,borderRadius:8,opacity:busy||notice==='Demande envoyée.'||!/^\d{4}-[A-HJ-NP-Z]{4}$/.test(code)?0.5:1}}><Text style={{color:'#fff',fontWeight:'600'}}>Envoyer la demande</Text></Pressable>
            {!!notice&&<Text accessibilityRole="alert" style={{fontSize:12,color:theme.foreground}}>{notice}</Text>}
          </View>
        </View>
      </Modal>
    </Animated.View>
  );
}
const styles = StyleSheet.create({
  shell: {
    position: 'absolute',
    left: 8,
    right: 8,
    bottom: 0,
    zIndex: 5,
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#e6e6e6',
    borderTopLeftRadius: 13,
    borderTopRightRadius: 13,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -2 },
    shadowOpacity: 0.06,
    shadowRadius: 10,
    elevation: 4,
  },
  handleArea: { height: 54, justifyContent: 'center', paddingHorizontal: 15 },
  handle: {
    alignSelf: 'center',
    height: 4,
    width: 42,
    borderRadius: 4,
    backgroundColor: '#d5d5d5',
    marginBottom: 0,
  },
  titleRow: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  heading: { fontWeight: '700', fontSize: 13, color: '#111' },
  contact: {
    height: 61,
    marginHorizontal: 12,
    borderColor: '#f3f3f3',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
  },
  avatar: { position: 'relative' },
  dot: {
    width: 9,
    height: 9,
    borderRadius: 5,
    borderWidth: 1.4,
    borderColor: '#fff',
    position: 'absolute',
    bottom: 0,
    right: -2,
  },
  name: { fontWeight: '600', fontSize: 12, color: '#202020' },
  subtitle: { fontSize: 10, color: '#999', marginTop: 2 },
});
