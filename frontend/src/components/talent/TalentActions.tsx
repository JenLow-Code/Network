import React,{useRef,useState} from 'react';
import {ActivityIndicator,Image,Modal,Pressable,ScrollView,Text,TextInput,View} from 'react-native';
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
 const [mode,setMode]=useState<'collaboration'|null>(null);
 const [recommendExpanded,setRecommendExpanded]=useState(false),[recommendError,setRecommendError]=useState('');
 const [openingContact,setOpeningContact]=useState<string|null>(null);
 const [note,setNote]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 const [request,setRequest]=useState<RequestState|null>(null);
 const [statusError,setStatusError]=useState(false);
 const lock=useRef(false);
 const valid=item.source==='api'&&/^talent-[a-f0-9-]{36}$/i.test(item.id)&&!item.isOwner;
 const path='/api/publications/'+encodeURIComponent(item.id)+'/collaboration';
 useFocusEffect(React.useCallback(()=>{
  let active=true;setStatusError(false);
  if(!valid)return;
  void api<{request:RequestState|null}>(path,{auth:'required'}).then(r=>{if(active){setRequest(r.request);}}).catch(()=>{if(active){setStatusError(true);}});
  return()=>{active=false;};
 },[path,valid]));
 if(!valid)return null;
 const contacts=contactInbox.items.filter(x=>x.status==='accepted'&&x.member.handle!==item.authorHandle);
 const open=()=>{setError('');setNote('');setRecommendExpanded(false);setMode('collaboration');};
 const toggleRecommend=()=>{if(lock.current)return;setRecommendError('');setRecommendExpanded(!recommendExpanded);if(!recommendExpanded)void contactInbox.refresh();};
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
  if(lock.current)return;lock.current=true;setOpeningContact(handle);setRecommendError('');
  try{
   const id=await openDirectConversation(handle);
   const draft='Je pense que ce talent pourrait t’intéresser : '+item.skill+' — '+item.author+'.\nhttps://network.jenlow.net/person/'+item.id;
   setRecommendExpanded(false);void communication.refreshMessages();
   router.push({pathname:'/chat/[id]',params:{id,draft}});
  }catch{setRecommendError('Conversation indisponible. Réessaie.');}
  finally{lock.current=false;setOpeningContact(null);}
 };
 const button=(label:string,action:()=>void,secondary=false,disabled=false)=><Pressable accessibilityRole="button" accessibilityState={{disabled}} disabled={disabled} onPress={action} style={{minHeight:52,borderRadius:9,paddingHorizontal:14,paddingVertical:12,alignItems:'center',justifyContent:'center',flexDirection:'row',gap:8,backgroundColor:secondary?'#FFFFFF':magenta,borderWidth:1,borderColor:magenta,opacity:disabled ? .65 : 1}}>
  <Text style={{fontWeight:'700',fontSize:14,color:secondary?magenta:'#FFFFFF',flexShrink:1,textAlign:'center'}}>{label}</Text>
 </Pressable>;
 return <View style={{paddingTop:7,gap:8}}>
  {button(request?.status==='pending'?'Demande envoyée':request?.status==='accepted'?'Collaboration acceptée':request?.status==='declined'?'Demande refusée':'Proposer une collaboration',open,false,!!request)}
  <View style={{borderWidth:1,borderColor:magenta,borderRadius:9,backgroundColor:theme.surface,overflow:'hidden'}}>
   <Pressable accessibilityRole="button" accessibilityState={{expanded:recommendExpanded,disabled:!!openingContact}} disabled={!!openingContact} onPress={toggleRecommend} style={{minHeight:50,alignItems:'center',justifyContent:'center',paddingHorizontal:14,paddingVertical:12}}>
    <Text style={{fontWeight:'700',fontSize:14,color:theme.accent,textAlign:'center'}}>{recommendExpanded?'À qui recommander ce talent ?':'Recommander ce talent'}</Text>
    {recommendExpanded?<View style={{position:'absolute',right:12}}><Ionicons name="chevron-up" size={17} color={theme.accent}/></View>:null}
   </Pressable>
   {recommendExpanded?<View style={{paddingHorizontal:14,paddingBottom:8}}>
    {contactInbox.refreshing&&!contacts.length?<ActivityIndicator color={magenta} style={{padding:14}}/>:null}
    <ScrollView nestedScrollEnabled style={{maxHeight:280}} keyboardShouldPersistTaps="handled">
     {contacts.map((x,index)=><Pressable key={x.id} onPress={()=>void recommend(x.member.handle)} disabled={!!openingContact} accessibilityRole="button" style={({pressed})=>({minHeight:53,paddingVertical:8,paddingHorizontal:3,borderTopWidth:index===0?0:1,borderColor:theme.border,flexDirection:'row',alignItems:'center',gap:11,opacity:openingContact&&openingContact!==x.member.handle ? .5 : pressed ? .72 : 1})}>
      {x.member.avatarUrl?<Image source={{uri:x.member.avatarUrl}} style={{width:34,height:34,borderRadius:17}}/>:<View style={{width:34,height:34,borderRadius:17,backgroundColor:theme.background,alignItems:'center',justifyContent:'center'}}><Ionicons name="person-outline" size={17} color={theme.muted}/></View>}
      <Text style={{flex:1,color:theme.foreground,fontSize:14,fontWeight:'500'}}>{x.member.displayName}</Text>
      {openingContact===x.member.handle?<ActivityIndicator size="small" color={theme.accent}/>:<Ionicons name="chevron-forward" size={16} color={theme.muted}/>}
     </Pressable>)}
    </ScrollView>
    {!contactInbox.refreshing&&!contacts.length?<Text style={{color:theme.muted,fontSize:13,textAlign:'center',paddingVertical:12}}>{contactInbox.state==='error'?'Contacts indisponibles. Ferme et réessaie.':'Aucun contact à qui recommander ce talent.'}</Text>:null}
    {!!recommendError?<Text accessibilityRole="alert" style={{fontSize:12,color:theme.accent,paddingVertical:8}}>{recommendError}</Text>:null}
   </View>:null}
  </View>
  <Modal visible={mode==='collaboration'} transparent animationType="fade" onRequestClose={close}>
   <View style={{flex:1,justifyContent:'center',padding:22,backgroundColor:'rgba(0,0,0,.55)'}}>
    <View style={{backgroundColor:theme.surface,borderRadius:13,padding:22,gap:13,maxWidth:460,width:'100%',alignSelf:'center',maxHeight:'85%'}}>
     <View style={{flexDirection:'row',alignItems:'center',gap:12}}>
      <Text style={{fontSize:18,fontWeight:'600',color:theme.foreground,flex:1}}>Proposer une collaboration</Text>
      <Pressable onPress={close} disabled={busy} accessibilityLabel="Fermer"><Ionicons name="close" size={23} color={theme.foreground}/></Pressable>
     </View>
     <Text style={{fontSize:14,fontWeight:'600',color:theme.foreground}}>{item.skill} · {item.author}</Text>
     {statusError?<Text style={{fontSize:12,color:theme.muted}}>Le statut de ta demande est momentanément indisponible. Tu peux toutefois envoyer ta proposition.</Text>:null}
     <Text style={{fontSize:13,lineHeight:20,color:theme.muted}}>La personne recevra ta proposition dans ses notifications. Cela ne l’ajoute pas à ton cercle personnel.</Text>
     <TextInput value={note} onChangeText={setNote} editable={!busy} maxLength={500} multiline placeholder="Ajouter un message (facultatif)" placeholderTextColor={theme.muted} style={{minHeight:90,padding:11,borderWidth:1,borderColor:theme.border,borderRadius:8,color:theme.foreground,textAlignVertical:'top'}}/>
     {button(busy?'Envoi…':'Envoyer la proposition',()=>void propose(),false,busy)}
     {!!error?<Text accessibilityRole="alert" style={{fontSize:13,color:magenta}}>{error}</Text>:null}
    </View>
   </View>
  </Modal>
 </View>;
}
