import React from 'react';
import {Pressable,Text,View} from 'react-native';
import {useAppTheme} from '@/theme/AppTheme';
import {useDreams} from '@/domain/dreamRepository';

/** Never hide a failed server write behind an optimistic workspace. */
export default function DreamSaveError(){
 const theme=useAppTheme();
 const {storageError,flush}=useDreams();
 if(!storageError)return null;
 return <View style={{gap:6}}>
   <Text accessibilityRole="alert" style={{fontSize:12,color:'#BD3858'}}>{storageError}</Text>
   <Pressable accessibilityRole="button" onPress={()=>void flush()}>
     <Text style={{color:theme.accent,fontWeight:'700',fontSize:13}}>Réessayer l’enregistrement</Text>
   </Pressable>
 </View>;
}
