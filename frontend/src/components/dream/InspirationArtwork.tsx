import React from 'react';
import {Text,View} from 'react-native';
import {Ionicons} from '@expo/vector-icons';
import {useAppTheme} from '@/theme/AppTheme';
import {isStoredSemenceMedia} from '@/domain/semenceMedia';
import {QUOTE_POEM_LABEL,type DreamBlock} from '@/domain/dreamWorkspace';
import {typeLabel,typeIcon} from './semenceInspirationKinds';
import {InspirationPhoto,inspirationPhotoSource} from './InspirationPhoto';
import {SemenceMediaCover} from './SemenceMediaCover';
import SemencePublicationCover from './SemencePublicationCover';
import SemenceProfileCover from './SemenceProfileCover';
import {SemenceDocumentPreview} from './SemenceDocumentPreview';
import {SemenceLinkCard} from './SemenceLinkPreview';

/** One type-specific artwork renderer for the board and published miniatures. */
export function InspirationArtwork({block,height,shareId,miniature=false}:{
 block:DreamBlock;height:number;shareId?:string;miniature?:boolean;
}){
 const theme=useAppTheme();
 const image=inspirationPhotoSource(block);
 const document=block.kind==='document'||block.kind==='pdf';
 const publication=block.kind==='publication-ref';
 const profile=block.kind==='profile-ref';
 const verse=block.kind==='bible-verse';
 const link=['link','bookmark','embed'].includes(block.kind);
 const quote=block.kind==='quote';
 const poem=block.kind==='poem';
 const note=block.kind==='note';
 const captionHeight=block.title&&!miniature?32:0;
 const label=(verse?block.title||'VERSET BIBLIQUE':
   quote||poem?block.title?.trim()||QUOTE_POEM_LABEL:
   note?block.title?.trim()||'NOTE':typeLabel(block.kind)).toUpperCase();
 const noteSummary=(block.noteBlocks||[]).map(b=>b.type==='checklist'
   ?(b.checked?'☑ ':'☐ ')+b.text:b.title?b.title+' '+b.text:b.text).join('\n');
 const contentLimit=Math.max(1,Math.floor((height-48)/(quote||poem?24:19)));
 return <>
   {profile?<SemenceProfileCover handle={block.content} name={block.title}
     avatar={block.media?.[0]} height={height} showContactCode={!miniature}/>:
    publication?<SemencePublicationCover publicationId={block.content}
     tileHeight={height}/>:
    image?<View>
      <InspirationPhoto uri={image} label={block.title||'Photo'} fixedHeight={Math.max(1,height-captionHeight)} resizeMode={miniature?'cover':'contain'}/>
      {!miniature&&!!block.title?<Text numberOfLines={1} style={{height:captionHeight,paddingHorizontal:11,
        paddingVertical:7,fontSize:13,fontWeight:'600',
        color:theme.foreground}}>{block.title}</Text>:null}
    </View>:['audio','music','video'].includes(block.kind)&&isStoredSemenceMedia(block.content)?<SemenceMediaCover block={block} height={height}/>:document?<View style={{height,overflow:'hidden'}}><SemenceDocumentPreview block={block} shareId={shareId} compact/></View>:
    link?<SemenceLinkCard block={block} height={height} embed={!miniature}/>:
    <View style={{padding:12,gap:8,height,overflow:'hidden'}}>
      <View style={{flexDirection:'row',alignItems:'center',gap:6}}>
        <Ionicons name={typeIcon(block.kind)} size={14} color="#A5713D"/>
        <Text numberOfLines={1} style={{
          fontSize:9,letterSpacing:.6,fontWeight:'700',
          color:'#A5713D',flex:1}}>
          {label}
        </Text>
      </View>
      <Text numberOfLines={contentLimit}
        style={{fontFamily:quote||poem||verse?'serif':undefined,
          fontSize:quote||poem?16:13,
          lineHeight:quote||poem?24:19,fontStyle:quote?'italic':'normal',
          color:verse?'#C02772':theme.foreground}}>
        {quote?'“'+block.content+'”':note?noteSummary:isStoredSemenceMedia(block.content)?block.title||typeLabel(block.kind):block.content}
      </Text>
    </View>}
 </>;
}
