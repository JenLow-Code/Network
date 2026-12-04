import React from 'react';
import {View} from 'react-native';
import {Text,TextInput} from '@/i18n/LocalizedText';
import {useAppTheme} from '@/theme/AppTheme';

export function MusicPublicationField({label,value,onChange,placeholder,disabled=false,url=false,maxLength}:{label:string;value:string;onChange:(value:string)=>void;placeholder:string;disabled?:boolean;url?:boolean;maxLength?:number}){
 const theme=useAppTheme();
 return <View style={{gap:6}}>
  <Text style={{fontSize:12,fontWeight:'600',color:theme.foreground}}>{label}</Text>
  <TextInput value={value} onChangeText={onChange} placeholder={placeholder} placeholderTextColor={theme.muted}
   accessibilityLabel={label} editable={!disabled} maxLength={maxLength} autoCapitalize={url?'none':'sentences'}
   autoCorrect={!url} keyboardType={url?'url':'default'}
   style={{borderWidth:1,borderColor:theme.border,color:theme.foreground,backgroundColor:theme.surface,borderRadius:8,padding:12,fontSize:13}}/>
 </View>;
}
