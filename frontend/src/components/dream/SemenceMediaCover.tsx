import React from 'react';
import {Image,Text,View} from 'react-native';
import {Ionicons} from '@expo/vector-icons';
import {useAppTheme} from '@/theme/AppTheme';
import type {DreamBlock} from '@/domain/dreamWorkspace';
import {MusicPeakBars} from '@/components/music/MusicAudioPeaksNext';

/** Non-interactive artwork inside the existing inspiration Pressable. */
export function SemenceMediaCover({block,height=120}:{block:DreamBlock;height?:number}){
 const theme=useAppTheme(),video=block.kind==='video',preview=block.mediaPreview;
 const poster=video&&preview?.poster;
 const peaks=video?undefined:preview?.peaks;
 const captionHeight=block.title?32:0;
 const mediaHeight=Math.max(1,height-captionHeight);
 return <View style={{height,overflow:'hidden'}}>
  <View style={{height:mediaHeight,justifyContent:'center',alignItems:'center',overflow:'hidden',
    backgroundColor:video?(theme.dark?'#27272A':'#E9E4DF'):'transparent'}}>
   {poster?<Image source={{uri:poster}} resizeMode="contain" style={{width:'100%',height:'100%'}}/>:null}
   {!video&&peaks&&peaks.length?<View style={{width:'100%',paddingLeft:56,paddingRight:12}}>
    <MusicPeakBars levels={peaks} height={Math.min(64,mediaHeight*.65)} detailed progress={0}/>
   </View>:null}
   <View style={{position:'absolute',...(!video&&peaks?.length?{left:12}:{}),width:36,height:36,borderRadius:18,alignItems:'center',justifyContent:'center',
    backgroundColor:poster?'#0009':theme.surface}}>
    <Ionicons name="play" size={18} color={poster?'#fff':theme.foreground}/>
   </View>
  </View>
  {!!block.title?<Text numberOfLines={1} style={{height:captionHeight,paddingHorizontal:12,paddingVertical:7,fontSize:12,color:theme.foreground}}>{block.title}</Text>:null}
 </View>;
}
