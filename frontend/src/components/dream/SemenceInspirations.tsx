import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Animated, Linking, Modal, PanResponder, Platform, Pressable, ScrollView, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useAppTheme } from '@/theme/AppTheme';
import { useDreams } from '@/domain/dreamRepository';
import {SemencePhotoEditor} from './SemencePhotoEditor';
import {InspirationSourceEditor,inspirationLink} from './InspirationSourceEditor';
import {SemenceDocumentPreview} from './SemenceDocumentPreview';
import {inspirationPhotoSource} from './InspirationPhoto';
import {isStoredSemenceMedia,pickSemenceMedia,semenceMediaMime,downloadSemenceFile} from '@/domain/semenceMedia';
import {PAGE_TITLE_FONT_SIZE,PAGE_TITLE_LINE_HEIGHT} from '@/theme/workspaceLayout';
import { usePublication } from '@/lib/api/hooks';
import PublicationSearchPicker from './PublicationSearchPicker';
import SemenceInspirationDetail from './SemenceInspirationDetail';
import SemencePublicationCover from './SemencePublicationCover';
import SemenceProfileCover from './SemenceProfileCover';
import SemenceProfilePicker from './SemenceProfilePicker';
import { layoutInspirations, reorderInspiration, tileSizeOf, type TileSize } from '@/domain/inspirationLayout';
import RichInspirationNote from './RichInspirationNote';
import DreamSaveError from './DreamSaveError';
import SavedBiblePassagePicker from '@/components/bible/SavedBiblePassagePicker';
import { bibleReference } from '@/domain/bibleLibrary';
import { publicationPath } from '@/components/publication/PublicationGallery';
import { type DreamBlock, type DreamBlockKind, type DreamEntry } from '@/domain/dreamWorkspace';

import {options,typeLabel} from './semenceInspirationKinds';
import {InspirationTile} from './InspirationTile';
export {InspirationTile} from './InspirationTile';

const freshId=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,8);
const isRemote=(url:string)=>/^https?:\/\/[^ ]+/i.test(url.trim());
const palette='#B88962';

type MeasurableTile={measureInWindow:(fn:(x:number,y:number,width:number,height:number)=>void)=>void};

/** Separate handles keep tap-to-preview and long-press-to-edit intact.
 * PanResponder provides true touch dragging on mobile; on a simple tap,
 * arrows offer keyboard/screen-reader-friendly reordering.
 */
