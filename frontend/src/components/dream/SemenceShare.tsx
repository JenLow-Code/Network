import React, { useEffect, useRef, useState } from 'react';
import { Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAppTheme } from '@/theme/AppTheme';
import { type DreamBlock, type DreamEntry } from '@/domain/dreamWorkspace';
import { publishSemenceSnapshot, explainSemencePublishError, fetchPublishedSemence,
  type PublishedSemence, type Visibility } from './SemencePublishActions';
import PublishedSemenceCard from './PublishedSemenceCard';
import { router } from 'expo-router';
import {useDreams} from '@/domain/dreamRepository';
import {PAGE_TITLE_FONT_SIZE,PAGE_TITLE_LINE_HEIGHT} from '@/theme/workspaceLayout';
import {SemenceShareGrid} from './SemenceShareGrid';
import {SemenceExportChoices} from './SemenceExportChoices';
import {exportSemenceHtml,exportSemenceWord,printSemencePdf} from '@/domain/semenceExport';

const BROWN='#A5713D';

export default function SemenceShare({dream,initialIds,onClose}:{
 dream:DreamEntry;initialIds?:string[]|null;onClose:()=>void;
}){
 const theme=useAppTheme();
 const blocks=(dream.blocks||[]).filter(b=>b.kind!=='todo');
 const [selected,setSelected]=useState<string[]>(()=>
   initialIds?.length?blocks.filter(b=>initialIds.includes(b.id)).map(b=>b.id):blocks.map(b=>b.id));
 const [notice,setNotice]=useState('');
 const [stage,setStage]=useState<'select'|'preview'|'success'|'export'>('select');
 const [visibility,setVisibility]=useState<Visibility>('public');
 const {flush}=useDreams();
 const [publishing,setPublishing]=useState(false);
 const [publishError,setPublishError]=useState('');
 const [published,setPublished]=useState<PublishedSemence|null>(null);
 const [existing,setExisting]=useState<PublishedSemence|null>(null);
 const [lookup,setLookup]=useState<'loading'|'ready'|'error'>('loading');
 const lock=useRef(false);
 useEffect(()=>{
   let active=true;
   void fetchPublishedSemence(dream.id).then(item=>{
    if(!active)return;
    setExisting(item);
    if(item){
     const prior=new Set((item.blocks||[]).map(b=>b.id));
     setSelected(blocks.filter(b=>prior.has(b.id)||initialIds?.includes(b.id)).map(b=>b.id));
     setVisibility(item.visibility);
    }
    setLookup('ready');
   }).catch(()=>{if(active)setLookup('error');});
   return()=>{active=false;};
 },[dream.id]);
 const images=(picked:DreamBlock[])=>(picked.filter(b=>
   b.kind==='image'||b.kind==='gallery')
   .map(b=>b.media?.[0]||b.content).filter(Boolean)).slice(0,3);
 const preview=()=>{
   if(lookup!=='ready')return;
   setPublishError('');setStage('preview');
 };
 const confirmPublish=async()=>{
   if(lock.current||lookup!=='ready'||!picked.length)return;
   lock.current=true;setPublishing(true);setPublishError('');
   try{
     if(!await flush())throw new Error('Enregistre tes modifications avant de publier.');
     const created=await publishSemenceSnapshot(dream,picked,visibility);
     setPublished(created);setStage('success');
   }catch(e){setPublishError(explainSemencePublishError(e));}
   finally{lock.current=false;setPublishing(false);}
 };
 const viewPublication=()=>{
   if(!published)return;
   const id=published.id;
   onClose();
   router.push({pathname:'/semence-share/[id]',params:{id,origin:'aspiration',sourceDreamId:dream.id}});
 };

 const picked=blocks.filter(b=>selected.includes(b.id));
 const close=()=>{if(publishing)return;if(stage==='export'){setStage('select');setNotice('');}else onClose();};
 const setAll=(all:boolean)=>setSelected(all?blocks.map(b=>b.id):[]);
 const toggle=(id:string)=>setSelected(current=>current.includes(id)
   ?current.filter(x=>x!==id):[...current,id]);

 return <Modal visible transparent animationType="slide" onRequestClose={close}>
   <View style={{flex:1,justifyContent:stage==='export'?'center':'flex-end'}}>
     <Pressable accessibilityRole="button" accessibilityLabel={stage==='export'?'Retour':'Fermer l’aperçu'}
       onPress={close} disabled={publishing} style={[StyleSheet.absoluteFill,{backgroundColor:'rgba(0,0,0,.42)'}]}/>
     <View style={{maxHeight:'91%',paddingTop:14,paddingHorizontal:18,
       paddingBottom:Platform.OS==='ios'?35:24,
       borderTopLeftRadius:23,borderTopRightRadius:23,
       backgroundColor:theme.background,gap:12,
       ...(stage==='export'?{width:'90%',maxWidth:420,alignSelf:'center',borderRadius:16,paddingBottom:16}:{})}}>
       {stage!=='export'?<View style={{width:36,height:4,backgroundColor:theme.border,
         borderRadius:2,alignSelf:'center'}}/>:null}
       <View style={{flexDirection:'row',alignItems:'center',gap:12}}>
         <Text style={{fontSize:PAGE_TITLE_FONT_SIZE,lineHeight:PAGE_TITLE_LINE_HEIGHT,fontWeight:'700',color:theme.foreground,
           flex:1}}>{stage==='preview'?'Aperçu de la publication':
             stage==='success'?(existing?'Publication mise à jour':'Semence publiée'):stage==='export'?'Exporter la semence':existing?'Mettre à jour la publication':'Publier cette semence'}</Text>
         <Pressable accessibilityRole="button" accessibilityLabel={stage==='export'?'Retour':'Fermer'} onPress={close} disabled={publishing}
           style={{padding:6}}>
           <Ionicons name="close" size={22} color={theme.foreground}/>
         </Pressable>
       </View>
       {stage==='export'?<SemenceExportChoices notice={notice}
         onPdf={()=>printSemencePdf(dream,picked,setNotice)}
         onWord={()=>exportSemenceWord(dream,picked,setNotice)}
         onHtml={()=>exportSemenceHtml(dream,picked,setNotice)}/>:stage==='success'?<View style={{gap:16,paddingVertical:18}}>
         <View style={{alignItems:'center',gap:10,marginBottom:6}}>
           <Ionicons name="checkmark-circle-outline" size={48} color="#27845B"/>
         </View>
         <Pressable accessibilityRole="button"
           onPress={onClose}
           style={{borderRadius:11,paddingVertical:15,
             alignItems:'center',backgroundColor:'#A1BA44'}}>
           <Text style={{fontSize:13,fontWeight:'700',color:'#242322'}}>
             Continuer à travailler sur mon aspiration
           </Text>
         </Pressable>
         <Pressable accessibilityRole="button"
           onPress={viewPublication}
           style={{borderRadius:11,paddingVertical:14,
             borderWidth:1,borderColor:BROWN,alignItems:'center'}}>
           <Text style={{fontSize:13,fontWeight:'700',color:BROWN}}>
             Voir la publication
           </Text>
         </Pressable>
       </View>:stage==='preview'?<ScrollView nestedScrollEnabled
         keyboardShouldPersistTaps="handled"
         contentContainerStyle={{gap:16,paddingBottom:15}}>
         <View style={{alignItems:'flex-start'}}>
           <PublishedSemenceCard preview item={{
             title:dream.title,visibility,coverUrl:dream.image||null,
             previewImages:images(picked),
           }} width={260}/>
         </View>
         <View style={{gap:9}}>
           <Text style={{fontSize:14,fontWeight:'700',color:theme.foreground}}>
             Inspirations incluses · {picked.length}
           </Text>
           <SemenceShareGrid blocks={picked}/>
         </View>
         {!!publishError?<Text accessibilityRole="alert" style={{
           color:'#B34759',fontSize:12,lineHeight:18}}>{publishError}</Text>:null}
         <Pressable accessibilityRole="button" disabled={publishing}
           onPress={()=>void confirmPublish()}
           style={{borderRadius:11,paddingVertical:15,
             alignItems:'center',backgroundColor:'#A1BA44',opacity:publishing?.55:1}}>
           <Text style={{fontSize:13,fontWeight:'700',color:'#242322'}}>
             {publishing?'Publication en cours…':existing?'Confirmer la mise à jour':'Confirmer la publication'}
           </Text>
         </Pressable>
         <Pressable accessibilityRole="button" disabled={publishing}
           onPress={()=>{setStage('select');setPublishError('');}}
           style={{paddingVertical:11,alignItems:'center'}}>
           <Text style={{fontSize:12,color:theme.muted}}>
             Modifier ma sélection
           </Text>
         </Pressable>
       </ScrollView>:       <ScrollView nestedScrollEnabled keyboardShouldPersistTaps="handled"
         contentContainerStyle={{paddingBottom:12,gap:15}}>
         <View style={{gap:4}}>
           <Text style={{fontSize:19,fontFamily:'serif',color:theme.foreground}}>
             {dream.title}
           </Text>
           {!!dream.summary&&<Text style={{fontSize:12,lineHeight:19,
             color:theme.muted}}>{dream.summary}</Text>}
         </View>
         <View style={{flexDirection:'row',alignItems:'center',justifyContent:'space-between'}}>
           <Text style={{fontSize:12,color:theme.muted}}>
             {picked.length} inspiration{picked.length===1?'':'s'} sélectionnée{picked.length===1?'':'s'}
           </Text>
           <Pressable accessibilityRole="button"
             disabled={lookup==='loading'} onPress={()=>setAll(picked.length!==blocks.length)} style={{padding:7}}>
             <Text style={{fontSize:12,fontWeight:'700',color:BROWN}}>
               {picked.length===blocks.length?'Tout désélectionner':'Tout sélectionner'}
             </Text>
           </Pressable>
         </View>
         {lookup==='error'?<Text accessibilityRole="alert" style={{fontSize:12,color:theme.muted}}>Impossible de vérifier la publication existante. Ferme cette fenêtre et réessaie.</Text>:null}
         {!blocks.length?<Text style={{color:theme.muted,fontSize:13}}>
           Ajoute d’abord une inspiration pour la partager.
         </Text>:<SemenceShareGrid blocks={blocks} selected={selected} onToggle={lookup!=='loading'?toggle:undefined}/>}
         <View style={{borderTopWidth:1,borderColor:theme.border,paddingTop:16,gap:11}}>
           <Pressable accessibilityRole="button" disabled={!picked.length||lookup!=='ready'}
             accessibilityLabel="Prévisualiser la publication sur mon profil"
             onPress={preview}
             style={{minHeight:51,backgroundColor:'#A1BA44',
               borderRadius:11,justifyContent:'center',alignItems:'center',
               padding:12,opacity:picked.length&&lookup==='ready'?1:.45}}>
             <Text style={{fontSize:13,fontWeight:'700',color:'#242322'}}>
               {existing?'Mettre à jour la publication':'Publier sur mon profil'}
             </Text>
           </Pressable>
           <Pressable accessibilityRole="button" disabled={!picked.length||lookup==='loading'}
             onPress={()=>{setNotice('');setStage('export');}}
             style={{minHeight:51,borderWidth:1,borderColor:BROWN,
               borderRadius:11,justifyContent:'center',alignItems:'center',
               padding:12,opacity:picked.length&&lookup!=='loading'?1:.45}}>
             <Text style={{fontSize:13,fontWeight:'700',color:BROWN}}>
               Exporter la semence
             </Text>
           </Pressable>
         </View>
       </ScrollView>}
     </View>
   </View>
 </Modal>;
}
