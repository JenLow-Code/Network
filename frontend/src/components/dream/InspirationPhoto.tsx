import React,{useEffect,useState} from 'react';
import {Image,Text,View} from 'react-native';
import {Ionicons} from '@expo/vector-icons';
import {useAppTheme} from '@/theme/AppTheme';
import type {DreamBlock} from '@/domain/dreamWorkspace';
import {inspirationPhotoHeight} from '@/domain/inspirationLayout';

export function inspirationPhotoSource(block:DreamBlock):string{
 if(!['image','gallery'].includes(block.kind))return '';
 const uri=(block.media?.[0]||block.content).trim();
 return /^(https?:\/\/|data:image\/|file:|blob:)/i.test(uri)?uri:'';
}

/** The same uncropped photo in cards, the editor and detail. */
export function InspirationPhoto({uri,label,minHeight,maxHeight=420,fixedHeight,resizeMode='contain'}:{
 uri:string;label:string;minHeight?:number;maxHeight?:number;fixedHeight?:number;resizeMode?:'contain'|'cover';
}){
 const theme=useAppTheme();
 const [width,setWidth]=useState(0);
 const [dimensions,setDimensions]=useState<{uri:string;width:number;height:number}|null>(null);
 const [failed,setFailed]=useState(false);
 useEffect(()=>{
  let active=true;setFailed(false);
  Image.getSize(uri,(w,h)=>{if(active&&w>0&&h>0)setDimensions({uri,width:w,height:h});},
    ()=>{if(active)setFailed(true);});
  return()=>{active=false;};
 },[uri]);
 const height=fixedHeight??inspirationPhotoHeight(width,dimensions?.uri===uri?dimensions:null,maxHeight,minHeight);
 return <View onLayout={e=>setWidth(Math.round(e.nativeEvent.layout.width))}
   style={{width:'100%',height,alignItems:'center',justifyContent:'center',overflow:'hidden'}}>
   {failed?<View style={{alignItems:'center',gap:8}}>
    <Ionicons name="image-outline" size={24} color={theme.muted}/>
    <Text style={{fontSize:12,color:theme.muted}}>Image indisponible</Text>
   </View>:<Image source={{uri}} accessibilityLabel={label} resizeMode={resizeMode}
    onError={()=>setFailed(true)} style={{width:'100%',height:'100%'}}/>}
 </View>;
}
