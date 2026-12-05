import React from 'react';
import {Platform,Pressable,Text,View} from 'react-native';
import {Ionicons} from '@expo/vector-icons';
import {useAppTheme} from '@/theme/AppTheme';
import {isStoredSemenceMedia} from '@/domain/semenceMedia';
import {isTallTile,isWideTile} from '@/domain/inspirationLayout';
import {QUOTE_POEM_LABEL,type DreamBlock} from '@/domain/dreamWorkspace';
import {typeLabel,typeIcon} from './semenceInspirationKinds';
import {InspirationPhoto,inspirationPhotoSource} from './InspirationPhoto';
import {SemenceMediaCover} from './SemenceMediaCover';
import SemencePublicationCover from './SemencePublicationCover';
import SemenceProfileCover from './SemenceProfileCover';
import {SemenceDocumentPreview} from './SemenceDocumentPreview';

/** Shared inspiration card; height follows content unless a tall size is selected. */
export function InspirationTile({block,onPress,onLongPress,hasFooter=false,shareId}:{
 block:DreamBlock;onPress:()=>void;onLongPress:()=>void;hasFooter?:boolean;shareId?:string;
}) {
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
 const wide=isWideTile(block);
 const tall=isTallTile(block);
 const surface=theme.dark?'#2A2B2D':'#F5F1ED';
 const fullLabel=verse?block.title||'Verset biblique':
   quote?block.title||QUOTE_POEM_LABEL:block.title||typeLabel(block.kind);
 const label=(verse?block.title||'VERSET BIBLIQUE':
   quote||poem?block.title?.trim()||QUOTE_POEM_LABEL:
   note?block.title?.trim()||'NOTE':typeLabel(block.kind)).toUpperCase();
 const noteSummary=(block.noteBlocks||[]).map(b=>b.type==='checklist'
   ?(b.checked?'☑ ':'☐ ')+b.text:b.title?b.title+' '+b.text:b.text).join('\n');
 const contentLimit=tall?15:wide?7:9;
 return <Pressable accessibilityRole="button"
   accessibilityLabel={'Ouvrir '+typeLabel(block.kind)+': '+fullLabel}
   accessibilityHint="Appui long ou clic droit pour modifier, supprimer ou partager"
   onPress={onPress} onLongPress={onLongPress} delayLongPress={460}
   {...(Platform.OS==='web'?{onContextMenu:(event:any)=>{
     event.preventDefault();onLongPress();
   }} as any:{})}
   style={{width:'100%',borderRadius:12,overflow:'hidden',
     borderBottomLeftRadius:hasFooter?0:12,borderBottomRightRadius:hasFooter?0:12,
     backgroundColor:surface}}>
   {profile?<SemenceProfileCover handle={block.content} name={block.title}
     avatar={block.media?.[0]} height={tall?305:wide?190:165}/>:
    publication?<SemencePublicationCover publicationId={block.content}
     tileHeight={tall?wide?315:305:wide?190:165}/>:
    image?<View>
      <InspirationPhoto uri={image} label={block.title||'Photo'} minHeight={tall?300:undefined} maxHeight={tall?560:420}/>
      {!!block.title?<Text numberOfLines={2} style={{paddingHorizontal:11,
        paddingVertical:9,fontSize:13,fontWeight:'600',
        color:theme.foreground}}>{block.title}</Text>:null}
    </View>:['audio','music','video'].includes(block.kind)&&isStoredSemenceMedia(block.content)?<SemenceMediaCover block={block} height={tall?260:wide?158:120}/>:document?<View style={{minHeight:tall?300:undefined}}><SemenceDocumentPreview block={block} shareId={shareId} compact/></View>:
    <View style={{padding:12,gap:8,minHeight:tall?300:undefined}}>
      <View style={{flexDirection:'row',alignItems:'center',gap:6}}>
        <Ionicons name={typeIcon(block.kind)} size={14} color="#A5713D"/>
        <Text numberOfLines={1} style={{
          fontSize:9,letterSpacing:.6,fontWeight:'700',
          color:'#A5713D',flex:1}}>
          {label}
        </Text>
      </View>
      {link?<View style={{gap:6}}>
        {!!block.title?<Text numberOfLines={2}
          style={{fontSize:13,lineHeight:18,fontWeight:'600',
            color:theme.foreground}}>{block.title}</Text>:null}
        <Text numberOfLines={wide?3:2} ellipsizeMode="middle"
          style={{fontSize:11,lineHeight:17,color:'#A5713D',
            textDecorationLine:'underline'}}>{block.content}</Text>
      </View>:
      <Text numberOfLines={contentLimit}
        style={{fontFamily:quote||poem||verse?'serif':undefined,
          fontSize:quote||poem?16:13,
          lineHeight:quote||poem?24:19,fontStyle:quote?'italic':'normal',
          color:verse?'#C02772':theme.foreground}}>
        {quote?'“'+block.content+'”':note?noteSummary:isStoredSemenceMedia(block.content)?block.title||typeLabel(block.kind):block.content}
      </Text>}
    </View>}
 </Pressable>;
}
