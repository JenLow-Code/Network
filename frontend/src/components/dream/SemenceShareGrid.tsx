import React,{useState} from 'react';
import {Image,Pressable,Text,View,useWindowDimensions} from 'react-native';
import {Ionicons} from '@expo/vector-icons';
import {useAppTheme} from '@/theme/AppTheme';
import {workspaceLayout} from '@/theme/workspaceLayout';
import type {DreamBlock} from '@/domain/dreamWorkspace';
import {isSemenceShareImage,semenceShareImage,semenceShareLabel} from '@/domain/semenceExport';
import {typeIcon} from './semenceInspirationKinds';

const GAP=12;
const BROWN='#A5713D';
/** Selection and confirmation use the same compact, responsive list cards. */
export function SemenceShareGrid({blocks,selected,onToggle}:{
 blocks:DreamBlock[];selected?:string[];onToggle?:(id:string)=>void;
}){
 const theme=useAppTheme();
 const {width:viewport}=useWindowDimensions();
 const ws=workspaceLayout(viewport);
 const columns=ws.desktop?3:ws.tablet?2:1;
 const [width,setWidth]=useState(0);
 const cardWidth=width>0?(width-GAP*(columns-1))/columns:undefined;
 return <View onLayout={e=>setWidth(e.nativeEvent.layout.width)}
  style={{flexDirection:'row',flexWrap:'wrap',gap:GAP,width:'100%'}}>
  {blocks.map(block=>{
   const checked=selected?.includes(block.id)??false;
   const title=semenceShareLabel(block);
   const image=isSemenceShareImage(block)?semenceShareImage(block):'';
   // Show authored excerpts, never storage identifiers or duplicated titles.
   const excerpt=['quote','poem','bible-verse','link','bookmark','embed'].includes(block.kind)?block.content:'';
   const content=<>
    {onToggle?<Ionicons name={checked?'checkbox':'square-outline'} size={23} color={checked?BROWN:theme.muted}/>:null}
    {image?<Image source={{uri:image}} style={{width:42,height:42,borderRadius:6}} resizeMode="contain"/>:
      <Ionicons name={typeIcon(block.kind)} size={21} color={theme.muted}/>}
    <View style={{flex:1,minWidth:0,gap:2}}>
     <Text numberOfLines={1} style={{fontSize:13,fontWeight:'700',color:theme.foreground}}>{title}</Text>
     {!!excerpt?<Text numberOfLines={2} style={{fontSize:11,lineHeight:15,color:theme.muted}}>{excerpt}</Text>:null}
    </View>
   </>;
   const style={width:cardWidth??('100%' as const),minHeight:64,flexDirection:'row' as const,alignItems:'center' as const,gap:9,padding:10,borderRadius:10,borderWidth:1,borderColor:theme.border};
   return onToggle?<Pressable key={block.id} accessibilityRole="checkbox" accessibilityLabel={'Inclure '+title}
    accessibilityState={{checked}} onPress={()=>onToggle(block.id)} style={style}>{content}</Pressable>:
    <View key={block.id} style={style}>{content}</View>;
  })}
 </View>;
}
