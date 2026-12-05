import React from 'react';
import { Image, Pressable, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAppTheme } from '@/theme/AppTheme';
import type { PublishedSemence } from './SemencePublishActions';

type Props={item:Pick<PublishedSemence,'title'|'visibility'|'coverUrl'|'previewImages'>;
  width?:number;onPress?:()=>void;preview?:boolean;rounded?:boolean};
/** The approved Semence editorial tile, shared by profile and confirmation. */
export default function PublishedSemenceCard({item,width,onPress,preview=false}:Props){
 const theme=useAppTheme();
 const pictures=(item.previewImages||[]).filter(Boolean).slice(0,3);
 const images=pictures.length?pictures:item.coverUrl?[item.coverUrl]:[];
 const art=(uri:string,index:number,style:object)=>
   <Image key={index} source={{uri}} resizeMode="cover" style={style}/>;
 return <Pressable disabled={!onPress} accessibilityRole={onPress?'button':undefined}
   accessibilityLabel={'Voir la Semence '+item.title} onPress={onPress}
   style={{width,backgroundColor:theme.dark?'#2C2D33':'#F0EAE0',
     borderRadius:0,overflow:'hidden',padding:12,gap:9}}>
   <View style={{flexDirection:'row',alignItems:'center',justifyContent:'flex-end',gap:5}}>
     {item.visibility==='friends'?<Ionicons name="lock-closed-outline"
       size={12} color={theme.muted}/>:null}
     <Text style={{fontSize:9,letterSpacing:1.15,fontWeight:'700',
       color:theme.muted}}>SEMENCE</Text>
   </View>
   <Text numberOfLines={preview?undefined:3}
     style={{fontFamily:'serif',fontSize:width&&width<170?17:20,
       lineHeight:width&&width<170?21:25,color:theme.foreground,textAlign:'left'}}>
     {item.title}
   </Text>
   {images.length===3?<View style={{gap:3}}>
      <View style={{flexDirection:'row',gap:3}}>
        {images.slice(0,2).map((uri,i)=>art(uri,i,{flex:1,aspectRatio:1}))}
      </View>
      {art(images[2],2,{width:'100%',aspectRatio:2})}
    </View>:images.length===2?<View style={{flexDirection:'row',gap:3}}>
      {images.map((uri,i)=>art(uri,i,{flex:1,aspectRatio:1}))}
    </View>:images.length===1?art(images[0],0,{width:'100%',aspectRatio:1.5}):
    <View style={{aspectRatio:2,alignItems:'center',justifyContent:'center'}}>
      <Ionicons name="leaf-outline" size={27} color="#B88962"/>
    </View>}
 </Pressable>;
}
