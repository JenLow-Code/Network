import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAppTheme } from '@/theme/AppTheme';
import { BIBLE_EDITION, BIBLE_EDITION_CODE, bibleReference, type BiblePassage } from '@/domain/bibleLibrary';
import {useDreams} from '@/domain/dreamRepository';
import {useApp} from '@/context/AppContext';
import { api, ApiRequestError } from '@/lib/api/client';

type Destination = {kind:'fire'|'dream'|'publication';id?:string};
type ApiBook = {code:string;name:string};
const norm=(value:string)=>value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]/gi,'').toLowerCase();
type Props = {
  visible:boolean;
  mode?:'all'|'publication'|'dream';
  passage:BiblePassage|null;
  onClose:()=>void;
  onSaved:(message:string,target:Destination)=>void;
};

/** Personal saving requires a dedicated authenticated persistence API. */
export default function BibleSaveDestinationModal({visible,passage,onClose,onSaved,mode='all'}:Props){
  const theme=useAppTheme();
  const dreams=useDreams();const app=useApp();
  const [confirmPublish,setConfirmPublish]=useState(false);
  const [publishing,setPublishing]=useState(false);
  const [publishError,setPublishError]=useState('');
  const reference=passage?bibleReference(passage):'';
  useEffect(()=>{if(visible){setConfirmPublish(mode==='publication');setPublishError('');}},[visible,mode]);
  const saveDream=async(id:string)=>{if(!passage||publishing)return;setPublishing(true);setPublishError('');try{const d=dreams.items.find(x=>x.id===id);if(!d||d.phase==='Témoignage')throw Error('Aspiration indisponible.');if(!(d.blocks||[]).some(b=>b.kind==='bible-verse'&&b.title===reference&&b.content===passage.text))dreams.appendBlock(id,{id:'bible-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2),kind:'bible-verse',title:reference,content:passage.text,size:'wide',tone:'neutral',font:'serif'});if(!await dreams.flush())throw Error('Enregistrement non confirmé.');onSaved('Verset ajouté à ton aspiration.',{kind:'dream',id});}catch{setPublishError('Le verset n’a pas pu être enregistré. Réessaie.');}finally{setPublishing(false);}};
  const saveFire=async()=>{if(!passage||publishing)return;setPublishing(true);setPublishError('');try{const ok=await app.saveBibleVerseToFire({id:'bible:'+BIBLE_EDITION_CODE+':'+passage.bookCode+':'+passage.chapter+':'+passage.verse,reference,edition:BIBLE_EDITION,text:passage.text,addedAt:new Date().toISOString()});if(!ok)throw Error();onSaved('Verset marqué.',{kind:'fire'});}catch{setPublishError('Enregistrement non confirmé.');}finally{setPublishing(false);}};
  const publish=async()=>{
    if(!passage||publishing)return;
    setPublishing(true);setPublishError('');
    try{
      // The author, visibility and content are verified and stored by JenLow's API.
      const response=await api<{items:ApiBook[]}>('/api/bible/books',{auth:'none'});
      const found=response.items.find(b=>norm(b.name)===norm(passage.bookName)) ??
        response.items.find(b=>passage.bookCode==='Ps'&&b.code==='PSA');
      if(!found){
        setPublishError('Ce livre ne peut pas encore être publié sur JenLow.');
        return;
      }
      const result=await api<{item?:{id?:string}}>('/api/bible/posts',{
        method:'POST',auth:'required',
        body:{editionCode:BIBLE_EDITION_CODE,bookCode:found.code,chapter:passage.chapter,
          startVerse:passage.verse,endVerse:passage.verse,visibility:'public'},
      });
      if(!result.item?.id){
        setPublishError('Le serveur n’a pas confirmé la publication.');
        return;
      }
      setConfirmPublish(false);
      onSaved('Verset publié sur JenLow. Retrouve-le dans Mes publications.',
        {kind:'publication',id:result.item.id});
    }catch(error){
      if(error instanceof ApiRequestError){
        if(error.status===401||error.code==='not_authenticated')
          setPublishError('Connecte-toi à ton compte JenLow pour publier.');
        else if(error.code==='verses_not_available'||error.code==='chapter_not_available')
          setPublishError('Ce passage ne peut pas encore être publié : le texte biblique n’est pas disponible sur le serveur.');
        else if(error.code==='network_unreachable')
          setPublishError('Connexion au serveur JenLow impossible. Aucune publication créée.');
        else setPublishError('La publication a échoué. Aucun verset n’a été publié.');
      }else setPublishError('La publication a échoué. Aucun verset n’a été publié.');
    }finally{setPublishing(false);}
  };
  const destination=(icon:keyof typeof Ionicons.glyphMap,title:string,subtitle:string,onPress:()=>void,key?:string)=>(
    <Pressable key={key||title} onPress={onPress} disabled={publishing}
      accessibilityRole="button"
      style={{flexDirection:'row',alignItems:'center',gap:12,
        borderWidth:1,borderColor:theme.border,borderRadius:11,
        paddingHorizontal:12,paddingVertical:12,backgroundColor:theme.surface}}>
      <Ionicons name={icon} color={theme.muted} size={20}/>
      <View style={{flex:1,gap:3}}>
        <Text style={{fontSize:13,fontWeight:'700',color:theme.foreground}}>{title}</Text>
        <Text style={{fontSize:11,color:theme.muted}}>{subtitle}</Text>
      </View>
      <Ionicons name="chevron-forward" color={theme.muted} size={16}/>
    </Pressable>
  );
  const close=()=>{if(publishing)return;setConfirmPublish(false);setPublishError('');onClose();};
  return <Modal visible={visible} transparent animationType="fade" onRequestClose={close}>
    <View style={{flex:1,backgroundColor:'rgba(0,0,0,.54)',
      alignItems:'center',justifyContent:'center',padding:17}}>
      <Pressable onPress={close} accessibilityLabel="Fermer"
        style={{position:'absolute',top:0,left:0,right:0,bottom:0}}/>
      <View style={{width:'100%',maxWidth:460,backgroundColor:theme.background,
        borderRadius:17,padding:19,gap:13}}>
        <View style={{flexDirection:'row',alignItems:'center',justifyContent:'space-between'}}>
          <Text style={{fontFamily:'serif',fontSize:25,color:theme.foreground}}>
            {mode==='publication'?'Publier ce verset':mode==='dream'?'Ajouter à une aspiration':'Ajouter à…'}
          </Text>
          <Pressable onPress={close} disabled={publishing} accessibilityRole="button" accessibilityLabel="Fermer"
            style={{padding:6}}>
            <Ionicons name="close" color={theme.foreground} size={23}/>
          </Pressable>
        </View>
        {passage?<View style={{gap:4,paddingVertical:6}}>
          <Text style={{fontWeight:'700',fontSize:12,color:theme.foreground}}>
            {reference}
          </Text>
          <Text numberOfLines={2}
            style={{fontFamily:'serif',fontSize:15,lineHeight:23,color:theme.muted}}>
            {passage.text}
          </Text>
        </View>:null}
        <ScrollView keyboardShouldPersistTaps="handled"
          style={{maxHeight:430}} contentContainerStyle={{gap:9,paddingBottom:4}}>
          {mode!=='dream'?<>
          {mode==='all'?<Text style={{color:theme.muted,fontWeight:'700',fontSize:11,
            letterSpacing:1,marginTop:5}}>MES PUBLICATIONS</Text>:null}
          {mode==='all'?destination('globe-outline','Publier sur JenLow',
            'Rendre ce verset public sur JenLow',()=>{
              setConfirmPublish(true);setPublishError('');
            }):null}
          {confirmPublish?<View style={{borderWidth:1,borderColor:theme.border,
            backgroundColor:theme.surface,borderRadius:11,padding:13,gap:11}}>
            <Text style={{fontSize:12,color:theme.foreground,lineHeight:19}}>
              Ce verset sera visible publiquement et associé à ton profil.
            </Text>
            {publishError?<Text accessibilityRole="alert"
              style={{fontSize:12,color:'#BC3F56',lineHeight:18}}>
              {publishError}
            </Text>:null}
            <View style={{flexDirection:'row',alignItems:'center',justifyContent:'flex-end',gap:8}}>
              <Pressable onPress={()=>{if(mode==='publication')close();else{setConfirmPublish(false);setPublishError('');}}}
                disabled={publishing} accessibilityRole="button"
                style={{paddingHorizontal:12,paddingVertical:11}}>
                <Text style={{color:theme.muted,fontSize:12}}>Annuler</Text>
              </Pressable>
              <Pressable onPress={()=>{void publish();}} disabled={publishing}
                accessibilityRole="button"
                style={{backgroundColor:'#D71D77',paddingHorizontal:15,
                  paddingVertical:11,borderRadius:9,flexDirection:'row',alignItems:'center',gap:7}}>
                {publishing?<ActivityIndicator size="small" color="#fff"/>:null}
                <Text style={{fontSize:12,fontWeight:'700',color:'#fff'}}>
                  {publishing?'Publication…':'Publier le verset'}
                </Text>
              </Pressable>
            </View>
          </View>:null}</>:null}
          {mode!=='publication'?<>
          {mode==='all'?<Text style={{color:theme.muted,fontWeight:'700',fontSize:11,letterSpacing:1,marginTop:10}}>MES ASPIRATIONS</Text>:null}
          {dreams.items.filter(d=>d.phase!=='Témoignage').map(d=>destination('leaf-outline',d.title,'Ajouter ce verset',()=>void saveDream(d.id),d.id))}
          {!dreams.items.some(d=>d.phase!=='Témoignage')?<Text style={{color:theme.muted,fontSize:12}}>Aucune aspiration modifiable.</Text>:null}
          {mode==='all'?destination('bookmark-outline','Ma liste Fire','Marquer le verset',()=>void saveFire()):null}
          {!confirmPublish&&publishError?<Text accessibilityRole="alert" style={{color:theme.accent}}>{publishError}</Text>:null}</>:null}
        </ScrollView>
      </View>
    </View>
  </Modal>;
}
