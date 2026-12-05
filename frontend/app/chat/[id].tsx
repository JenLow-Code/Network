import {musicInvitationMessage} from '@/domain/musicInvitation';
import {MusicInvitationCard} from '@/components/music/MusicInvitationCard';
import { Text, TextInput } from '@/i18n/LocalizedText';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator, AppState,
  KeyboardAvoidingView,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams, useFocusEffect } from 'expo-router';
import { Nav } from '@/components/navigation/Nav';
import { TopActions } from '@/components/navigation/TopActions';
import { goBack } from '@/components/navigation/goBack';
import { colors as c } from '@/theme/colors';
import {useApp} from '@/context/AppContext';
import { api,ApiRequestError } from '@/lib/api/client';
import { useAppTheme } from '@/theme/AppTheme';
import {workspaceCanvas,workspaceLayout,PAGE_TITLE_FONT_SIZE,PAGE_TITLE_LINE_HEIGHT} from '@/theme/workspaceLayout';
import { useMusicWorkspaces } from '@/domain/musicWorkspace';
import {parseTalentRecommendation,composeTalentRecommendation,talentRecommendationNoteLimit} from '@/domain/talentRecommendation';
import {TalentRecommendationCard} from '@/components/talent/TalentRecommendationCard';
import {MemberProfileLink, MemberAvatar} from '@/components/profile/MemberProfileLink';
import type {NetworkConversation, ConversationMember} from '@/lib/api/useCommunication';

type MusicChatMessage = {
  id: string; seq?:number; body: string | null; sentAt: string; mine: boolean;
  sender?: { displayName?: string } | null;
  musicSection?: {id:string;title:string}|null;
};

