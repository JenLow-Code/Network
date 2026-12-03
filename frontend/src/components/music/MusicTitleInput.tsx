import React from 'react';
import {Platform,TextInput,type TextInputProps} from 'react-native';
import {useAppTheme} from '@/theme/AppTheme';

/** The same borderless title treatment for a song and its composition. */
export function MusicTitleInput({compact=false,...props}:TextInputProps&{compact?:boolean}){
 const theme=useAppTheme();
 const webStyle=Platform.OS==='web'?{outlineWidth:0}:{};
 return <TextInput {...props} placeholderTextColor={theme.muted}
  style={{fontSize:compact?17:22,fontWeight:'600',color:theme.foreground,paddingVertical:compact?5:9,...webStyle}}/>;
}
