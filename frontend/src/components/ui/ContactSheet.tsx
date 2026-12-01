import React, { useEffect, useRef, useState } from 'react';
import {api,ApiRequestError} from '@/lib/api/client';
import {isRetiredFixture} from '@/lib/api/realRecords';
import {
  Animated,
  Dimensions,
  PanResponder,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  ScrollView,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { Avatar } from './Avatar';
import { useApp } from '@/context/AppContext';
type Contact={id:string;direction:'sent'|'received';status:string;member:{id:string;handle:string;displayName:string;isDemo?:boolean}};
type ContactsResponse={code:string;items:Contact[];requests:Contact[]};
type Match={displayName:string;handle?:string};
export function ContactSheet() {
  const {email}=useApp();
  const [contacts,setContacts]=useState<Contact[]>([]);
  const [requests,setRequests]=useState<Contact[]>([]);
  const [myCode,setMyCode]=useState('');
  const [adding,setAdding]=useState(false);
  const [code,setCode]=useState('');
  const [match,setMatch]=useState<Match|null>(null);
  const [message,setMessage]=useState('');
  const [retry,setRetry]=useState(0);
  const apply=(result:ContactsResponse)=>{setContacts(result.items.filter(p=>p.member?.id&&p.member.handle&&!isRetiredFixture(p.member)));setRequests(result.requests||[]);setMyCode(result.code||'');setState('ready');};
  const [state,setState]=useState<'loading'|'ready'|'error'>('loading');
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const expandedHeight = Math.min(Dimensions.get('window').height * 0.64, 490);
  const translate = useRef(new Animated.Value(0)).current;
  const [open, setOpen] = useState(false);
  useEffect(()=>{let active=true;setContacts([]);setRequests([]);setMyCode('');setError('');setState('loading');setAdding(false);setCode('');setMatch(null);setMessage('');
    if(open)void api<ContactsResponse>('/api/contacts',{auth:'required'}).then(result=>{
      if(active)apply(result);
    }).catch(()=>{if(active)setState('error');});
    return()=>{active=false;};
  },[email,open,retry]);
  const search=async()=>{
    if(busy||!code.trim())return;setBusy(true);setError('');setMessage('');setMatch(null);
    try{const result=await api<{member:Match}>('/api/contacts/lookup',{auth:'required',method:'POST',body:{code}});setMatch(result.member);}
    catch(e){setError(e instanceof ApiRequestError&&e.code==='self_contact'?'C’est ton propre code.':e instanceof ApiRequestError&&(e.status===400||e.status===404)?'Code invalide ou membre introuvable.':'Recherche indisponible.');}finally{setBusy(false);}
  };
  const request=async()=>{
    if(busy||!match)return;setBusy(true);setError('');
    try{apply(await api<ContactsResponse>('/api/contacts/requests',{auth:'required',method:'POST',body:{code}}));setMatch(null);setCode('');setAdding(false);setMessage('Demande envoyée.');}
    catch(e){setError(e instanceof ApiRequestError&&e.status===409?'Ce contact ou cette demande existe déjà.':'Demande non confirmée.');}finally{setBusy(false);}
  };
  const respond=async(id:string,status:'accepted'|'declined')=>{
    if(busy)return;setBusy(true);setError('');
    try{apply(await api<ContactsResponse>('/api/contacts/requests/'+encodeURIComponent(id),{auth:'required',method:'PATCH',body:{status}}));setMessage(status==='accepted'?'Contact ajouté.':'Demande refusée.');}
    catch{setError('Réponse non confirmée.');}finally{setBusy(false);}
  };
  const chat=async(handle:string)=>{
    if(busy)return;setBusy(true);setError('');
    try{const result=await api<{conversationId:string}>('/api/conversations',{auth:'required',method:'POST',body:{handle}});
      if(!result.conversationId)throw Error('missing conversation');
      router.push({pathname:'/chat/[id]',params:{id:result.conversationId}});
    }catch{setError('Impossible d’ouvrir cette conversation.');}finally{setBusy(false);}
  };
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
    <Animated.View style={[styles.shell, { height }]}>
      <View {...pan.panHandlers} style={styles.handleArea}>
        <View style={styles.handle} />
        <View style={styles.titleRow}>
          <Text style={styles.heading}>Mes contacts</Text>
          <Ionicons name={open ? 'chevron-down' : 'chevron-up'} size={16} color="#9a9a9a" />
        </View>
      </View>
      <ScrollView keyboardShouldPersistTaps="handled" style={{flex:1}} contentContainerStyle={{paddingBottom:12}}>
        {open?<><Pressable accessibilityRole="button" onPress={()=>{setAdding(v=>!v);setError('');setMatch(null);}} style={{flexDirection:'row',alignItems:'center',gap:9,padding:12,marginHorizontal:12,borderWidth:1,borderColor:'#ddd',borderRadius:9}}><Ionicons name="person-add-outline" size={20} color="#CB245C"/><Text style={{fontWeight:'600',color:'#CB245C'}}>Ajouter un contact</Text></Pressable>
        {adding?<View style={{padding:12,gap:9}}>
          <Text style={{fontSize:12,color:'#666'}}>Saisis le code que ton contact t’a partagé.</Text>
          <TextInput value={code} editable={!busy} autoCapitalize="none" autoCorrect={false} onChangeText={v=>{setCode(v);setMatch(null);setError('');}} onSubmitEditing={()=>void search()} placeholder="Code Network" accessibilityLabel="Code du contact" style={{padding:10,borderWidth:1,borderColor:'#ddd',borderRadius:8,color:'#202020'}}/>
          <Pressable disabled={busy||!code.trim()} onPress={()=>void search()} accessibilityRole="button" style={{padding:11,backgroundColor:'#F7EAF0',borderRadius:8}}><Text style={{color:'#CB245C',textAlign:'center'}}>Rechercher</Text></Pressable>
          {match?<View style={{gap:8,padding:9,borderWidth:1,borderColor:'#ddd',borderRadius:8}}><Text style={{fontWeight:'700',color:'#202020'}}>{match.displayName}</Text>{match.handle?<Pressable onPress={()=>router.push({pathname:'/member/[name]',params:{name:match.handle!}})}><Text style={{color:'#666'}}>Voir le profil</Text></Pressable>:null}<Pressable disabled={busy} onPress={()=>void request()} style={{padding:11,backgroundColor:'#CB245C',borderRadius:8}}><Text style={{color:'#fff',textAlign:'center'}}>Envoyer une demande</Text></Pressable></View>:null}
          {myCode?<View style={{gap:5}}><Text style={{fontSize:12,color:'#666'}}>Mon code à partager</Text><Text selectable style={{fontSize:12,color:'#202020'}}>{myCode.match(/.{1,8}/g)?.join('-')}</Text></View>:null}
        </View>:null}
        {!!message&&<Text accessibilityRole="alert" style={{padding:12,color:'#27845B'}}>{message}</Text>}
        {requests.map(r=><View key={r.id} style={{padding:12,gap:7,borderBottomWidth:1,borderColor:'#eee'}}><Text style={{fontWeight:'600',color:'#202020'}}>{r.member.displayName}</Text>{r.direction==='received'?<View style={{flexDirection:'row',gap:12}}><Pressable disabled={busy} onPress={()=>void respond(r.id,'accepted')}><Text style={{color:'#27845B'}}>Accepter</Text></Pressable><Pressable disabled={busy} onPress={()=>void respond(r.id,'declined')}><Text style={{color:'#CB245C'}}>Refuser</Text></Pressable></View>:<Text style={{color:'#777',fontSize:12}}>Demande en attente</Text>}</View>)}
        {state==='loading'?<Text style={{padding:12,color:'#999'}}>Chargement…</Text>:state==='error'?<Pressable onPress={()=>setRetry(v=>v+1)}><Text style={{padding:12,color:'#999'}}>Contacts indisponibles. Réessayer</Text></Pressable>:!contacts.length?<Text style={{padding:12,color:'#999'}}>Aucun contact.</Text>:null}
        {!!error&&<Text style={{padding:12,color:'#A51D4F'}}>{error}</Text>}
        {contacts.map(({member})=><Pressable key={member.id} disabled={busy} onPress={()=>void chat(member.handle)} style={[styles.contact,{borderBottomWidth:1}]}>
          <Avatar size={32}/><View style={{flex:1}}><Text style={styles.name}>{member.displayName}</Text></View>
          <Ionicons name="chatbubble-ellipses-outline" color="#888" size={20}/>
        </Pressable>)}</>:null}
      </ScrollView>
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
