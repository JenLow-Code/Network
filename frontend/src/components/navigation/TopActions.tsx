import React from 'react';
import {Pressable,View} from 'react-native';
import {router} from 'expo-router';
import {Ionicons} from '@expo/vector-icons';
import {MessageIcon} from '@/icons/MessageIcon';
import {useAppTheme} from '@/theme/AppTheme';
import {useApp} from '@/context/AppContext';
import {HEADER_SHORTCUTS,type HeaderShortcut} from '@/domain/headerShortcuts';

export function TopActions({showFire=true}:{showFire?:boolean}){
 const theme=useAppTheme(),{headerSlots}=useApp();
 const open=(id:HeaderShortcut)=>{
  switch(id){
   case 'fire':router.push('/fire');break;
   case 'chat':router.push('/space');break;
   case 'music':router.push('/music-library');break;
   default:router.push({pathname:'/profile',params:{section:id}});break;
  }
 };
 return <View style={{flexDirection:'row',alignItems:'center',gap:2}}>
  {headerSlots.filter(id=>showFire||id!=='fire').map(id=>{
    const option=HEADER_SHORTCUTS.find(item=>item.id===id)!;
    return <Pressable key={id} accessibilityRole="button" accessibilityLabel={option.label} onPress={()=>open(id)}
      style={{width:43,height:44,alignItems:'center',justifyContent:'center'}}>
      {id==='chat'?<MessageIcon size={24} color={theme.foreground}/>:<Ionicons name={option.icon} size={23} color={theme.foreground}/>}
    </Pressable>;
  })}
 </View>;
}
