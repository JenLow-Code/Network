import React from 'react';
import {Pressable,Text,View} from 'react-native';
import {Ionicons} from '@expo/vector-icons';
import {useAppTheme} from '@/theme/AppTheme';
export function ExpandableAction({label,expanded,onToggle,disabled=false,children}:{label:string;expanded:boolean;onToggle:()=>void;disabled?:boolean;children:React.ReactNode}){
 const theme=useAppTheme();
 return <View style={{borderWidth:1,borderColor:theme.accent,borderRadius:9,backgroundColor:theme.surface,overflow:'hidden'}}>
  <Pressable accessibilityRole="button" accessibilityState={{expanded,disabled}} disabled={disabled} onPress={onToggle} style={{minHeight:50,alignItems:'center',justifyContent:'center',paddingHorizontal:36,paddingVertical:12}}>
   <Text style={{fontWeight:'700',fontSize:14,color:theme.accent,textAlign:'center'}}>{label}</Text>
   <View style={{position:'absolute',right:12}}><Ionicons name={expanded?'chevron-up':'chevron-down'} size={17} color={theme.accent}/></View>
  </Pressable>
  {expanded?<View style={{paddingHorizontal:14,paddingBottom:8}}>{children}</View>:null}
 </View>;
}
