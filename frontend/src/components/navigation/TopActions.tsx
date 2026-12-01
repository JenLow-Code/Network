import React from 'react';
import { Pressable, View, Text } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { MessageIcon } from '@/icons/MessageIcon';
import {useApp} from '@/context/AppContext';
import { useAppTheme } from '@/theme/AppTheme';

/** Fire and messages are global tools, never permanent bottom destinations. */
export function TopActions({ showFire = true }: { showFire?: boolean }) {
  const theme = useAppTheme();
  const pending=useApp().contactInbox.incoming.length;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}>
      {showFire && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Ma liste Fire"
          onPress={() => router.push('/fire')}
          style={{ width: 43, height: 44, alignItems: 'center', justifyContent: 'center' }}
        >
          <Ionicons name="flame-outline" size={23} color={theme.foreground} />
        </Pressable>
      )}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={pending?`Messages, ${pending} demandes de contact`: "Messages"}
        onPress={() => router.push('/space')}
        style={{ width: 43, height: 44, alignItems: 'center', justifyContent: 'center' }}
      >
        <MessageIcon size={24} color={theme.foreground} />
        {pending>0?<View style={{position:'absolute',top:3,right:2,minWidth:16,height:16,paddingHorizontal:3,borderRadius:8,backgroundColor:'#CB245C',alignItems:'center',justifyContent:'center'}}><Text style={{fontSize:10,fontWeight:'700',color:'#fff'}}>{pending>99?'99+':pending}</Text></View>:null}
      </Pressable>
    </View>
  );
}
