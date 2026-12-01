import { Text } from '@/i18n/LocalizedText';
import React from 'react';
import { Image, Pressable, ScrollView, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { Nav } from '@/components/navigation/Nav';
import { PageHeader } from '@/components/navigation/PageHeader';
import { Avatar } from '@/components/ui/Avatar';
import { useApp } from '@/context/AppContext';
import {workspaceCanvas} from '@/theme/workspaceLayout';
export default function Circle() {
  const {width}=useWindowDimensions();
  const {contactInbox}=useApp();
  // Current contact relationships are exclusively created by personal-code
  // invitation. Accepted personal-code consent is circle membership, not a
  // second invitation. Future talent-only relationships are a separate domain.
  const members=contactInbox.items.filter(item=>item.status==='accepted');
  const status=contactInbox.state;
  const refresh=contactInbox.refresh;
  useFocusEffect(React.useCallback(()=>{void refresh();},[refresh]));
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: '#fff' }}>
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{...workspaceCanvas(width),paddingTop:12,paddingBottom:65}}>
        <PageHeader title="Mon cercle" />
        <Text style={{ fontSize: 12, color: '#888', marginBottom: 18 }}>
          Les personnes que je connais personnellement. Les appels vidéo sont réservés à ce cercle.
        </Text>
        {status==='loading'?<Text>Chargement…</Text>:status==='error'?<Text>Le cercle est indisponible.</Text>:!members.length?<Text>Aucun membre dans ton cercle.</Text>:null}
        {members.map(person => (
          <View
            key={person.member.id}
            style={{
              paddingVertical: 14,
              flexDirection: 'row',
              alignItems: 'center',
              gap: 11,
              borderBottomWidth: 1,
              borderColor: '#eee',
            }}
          >
            <Pressable accessibilityRole="button" accessibilityLabel={'Voir le profil de '+person.member.displayName} onPress={()=>router.push({pathname:'/member/[name]',params:{name:person.member.handle}})} style={{flexDirection:'row',alignItems:'center',gap:11,flex:1}}>
            {person.member.avatarUrl?<Image source={{uri:person.member.avatarUrl}} style={{width:36,height:36,borderRadius:18}}/>:<Avatar size={36}/>}
            <Text style={{fontWeight:'700',flex:1}}>{person.member.displayName}</Text>
            </Pressable>
            <Pressable
              accessibilityLabel="Appel vidéo du cercle"
              onPress={() =>
                router.push({ pathname: '/circle-call/[id]', params: { id: person.member.id } })
              }
            >
              <Ionicons name="videocam-outline" color="#444" size={24} />
            </Pressable>
          </View>
        ))}
      </ScrollView>
      <Nav />
    </SafeAreaView>
  );
}