function SortableInspirationCard({block,editable,onOpen,onMenu,onResize,onMeasure,
 registerRef,onStartDrag,onFinishDrag,onDrop,onStep}:{
 block:DreamBlock;editable:boolean;onOpen:()=>void;onMenu:()=>void;
 onResize:(size:TileSize)=>void;onMeasure:(id:string,height:number)=>void;
 registerRef:(id:string,view:MeasurableTile|null)=>void;
 onStartDrag:(id:string)=>void;onFinishDrag:()=>void;
 onDrop:(id:string,x:number,y:number)=>void;
 onStep:(id:string,direction:-1|1)=>void;
}){
 const theme=useAppTheme();
 const [sizeOpen,setSizeOpen]=useState(false);
 const [moveOpen,setMoveOpen]=useState(false);
 const [moving,setMoving]=useState(false);
 const moved=useRef(false);
 const offset=useRef(new Animated.ValueXY({x:0,y:0})).current;
 const callbacks=useRef({onStartDrag,onFinishDrag,onDrop});
 callbacks.current={onStartDrag,onFinishDrag,onDrop};
 const responder=useMemo(()=>PanResponder.create({
   onStartShouldSetPanResponder:()=>true,
   onMoveShouldSetPanResponder:()=>true,
   onPanResponderTerminationRequest:()=>false,
   onPanResponderGrant:()=>{
     moved.current=false;
     callbacks.current.onStartDrag(block.id);
   },
   onPanResponderMove:(_,gesture)=>{
     if(Math.abs(gesture.dx)+Math.abs(gesture.dy)>8){
       if(!moved.current){moved.current=true;setMoving(true);}
       offset.setValue({x:gesture.dx,y:gesture.dy});
     }
   },
   onPanResponderRelease:(_,gesture)=>{
     const actuallyMoved=moved.current;
     offset.setValue({x:0,y:0});setMoving(false);
     callbacks.current.onFinishDrag();
     if(actuallyMoved)callbacks.current.onDrop(block.id,gesture.moveX,gesture.moveY);
     else setMoveOpen(open=>!open);
     moved.current=false;
   },
   onPanResponderTerminate:()=>{
     offset.setValue({x:0,y:0});setMoving(false);moved.current=false;
     callbacks.current.onFinishDrag();
   },
 }),[block.id,offset]);
 const resizeChoices:{size:TileSize;icon:keyof typeof Ionicons.glyphMap}[]=[
   {size:'1x1',icon:'square-outline'},
   {size:'2x1',icon:'tablet-landscape-outline'},
   {size:'1x2',icon:'tablet-portrait-outline'},
   {size:'2x2',icon:'grid-outline'},
 ];
 return <Animated.View
   ref={ref=>registerRef(block.id,ref as unknown as MeasurableTile|null)}
   onLayout={event=>onMeasure(block.id,event.nativeEvent.layout.height)}
   style={{position:'relative',zIndex:moving||sizeOpen||moveOpen?30:1,
     elevation:moving?14:0,opacity:moving?0.88:1,
     transform:offset.getTranslateTransform()}}>
   <InspirationTile block={block} onPress={onOpen} onLongPress={onMenu} hasFooter={editable}/>
   {editable?<View style={{minHeight:31,paddingRight:8,paddingBottom:4,
     flexDirection:'row',alignItems:'center',justifyContent:'flex-end',gap:6,
     borderBottomLeftRadius:12,borderBottomRightRadius:12,
     backgroundColor:theme.dark?'#2A2B2D':'#F5F1ED'}}>
     <Pressable accessibilityRole="button"
       accessibilityLabel={'Changer la taille de '+(block.title||'cette inspiration')}
       accessibilityState={{expanded:sizeOpen}}
       onPress={()=>{setSizeOpen(value=>!value);setMoveOpen(false);}}
       style={{height:27,width:27,borderRadius:8,alignItems:'center',
         justifyContent:'center',borderWidth:0.5,borderColor:theme.border,
         backgroundColor:theme.dark?'#343435':'#F8F5F1'}}>
       <Ionicons name="resize-outline" size={15} color="#9D6C43"/>
     </Pressable>
     <View {...responder.panHandlers}
       accessible accessibilityRole="button"
       accessibilityLabel={'Glisser pour déplacer '+(block.title||'cette inspiration')}
       accessibilityHint="Maintenir et déplacer pour réorganiser les cartes, ou toucher pour les flèches"
       style={{width:27,height:27,borderRadius:8,alignItems:'center',
         justifyContent:'center',borderWidth:0.5,borderColor:theme.border,
         backgroundColor:theme.dark?'#343435':'#F8F5F1'}}>
       <Ionicons name="reorder-three-outline" size={20} color="#9D6C43"/>
     </View>
   </View>:null}
   {editable&&sizeOpen?<View style={{position:'absolute',right:6,bottom:41,
     flexDirection:'row',gap:4,padding:5,borderRadius:10,
     backgroundColor:theme.background,borderWidth:1,borderColor:theme.border,
     elevation:6,zIndex:75,shadowColor:'#332619',shadowOpacity:.12,shadowRadius:8}}>
     {resizeChoices.map(choice=><Pressable key={choice.size}
       accessibilityRole="button"
       accessibilityLabel={'Carte '+choice.size.replace('x',' par ')}
       accessibilityState={{selected:tileSizeOf(block)===choice.size}}
       onPress={()=>{onResize(choice.size);setSizeOpen(false);}}
       style={{width:37,height:44,borderRadius:7,
         justifyContent:'center',alignItems:'center',gap:2,
         backgroundColor:tileSizeOf(block)===choice.size?
           (theme.dark?'#4C3C30':'#F0E5D9'):'transparent'}}>
       <Ionicons name={choice.icon} color="#9D6C43" size={16}/>
       <Text style={{fontSize:9,color:theme.foreground}}>{choice.size.replace('x','×')}</Text>
     </Pressable>)}
   </View>:null}
   {editable&&moveOpen?<View style={{position:'absolute',right:7,bottom:41,
     flexDirection:'row',gap:6,padding:5,borderRadius:10,
     backgroundColor:theme.background,borderWidth:1,borderColor:theme.border,
     zIndex:75,elevation:6}}>
     {([-1,1] as const).map(direction=><Pressable key={direction}
       accessibilityRole="button"
       accessibilityLabel={direction===-1?'Déplacer avant':'Déplacer après'}
       onPress={()=>{onStep(block.id,direction);setMoveOpen(false);}}
       style={{width:42,height:39,alignItems:'center',justifyContent:'center'}}>
       <Ionicons name={direction===-1?'arrow-up':'arrow-down'}
         color="#9D6C43" size={21}/>
     </Pressable>)}
   </View>:null}
 </Animated.View>;
}

