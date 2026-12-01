import React from 'react';
import { Pressable, View, Text } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { MessageIcon } from '@/icons/MessageIcon';
import {useApp} from '@/context/AppContext';
import { useAppTheme } from '@/theme/AppTheme';
import {personalFeatures} from '@/domain/personalShortcuts';
import {openPersonalFeature} from './openPersonalFeature';

/** Exactly two account-selected global shortcuts; the four others live in the personal space. */
export function TopActions(_props:{showFire?:boolean}={}) {
  const theme=useAppTheme();
  const {communication}=useApp();
  return <View style={{flexDirection:'row',alignItems:'center',gap:2}}>
    {communication.shortcuts.map(id=>{
      const feature=personalFeatures.find(f=>f.id===id)!;
      const count=id==='notifications'?communication.feed.unread:id==='messages'?communication.messages.unread:0;
      return <Pressable key={id} accessibilityRole="button" accessibilityLabel={feature.title+(count?' ('+count+' non lues)':'')}
        onPress={()=>openPersonalFeature(id)} style={{width:43,height:44,alignItems:'center',justifyContent:'center'}}>
        {id==='messages'?<MessageIcon size={24} color={theme.foreground}/>:<Ionicons name={feature.icon} size={23} color={theme.foreground}/>}
        {count>0?<View style={{position:'absolute',top:3,right:2,minWidth:16,height:16,paddingHorizontal:3,borderRadius:8,backgroundColor:'#CB245C',alignItems:'center',justifyContent:'center'}}><Text style={{fontSize:10,fontWeight:'700',color:'#fff'}}>{count>99?'99+':count}</Text></View>:null}
      </Pressable>;
    })}
  </View>;
}
