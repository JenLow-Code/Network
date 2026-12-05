import React from 'react';
import {Pressable,Text,View} from 'react-native';
import {Ionicons} from '@expo/vector-icons';
import {useAppTheme} from '@/theme/AppTheme';

export function SemenceExportChoices({notice,onPdf,onWord,onHtml}:{
 notice:string;onPdf:()=>void;onWord:()=>void;onHtml:()=>void;
}){
 const theme=useAppTheme();
 const formats=[{title:'PDF',action:onPdf},{title:'Word (.doc)',action:onWord},{title:'HTML',action:onHtml}];
 return <View style={{gap:10,paddingBottom:8}}>
  {formats.map(format=><Pressable key={format.title} accessibilityRole="button" onPress={format.action}
   style={{minHeight:48,paddingHorizontal:14,flexDirection:'row',alignItems:'center',gap:12,borderRadius:10,borderWidth:1,borderColor:theme.border}}>
   <Ionicons name="document-outline" size={20} color="#A5713D"/>
   <Text style={{flex:1,fontSize:13,fontWeight:'600',color:theme.foreground}}>{format.title}</Text>
   <Ionicons name="download-outline" size={18} color="#A5713D"/>
  </Pressable>)}
  {!!notice?<Text accessibilityRole="alert" style={{fontSize:12,lineHeight:18,color:theme.muted}}>{notice}</Text>:null}
 </View>;
}