/** Inspiration references, not a second note editor. */
export default function SemenceInspirations({dream,editable,onShareInspiration,addRequestToken=0,showAddControl=false}:{
  dream:DreamEntry;editable:boolean;onShareInspiration?:(id:string)=>void;
  addRequestToken?:number;showAddControl?:boolean;
}) {
  const theme=useAppTheme();
  const {width}=useWindowDimensions();
  const {patch,saveMediaBlock,flush}=useDreams();
  const blocks=(dream.blocks||[]).filter(b=>b.kind!=='todo');
  const [choosing,setChoosing]=useState(false);
  const [draft,setDraft]=useState<DreamBlock|null>(null);
  const [pendingMedia,setPendingMedia]=useState<File|null>(null);
  const [savingMedia,setSavingMedia]=useState(false);
  const [photoBusy,setPhotoBusy]=useState(false);
  const mediaLock=useRef(false);
  const [selectedBlock,setSelectedBlock]=useState<DreamBlock|null>(null);
  const [selectedMenu,setSelectedMenu]=useState(false);
  const [message,setMessage]=useState('');
  const [picker,setPicker]=useState<'bible'|'publication'|'profile'|null>(null);
  const [heights,setHeights]=useState<Record<string,number>>({});
  const tileRefs=useRef<Record<string,MeasurableTile|null>>({});
  const dropRegions=useRef<Record<string,{x:number;y:number;width:number;height:number}>>({});
  const [draggingId,setDraggingId]=useState<string|null>(null);
  const onMeasure=(id:string,height:number)=>{
    if(!Number.isFinite(height)||height<=0)return;
    setHeights(current=>Math.abs((current[id]||0)-height)<4?
      current:{...current,[id]:height});
  };
  const beginDrag=(id:string)=>{
    setDraggingId(id);
    dropRegions.current={};
    for(const [key,node] of Object.entries(tileRefs.current)){
      node?.measureInWindow((x,y,width,height)=>{
        if(width>0&&height>0)dropRegions.current[key]={x,y,width,height};
      });
    }
  };
  const endDrag=()=>setDraggingId(null);
  const onDrop=(id:string,x:number,y:number)=>{
    if(!Number.isFinite(x)||!Number.isFinite(y))return;
    const source=dropRegions.current[id];
    // Short accidental drags ending inside the original tile don't reorder.
    if(source&&x>=source.x&&x<=source.x+source.width&&
       y>=source.y&&y<=source.y+source.height)return;
    const positions=Object.entries(dropRegions.current)
      .filter(([otherId,box])=>otherId!==id&&box.width>0&&box.height>0);
    if(!positions.length)return;
    // Prefer the tile under the finger/cursor, or the closest one in the gap.
    const nearest=positions.map(([otherId,box])=>{
      const dx=Math.max(box.x-x,0,x-(box.x+box.width));
      const dy=Math.max(box.y-y,0,y-(box.y+box.height));
      return {id:otherId,box,distance:dx*dx+dy*dy};
    }).sort((a,b)=>a.distance-b.distance)[0];
    // Dropping into empty space far from all cards should be a no-op.
    if(!nearest||nearest.distance>10000)return;
    const after=y>nearest.box.y+nearest.box.height*0.5;
    const destinationGroup=visibleGroups.find(group=>
      group.type==='wide'?group.block.id===nearest.id:
        [...group.left,...group.right].some(b=>b.id===nearest.id));
    const lane:'left'|'right'|undefined=destinationGroup?.type==='columns'?
      (destinationGroup.left.some(b=>b.id===nearest.id)?'left':'right'):undefined;
    const original=dream.blocks||[];
    const reordered=reorderInspiration(original,id,nearest.id,after);
    const positioned=reordered.map(b=>b.id===id?
      {...b,masonryLane:lane}:b);
    const changed=reordered!==original||original.some(b=>
      b.id===id&&b.masonryLane!==lane);
    if(changed)patch(dream.id,{blocks:positioned});
  };
  const onStep=(id:string,direction:-1|1)=>{
    const index=blocks.findIndex(b=>b.id===id);
    const target=blocks[index+direction];
    if(!target)return;
    const original=dream.blocks||[];
    const reordered=reorderInspiration(original,id,target.id,direction===1);
    if(reordered!==original)patch(dream.id,{blocks:reordered});
  };
  const visibleGroups=useMemo(()=>layoutInspirations(blocks,heights),[blocks,heights]);
  const renderTile=(block:DreamBlock)=><SortableInspirationCard key={block.id}
    block={block} editable={editable}
    onOpen={()=>{setSelectedBlock({...block});setSelectedMenu(false);setMessage('');}}
    onMenu={()=>{setSelectedBlock({...block});setSelectedMenu(true);setMessage('');}}
    onResize={size=>patch(dream.id,{blocks:(dream.blocks||[]).map(b=>
      b.id===block.id?{...b,tileSize:size}:b)})}
    onMeasure={onMeasure}
    registerRef={(id,node)=>{tileRefs.current[id]=node;}}
    onStartDrag={beginDrag} onFinishDrag={endDrag}
    onDrop={onDrop} onStep={onStep}/>;

  const canShow=choosing||!!draft;
  useEffect(()=>{if(addRequestToken>0&&editable){setChoosing(true);setMessage('');}},[addRequestToken]);
  const patchBlock=(updates:Partial<DreamBlock>)=>
    setDraft(current=>current?{...current,...updates}:current);
  const make=(kind:DreamBlockKind)=>{
    const base:DreamBlock={id:freshId(),kind,title:'',content:'',size:'small',
      tileSize:'1x1',noteBlocks:kind==='note'?[]:undefined,
      tone:'clear',font:'sans',align:'left',frame:'none'};
    setPendingMedia(null);setDraft(base);setChoosing(false);setMessage('');
    setPicker(kind==='bible-verse'?'bible':kind==='publication-ref'?'publication':kind==='profile-ref'?'profile':null);
  };
  const close=()=>{if(mediaLock.current)return;setPhotoBusy(false);setPendingMedia(null);setChoosing(false);setDraft(null);setPicker(null);setMessage('');};
  const showError=(msg:string)=>{setMessage(msg);};
  const uploadMedia=async(block:DreamBlock,file:File)=>{
    if(!editable||mediaLock.current)return;
    mediaLock.current=true;setSavingMedia(true);setMessage('');
    try{await saveMediaBlock(dream.id,block,file);mediaLock.current=false;close();}
    catch(e){const code=(e as {code?:string})?.code;showError(code==='revision_conflict'?'Cette aspiration a changé. Recharge-la avant de réessayer.':code==='aspiration_media_too_large'?'Le fichier dépasse la limite technique de 100 Mo par transfert.':'Le média n’a pas pu être enregistré. Réessaie.'+(code?' ('+code+')':''));}
    finally{mediaLock.current=false;setSavingMedia(false);}
  };
  const save=async()=>{
    if(!draft||!editable||mediaLock.current||photoBusy)return;
    const title=draft.title?.trim()||'';
    const content=draft.content.trim();
    if(['image','gallery'].includes(draft.kind)&&!inspirationPhotoSource(draft))return showError('Ajoute une photo avant d’enregistrer.');
    if(draft.kind==='quote'&&!content)return showError('Écris la citation ou le poème à conserver.');
    if(draft.kind==='note'&&!draft.noteBlocks?.length)return showError('Ajoute au moins un bloc dans cette note.');
    if(draft.kind==='poem'&&!content)return showError('Écris ton poème ou ton texte.');
    if(draft.kind==='poem'&&content.length>2000)return showError('Pour un texte plus long, ajoute-le comme document.');
    if(draft.kind==='bible-verse'&&!title)return showError('Ajoute la référence du verset (par ex. Jean 3:16).');
    if(draft.kind==='publication-ref'&&(!content||currentPub.item?.id!==content))return showError('Sélectionne une publication disponible.');
    if(draft.kind==='profile-ref'&&!/^[a-zA-Z0-9_.-]{2,80}$/.test(content.replace(/^@/,'')))
      return showError('Sélectionne un profil JenLow valide.');
    if(['link','bookmark','embed'].includes(draft.kind)&&!inspirationLink(content))
      return showError('Saisis une URL HTTPS valide.');
    if(['document','pdf'].includes(draft.kind)&&!pendingMedia&&!isStoredSemenceMedia(content)&&!content.startsWith('data:')&&!inspirationLink(content))
      return showError('Ajoute un document ou une URL HTTPS valide.');
    if(['image','gallery','document','pdf','video','audio','music'].includes(draft.kind)&&!content&&!pendingMedia)
      return showError('Ajoute un fichier ou un lien avant d’enregistrer.');
    const saved={...draft,title,content};
    if(pendingMedia){await uploadMedia(saved,pendingMedia);return;}
    mediaLock.current=true;setSavingMedia(true);setMessage('');
    try{
      const old=dream.blocks||[];
      const existing=old.some(block=>block.id===saved.id);
      patch(dream.id,{blocks:existing?old.map(block=>block.id===saved.id?saved:block):[...old,saved]});
      if(!await flush())throw new Error('Enregistrement non confirmé. Réessaie avant de quitter.');
      mediaLock.current=false;close();
    }catch(e){showError(e instanceof Error?e.message:'Enregistrement non confirmé.');}
    finally{mediaLock.current=false;setSavingMedia(false);}
  };
  const remove=()=>{
    if(!draft||!editable||mediaLock.current)return;
    const run=()=>{patch(dream.id,{blocks:(dream.blocks||[]).filter(b=>b.id!==draft.id)});close();};
    if(Platform.OS==='web'&&typeof window!=='undefined'){
      if(window.confirm('Supprimer cette inspiration ?'))run();
    }else Alert.alert('Supprimer cette inspiration ?',undefined,[
      {text:'Annuler',style:'cancel'},{text:'Supprimer',style:'destructive',onPress:run},
    ]);
  };
  const pickDocument=()=>{
    pickSemenceMedia(file=>{
      setPendingMedia(file);setMessage('');
      patchBlock({kind:'document',title:draft?.title?.trim()||'',caption:file.name.slice(0,160),content:'',media:[]});
    },showError,true);
  };
  const pickMedia=()=>{
    if(!draft)return;
    if(draft.kind==='document'||draft.kind==='pdf'){pickDocument();return;}
    pickSemenceMedia(file=>{
      const block:DreamBlock={...draft,content:'',title:draft.title?.trim()||file.name.slice(0,160),
        kind:semenceMediaMime(file).startsWith('video/')?'video':'audio',media:[],mediaPreview:undefined};
      setPendingMedia(file);setDraft(block);setMessage('');
      void uploadMedia(block,file);
    },showError);
  };
  const currentPub=usePublication(draft?.kind==='publication-ref'?draft.content.trim():undefined);
  const openReference=()=>{
    if(!draft)return;
    if(draft.kind==='publication-ref'){
      if(currentPub.item?.id===draft.content.trim())router.push(publicationPath(currentPub.item) as any);
    } else if(isStoredSemenceMedia(draft.content)){
      void downloadSemenceFile(draft.content,draft.title||'document').catch(()=>showError('Impossible d’ouvrir ce fichier.'));
    } else if(isRemote(draft.content)){
      void Linking.openURL(draft.content).catch(()=>showError('Impossible d’ouvrir ce lien.'));
    }else if(draft.content.startsWith('data:')&&Platform.OS==='web'&&typeof document!=='undefined'){
      const a=document.createElement('a');
      a.href=draft.content;a.download=draft.title||'inspiration';
      document.body.appendChild(a);a.click();a.remove();
    }
  };
  const input=(value:string,onChangeText:(value:string)=>void,placeholder:string,multiline=false)=>
    <TextInput value={value} onChangeText={onChangeText} editable={editable&&!savingMedia}
      multiline={multiline} textAlignVertical={multiline?'top':'center'}
      accessibilityLabel={placeholder}
      placeholder={placeholder} placeholderTextColor={theme.muted}
      autoCapitalize="sentences"
      style={{fontSize:15,lineHeight:23,color:theme.foreground,minHeight:multiline?120:46,
        paddingHorizontal:13,paddingVertical:12,borderWidth:1,borderColor:theme.border,
        borderRadius:11,backgroundColor:theme.background}}/>;

  return <View style={{paddingBottom:12,gap:12}}>
    {editable?<DreamSaveError/>:null}
    {showAddControl&&blocks.length>0?<View style={{flexDirection:'row',alignItems:'center',justifyContent:'flex-end',gap:8}}>
      {editable&&showAddControl?<Pressable accessibilityRole="button" accessibilityLabel="Ajouter une inspiration"
        onPress={()=>{setChoosing(true);setMessage('');}}
        style={{width:36,height:36,alignItems:'center',justifyContent:'center',
          borderRadius:18,backgroundColor:theme.surface,
          borderWidth:1,borderColor:theme.border}}>
        <Ionicons name="add" size={25} color="#A5713D"/>
      </Pressable>:null}
    </View>:null}
    {blocks.length?<View style={{gap:11}}>
      {visibleGroups.map((group,index)=>group.type==='wide'?
        <View key={'w-'+group.block.id} style={{zIndex:draggingId===group.block.id?60:1}}>
          {renderTile(group.block)}
        </View>:
        <View key={'group-'+index} style={{flexDirection:'row',
          alignItems:'flex-start',gap:11,
          zIndex:draggingId&&[...group.left,...group.right].some(b=>b.id===draggingId)?60:1}}>
          <View style={{flex:1,gap:11}}>
            {group.left.map(renderTile)}
          </View>
          <View style={{flex:1,gap:11}}>
            {group.right.map(renderTile)}
          </View>
        </View>)}
    </View>:<View style={{minHeight:142,alignItems:'center',justifyContent:'center',
      gap:12,paddingHorizontal:20}}>
      <Ionicons name="images-outline" size={26} color={theme.muted}/>
      {!editable?<Text style={{fontSize:13,lineHeight:21,textAlign:'center',color:theme.muted}}>Aucune inspiration conservée.</Text>:null}
      {editable?<Pressable accessibilityRole="link"
        accessibilityLabel="Ajouter une inspiration"
        onPress={()=>{setChoosing(true);setMessage('');}}
        style={{paddingHorizontal:14,paddingVertical:10,minHeight:44,
          alignItems:'center',justifyContent:'center'}}>
        <Text style={{fontSize:14,fontWeight:'600',color:'#A5713D',
          textDecorationLine:'underline'}}>
          Ajouter une inspiration
        </Text>
      </Pressable>:null}
    </View>}
    {selectedBlock?<SemenceInspirationDetail
      key={selectedBlock.id+String(selectedMenu)}
      block={selectedBlock} editable={editable} initialMenu={selectedMenu}
      onClose={()=>setSelectedBlock(null)}
      onEdit={()=>{setPendingMedia(null);setDraft({...selectedBlock});setSelectedBlock(null);setMessage('');}}
      onDelete={()=>{
        const block=selectedBlock;
        setSelectedBlock(null);
        const doDelete=()=>patch(dream.id,{
          blocks:(dream.blocks||[]).filter(item=>item.id!==block.id),
        });
        if(Platform.OS==='web'&&typeof window!=='undefined'){
          if(window.confirm('Supprimer cette inspiration ?'))doDelete();
        }else Alert.alert('Supprimer cette inspiration ?',
          'Elle sera retirée de cette aspiration.',[
            {text:'Annuler',style:'cancel'},
            {text:'Supprimer',style:'destructive',onPress:doDelete},
          ]);
      }}
      onShare={editable&&onShareInspiration?()=>{const id=selectedBlock.id;setSelectedBlock(null);
        onShareInspiration(id);}:undefined}
      onResize={size=>{
        const updated={...selectedBlock,tileSize:size};
        patch(dream.id,{blocks:(dream.blocks||[]).map(b=>
          b.id===selectedBlock.id?updated:b)});
        setSelectedBlock(null);
      }}
    />:null}
    <Modal visible={canShow} transparent animationType="slide" onRequestClose={close}>
      <View style={{flex:1,justifyContent:'flex-end'}}>
        <Pressable onPress={close} accessibilityRole="button"
          accessibilityLabel="Fermer" style={{flex:1,backgroundColor:'rgba(0,0,0,0.36)'}}/>
        <View style={{backgroundColor:theme.surface,
          borderTopLeftRadius:22,borderTopRightRadius:22,
          maxHeight:'85%',paddingHorizontal:19,paddingTop:16,
          paddingBottom:Platform.OS==='ios'?35:23}}>
          <View style={{alignItems:'center',marginBottom:12}}>
            <View style={{width:39,height:4,borderRadius:2,
              backgroundColor:theme.border}}/>
          </View>
          <View style={{flexDirection:'row',alignItems:'center',
            justifyContent:'space-between',marginBottom:16}}>
            <Text style={{fontSize:PAGE_TITLE_FONT_SIZE,lineHeight:PAGE_TITLE_LINE_HEIGHT,fontWeight:'700',letterSpacing:-0.35,color:theme.foreground}}>
              {choosing?'Ajouter une inspiration':picker==='publication'?'Trouver une publication':picker==='profile'?'Trouver un profil':picker==='bible'?'Dans ma Bible':draft?typeLabel(draft.kind):'Inspiration'}
            </Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Fermer"
              onPress={close} style={{padding:7}}>
              <Ionicons name="close" color={theme.foreground} size={20}/>
            </Pressable>
          </View>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{gap:11,paddingBottom:14}}>
            {choosing?options.map(o=><Pressable key={o.kind} onPress={()=>make(o.kind)}
              accessibilityRole="button"
              style={{flexDirection:'row',alignItems:'center',gap:13,
                paddingVertical:12,borderBottomWidth:1,borderColor:theme.border}}>
              <View style={{width:39,height:39,borderRadius:11,
                alignItems:'center',justifyContent:'center',
                backgroundColor:theme.dark?'#373B40':'#F4EFEA'}}>
                <Ionicons name={o.icon} size={19} color={palette}/>
              </View>
              <View style={{flex:1,gap:3}}>
                <Text style={{fontSize:15,fontWeight:'600',color:theme.foreground}}>{o.label}</Text>
              </View>
              <Ionicons name="chevron-forward" size={17} color={theme.muted}/>
            </Pressable>):null}

            {draft&&picker==='bible'?<SavedBiblePassagePicker
              onSelect={(verse,edition)=>{patchBlock({
                title:bibleReference(verse),content:verse.text,
                caption:edition,
              });setPicker(null);}}/>:null}
            {draft&&picker==='profile'?<SemenceProfilePicker
              onSelect={member=>{patchBlock({content:member.handle,
                title:member.displayName,media:[]});
                setPicker(null);}}
              onBack={()=>setPicker(null)}/>:null}
            {draft&&picker==='publication'?<PublicationSearchPicker
              selectedId={draft.content}
              onManual={content=>patchBlock({content})}
              onSelect={item=>{
                 patchBlock({kind:'publication-ref',content:item.id,title:item.title,
                   media:[],icon:'publication-'+item.type});
                 setPicker(null);}}
              onDone={()=>setPicker(null)}/>:null}
            {draft&&!picker?<>
              {draft.kind==='image'||draft.kind==='gallery'?<SemencePhotoEditor
                uri={inspirationPhotoSource(draft)} editable={editable&&!savingMedia}
                onChange={content=>patchBlock({content,media:[]})}
                onBusyChange={setPhotoBusy} onError={showError}
                nameField={input(draft.title||'',title=>patchBlock({title}),'Nom (facultatif)')}/>:null}
              {draft.kind==='quote'?<>
                {input(draft.title||'',title=>patchBlock({title}),
                  'Auteur ou source (facultatif)')}
                {input(draft.content,content=>patchBlock({content}),
                  'Écris ta citation ou ton poème…',true)}
              </>:null}
              {draft.kind==='note'?<>
                {input(draft.title||'',title=>patchBlock({title}),'Titre de la note (facultatif)')}
                <RichInspirationNote blocks={draft.noteBlocks||[]} editable={editable}
                  onChange={noteBlocks=>patchBlock({noteBlocks,
                    content:noteBlocks.map(b=>b.title?b.title+' '+b.text:b.text).join('\n')})}/>
              </>:null}
              {draft.kind==='poem'?<>
                {input(draft.title||'',title=>patchBlock({title}),'Titre (facultatif)')}
                {input(draft.content,content=>patchBlock({content}),
                  'Écris ton poème ou ton court texte…',true)}
                <Text style={{fontSize:11,color:theme.muted}}>
                  Texte court, jusqu’à 2 000 caractères. Pour un travail plus long ou versionné, utilise un document.
                </Text>
              </>:null}
              {draft.kind==='bible-verse'?<>
                <View style={{padding:12,borderWidth:1,borderColor:theme.border,
                  borderRadius:10,gap:7}}>
                  <Text style={{fontWeight:'700',fontSize:13,color:theme.foreground}}>
                    {draft.title||'Verset non sélectionné'}
                  </Text>
                  <Text style={{fontFamily:'serif',fontSize:16,lineHeight:25,
                    color:theme.foreground}}>{draft.content||'Cherche un verset dans la Bible intégrée.'}</Text>
                </View>
                <Pressable onPress={()=>setPicker('bible')} accessibilityRole="button"
                  style={{flexDirection:'row',alignItems:'center',justifyContent:'center',
                    gap:8,padding:12,borderWidth:1,borderColor:theme.border,borderRadius:9}}>
                  <Ionicons name="book-outline" size={16} color={theme.foreground}/>
                  <Text style={{fontSize:12,fontWeight:'700',color:theme.foreground}}>
                    {draft.title?'Choisir un autre verset':'Chercher dans la Bible'}
                  </Text>
                </Pressable>
              </>:null}
              {draft.kind==='profile-ref'?<>
                <Pressable onPress={()=>setPicker('profile')} accessibilityRole="button"
                  style={{flexDirection:'row',alignItems:'center',gap:10,
                    padding:12,borderWidth:1,borderColor:theme.border,borderRadius:10}}>
                  <Ionicons name="person-outline" size={19} color={palette}/>
                  <Text style={{fontSize:13,color:theme.foreground,fontWeight:'600'}}>
                    {draft.content?'Changer de profil':'Rechercher un profil'}
                  </Text>
                </Pressable>
                {!!draft.content?<SemenceProfileCover handle={draft.content}
                  name={draft.title} avatar={draft.media?.[0]} height={205}/>:null}
              </>:null}
              {draft.kind==='publication-ref'?<>
                <Pressable onPress={()=>{
                  patchBlock({kind:'profile-ref',content:'',media:[],icon:undefined});
                  setPicker('profile');
                }} accessibilityRole="button"
                  style={{flexDirection:'row',gap:9,alignItems:'center',padding:12,
                    borderRadius:10,borderWidth:1,borderColor:theme.border}}>
                  <Ionicons name="person-outline" size={18} color={palette}/>
                  <View style={{flex:1,gap:2}}>
                    <Text style={{fontSize:13,fontWeight:'700',color:theme.foreground}}>
                      Cette référence est un profil ?
                    </Text>
                    <Text style={{fontSize:11,color:theme.muted}}>
                      Retrouver la personne et utiliser sa photo de profil
                    </Text>
                  </View>
                  <Ionicons name="chevron-forward" size={16} color={theme.muted}/>
                </Pressable>
                <Pressable onPress={()=>setPicker('publication')} accessibilityRole="button"
                  style={{flexDirection:'row',gap:9,alignItems:'center',padding:12,
                    borderRadius:10,borderWidth:1,borderColor:theme.border}}>
                  <Ionicons name="search-outline" size={18} color={theme.foreground}/>
                  <Text style={{fontSize:13,fontWeight:'700',color:theme.foreground}}>
                    Rechercher dans Découverte
                  </Text>
                </Pressable>
                {input(draft.content,content=>patchBlock({content}),
                  'ID de publication')}
                {input(draft.title||'',title=>patchBlock({title}),
                  'Titre / légende (facultatif)')}
                {draft.content.trim()?<View style={{gap:4}}>
                  <Text style={{fontSize:12,color:theme.muted}}>
                    {currentPub.item?.id===draft.content.trim()?'Publication trouvée : '+currentPub.item.title:
                      currentPub.state==='error'?'Publication introuvable pour le moment':
                      'Recherche de la publication…'}
                  </Text>
                  {currentPub.item?.id===draft.content.trim()?<Pressable onPress={openReference}
                    accessibilityRole="button" style={{paddingVertical:9}}>
                    <Text style={{fontSize:13,color:palette,fontWeight:'700'}}>
                      Ouvrir la publication
                    </Text>
                  </Pressable>:null}
                </View>:null}
              </>:null}
              {draft.kind==='document'||draft.kind==='pdf'?<InspirationSourceEditor
                selected={!!pendingMedia||!!draft.content} editable={editable&&!savingMedia}
                uploadLabel="Importer un document" replaceLabel="Remplacer le document" urlLabel="URL du document"
                onError={showError} onBusyChange={setPhotoBusy}
                onUpload={(accept,fail)=>pickSemenceMedia(file=>{
                  setPendingMedia(file);patchBlock({kind:'document',title:draft.title||'',caption:file.name.slice(0,160),content:'',media:[]});accept();
                },fail,true)}
                onUrl={async content=>{setPendingMedia(null);patchBlock({content,caption:undefined,media:[]});}}
                preview={pendingMedia||draft.content?<SemenceDocumentPreview block={draft} localFile={pendingMedia||undefined} compact/>:null}
                nameField={input(draft.title||'',title=>patchBlock({title}),'Nom du document')}/>:null}
              {['link','bookmark','embed'].includes(draft.kind)?<InspirationSourceEditor
                selected={!!draft.content} editable={editable&&!savingMedia} replaceLabel="Modifier le lien" urlLabel="URL du lien"
                onError={showError} onBusyChange={setPhotoBusy}
                onUrl={async content=>patchBlock({content})}
                preview={draft.content?<Text numberOfLines={2} style={{padding:14,fontSize:13,color:palette}}>{draft.content}</Text>:null}
                nameField={input(draft.title||'',title=>patchBlock({title}),'Nom de la référence')}/>:null}
              {['video','audio','music'].includes(draft.kind)?<>
                <Pressable accessibilityRole="button" onPress={pickMedia} disabled={savingMedia}
                  style={{borderRadius:11,padding:13,borderWidth:1,borderColor:theme.border,
                    flexDirection:'row',gap:10,alignItems:'center'}}>
                  <Ionicons name="cloud-upload-outline" size={21} color={palette}/>
                  <Text style={{fontSize:13,color:theme.foreground}}>{pendingMedia||isStoredSemenceMedia(draft.content)?'Remplacer le média':'Importer un média'}</Text>
                </Pressable>
                {input(draft.title||'',title=>patchBlock({title}),'Titre')}
                {input(pendingMedia||isStoredSemenceMedia(draft.content)||draft.content.startsWith('data:')?'':draft.content,
                  content=>{setPendingMedia(null);patchBlock({content,media:[],mediaPreview:undefined});}, 'Ou coller un lien vers le média')}
              </>:null}
              {!['image','gallery','quote','poem','note','bible-verse','publication-ref','profile-ref','document','pdf','link','bookmark','embed','video','audio','music'].includes(draft.kind)?<>
                <Text style={{fontSize:11,color:theme.muted}}>
                  Ancien bloc conservé pour ne pas perdre tes idées.
                </Text>
                {input(draft.title||'',title=>patchBlock({title}),'Titre')}
                {input(draft.content,content=>patchBlock({content}),'Contenu',true)}
              </>:null}
              {!!message?<Text accessibilityRole="alert"
                style={{fontSize:12,color:'#BD3858',lineHeight:18}}>{message}</Text>:null}
              {editable&&(!['image','gallery'].includes(draft.kind)||!!inspirationPhotoSource(draft))&&(!['document','pdf','link','bookmark','embed'].includes(draft.kind)||!!pendingMedia||!!draft.content)?<View style={{gap:10,marginTop:5}}>
                <Pressable accessibilityRole="button" onPress={()=>void save()} disabled={savingMedia||photoBusy}
                  style={{backgroundColor:theme.foreground,opacity:savingMedia||photoBusy ? .6 : 1,
                    paddingVertical:14,borderRadius:11,alignItems:'center'}}>
                  <Text style={{fontWeight:'700',color:theme.background,fontSize:14}}>
                    {savingMedia?(pendingMedia?'Importation…':'Enregistrement…'):'Enregistrer'}
                  </Text>
                </Pressable>
                {(dream.blocks||[]).some(b=>b.id===draft.id)?<Pressable
                  onPress={remove} disabled={savingMedia} accessibilityRole="button"
                  style={{padding:12,alignItems:'center'}}>
                  <Text style={{fontSize:12,color:'#B04C60'}}>Supprimer l’inspiration</Text>
                </Pressable>:null}
              </View>:null}

            </>:null}
          </ScrollView>
        </View>
      </View>
    </Modal>
  </View>;
}
