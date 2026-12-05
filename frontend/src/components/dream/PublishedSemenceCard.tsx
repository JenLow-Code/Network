import React from 'react';
import { Image, Pressable, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAppTheme } from '@/theme/AppTheme';
import { PROFILE_PUBLICATION_CARD_RADIUS } from '@/theme/workspaceLayout';
import type { PublishedSemence } from './SemencePublishActions';
import {SemencePreviewCell} from './SemencePreviewCell';
import type {DreamBlock} from '@/domain/dreamWorkspace';

type Props={item:Pick<PublishedSemence,'title'|'visibility'|'coverUrl'|'previewImages'|'previewBlocks'> & {id?:string};
  width?:number;onPress?:()=>void;preview?:boolean;rounded?:boolean};
/** A Semence is an editorial publication, not a dark cover-image dream tile. */
export default function PublishedSemenceCard({item,width,onPress,preview=false,rounded=false}:Props){
 const theme=useAppTheme();
 // New responses use the published snapshot, never the live private workspace.
 // Keep the old image-only representation only for older API deployments.
 const entries:(DreamBlock|string)[]=item.previewBlocks!==undefined
   ?item.previewBlocks.slice(0,3)
   :(item.previewImages?.length?item.previewImages:item.coverUrl?[item.coverUrl]:[]).slice(0,3);
 const art=(entry:DreamBlock|string,index:number,height:number,wide=false)=>
   typeof entry==='string'?<Image key={index} source={{uri:entry}} resizeMode="cover"
     style={{...(wide?{width:'100%' as const}:{flex:1}),height,borderRadius:2}}/>:
     <SemencePreviewCell key={entry.id} block={entry} height={height} wide={wide} shareId={item.id}/>;
 const gallery=entries.length===1
   ?art(entries[0],0,138,true)
   :entries.length===2
     ?<View style={{flexDirection:'row',gap:3}}>
        {entries.map((entry,i)=>art(entry,i,129))}
       </View>
     :entries.length>=3
       ?<View style={{gap:3}}>
         <View style={{flexDirection:'row',gap:3}}>
           {entries.slice(0,2).map((entry,i)=>art(entry,i,94))}
         </View>
         {art(entries[2],2,88,true)}
       </View>
       :<View style={{height:98,alignItems:'center',justifyContent:'center'}}>
         <Ionicons name="leaf-outline" size={27} color="#B88962"/>
       </View>;
 return <Pressable disabled={!onPress} accessibilityRole={onPress?'button':undefined}
   accessibilityLabel={'Voir la Semence '+item.title} onPress={onPress}
   style={{width,backgroundColor:theme.dark?'#282827':'#F4F0E9',
     borderRadius:rounded?16:PROFILE_PUBLICATION_CARD_RADIUS,overflow:'hidden',padding:11,gap:9,
     borderWidth:0.5,borderColor:theme.dark?'#43413F':'#EAE5DE'}}>
   <View style={{flexDirection:'row',alignItems:'center',justifyContent:'flex-start',
     minHeight:16,gap:5}}>
     {item.visibility==='friends'?<Ionicons name="lock-closed-outline"
       size={12} color={theme.muted}/>:null}
     <Text style={{fontSize:9,letterSpacing:1.15,fontWeight:'700',
       color:theme.muted}}>SEMENCE</Text>
   </View>
   <Text numberOfLines={preview?undefined:3}
     style={{fontFamily:'serif',fontSize:preview?22:19,
       lineHeight:preview?29:25,color:theme.foreground,marginBottom:1,
       textAlign:'left'}}>
     {item.title}
   </Text>
   {gallery}
 </Pressable>;
}
