import React from 'react';
import {Pressable,View} from 'react-native';
import {Text} from '@/i18n/LocalizedText';
import {Ionicons} from '@expo/vector-icons';
import {router} from 'expo-router';
import {useAppTheme} from '@/theme/AppTheme';
import {usePublication} from '@/lib/api/hooks';
import {TalentArt} from '@/components/talent/TalentArt';
import {TranslationPair} from '@/components/talent/TranslationPair';

export function TalentRecommendationCard({id,onRemove}:{id:string;onRemove?:()=>void}){
 const theme=useAppTheme();
 const remote=usePublication(id);
 const talent=remote.item?.type==='talent'?remote.item:null;
 return <View style={{borderWidth:1,borderColor:theme.accent,borderRadius:10,backgroundColor:theme.surface,overflow:'hidden'}}>
  <View style={{paddingHorizontal:12,paddingTop:10,flexDirection:'row',alignItems:'center',gap:8}}>
   <Ionicons name="share-social-outline" size={13} color={theme.accent}/>
   <Text style={{flex:1,color:theme.accent,fontSize:10,fontWeight:'700',letterSpacing:.8}}>TALENT RECOMMANDÉ</Text>
   {onRemove?<Pressable accessibilityRole="button" accessibilityLabel="Retirer la recommandation" onPress={onRemove} hitSlop={8}><Ionicons name="close" size={19} color={theme.muted}/></Pressable>:null}
  </View>
  <Pressable accessibilityRole="button" accessibilityLabel="Voir le talent recommandé" onPress={()=>router.push({pathname:'/person/[name]',params:{name:id}})} style={({pressed})=>({padding:12,flexDirection:'row',alignItems:'center',gap:12,opacity:pressed ? .72 : 1})}>
   <View style={{width:48,height:48,borderRadius:8,backgroundColor:theme.background,alignItems:'center',justifyContent:'center'}}>
    {talent?<TalentArt kind={talent.instrument} size={34}/>:<Ionicons name="person-outline" size={24} color={theme.muted}/>}
   </View>
   <View style={{flex:1,gap:3}}>
    <Text numberOfLines={2} style={{fontSize:14,fontWeight:'600',color:theme.foreground}}>{talent?.skill||(remote.state==='loading'?'Talent partagé':'Talent recommandé')}</Text>
    {talent?<Text numberOfLines={1} style={{fontSize:12,color:theme.muted}}>{talent.author}</Text>:null}
    {talent?.skill.toLocaleLowerCase('fr')==='traducteur'?<View style={{alignSelf:'flex-start'}}><TranslationPair source={talent.sourceLanguage} target={talent.targetLanguage} bidirectional={talent.translationBidirectional} compact/></View>:null}
    <Text style={{fontSize:11,color:theme.accent}}>Voir le talent</Text>
   </View>
   <Ionicons name="chevron-forward" size={17} color={theme.accent}/>
  </Pressable>
 </View>;
}