/** Shared, server-backed chat. Unlike draft notes, these messages reach other members. */
function MusicSharedConversation({ conversationId }: { conversationId: string }) {
  const theme = useAppTheme();
  const {width}=useWindowDimensions();
  const {sectionId,sectionTitle,projectId,draft} = useLocalSearchParams<{
    sectionId?:string;sectionTitle?:string;projectId?:string;draft?:string;
  }>();
  const workspaces=useMusicWorkspaces();
  const {communication}=useApp();
  const refreshMessages=communication.refreshMessages;
  const alive=useRef(false),focused=useRef(false),loadRevision=useRef(0),sendLock=useRef(false);
  const retryMessage=useRef<{body:string;id:string}|null>(null);
  useEffect(()=>{alive.current=true;return()=>{alive.current=false;loadRevision.current++;};},[]);
  const direct=/^[a-f0-9-]{36}$/i.test(conversationId);
  const [contextId,setContextId] = useState(direct?'':sectionId||'');
  const [contextTitle,setContextTitle] = useState(direct?'':sectionTitle||'');
  const [title,setTitle] = useState('Conversation');
  const [peer,setPeer] = useState<ConversationMember|null>(null);
  const [items,setItems] = useState<MusicChatMessage[]>([]);
  const confirmedMessages=useRef(new Map<string,MusicChatMessage>());
  const initialDraft=direct&&typeof draft==='string'?draft.slice(0,4000):'';
  const initialRecommendation=parseTalentRecommendation(initialDraft);
  const [recommendationId,setRecommendationId]=useState(initialRecommendation?.id||'');
  const [input,setInput] = useState(initialRecommendation?.note??initialDraft);
  const messageBody=recommendationId?composeTalentRecommendation(input,recommendationId):input.trim();
  const [error,setError] = useState('');
  const [busy,setBusy] = useState(false);
  const [loading,setLoading] = useState(true);
  const [available,setAvailable]=useState(false);
  const scroll=useRef<React.ComponentRef<typeof ScrollView>>(null);
  const reload=useCallback(async()=>{
    const revision=++loadRevision.current;
    const result=await api<{items:MusicChatMessage[]}>('/api/conversations/'+encodeURIComponent(conversationId)+'/messages?limit=100',{auth:'required'});
    if(!alive.current||revision!==loadRevision.current)return;
    const rows=result.items||[];
    for(const row of rows)confirmedMessages.current.delete(row.id);
    setItems([...rows.slice().reverse(),...confirmedMessages.current.values()]);
    setError('');
    const newest=rows[0]?.seq;
    if(focused.current&&typeof newest==='number'&&AppState.currentState!=='background'&&AppState.currentState!=='inactive'&&(Platform.OS!=='web'||typeof document==='undefined'||!document.hidden)){
      try{await api('/api/conversations/'+encodeURIComponent(conversationId)+'/read',{auth:'required',method:'POST',body:{through:newest}});void refreshMessages();}catch{/* Reading failure must not discard loaded messages. */}
    }
  },[conversationId,refreshMessages]);
  useFocusEffect(useCallback(()=>{
    let active=true;focused.current=true;setLoading(true);setAvailable(false);setError('');setPeer(null);
    void api<{conversation:Pick<NetworkConversation,'title'|'members'>}>('/api/conversations/'+encodeURIComponent(conversationId),{auth:'required'}).then(detail=>{
      if(!active)return;setTitle(detail.conversation.title||'Conversation');
      setPeer(direct?detail.conversation.members?.[0]??null:null);
      setAvailable(true);return reload();
    }).catch(()=>{if(active)setError('Discussion inaccessible.');}).finally(()=>{if(active)setLoading(false);});
    const timer=setInterval(()=>{if(active&&AppState.currentState!=='background'&&AppState.currentState!=='inactive'&&(Platform.OS!=='web'||typeof document==='undefined'||!document.hidden))void reload().catch(()=>{});},10000);
    return()=>{active=false;focused.current=false;loadRevision.current++;clearInterval(timer);};
  },[conversationId,direct,reload]));
  const sendMessage = async () => {
    if (!messageBody || messageBody.length>4000 || sendLock.current || loading || !available) return;
    sendLock.current=true;
    setBusy(true);setError('');
    const body = messageBody;
    const clientMessageId=retryMessage.current?.body===body?retryMessage.current.id:'msg-'+Date.now()+'-'+Math.random().toString(36).slice(2,10);
    retryMessage.current={body,id:clientMessageId};
    try {
      const sent=await api<{message?:{id?:string}} >('/api/conversations/' + encodeURIComponent(conversationId) + '/messages',{
        method:'POST',auth:'required',body:{
          type:'text',body,clientMessageId,
          ...(!direct&&contextId&&contextTitle?{musicSectionId:contextId,musicSectionTitle:contextTitle}:{}),
        },
      });
      retryMessage.current=null;
      if(!alive.current)return;
      // Keep the sent attachment visible immediately after a confirmed write.
      if(direct&&sent?.message?.id){
        const saved={id:sent.message.id,body,sentAt:new Date().toISOString(),mine:true};
        confirmedMessages.current.set(saved.id,saved);
        setItems(prev=>prev.some(item=>item.id===saved.id)?prev:[...prev,saved]);
        loadRevision.current++;
      }
      setInput('');setRecommendationId('');
      setContextId('');setContextTitle('');
      void refreshMessages();
      try{await reload();}catch{if(alive.current)setError('Message envoyé. Actualise pour afficher la discussion.');}
    } catch(e) { if(alive.current)setError(e instanceof ApiRequestError&&e.status===403?'Cette conversation n’est plus autorisée.':'Envoi non confirmé. Réessaie.'); }
    finally{sendLock.current=false;if(alive.current)setBusy(false);}
  };
  return <SafeAreaView style={{flex:1,backgroundColor:theme.background}}>
    <View style={{...workspaceCanvas(width),flexDirection:'row',alignItems:'center',gap:12,
      paddingVertical:16,borderBottomWidth:1,borderColor:theme.border,position:'relative',zIndex:30,overflow:'visible'}}>
      <Pressable onPress={()=>goBack('/space')} accessibilityRole="button" accessibilityLabel="Retour"
        style={{width:44,height:44,alignItems:'center',justifyContent:'center',zIndex:6,
          ...(workspaceLayout(width).desktop?{position:'absolute' as const,left:workspaceLayout(width).gutter,top:16}:{})}}>
        <Ionicons name="arrow-back-outline" size={22} color={theme.foreground}/>
      </Pressable>
      <View style={{flex:1,minWidth:0}}>
        <MemberProfileLink handle={peer?.handle} name={title} style={{flexDirection:'row',alignItems:'center',gap:8}}>
          {direct?<MemberAvatar uri={peer?.avatarUrl} size={36}/>:null}
          <Text numberOfLines={1} style={{flexShrink:1,fontWeight:'700',fontSize:PAGE_TITLE_FONT_SIZE,lineHeight:PAGE_TITLE_LINE_HEIGHT,color:theme.foreground}}>{title}</Text>
        </MemberProfileLink>
      </View>
      {!direct?<Pressable accessibilityRole="button" accessibilityLabel="Actualiser la discussion"
        onPress={()=>{void reload().catch(e=>setError(e instanceof Error?e.message:'Chargement impossible.'));}}>
        <Ionicons name="refresh-outline" size={20} color={theme.foreground}/>
      </Pressable>:null}
      <TopActions />
    </View>
    <ScrollView ref={scroll} onContentSizeChange={()=>scroll.current?.scrollToEnd({animated:false})} style={{flex:1}} contentContainerStyle={{...workspaceCanvas(width),paddingTop:16,paddingBottom:30,gap:10}}>
      {loading?<ActivityIndicator color="#CB245C"/>:null}
      {!loading && !error && !items.length?<Text style={{fontSize:12,color:theme.muted,textAlign:'center'}}>
        Aucun message. La discussion commence ici.
      </Text>:null}
      {items.map(item=>{
        const shared=direct?parseTalentRecommendation(item.body):null;
        const invitation=direct?musicInvitationMessage(item.body,item.id):null;
        const rich=!!shared||!!invitation;
        return <View key={item.id} style={{alignSelf:item.mine?'flex-end':'flex-start',
        backgroundColor:rich?(theme.dark?'#30232C':'#F7EDF1'):item.mine?'#CB245C':theme.surface,borderWidth:rich||!item.mine?1:0,
        borderColor:theme.border,borderRadius:14,padding:12,maxWidth:'85%',gap:8}}>
        {!item.mine?<Text style={{color:theme.muted,fontSize:11,fontWeight:'700'}}>
          {item.sender?.displayName||'Membre'}
        </Text>:null}
        {item.musicSection?<Pressable accessibilityRole="button"
          onPress={()=>{
            const local=workspaces.items.find(p=>p.publishedId===conversationId.slice(6)||
              p.versions.some(v=>v.publishedId===conversationId.slice(6)));
            if(local && local.sections.some(x=>x.id===item.musicSection!.id))
              router.push({pathname:'/music-workspace/[id]',params:{
                id:local.id,sectionId:item.musicSection!.id,
              }});
          }} style={{paddingVertical:5,paddingHorizontal:8,borderRadius:8,
            backgroundColor:item.mine?'rgba(255,255,255,.18)':(theme.dark?'#3B2D38':'#F9E8F0'),
            alignSelf:'flex-start',flexDirection:'row',alignItems:'center',gap:5}}>
          <Ionicons name="return-down-forward-outline" size={13}
            color={item.mine?'#fff':'#CB245C'}/>
          <Text style={{fontSize:11,fontWeight:'700',color:item.mine?'#fff':'#CB245C'}}>
            {item.musicSection.title}
          </Text>
        </Pressable>:null}
        {invitation?<>{!!invitation.note?<Text style={{color:theme.foreground,fontSize:13,lineHeight:19}}>{invitation.note}</Text>:null}<MusicInvitationCard id={invitation.id}/></>:shared?<>{!!shared.note?<Text style={{color:theme.foreground,fontSize:13,lineHeight:19}}>{shared.note}</Text>:null}<TalentRecommendationCard id={shared.id}/></>:<Text style={{color:item.mine?'#fff':theme.foreground,fontSize:13,lineHeight:19}}>{item.body||'Message indisponible'}</Text>}
      </View>;})}
      {error?<Text style={{color:theme.accent,fontSize:12}}>{error}</Text>:null}
    </ScrollView>
    {contextId&&contextTitle?<View style={{...workspaceCanvas(width),flexDirection:'row',alignItems:'center',gap:9,
      borderTopWidth:1,borderColor:theme.border,paddingVertical:7}}>
      <Ionicons name="return-down-forward-outline" color="#CB245C" size={17}/>
      <Text style={{color:theme.foreground,fontSize:12,flex:1}}>
        Référence : {contextTitle}
      </Text>
      <Pressable accessibilityLabel="Retirer la référence"
        onPress={()=>{setContextId('');setContextTitle('');}}>
        <Ionicons name="close" color={theme.muted} size={19}/>
      </Pressable>
    </View>:null}
    {recommendationId?<View style={{...workspaceCanvas(width),paddingTop:10,paddingBottom:4}}><TalentRecommendationCard id={recommendationId} onRemove={busy?undefined:()=>setRecommendationId('')}/></View>:null}
    <View style={{...workspaceCanvas(width),paddingVertical:12,gap:8,flexDirection:'row',alignItems:'center'}}>
      <TextInput value={input} onChangeText={setInput} editable={available&&!busy}
        maxLength={recommendationId?talentRecommendationNoteLimit(recommendationId):4000} placeholder={recommendationId?'Ajouter un message…':'Écrire un message…'} style={{flex:1,borderRadius:10,
          padding:12,backgroundColor:theme.surface,color:theme.foreground}}/>
      <Pressable disabled={busy||loading||!available||!messageBody||messageBody.length>4000} onPress={()=>{void sendMessage();}}
        accessibilityLabel="Envoyer"><Ionicons name="send" size={23}
        color={busy?'#888':'#CB245C'}/></Pressable>
    </View>
    <Nav/>
  </SafeAreaView>;
}

export default function Chat() {
  const {id}=useLocalSearchParams<{id:string}>();
  return <MusicSharedConversation key={id} conversationId={id || ''}/>;
}
