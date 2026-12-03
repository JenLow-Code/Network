import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator, Pressable, ScrollView, Share, Text, View, useWindowDimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { PageHeader } from '@/components/navigation/PageHeader';
import { Nav } from '@/components/navigation/Nav';
import { useAppTheme } from '@/theme/AppTheme';
import { useApp } from '@/context/AppContext';
import { workspaceCanvas } from '@/theme/workspaceLayout';
import {ProfileMarkedVerses,markedVerseLocation} from './ProfileMarkedVerses';
import {PrayerIcon} from '@/icons/PrayerIcon';
import {AspirationNavIcon} from '@/icons/AspirationNavIcon';
import BiblePassagePicker from '@/components/bible/BiblePassagePicker';
import BibleSaveDestinationModal from '@/components/bible/BibleSaveDestinationModal';
import {
  BIBLE_BOOKS, BIBLE_EDITION, BIBLE_EDITION_CODE, bibleDownloadState, bibleReference, downloadBible,
  type BiblePassage,
} from '@/domain/bibleLibrary';

type SavedTarget = {kind:'fire'|'prayer'|'dream'|'publication';id?:string};

export function BibleLibraryScreen(){
  const theme=useAppTheme();
  const {width,height}=useWindowDimensions();
  const compact=width<720;
  const [complete,setComplete]=useState(false);
  const {markedBibleVerses,fireBibleVerses,prayerBibleVerses,saveBibleBookmark,saveBibleVerseToFire,saveBibleVerseToPrayer}=useApp();
  const params=useLocalSearchParams<{book?:string;chapter?:string;verse?:string}>();
  const book=BIBLE_BOOKS.find(([code])=>code===params.book)?.[0];
  const chapter=Number(params.chapter),verse=Number(params.verse);
  const location=book&&Number.isInteger(chapter)&&chapter>0&&Number.isInteger(verse)&&verse>0?{bookCode:book,chapter,verse}:undefined;
  const [progress,setProgress]=useState<number|null>(null);
  const [busy,setBusy]=useState(false);
  const [checkingDownload,setCheckingDownload]=useState(true);
  const [languageOpen,setLanguageOpen]=useState(false);
  const [selected,setSelected]=useState<BiblePassage|null>(null);
  const [notice,setNotice]=useState('');
  const [saveOpen,setSaveOpen]=useState(false);
  const [saveMode,setSaveMode]=useState<'dream'|'publication'>('dream');
  const [showMarked,setShowMarked]=useState(false),[marking,setMarking]=useState(false);
  const openAction=(mode:'dream'|'publication')=>{setSaveMode(mode);setSaveOpen(true);};
  const [savedTarget,setSavedTarget]=useState<SavedTarget|null>(null);

  useEffect(()=>{
    let live=true;
    void bibleDownloadState().then(status=>{
      if(live)setComplete(status.complete);
    }).catch(()=>{}).finally(()=>{if(live)setCheckingDownload(false);});
    return ()=>{live=false;};
  },[]);
  const refresh=async()=>{
    const state=await bibleDownloadState();
    setComplete(state.complete);
  };
  const download=async()=>{
    if(busy)return;
    setBusy(true);setNotice('');setSavedTarget(null);
    try{
      await downloadBible((current,total)=>setProgress(Math.round(current*100/total)));
      await refresh();
      setNotice('La Bible est enregistrée sur cet appareil. Lecture et recherche possibles hors ligne.');
    }catch{
      await refresh();
      setNotice('Le téléchargement a été interrompu. Tu peux le reprendre sans recommencer les livres déjà enregistrés.');
    }finally{setBusy(false);setProgress(null);}
  };
  const selectedId=selected?'bible:'+BIBLE_EDITION_CODE+':'+selected.bookCode+':'+selected.chapter+':'+selected.verse:'';
  const marked=markedBibleVerses.some(item=>item.id===selectedId);
  const onFire=fireBibleVerses.some(item=>item.id===selectedId);
  const praying=prayerBibleVerses.some(item=>item.id===selectedId);
  const savePersonal=async(kind:'bookmark'|'fire'|'prayer')=>{
    if(!selected||marking||(kind==='bookmark'?marked:kind==='fire'?onFire:praying))return;
    setMarking(true);const ok=await (kind==='bookmark'?saveBibleBookmark:kind==='fire'?saveBibleVerseToFire:saveBibleVerseToPrayer)({id:selectedId,reference:bibleReference(selected),edition:BIBLE_EDITION,text:selected.text,addedAt:new Date().toISOString()});
    setMarking(false);if(!ok){setNotice('Enregistrement non confirmé. Réessaie.');return;}
    setNotice(kind==='bookmark'?'Verset marqué.':kind==='fire'?'Verset ajouté à ma liste Fire.':'Verset ajouté à mes prières.');setSavedTarget(kind==='bookmark'?null:{kind});
  };
  const share=()=>{
    if(!selected)return;
    void Share.share({message:selected.text+'\n\n'+bibleReference(selected)+' — '+BIBLE_EDITION});
  };
  const onSaved=(message:string,target:SavedTarget)=>{
    setSaveOpen(false);setNotice(message);setSavedTarget(target);
    if(target.kind==='publication'&&target.id)router.push({pathname:'/bible/[reference]',params:{reference:'publication',id:target.id}});
  };
  const openSaved=()=>{
    if(!savedTarget)return;
    if(savedTarget.kind==='fire')router.push('/fire');
    else if(savedTarget.kind==='prayer')router.push({pathname:'/profile',params:{section:'prayers'}});
    else if(savedTarget.kind==='publication')router.push({
      pathname:'/bible/[reference]',
      params:{reference:'publication',id:savedTarget.id||''},
    });
    else router.push({pathname:'/my-dream/[id]',params:{id:savedTarget.id||''}});
  };
  const downloadLabel=checkingDownload?'Vérification du téléchargement':
    busy?'Téléchargement '+(progress??0)+' %':
    complete?'Bible disponible hors ligne':'Télécharger la Bible pour une lecture hors ligne';

  const content=<>
      {/* One compact settings row instead of three stacked blocks of metadata. */}
      <View style={{gap:5}}>
        <View style={{minHeight:37,flexDirection:'row',alignItems:'center',gap:10}}>
          <Pressable onPress={()=>setLanguageOpen(open=>!open)}
            accessibilityRole="button" accessibilityLabel="Choisir la langue de la Bible"
            accessibilityState={{expanded:languageOpen}}
            style={{flexDirection:'row',alignItems:'center',gap:5,minHeight:36,
              paddingVertical:5}}>
            <Text style={{fontSize:13,fontWeight:'600',color:theme.foreground}}>Français</Text>
            <Ionicons name={languageOpen?'chevron-up':'chevron-down'}
              size={15} color={theme.muted}/>
          </Pressable>
          <View style={{height:15,width:1,backgroundColor:theme.border}}/>
          <Text numberOfLines={1}
            style={{flex:1,minWidth:0,fontSize:12,color:theme.muted}}>
            {BIBLE_EDITION.replace(' 1910','')}{busy?' · '+(progress??0)+' %':''}
          </Text>
          <Pressable onPress={()=>setShowMarked(v=>!v)} accessibilityRole="button" accessibilityLabel="Mes versets marqués" accessibilityState={{expanded:showMarked}} style={{width:36,height:36,borderRadius:9,borderWidth:1,borderColor:theme.border,backgroundColor:theme.surface,alignItems:'center',justifyContent:'center'}}><Ionicons name={showMarked?'bookmark':'bookmark-outline'} size={19} color={theme.accent}/></Pressable>
          <Pressable onPress={download} disabled={busy||complete||checkingDownload}
            accessibilityRole="button" accessibilityLabel={downloadLabel}
            accessibilityState={{disabled:busy||complete||checkingDownload}}
            style={{width:36,height:36,borderRadius:9,borderWidth:1,
              borderColor:theme.border,backgroundColor:theme.surface,
              alignItems:'center',justifyContent:'center'}}>
            {busy||checkingDownload?<ActivityIndicator size="small" color={theme.muted}/>:
              <Ionicons name={complete?'checkmark-circle-outline':'download-outline'}
                size={19} color={complete?theme.muted:theme.foreground}/>}
          </Pressable>
        </View>
        {languageOpen?<View style={{borderWidth:1,borderColor:theme.border,
          backgroundColor:theme.surface,borderRadius:10,paddingVertical:4,
          maxWidth:260}}>
          {([
            {name:'Français',available:true},
            {name:'English',available:false},
            {name:'Deutsch',available:false},
            {name:'Português',available:false},
          ] as const).map(language=><Pressable key={language.name}
            disabled={!language.available}
            accessibilityRole="button"
            accessibilityState={{disabled:!language.available,selected:language.available}}
            onPress={()=>setLanguageOpen(false)}
            style={{paddingHorizontal:13,paddingVertical:9,flexDirection:'row',
              alignItems:'center',justifyContent:'space-between'}}>
            <Text style={{fontSize:13,color:language.available?theme.foreground:theme.muted,
              fontWeight:language.available?'700':'400'}}>{language.name}</Text>
            {language.available
              ?<Ionicons name="checkmark" size={16} color={theme.foreground}/>
              :<Text style={{fontSize:11,color:theme.muted}}>Bientôt</Text>}
          </Pressable>)}
        </View>:null}
      </View>

      {/* The search, book navigation and chapter occupy the first usable space. */}
      {showMarked?<ProfileMarkedVerses onOpen={v=>{setShowMarked(false);router.setParams(markedVerseLocation(v));}}/>:null}
      <BiblePassagePicker key={location?location.bookCode+':'+location.chapter+':'+location.verse:'default'}
        initialLocation={location}
        onSelect={verse=>{setSelected(verse);setNotice('');setSavedTarget(null);}}
        showHeading={false} showHint={false}
        selectedPassage={selected}
        readerMaxHeight={Math.min(660,Math.max(280,height-(compact?280:215)))}/>

      {notice&&!selected?<Text accessibilityRole="alert"
        style={{fontSize:12,lineHeight:19,color:theme.muted}}>{notice}</Text>:null}
    </>;
    const selection=<>
    {/* The selection remains visible while the chapter scrolls independently. */}
    {selected?<View style={{backgroundColor:theme.surface,borderTopWidth:1,
      borderTopColor:theme.border}}>
      <View style={{...workspaceCanvas(width),paddingTop:10,paddingBottom:11,
        flexDirection:compact?'column':'row',gap:compact?9:16,
        alignItems:compact?'stretch':'center'}}>
        <View style={{flex:1,minWidth:0,gap:3}}>
          <View style={{flexDirection:'row',alignItems:'center',gap:8}}>
            <Text numberOfLines={1} style={{flex:1,fontSize:12,fontWeight:'700',
              color:theme.foreground}}>
              Verset sélectionné · {bibleReference(selected)}
            </Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Effacer la sélection"
              onPress={()=>{setSelected(null);setNotice('');setSavedTarget(null);}}
              style={{width:24,height:24,alignItems:'center',justifyContent:'center'}}>
              <Ionicons name="close" size={18} color={theme.muted}/>
            </Pressable>
          </View>
          <Text numberOfLines={compact?3:2} selectable
            accessibilityLabel={selected.text}
            style={{fontFamily:'serif',fontSize:compact?14:15,
              lineHeight:compact?21:23,color:theme.foreground}}>
            {selected.text}
          </Text>
          {notice?<Text accessibilityRole="alert"
            style={{fontSize:11,color:theme.muted,lineHeight:17}}>{notice}</Text>:null}
          {savedTarget?<Pressable accessibilityRole="button" onPress={openSaved}
            style={{alignSelf:'flex-start',paddingVertical:4}}>
            <Text style={{fontSize:11,fontWeight:'700',color:'#D71D77'}}>
              {savedTarget.kind==='fire'?'Ouvrir ma liste Fire':
                savedTarget.kind==='prayer'?'Ouvrir mes prières':savedTarget.kind==='publication'?'Voir ma publication':'Ouvrir cette aspiration'}
            </Text>
          </Pressable>:null}
        </View>
        <View style={{flexDirection:'row',gap:8,alignItems:'center',flexWrap:'wrap'}}>
          {([{icon:marked?'bookmark':'bookmark-outline',label:'Marquer le verset',action:()=>void savePersonal('bookmark'),disabled:marked||marking},{icon:'share-outline',label:'Partager le verset',action:share},{icon:'globe-outline',label:'Publier le verset',action:()=>openAction('publication')},{icon:onFire?'flame':'flame-outline',label:'Ajouter à ma liste Fire',action:()=>void savePersonal('fire'),disabled:onFire||marking},{icon:'heart-outline',label:'Ajouter à mes prières',action:()=>void savePersonal('prayer'),disabled:praying||marking},{icon:'add-outline',label:'Ajouter à…',action:()=>openAction('dream')}] as {icon:keyof typeof Ionicons.glyphMap;label:string;action:()=>void;disabled?:boolean}[]).map((action,i)=><Pressable key={action.label} onPress={action.action} disabled={action.disabled} accessibilityRole="button" accessibilityLabel={action.label} style={{width:i===5?undefined:42,height:42,paddingHorizontal:i===5?12:0,borderRadius:9,borderWidth:1,borderColor:i===5?theme.accent:theme.border,backgroundColor:i===5?theme.accent:theme.surface,alignItems:'center',justifyContent:'center',flexDirection:'row',gap:6}}>{i===4?<PrayerIcon size={21} color={theme.foreground} active={praying}/>:i===5?<AspirationNavIcon size={21} color='#fff'/>:<Ionicons name={action.icon} size={19} color={(i===0&&marked)||(i===3&&onFire)?theme.accent:theme.foreground}/>}{i===5?<Text style={{fontSize:12,fontWeight:'700',color:'#fff'}}>Ajouter à…</Text>:null}</Pressable>)}
        </View>
      </View>
    </View>:null}
    <BibleSaveDestinationModal visible={saveOpen} passage={selected} mode={saveMode}
      onClose={()=>setSaveOpen(false)} onSaved={onSaved}/>
    </>;
  return <SafeAreaView style={{flex:1,backgroundColor:theme.background}}>
    <ScrollView style={{flex:1,minHeight:0}} keyboardShouldPersistTaps="handled" contentContainerStyle={{...workspaceCanvas(width),paddingTop:8,paddingBottom:22,gap:12}}>
      <PageHeader title="Ma Bible"/>{content}
    </ScrollView>{selection}<Nav/>
  </SafeAreaView>;
}
