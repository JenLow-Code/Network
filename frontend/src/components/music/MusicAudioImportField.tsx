import React from 'react';
import {Pressable,Text,View} from 'react-native';
import {Ionicons} from '@expo/vector-icons';
import {useAppTheme} from '@/theme/AppTheme';

export function MusicAudioImportField({busy,onChoose,filename}:{busy:boolean;onChoose:()=>void;filename?:string}){
 const theme=useAppTheme();
 return <View style={{gap:9}}>
  <Pressable disabled={busy} onPress={onChoose} accessibilityRole="button" accessibilityState={{disabled:busy}}
   style={{minHeight:43,borderRadius:10,borderWidth:1,borderColor:theme.accent,justifyContent:'center',alignItems:'center'}}>
   <Text style={{fontSize:12,fontWeight:'700',color:theme.accent}}>{busy?'Import en cours…':'Choisir un fichier audio'}</Text>
  </Pressable>
  {filename?<Text style={{fontSize:11,color:theme.foreground}} numberOfLines={1}>
   <Ionicons name="checkmark-circle" size={15} color="#237B56"/> {filename}
  </Text>:null}
 </View>;
}
