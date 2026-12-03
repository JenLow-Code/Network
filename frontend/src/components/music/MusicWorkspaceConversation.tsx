import React,{useCallback,useRef,useState} from 'react';
import {Pressable,Text,TextInput,View} from 'react-native';
import {Ionicons} from '@expo/vector-icons';
import {useFocusEffect} from 'expo-router';
import {useAppTheme} from '@/theme/AppTheme';
import {api} from '@/lib/api/client';
import {newMusicId} from '@/domain/musicWorkspace';
import {MusicMemberLink} from './MusicMemberLink';
type WorkspaceMessage={id:string;body:string;author:string;handle:string;avatarUrl:string|null;mine:boolean;createdAt:string};
/** Authenticated shared conversation; never edits or duplicates the score document. */
export function MusicWorkspaceConversation({projectId,readOnly}:{projectId:string;readOnly:boolean}){
 const theme=useAppTheme(),[items,setItems]=useState<WorkspaceMessage[]>([]),[text,setText]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const endpoint='/api/music-workspaces/'+encodeURIComponent(projectId)+'/messages';
 const lock=useRef(false),retry=useRef<{body:string;id:string}|null>(null);
 const load=useCallback(async()=>{const r=await api<{items:WorkspaceMessage[]}>(endpoint,{auth:'required'});return r.items;},[endpoint]);
 useFocusEffect(useCallback(()=>{let active=true;setItems([]);setError('');void load().then(r=>{if(active)setItems(r);}).catch(()=>{if(active)setError('Conversation indisponible.');});return()=>{active=false;};},[load]));
 const send=async()=>{
  const body=text.trim();if(readOnly||!body||lock.current)return;lock.current=true;setBusy(true);setError('');
  const clientMessageId=retry.current?.body===body?retry.current.id:newMusicId();retry.current={body,id:clientMessageId};
  try{await api(endpoint,{auth:'required',method:'POST',body:{body,clientMessageId}});retry.current=null;setText('');try{setItems(await load());}catch{setError('Message envoyé. Recharge la page pour afficher la conversation.');}}
  catch{setError('Envoi non confirmé. Réessaie.');}
  finally{lock.current=false;setBusy(false);}
 };
 return <View style={{gap:12,paddingTop:10,borderTopWidth:1,borderColor:theme.border}}>
  <Text style={{fontSize:17,fontWeight:'700',color:theme.foreground}}>Conversation</Text>
  {items.map(m=><View key={m.id} style={{alignSelf:m.mine?'flex-end':'flex-start',maxWidth:'90%',backgroundColor:theme.surface,borderWidth:1,borderColor:theme.border,borderRadius:12,padding:10,gap:5}}>
   {!m.mine?<MusicMemberLink size={26} person={{displayName:m.author,handle:m.handle,avatarUrl:m.avatarUrl}}/>:null}
   <Text style={{color:theme.foreground,fontSize:13}}>{m.body}</Text>
   <Text style={{color:theme.muted,fontSize:10}}>{new Date(m.createdAt).toLocaleString('fr-FR')}</Text>
  </View>)}
  {!readOnly?<View style={{flexDirection:'row',gap:9,alignItems:'center'}}>
   <TextInput value={text} onChangeText={setText} editable={!busy} maxLength={4000} multiline placeholder="Écrire un message…" placeholderTextColor={theme.muted} style={{flex:1,minHeight:44,color:theme.foreground,borderWidth:1,borderColor:theme.border,borderRadius:11,padding:10}}/>
   <Pressable disabled={busy||!text.trim()} accessibilityRole="button" accessibilityLabel="Envoyer" onPress={()=>void send()}><Ionicons name="send" size={23} color={text.trim()&&!busy?theme.accent:theme.muted}/></Pressable>
  </View>:null}
  {error?<Text accessibilityRole="alert" style={{color:theme.accent,fontSize:12}}>{error}</Text>:null}
 </View>;
}
