import React,{useState} from 'react';
import {View} from 'react-native';
import {useAppTheme} from '@/theme/AppTheme';
import type {DreamBlock} from '@/domain/dreamWorkspace';
import {InspirationArtwork} from './InspirationArtwork';

/** Scale the real renderer to fit the existing mosaic cell without nested navigation. */
export function SemencePreviewCell({block,height,wide=false,shareId}:{
 block:DreamBlock;height:number;wide?:boolean;shareId?:string;
}){
 const theme=useAppTheme();
 const [width,setWidth]=useState(0);
 // Render at a readable internal size, then scale both axes uniformly.
 const scale=width>0?Math.min(1,width/200,height/150):1;
 const artWidth=width/scale,artHeight=height/scale;
 return <View pointerEvents="none" onLayout={e=>setWidth(e.nativeEvent.layout.width)}
  style={{...(wide?{width:'100%' as const}:{flex:1,minWidth:0}),height,
   borderRadius:2,overflow:'hidden',backgroundColor:theme.dark?'#2A2B2D':'#F5F1ED'}}>
  {width>0?<View style={{position:'absolute',width:artWidth,height:artHeight,
    left:(width-artWidth)/2,top:(height-artHeight)/2,transform:[{scale}]}}>
    <InspirationArtwork block={block} height={artHeight} shareId={shareId} miniature/>
  </View>:null}
 </View>;
}
