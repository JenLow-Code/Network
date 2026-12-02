import React,{useRef,useState} from 'react';
import {ActivityIndicator,Modal,Pressable,ScrollView,Text,TextInput,View} from 'react-native';
import {Ionicons} from '@expo/vector-icons';
import {router,useFocusEffect} from 'expo-router';
import {useApp} from '@/context/AppContext';
import {useAppTheme} from '@/theme/AppTheme';
import type {PersonPublication} from '@/domain/publication';
import {api,ApiRequestError} from '@/lib/api/client';
import {openDirectConversation} from '@/lib/api/directConversation';

type RequestState={id:string;status:'pending'|'accepted'|'declined'};
const magenta='#CB245C';
export function TalentActions({item}:{item:PersonPublication}){
 const theme=useAppTheme(),{contactInbox,communication}=useApp();
 const [mode,setMode]=useState<'collaboration'|'recommend'|null>(null);
 const [note,setNote]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 const [request,setRequest]=useState<RequestState|null>(null),[loaded,setLoaded]=useState(false);
 const [statusError,setStatusError]=useState(false),[retry,setRetry]=useState(0);
 const lock=useRef(false);
 const valid=item.source==='api'&&/^talent-[a-f0-9-]{36}$/i.test(item.id)&&!item.isOwner;
 const path='/api/publications/'+encodeURIComponent(item.id)+'/collaboration';
 useFocusEffect(React.useCallback(()=>{
  let active=true;setLoaded(false);setStatusError(false);
  if(!valid)return;
  void api<{request:RequestState|null}>(path,{auth:'required'}).then(r=>{if(active){setRequest(r.request);setLoaded(true);}}).catch(()=>{if(active){setStatusError(true);setLoaded(true);}});
  return()=>{active=false;};
 },[path,valid,retry]));
 if(!valid)return null;
 const contacts=contactInbox.items.filter(x=>x.status==='accepted'&&x.member.handle!==item.authorHandle);
 const open=(next:'collaboration'|'recommend')=>{setError('');setNote('');setMode(next);if(next==='recommend')void contactInbox.refresh();};
 const close=()=>{if(!lock.current)setMode(null);};
 const propose=async()=>{
  if(lock.current)return;lock.current=true;setBusy(true);setError('');
  try{
   const result=await api<{request:RequestState}>(path,{auth:'required',method:'POST',body:{message:note.trim()}});
   if(!result.request?.id||!['pending','accepted','declined'].includes(result.request.status))throw Error('not confirmed');
   setRequest(result.request);setMode(null);
  }catch(e){setError(e instanceof ApiRequestError&&e.status===429?'Limite de demandes atteinte ou talent indisponible. Réessaie plus tard.':'Envoi non confirmé. Réessaie.');}
  finally{lock.current=false;setBusy(false);}
 };
 const recommend=async(handle:string)=>{
  if(lock.current)return;lock.current=true;setBusy(true);setError('');
  try{
   const id=await openDirectConversation(handle);
   const draft='Je pense que ce talent pourrait t’intéresser : '+item.skill+' — '+item.author+'.\nhttps://network.jenlow.net/person/'+item.id;
   setMode(null);void communication.refreshMessages();
   router.push({pathname:'/chat/[id]',params:{id,draft}});
  }catch{setError('Conversation indisponible. Vérifie que cette personne est toujours dans tes contacts.');}
  finally{lock.current=false;setBusy(false);}
 };
 const button=(label:string,action:()=>void,secondary=false,disabled=false)=><Pressable accessibilityRole="button" accessibilityState={{disabled}} disabled={disabled} onPress={action} style={{minHeight:52,borderRadius:9,paddingHorizontal:14,paddingVertical:12,alignItems:'center',justifyContent:'center',flexDirection:'row',gap:8,backgroundColor:secondary?'#FFFFFF':magenta,borderWidth:1,borderColor:magenta,opacity:disabled ? .65 : 1}}>
  {secondary?<Ionicons name="paper-plane-outline" size={16} color={magenta}/>:null}
  <Text style={{fontWeight:'700',fontSize:14,color:secondary?magenta:'#FFFFFF',flexShrink:1,textAlign:'center'}}>{label}</Text>
 </Pressable>;
 return <View style={{paddingTop:7,gap:8}}>
  {statusError?button('Réessayer le chargement',()=>setRetry(n=>n+1)):button(!loaded?'Chargement…':request?.status==='pending'?'Demande envoyée':request?.status==='accepted'?'Collaboration acceptée':request?.status==='declined'?'Demande refusée':'Proposer une collaboration',()=>open('collaboration'),false,!loaded||!!request)}
  {button('Recommander ce talent',()=>open('recommend'),true)}
  <Modal visible={!!mode} transparent animationType="fade" onRequestClose={close}>
   <View style={{flex:1,justifyContent:'center',padding:22,backgroundColor:'rgba(0,0,0,.55)'}}>
    <View style={{backgroundColor:theme.surface,borderRadius:13,padding:22,gap:13,maxWidth:460,width:'100%',alignSelf:'center',maxHeight:'85%'}}>
     <View style={{flexDirection:'row',alignItems:'center',gap:12}}>
      <Text style={{fontSize:20,fontFamily:'serif',color:theme.foreground,flex:1}}>{mode==='collaboration'?'Proposer une collaboration':'Recommander ce talent'}</Text>
      <Pressable onPress={close} disabled={busy} accessibilityLabel="Fermer"><Ionicons name="close" size={23} color={theme.foreground}/></Pressable>
     </View>
     <Text style={{fontSize:14,fontWeight:'600',color:theme.foreground}}>{item.skill} · {item.author}</Text>
     {mode==='collaboration'?<>
      <Text style={{fontSize:13,lineHeight:20,color:theme.muted}}>La personne recevra ta proposition dans ses notifications. Cela ne l’ajoute pas à ton cercle personnel.</Text>
      <TextInput value={note} onChangeText={setNote} editable={!busy} maxLength={500} multiline placeholder="Ajouter un message (facultatif)" placeholderTextColor={theme.muted} style={{minHeight:90,padding:11,borderWidth:1,borderColor:theme.border,borderRadius:8,color:theme.foreground,textAlignVertical:'top'}}/>
      {button(busy?'Envoi…':'Envoyer la proposition',()=>void propose(),false,busy)}
     </>:<>
      <Text style={{fontSize:13,lineHeight:20,color:theme.muted}}>Choisis un contact. Tu pourras vérifier et envoyer la recommandation dans Messages.</Text>
      {contactInbox.refreshing?<ActivityIndicator color={magenta}/>:null}
      <ScrollView style={{maxHeight:280}} contentContainerStyle={{gap:3}}>
       {contacts.map(x=><Pressable key={x.id} onPress={()=>void recommend(x.member.handle)} disabled={busy} accessibilityRole="button" style={{paddingVertical:12,borderBottomWidth:1,borderColor:theme.border,flexDirection:'row',alignItems:'center',gap:8}}>
        <Text style={{flex:1,color:theme.foreground,fontSize:14}}>{x.member.displayName}</Text><Ionicons name="chevron-forward" size={18} color={theme.muted}/>
       </Pressable>)}
       {!contactInbox.refreshing&&!contacts.length?<Text style={{color:theme.muted,fontSize:13}}>{contactInbox.state==='error'?'Contacts indisponibles. Ferme et réessaie.':'Aucun contact à qui recommander ce talent.'}</Text>:null}
      </ScrollView>
     </>}
     {!!error?<Text accessibilityRole="alert" style={{fontSize:13,color:magenta}}>{error}</Text>:null}
    </View>
   </View>
  </Modal>
 </View>;
}
