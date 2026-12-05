import React from 'react';
import {Image, Pressable, View, type StyleProp, type ViewStyle} from 'react-native';
import {router} from 'expo-router';
import {Avatar} from '@/components/ui/Avatar';

export function MemberAvatar({uri,size}:{uri?:string|null;size:number}){
  return uri?<Image source={{uri}} style={{width:size,height:size,borderRadius:size/2}}/>:<Avatar size={size}/>;
}

/** Resolve profiles only from the server-provided handle, never a display name. */
export function MemberProfileLink({handle,name,children,style,onFallback,disabled=false,notificationId,onBeforeNavigate}:{
  handle?:string|null;
  name:string;
  children:React.ReactNode;
  style?:StyleProp<ViewStyle>;
  onFallback?:()=>void;
  disabled?:boolean;
  notificationId?:string;
  onBeforeNavigate?:()=>void;
}){
  if(!handle&&!onFallback)return <View style={style}>{children}</View>;
  return <Pressable style={style} disabled={disabled} accessibilityRole="button"
    accessibilityLabel={handle?'Voir le profil de '+name:name}
    onPress={()=>{if(handle){onBeforeNavigate?.();router.push({pathname:'/member/[name]',params:{name:handle,...(notificationId?{notification:notificationId}:{})}});}else onFallback?.();}}>
    {children}
  </Pressable>;
}
