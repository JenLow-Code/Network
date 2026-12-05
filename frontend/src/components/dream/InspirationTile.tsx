import React,{useState} from 'react';
import {Platform,Pressable} from 'react-native';
import {useAppTheme} from '@/theme/AppTheme';
import {tileSizeOf,inspirationTileHeight,INSPIRATION_FOOTER_HEIGHT} from '@/domain/inspirationLayout';
import {QUOTE_POEM_LABEL,type DreamBlock} from '@/domain/dreamWorkspace';
import {typeLabel} from './semenceInspirationKinds';
import {InspirationArtwork} from './InspirationArtwork';

/** Board geometry and interactions, separate from the shared artwork. */
export function InspirationTile({block,onPress,onLongPress,hasFooter=false,shareId}:{
 block:DreamBlock;onPress:()=>void;onLongPress:()=>void;hasFooter?:boolean;shareId?:string;
}){
 const theme=useAppTheme();
 const verse=block.kind==='bible-verse',quote=block.kind==='quote';
 const [width,setWidth]=useState(0);
 const totalHeight=width>0?inspirationTileHeight(width,tileSizeOf(block)):150;
 const height=Math.max(1,totalHeight-(hasFooter?INSPIRATION_FOOTER_HEIGHT:0));
 const surface=theme.dark?'#2A2B2D':'#F5F1ED';
 const fullLabel=verse?block.title||'Verset biblique':
   quote?block.title||QUOTE_POEM_LABEL:block.title||typeLabel(block.kind);
 return <Pressable accessibilityRole="button"
   accessibilityLabel={'Ouvrir '+typeLabel(block.kind)+': '+fullLabel}
   accessibilityHint="Appui long ou clic droit pour modifier, supprimer ou partager"
   onPress={onPress} onLongPress={onLongPress} delayLongPress={460}
   {...(Platform.OS==='web'?{onContextMenu:(event:any)=>{
     event.preventDefault();onLongPress();
   }} as any:{})}
   onLayout={event=>setWidth(event.nativeEvent.layout.width)}
   style={{width:'100%',height,borderRadius:12,overflow:'hidden',
     borderBottomLeftRadius:hasFooter?0:12,borderBottomRightRadius:hasFooter?0:12,
     backgroundColor:surface}}>
   <InspirationArtwork block={block} height={height} shareId={shareId}/>
 </Pressable>;
}
