import { Text } from '@/i18n/LocalizedText';
import React, { useState } from 'react';
import { Pressable, ScrollView, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams, useFocusEffect } from 'expo-router';
import { MemberAvatar, MemberProfileLink } from '@/components/profile/MemberProfileLink';
import { Nav } from '@/components/navigation/Nav';
import { Pill } from '@/components/ui/Pill';
import { PageHeader } from '@/components/navigation/PageHeader';
import { ContactSheet } from '@/components/ui/ContactSheet';
import { useApp } from '@/context/AppContext';
import {workspaceCanvas} from '@/theme/workspaceLayout';
import { useAppTheme } from '@/theme/AppTheme';
import {parseTalentRecommendation} from '@/domain/talentRecommendation';

type Kind = 'All'|'Chats'|'Collabs'|'Lessons';
export default function Space() {
  const theme = useAppTheme();
  const {width}=useWindowDimensions();
  const {communication}=useApp();
  const {contacts}=useLocalSearchParams<{contacts?:string}>();
  const [tab, setTab] = useState<Kind>('All');
  const {messages,messagesState:state,refreshMessages}=communication;
  const activities=messages.items;
  useFocusEffect(React.useCallback(()=>{void refreshMessages();},[refreshMessages]));
  const visible=activities.filter(c=>tab==='All'||tab==='Chats'&&c.type==='direct'||tab==='Collabs'&&['music','dream','group'].includes(c.type)||tab==='Lessons'&&c.type==='lesson');
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.background }}>
      <View style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={{...workspaceCanvas(width),paddingTop:12,paddingBottom:148}}>
          <PageHeader title="Messages" />
          <View style={{ flexDirection: 'row', gap: 6, marginBottom: 20 }}>
            {(['All', 'Chats', 'Collabs', 'Lessons'] as Kind[]).map(t => (
              <Pill key={t} text={t} active={tab === t} onPress={() => setTab(t)} />
            ))}
          </View>
          {state==='loading'?<Text style={{color:theme.muted}}>Chargement…</Text>:state==='error'?<Text style={{color:theme.muted}}>Conversations indisponibles actuellement.</Text>:!visible.length?<Text style={{color:theme.muted}}>Aucune conversation dans cette catégorie.</Text>:null}
          {visible.map(item=>{
            const peer=item.type==='direct'?item.members?.[0]:undefined;
            const name=item.title||'Conversation';
            const openChat=()=>router.push({pathname:'/chat/[id]',params:{id:item.id}});
            return <View key={item.id}
              style={{position:'relative',minHeight:65,borderWidth:1,borderColor:theme.border,borderRadius:10,backgroundColor:theme.surface,marginBottom:8}}>
              <Pressable onPress={openChat} accessibilityRole="button"
                accessibilityLabel={'Ouvrir la conversation avec '+name}
                style={{position:'absolute',top:0,right:0,bottom:0,left:0,borderRadius:10}}/>
              <View pointerEvents="box-none" style={{paddingHorizontal:14,paddingVertical:12,flexDirection:'row',alignItems:'center',gap:10,minHeight:63}}>
                <MemberProfileLink handle={peer?.handle} name={name} onFallback={openChat}>
                  <MemberAvatar uri={item.members?.[0]?.avatarUrl} size={39}/>
                </MemberProfileLink>
                <View pointerEvents="box-none" style={{flex:1,minWidth:0}}>
                  <MemberProfileLink handle={peer?.handle} name={name} onFallback={openChat} style={{alignSelf:'flex-start',maxWidth:'100%'}}>
                    <Text style={{color:theme.foreground,fontWeight:'700',fontSize:12}}>{name}</Text>
                  </MemberProfileLink>
                  <View pointerEvents="none" style={{minHeight:22,justifyContent:'center'}}>
                    {!!item.lastMessage?.preview&&<Text numberOfLines={2} style={{fontSize:11,color:theme.muted,marginTop:4}}>{parseTalentRecommendation(item.lastMessage.preview)||item.lastMessage.preview.includes('https://network.jenlow.net/person/talent-')?'Talent recommandé':item.lastMessage.preview}</Text>}
                  </View>
                </View>
                <View pointerEvents="none" style={{flexDirection:'row',alignItems:'center',gap:8,minHeight:44,minWidth:32,justifyContent:'flex-end'}}>
                  {!!item.unread&&<Text style={{fontSize:11,color:theme.muted}}>{item.unread}</Text>}
                  <Ionicons name="chevron-forward" size={18} color={theme.muted}/>
                </View>
              </View>
          </View>})}
        </ScrollView>
        <ContactSheet initiallyOpen={contacts==='1'} />
      </View>
      <Nav />
    </SafeAreaView>
  );
}
