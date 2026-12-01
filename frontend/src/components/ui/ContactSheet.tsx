import React, { useEffect, useRef, useState } from 'react';
import {api,ApiRequestError} from '@/lib/api/client';
import {isRetiredFixture} from '@/lib/api/realRecords';
import {
  Animated,
  Image, Modal, ScrollView, TextInput, Share,
  Dimensions,
  PanResponder,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import {useAppTheme} from '@/theme/AppTheme';
import { Avatar } from './Avatar';
import { useApp } from '@/context/AppContext';
type Member={id:string;handle:string;displayName:string;avatarUrl?:string|null;isDemo?:boolean};
type Contact={id:string;member:Member;status:string;direction:'incoming'|'outgoing'};
export function ContactSheet() {
  const {email}=useApp();
  const theme=useAppTheme();
  const [requests,setRequests]=useState<Contact[]>([]);
  const [reload,setReload]=useState(0);
  const [add,setAdd]=useState(false),[code,setCode]=useState(''),[ownCode,setOwnCode]=useState('');
  const [found,setFound]=useState<{member:Member;status:string}|null>(null);
  const [notice,setNotice]=useState('');
  const lock=useRef(false);
  const generation=useRef(0);
  useFocusEffect(React.useCallback(()=>{setReload(n=>n+1);},[]));
  useEffect(()=>{generation.current++;setAdd(false);setCode('');setOwnCode('');setFound(null);setNotice('');lock.current=false;setBusy(false);return()=>{generation.current++;};},[email]);
  const [contacts,setContacts]=useState<Contact[]>([]);
  const [state,setState]=useState<'loading'|'ready'|'error'>('loading');
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const expandedHeight = Math.min(Dimensions.get('window').height * 0.64, 490);
  const translate = useRef(new Animated.Value(0)).current;
  const [open, setOpen] = useState(false);
  useEffect(()=>{let active=true;setContacts([]);setRequests([]);setError('');setState('loading');
    if(open)void api<{items:Contact[];requests:Contact[]}>('/api/contacts',{auth:'required'}).then(result=>{
      if(active){setContacts(result.items.filter(p=>p.member?.id&&p.member.handle&&!isRetiredFixture(p.member)));setRequests((result.requests||[]).filter(p=>p.member?.id&&!isRetiredFixture(p.member)));setState('ready');}
    }).catch(()=>{if(active)setState('error');});
    return()=>{active=false;};
  },[email,open,reload]);
  const act=async(work:()=>Promise<void>)=>{
    if(lock.current)return;const current=generation.current;lock.current=true;setBusy(true);setNotice('');setError('');
    try{await work();}catch(e){if(current===generation.current){
      const code=e instanceof ApiRequestError?e.code:'';
      const messages:Record<string,string>={invalid_contact_code:'Vérifie le code saisi.',contact_not_found:'Aucun contact trouvé avec ce code.',self_contact:'C’est ton propre code.',already_contact:'Cette personne est déjà dans tes contacts.',request_pending:'Une demande est déjà en attente.',request_closed:'Une demande précédente a été refusée.'};
      setNotice(messages[code]||'Action non confirmée. Réessaie.');
      setError(messages[code]||'Action non confirmée. Réessaie.');
    }}finally{if(current===generation.current){lock.current=false;setBusy(false);}}
  };
  const lookup=()=>{setFound(null);void act(async()=>{const current=generation.current;const result=await api<{member:Member;status:string}>('/api/contacts/lookup',{method:'POST',auth:'required',body:{code}});if(current===generation.current)setFound(result);});};
  const send=()=>void act(async()=>{const current=generation.current;const r=await api<{request:{status:string}}>('/api/contacts/requests',{method:'POST',auth:'required',body:{code}});if(r.request.status!=='pending')throw Error('not confirmed');if(current===generation.current){setNotice('Demande envoyée.');setFound(v=>v?{...v,status:'pending'}:null);setReload(n=>n+1);}});
  const decide=(id:string,decision:'accept'|'decline')=>void act(async()=>{const current=generation.current;const result=await api<{request:{status:string}}>('/api/contacts/requests/'+encodeURIComponent(id),{method:'PATCH',auth:'required',body:{decision}});if(result.request.status!==(decision==='accept'?'accepted':'declined'))throw Error('not confirmed');if(current===generation.current)setReload(n=>n+1);});
  const showOwnCode=()=>void act(async()=>{const current=generation.current;const result=await api<{code:string}>('/api/me/contact-code',{method:'POST',auth:'required'});if(current===generation.current)setOwnCode(result.code);});
  const avatar=(member:Member)=>member.avatarUrl?<Image source={{uri:member.avatarUrl}} style={{width:32,height:32,borderRadius:16}}/>:<Avatar size={32}/>;
  const profile=(member:Member)=>router.push({pathname:'/member/[name]',params:{name:member.handle}});
  const openRef = useRef(false);
  function go(next: boolean) {
    openRef.current = next;
    setOpen(next);
    Animated.spring(translate, {
      toValue: next ? 1 : 0,
      useNativeDriver: false,
      tension: 65,
      friction: 12,
    }).start();
  }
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
      <View {...pan.panHandlers} style={styles.handleArea}>
        <View style={styles.handle} />
        <View style={styles.titleRow}>
          <Text style={[styles.heading,{color:theme.foreground}]}>Mes contacts</Text>
          <Ionicons name={open ? 'chevron-down' : 'chevron-up'} size={16} color="#9a9a9a" />
        </View>
      </View>
      <View style={{ flex: 1, overflow: 'hidden' }}>
        {open?<ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{paddingBottom:15}}>
          <Pressable onPress={()=>{setAdd(true);setFound(null);setNotice('');setError('');setCode('');}} accessibilityRole="button" style={[styles.contact,{height:44}]}>
            <Ionicons name="person-add-outline" size={20} color={theme.accent}/><Text style={{color:theme.accent,fontSize:13,fontWeight:'600'}}>Ajouter un contact</Text>
          </Pressable>
          <Pressable onPress={()=>setReload(n=>n+1)} accessibilityRole="button" style={{padding:12}}><Text style={{fontSize:12,color:theme.muted}}>Actualiser</Text></Pressable>
          {state==='loading'?<Text style={{padding:12,color:theme.muted}}>Chargement…</Text>:state==='error'?<Text style={{padding:12,color:theme.muted}}>Contacts indisponibles.</Text>:!contacts.length&&!requests.length?<Text style={{padding:12,color:theme.muted}}>Aucun contact.</Text>:null}
          {!!error&&!add&&<Text accessibilityRole="alert" style={{padding:12,color:'#A51D4F'}}>{error}</Text>}
          {requests.map(({member,id,direction})=><View key={id} style={[styles.contact,{height:'auto',minHeight:61,paddingVertical:8,flexWrap:'wrap'}]}>
            {avatar(member)}<View style={{flex:1}}><Text style={{color:theme.foreground,fontWeight:'600'}}>{member.displayName}</Text><Text style={{fontSize:11,color:theme.muted}}>{direction==='incoming'?'Demande reçue':'Demande envoyée'}</Text></View>
            {direction==='incoming'?<><Pressable disabled={busy} onPress={()=>decide(id,'accept')} accessibilityRole="button" style={{padding:8}}><Text style={{color:theme.accent,fontWeight:'600'}}>Accepter</Text></Pressable><Pressable disabled={busy} onPress={()=>decide(id,'decline')} accessibilityRole="button" style={{padding:8}}><Text style={{color:theme.muted}}>Refuser</Text></Pressable></>:null}
          </View>)}
          {contacts.map(({member})=><Pressable key={member.id} onPress={()=>profile(member)} accessibilityRole="button" style={[styles.contact,{borderBottomWidth:1,borderColor:theme.border}]}>
            {avatar(member)}<View style={{flex:1}}><Text style={{fontWeight:'600',color:theme.foreground}}>{member.displayName}</Text></View><Ionicons name="chevron-forward" color={theme.muted} size={18}/>
          </Pressable>)}
        </ScrollView>:null}
      </View>
      <Modal visible={add} transparent animationType="fade" onRequestClose={()=>{if(!busy)setAdd(false);}}>
        <View style={{flex:1,justifyContent:'center',padding:20,backgroundColor:'rgba(0,0,0,.45)'}}>
          <ScrollView keyboardShouldPersistTaps="handled" style={{maxHeight:'85%',maxWidth:460,width:'100%',alignSelf:'center',backgroundColor:theme.surface,borderRadius:15}} contentContainerStyle={{padding:20,gap:12}}>
            <View style={{flexDirection:'row',alignItems:'center',justifyContent:'space-between'}}><Text style={{fontSize:18,fontWeight:'700',color:theme.foreground}}>Ajouter un contact</Text><Pressable disabled={busy} onPress={()=>setAdd(false)} accessibilityLabel="Fermer"><Ionicons name="close" size={24} color={theme.foreground}/></Pressable></View>
            <Text style={{color:theme.muted,fontSize:12}}>Entre le code Network que cette personne t’a partagé.</Text>
            <TextInput value={code} editable={!busy} onChangeText={value=>{setCode(value);setFound(null);setNotice('');}} autoCapitalize="characters" autoCorrect={false} maxLength={40} placeholder="Code Network" placeholderTextColor={theme.muted} accessibilityLabel="Code Network du contact" style={{minHeight:44,borderWidth:1,borderColor:theme.border,borderRadius:8,padding:10,color:theme.foreground}}/>
            <Pressable disabled={busy||code.replace(/[\s-]/g,'').length!==20} accessibilityRole="button" onPress={lookup} style={{padding:12,alignItems:'center',backgroundColor:theme.accent,borderRadius:8,opacity:busy||code.replace(/[\s-]/g,'').length!==20?0.5:1}}><Text style={{color:'#fff',fontWeight:'600'}}>Rechercher</Text></Pressable>
            {found?<View style={{gap:10,borderWidth:1,borderColor:theme.border,borderRadius:10,padding:12}}>
              <View style={{flexDirection:'row',alignItems:'center',gap:10}}>{avatar(found.member)}<Text style={{color:theme.foreground,fontWeight:'700'}}>{found.member.displayName}</Text></View>
              {found.status==='none'?<Pressable disabled={busy} onPress={send} accessibilityRole="button" style={{padding:10}}><Text style={{color:theme.accent,fontWeight:'600'}}>Envoyer une demande de contact</Text></Pressable>:<Text style={{color:theme.muted}}>{found.status==='accepted'?'Déjà dans tes contacts':found.status==='pending'?'Demande en attente':'Demande clôturée'}</Text>}
            </View>:null}
            {!!notice&&<Text accessibilityRole="alert" style={{fontSize:12,color:theme.foreground}}>{notice}</Text>}
            <View style={{borderTopWidth:1,borderColor:theme.border,paddingTop:12,gap:8}}>
              <Pressable disabled={busy} onPress={showOwnCode} accessibilityRole="button"><Text style={{color:theme.accent,fontWeight:'600'}}>Mon code Network</Text></Pressable>
              {!!ownCode&&<><Text selectable style={{color:theme.foreground,fontSize:16,fontWeight:'600'}}>{ownCode}</Text><Pressable onPress={()=>void Share.share({message:ownCode}).catch(()=>{})} accessibilityRole="button"><Text style={{color:theme.accent}}>Partager mon code</Text></Pressable></>}
            </View>
          </ScrollView>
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
  handleArea: { height: 50, justifyContent: 'center', paddingHorizontal: 15 },
  handle: {
    alignSelf: 'center',
    height: 4,
    width: 42,
    borderRadius: 4,
    backgroundColor: '#d5d5d5',
    marginBottom: 8,
  },
  titleRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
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
