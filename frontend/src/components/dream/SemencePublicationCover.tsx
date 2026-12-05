import React,{useState} from 'react';
import {ActivityIndicator,Text,View} from 'react-native';
import {useAppTheme} from '@/theme/AppTheme';
import {usePublication} from '@/lib/api/hooks';
import {PublicationTile} from '@/components/publication/PublicationGallery';

/** Same type-specific artwork as Discovery, without navigation inside an inspiration tile. */
export default function SemencePublicationCover({publicationId,large=false,tileHeight}:{
 publicationId:string;large?:boolean;tileHeight?:number;
}){
 const theme=useAppTheme();
 const {item,state}=usePublication(publicationId.trim()||undefined);
 const [width,setWidth]=useState(0);
 const height=tileHeight??(large?268:168);
 return <View onLayout={event=>setWidth(Math.floor(event.nativeEvent.layout.width))}
  style={{width:'100%',...(tileHeight!==undefined?{height}:{minHeight:height}),overflow:'hidden',backgroundColor:theme.surface}}>
  {item&&state==='ready'&&width>0?
   <PublicationTile item={item} width={width} imageHeight={height} onOpen={null}/>:
   <View style={{minHeight:height,alignItems:'center',justifyContent:'center',padding:12}}>
    {state==='error'?<Text style={{fontSize:12,color:theme.muted,textAlign:'center'}}>Publication indisponible</Text>:
      <ActivityIndicator color={theme.muted}/>}
   </View>}
 </View>;
}
