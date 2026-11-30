import React,{useState} from 'react';
import {Pressable, ScrollView, Text, View} from 'react-native';
import {Ionicons} from '@expo/vector-icons';
import {TalentArt, type TalentIllustration} from './TalentArt';
import {TalentLevelDots} from './TalentLevelDots';
import {useAppTheme} from '@/theme/AppTheme';

export type CompactTalent={id:string;name:string;level:string;art?:TalentIllustration};
/** Center short rows; let longer rows scroll freely without wrapping or snapping. */
export function CompactTalentRow({talents,onSelect}:{talents:CompactTalent[];onSelect:(index:number)=>void}){
  const theme=useAppTheme();
  const [viewport,setViewport]=useState(0);
  const rowWidth=Math.max(viewport,talents.length*68+Math.max(0,talents.length-1)*6+4);
  if(!talents.length)return null;
  return <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled"
    onLayout={event=>setViewport(event.nativeEvent.layout.width)} style={{width:'100%'}} contentContainerStyle={{minWidth:rowWidth,flexGrow:1,justifyContent:'center',alignItems:'flex-start',gap:6,paddingVertical:6,paddingHorizontal:2}}>
    {talents.map((t,i)=><Pressable key={t.id} accessibilityRole="button"
      accessibilityLabel={t.name+', niveau '+t.level} onPress={()=>onSelect(i)}
      style={{width:68,flexShrink:0,minHeight:75,alignItems:'center',justifyContent:'flex-start',gap:4}}>
      {t.art?<TalentArt kind={t.art} size={36}/>:<Ionicons name={t.name.toLocaleLowerCase('fr')==='traducteur'?'language-outline':'person-outline'} size={34} color={theme.foreground}/>}
      <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={.7} style={{fontSize:10,color:theme.foreground,textAlign:'center',maxWidth:68}}>{t.name}</Text>
      <TalentLevelDots level={t.level} size={6} spacing={3}/>
    </Pressable>)}
  </ScrollView>;
}
