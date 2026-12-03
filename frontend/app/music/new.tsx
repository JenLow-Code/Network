import React, { useEffect, useState } from 'react';
import {MusicLanguageField} from '@/components/music/MusicLanguageField';
import {MusicTitleInput} from '@/components/music/MusicTitleInput';
import {MusicBibleReference} from '@/components/music/MusicBibleReference';
import type {BiblePassage} from '@/domain/bibleLibrary';
import { ActivityIndicator, Image, Platform, Pressable, ScrollView, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { router,useLocalSearchParams } from 'expo-router';
import { PageHeader } from '@/components/navigation/PageHeader';
import { Nav } from '@/components/navigation/Nav';
import { useAppTheme } from '@/theme/AppTheme';
import {workspaceCanvas,WORKSPACE_TITLE_GAP,PAGE_TITLE_FONT_SIZE,PAGE_TITLE_LINE_HEIGHT} from '@/theme/workspaceLayout';
import { useMusicWorkspaces, newMusicId } from '@/domain/musicWorkspace';
import { chooseMusicFile } from '@/domain/musicMedia';
import { saveDraftAudio, saveDraftAttachment } from '@/domain/musicLocalStorage';
import { fileAudioDuration } from '@/domain/musicProjectSelectors';
import type { MusicAudioMarker } from '@/domain/musicWorkspace';

type StartMode='blank'|'upload'|'record';
const pink='#CB245C';

export default function NewMusic(){
  const theme=useAppTheme();
  const params=useLocalSearchParams<{mode?:string;publish?:string}>();
  const [pendingAudio,setPendingAudio]=useState<File|null>(null),[pendingCover,setPendingCover]=useState<File|null>(null);
  const [savedProjectId,setSavedProjectId]=useState<string|null>(null);
  const [initialFileId]=useState(newMusicId);
  const {create,patch,flush,ready,error:storageError}=useMusicWorkspaces();
  const {width}=useWindowDimensions();
  const compact=width<580;
  const [title,setTitle]=useState('');
  const [biblePassage,setBiblePassage]=useState<BiblePassage>();
  const [language,setLanguage]=useState('Français');
  const [mode,setMode]=useState<StartMode>(params.mode==='upload'?'upload':'blank');
  const [fileName,setFileName]=useState('');
  const [audioId,setAudioId]=useState('');
  const [audioTitle,setAudioTitle]=useState('');
  const [audioDuration,setAudioDuration]=useState<number|undefined>();
  const [audioMarkers,setAudioMarkers]=useState<MusicAudioMarker[]>([]);
  const [coverLocalId,setCoverLocalId]=useState('');
  const [coverPreview,setCoverPreview]=useState('');
  const [coverBusy,setCoverBusy]=useState(false);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  useEffect(()=>()=>{if(coverPreview&&Platform.OS==='web')URL.revokeObjectURL(coverPreview);},[coverPreview]);
  const selectCover=()=>{
    if(Platform.OS!=='web'||typeof document==='undefined'){
      setError('La pochette peut actuellement être importée depuis la version web.');return;
    }
    const input=document.createElement('input');input.type='file';input.accept='.jpg,.jpeg,.png,.webp';
    input.onchange=()=>{
      const file=input.files?.[0];if(!file)return;
      if(file.size>8*1024*1024||!['image/png','image/jpeg','image/webp'].includes(file.type)){
        setError('Choisis une image JPG, PNG ou WebP de 8 Mo maximum.');return;
      }
      setCoverBusy(true);setError('');
      setCoverLocalId('');setPendingCover(file);setCoverPreview(URL.createObjectURL(file));setCoverBusy(false);
    };
    input.click();
  };
  const field={borderWidth:1,borderColor:theme.border,backgroundColor:theme.surface,
    borderRadius:11,color:theme.foreground,fontSize:14,paddingHorizontal:13,paddingVertical:11} as const;
  const chooseAudio=()=>{
    if(Platform.OS!=='web'){setError('L’import nécessite actuellement le navigateur web.');return;}
    chooseMusicFile(file=>{
      setBusy(true);setError('');
      if(!file.size||file.size>16*1024*1024){setError('Choisis un fichier audio de 16 Mio maximum.');setBusy(false);return;}
      void fileAudioDuration(file).then(duration=>{
        setPendingAudio(file);setAudioId('');setFileName(file.name);setAudioDuration(duration);setAudioMarkers([]);
         setAudioTitle(file.name.replace(/\.[^.]+$/,''));})
        .catch(e=>setError(e instanceof Error?e.message:'Import audio impossible.'))
        .finally(()=>setBusy(false));
    });
  };
  const save=async()=>{
    if(!ready||storageError||busy||!title.trim()||!language.trim()||(mode==='upload'&&!pendingAudio&&!audioId))return;
    setBusy(true);
    const id=savedProjectId||await create({title,biblePassage,originalLanguage:language});
    if(!id){setError('Création non confirmée par le serveur.');setBusy(false);return;}
    setSavedProjectId(id);
    try{
    const cover=coverLocalId||(pendingCover?await saveDraftAttachment(pendingCover,id):'');if(cover)setCoverLocalId(cover);
    const audio=mode==='upload'?(audioId||(pendingAudio?await saveDraftAudio(pendingAudio,id):'')):'';if(audio)setAudioId(audio);
    patch(id,{
      title:title.trim(),originalLanguage:language,biblePassage,
      ...(cover?{coverLocalId:cover}:{}),
      ...(audio?{files:[{
        id:initialFileId,title:audioTitle.trim()||fileName.replace(/\.[^.]+$/,'')||'Première prise',
        kind:'audio' as const,localFileId:audio,originalFilename:fileName,
        mimeType:/\.mp3$/i.test(fileName)?'audio/mpeg':/\.wav$/i.test(fileName)?'audio/wav':/\.m4a$/i.test(fileName)?'audio/mp4':/\.aac$/i.test(fileName)?'audio/aac':/\.ogg$/i.test(fileName)?'audio/ogg':'audio/webm',
        sectionIds:[],durationSeconds:audioDuration,markers:audioMarkers,createdAt:new Date().toISOString(),
      }]}:{}),
    });
    if(!await flush()){setBusy(false);setError('Le serveur n’a pas confirmé les modifications.');return;}
    setBusy(false);
    if(params.publish==='1'&&audio)router.replace({pathname:'/publish/music',params:{workspaceId:id,assetId:audio.split(':').pop()!}});
    else router.replace({pathname:'/music-workspace/[id]',params:{id,...(mode==='record'?{intent:'record'}:{})}});
    }catch(e){setError(e instanceof Error?e.message:'Import non confirmé.');setBusy(false);}
  };
  const modes:{id:StartMode;icon:keyof typeof Ionicons.glyphMap;label:string;detail:string}[]=[
    {id:'blank',icon:'create-outline',label:"Partir d'une idée",
      detail:'Partitions, paroles et structure, à ton rythme.'},
    {id:'upload',icon:'cloud-upload-outline',label:'Importer un morceau',
      detail:'Ajoute une démo ou un mix déjà enregistré.'},
    {id:'record',icon:'mic-outline',label:'Enregistrer maintenant',
      detail:'Commence avec ton microphone.'},
  ];
  if (storageError) return <SafeAreaView style={{flex:1,backgroundColor:theme.background}}>
    <View style={{...workspaceCanvas(width),paddingTop:12,gap:14}}>
      <PageHeader onBack={()=>router.replace('/music-hub')} title="Un nouveau morceau"/>
      <Text accessibilityRole="alert" style={{color:theme.muted,fontSize:13,lineHeight:21}}>{storageError}</Text>
    </View><Nav/>
  </SafeAreaView>;
  return <SafeAreaView style={{flex:1,backgroundColor:theme.background}}>
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{
      ...workspaceCanvas(width),paddingTop:12,paddingBottom:95,gap:17}}>
      <PageHeader onBack={()=>router.replace('/music-hub')} title="Un nouveau morceau"/>
      <View style={{flexDirection:'row',gap:13,alignItems:'center',paddingVertical:4}}>
        <Pressable onPress={selectCover} disabled={busy||coverBusy} accessibilityRole="button" accessibilityLabel={coverPreview?'Changer la pochette':'Ajouter une pochette'}
          style={{width:92,height:92,borderRadius:16,overflow:'hidden',backgroundColor:theme.dark?'#3D3039':'#F5E8ED',justifyContent:'center',alignItems:'center'}}>
          {coverPreview?<Image source={{uri:coverPreview}} style={{width:'100%',height:'100%'}} resizeMode="cover"/>:<Ionicons name="image-outline" color={pink} size={28}/>}
        </Pressable>
        <View style={{flex:1,minWidth:0,gap:5,alignSelf:'stretch',justifyContent:'center'}}>
          <Pressable onPress={selectCover} disabled={busy||coverBusy} accessibilityRole="button" style={{minHeight:38,flexDirection:'row',alignItems:'center',gap:8}}>
            <Text style={{flex:1,color:theme.foreground,fontSize:13,fontWeight:'700'}}>{coverBusy?'Enregistrement de l’image…':coverPreview?'Changer la pochette':'Ajouter une pochette'}</Text>
            <Ionicons name="add-circle-outline" color={pink} size={22}/>
          </Pressable>
          <MusicBibleReference compactAction passage={biblePassage} onChange={setBiblePassage}/>
        </View>
      </View>
      <MusicTitleInput compact={compact} value={title} onChangeText={setTitle} maxLength={120}
        placeholder="Titre" accessibilityLabel="Titre du morceau"/>
      <MusicLanguageField value={language} onChange={setLanguage} disabled={busy}/>
      <View style={{gap:8}}>
        <Text style={{color:theme.foreground,fontSize:12,fontWeight:'700'}}>Commencer avec</Text>
        <View style={{gap:9}}>
          {modes.map(item=><Pressable key={item.id} onPress={()=>{setMode(item.id);setError('');}} disabled={false}
            accessibilityRole="radio" accessibilityState={{checked:mode===item.id,disabled:false}}
            style={{borderWidth:1,borderColor:mode===item.id?pink:theme.border,
              borderRadius:16,minHeight:105,paddingVertical:14,paddingHorizontal:15,
              backgroundColor:mode===item.id?theme.surface:theme.surface,gap:8}}>
            <View style={{flexDirection:'row',alignItems:'center',justifyContent:'space-between'}}>
              <Ionicons name={item.icon} size={25} color={mode===item.id?pink:theme.foreground}/>
              <Ionicons name={mode===item.id?'radio-button-on':'radio-button-off'} size={19}
                color={mode===item.id?pink:theme.muted}/>
            </View>
            <Text style={{color:theme.foreground,fontSize:14,fontWeight:'700'}}>{item.label}</Text>
            <Text style={{color:theme.muted,fontSize:11,lineHeight:17}}>{item.detail}</Text>
          </Pressable>)}
        </View>
        {mode==='upload'?<View style={{gap:9}}>
          <Pressable disabled={busy} onPress={chooseAudio}
            style={{minHeight:43,borderRadius:10,borderWidth:1,borderColor:pink,
              justifyContent:'center',alignItems:'center'}}>
            <Text style={{fontSize:12,fontWeight:'700',color:pink}}>
              {busy?'Import en cours…':'Choisir un fichier audio'}
            </Text>
          </Pressable>
          {audioId||pendingAudio?<Text style={{fontSize:11,color:theme.foreground}} numberOfLines={1}>
            <Ionicons name="checkmark-circle" size={15} color="#237B56"/> {fileName}
          </Text>:null}
        </View>:null}
        {mode==='record'?<Text style={{color:theme.muted,fontSize:12}}>Crée le morceau pour ouvrir directement son espace d’enregistrement.</Text>:null}
      </View>
      {storageError?<Text style={{fontSize:12,color:'#B34D67'}}>{storageError}</Text>:null}
      {error?<Text style={{fontSize:12,color:'#B34D67'}}>{error}</Text>:null}
      <Pressable onPress={save} disabled={!ready||busy||!title.trim()||!language.trim()||(mode==='upload'&&!pendingAudio&&!audioId)}
        style={{borderRadius:11,minHeight:48,alignItems:'center',justifyContent:'center',
          backgroundColor:ready&&!busy&&title.trim()&&language.trim()?pink:theme.border,
          flexDirection:'row',gap:8}}>
        {!ready?<ActivityIndicator color="#fff"/>:
          <><Text style={{fontSize:13,fontWeight:'700',color:'#fff'}}>Créer mon morceau</Text>
            <Ionicons name="arrow-forward" size={16} color="#fff"/></>}
      </Pressable>
    </ScrollView>
    <Nav/>
  </SafeAreaView>;
}
