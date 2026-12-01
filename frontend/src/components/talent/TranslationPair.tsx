import React from 'react';
import {Text,View} from 'react-native';
import {Ionicons} from '@expo/vector-icons';
import {useAppTheme} from '@/theme/AppTheme';
import {languageLabel} from '@/domain/translationLanguages';
export function TranslationPair({source,target,bidirectional=false,compact=false}:{source?:string|null;target?:string|null;bidirectional?:boolean;compact?:boolean}){
 const theme=useAppTheme();
 if(!source?.trim()||!target?.trim())return <Text style={{fontSize:compact?10:12,color:theme.muted,textAlign:'center'}}>Langues non précisées</Text>;
 const labelStyle={fontSize:compact?11:15,fontWeight:'700' as const,color:theme.foreground,flexShrink:1,textAlign:'center' as const};
 return <View accessibilityLabel={source+(bidirectional?' dans les deux sens avec ':' vers ')+target} style={{flexDirection:'row',alignItems:'center',justifyContent:'center',gap:compact?5:10,maxWidth:'100%',paddingHorizontal:4,marginTop:compact?7:2}}>
  <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={.7} style={labelStyle}>{languageLabel(source)}</Text>
  <Ionicons name={bidirectional?'swap-horizontal':'arrow-forward'} size={compact?15:22} color={theme.accent}/>
  <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={.7} style={labelStyle}>{languageLabel(target)}</Text>
 </View>;
}
