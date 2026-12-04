import React from 'react';
import {ActivityIndicator,Pressable,Text} from 'react-native';
import {useAppTheme} from '@/theme/AppTheme';
export function CollaborationAction({title,onPress,outline=false,disabled=false,busy=false}:{title:string;onPress:()=>void;outline?:boolean;disabled?:boolean;busy?:boolean}){
 const theme=useAppTheme(),color=theme.accent;
 return <Pressable accessibilityRole="button" accessibilityState={{disabled:disabled||busy}} disabled={disabled||busy} onPress={onPress}
  style={{minHeight:50,borderRadius:10,borderWidth:1,borderColor:disabled?theme.border:color,backgroundColor:outline?'transparent':disabled?theme.border:color,alignItems:'center',justifyContent:'center',paddingHorizontal:12}}>
  {busy?<ActivityIndicator color={outline?color:'#fff'}/>:<Text style={{fontWeight:'700',fontSize:13,color:disabled?theme.muted:outline?color:'#fff'}}>{title}</Text>}
 </Pressable>;
}
