import React,{useEffect,useRef,useState} from 'react';
import {ActivityIndicator,Image,Platform,Pressable,ScrollView,Text,TextInput,View,useWindowDimensions} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {Ionicons} from '@expo/vector-icons';
import {router} from 'expo-router';
import {PageHeader} from '@/components/navigation/PageHeader';
import {Nav} from '@/components/navigation/Nav';
import {useAppTheme} from '@/theme/AppTheme';
import {workspaceCanvas} from '@/theme/workspaceLayout';
import {useMusicWorkspaces,newMusicId,type MusicAudioMarker,type MusicProjectFile} from '@/domain/musicWorkspace';
import {chooseMusicFile} from '@/domain/musicMedia';
import {saveDraftAttachment,saveDraftAudio} from '@/domain/musicLocalStorage';
import {fileAudioDuration} from '@/domain/musicProjectSelectors';
import {MusicAudioCapture} from '@/components/music/MusicAudioCapture';

type StartMode='blank'|'upload'|'record';
type Take={file:File;title:string;duration?:number;markers:MusicAudioMarker[];id:string};
const pink='#CB245C';
const languages=['Français','Português','English','Deutsch','Español','Italiano'];
const modes:{id:StartMode;icon:keyof typeof Ionicons.glyphMap;label:string;detail:string}[]=[
 {id:'blank',icon:'create-outline',label:'Partir d’une idée',detail:'Partitions, paroles et structure.'},
 {id:'upload',icon:'cloud-upload-outline',label:'Importer un morceau',detail:'Une démo ou un mix déjà enregistré.'},
 {id:'record',icon:'mic-outline',label:'Enregistrer maintenant',detail:'Commence avec ton microphone.'},
];
export default function NewMusic(){
 const theme=useAppTheme(),{create,patch,flush,ready,error:storageError}=useMusicWorkspaces();
 const {width}=useWindowDimensions(),compact=width<580;
 const [title,setTitle]=useState(''),[description,setDescription]=useState(''),[language,setLanguage]=useState('Français');
 const [mode,setMode]=useState<StartMode>('blank'),[cover,setCover]=useState<File|null>(null),[coverPreview,setCoverPreview]=useState('');
 const [take,setTake]=useState<Take|null>(null),[recordingDraft,setRecordingDraft]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const projectId=useRef<string|null>(null),lock=useRef(false),uploaded=useRef(new Map<File,string>());
 const web=Platform.OS==='web';
 useEffect(()=>{if(!cover||!web){setCoverPreview('');return;}const url=URL.createObjectURL(cover);setCoverPreview(url);return()=>URL.revokeObjectURL(url);},[cover,web]);
 const selectCover=()=>{
  if(!web||typeof document==='undefined')return;
  const input=document.createElement('input');input.type='file';input.accept='image/png,image/jpeg,image/webp,.jpg,.jpeg,.png,.webp';
  input.onchange=()=>{const file=input.files?.[0];if(!file)return;if(!file.size||file.size>8*1024*1024||!['image/png','image/jpeg','image/webp'].includes(file.type)){setError('Choisis une image JPG, PNG ou WebP de 8 Mio maximum.');return;}setCover(file);setError('');};
  input.click();
 };
 const chooseAudio=()=>chooseMusicFile(file=>{
  if(!file.size||file.size>16*1024*1024){setError('Choisis un fichier audio de 16 Mio maximum.');return;}
  setBusy(true);setError('');
  void fileAudioDuration(file).then(duration=>setTake({file,duration,title:file.name.replace(/\.[^.]+$/,''),markers:[],id:newMusicId()}))
   .catch(()=>setError('Impossible de lire ce fichier audio.')).finally(()=>setBusy(false));
 });
 const close=()=>{if(busy||recordingDraft)return;router.replace(projectId.current?{pathname:'/music-workspace/[id]',params:{id:projectId.current}}:'/music-hub');};
 const save=async()=>{
  if(lock.current||!ready||busy||recordingDraft||!title.trim()||!language.trim()||(mode!=='blank'&&!take))return;
  lock.current=true;setBusy(true);setError('');
  try{
   const id=projectId.current||await create({title,description,originalLanguage:language});
   if(!id)throw Error('Création non confirmée par le serveur.');
   projectId.current=id;
   const upload=async(file:File,audio=false)=>{
    const prior=uploaded.current.get(file);if(prior)return prior;
    const asset=await (audio?saveDraftAudio(file,id):saveDraftAttachment(file,id));uploaded.current.set(file,asset);return asset;
   };
   const coverLocalId=cover?await upload(cover):undefined;
   let first:MusicProjectFile|undefined;
   if(take&&mode!=='blank'){
    const localFileId=await upload(take.file,true);
    const ext=take.file.name.split('.').pop()?.toLowerCase()||'';
    const types:Record<string,string>={wav:'audio/wav',mp3:'audio/mpeg',m4a:'audio/mp4',ogg:'audio/ogg',aac:'audio/aac',webm:'audio/webm'};
    first={id:take.id,title:take.title.trim()||'Première prise',kind:'audio',localFileId,originalFilename:take.file.name,mimeType:types[ext]||take.file.type.split(';')[0],sectionIds:[],durationSeconds:take.duration,markers:take.markers,createdAt:new Date().toISOString()};
   }
   patch(id,{title:title.trim(),description,originalLanguage:language,...(coverLocalId?{coverLocalId}:{}),...(first?{files:[first]}:{})});
   if(!await flush())throw Error('Le morceau existe mais ses modifications ne sont pas encore confirmées. Réessaie sans quitter cette page.');
   router.replace({pathname:'/music-workspace/[id]',params:{id}});
  }catch(e){setError(e instanceof Error?e.message:'Création non confirmée. Réessaie.');}
  finally{lock.current=false;setBusy(false);}
 };
 const field={borderWidth:1,borderColor:theme.border,backgroundColor:theme.surface,borderRadius:11,color:theme.foreground,fontSize:14,paddingHorizontal:13,paddingVertical:11} as const;
 const canSave=ready&&!busy&&!recordingDraft&&!!title.trim()&&!!language.trim()&&(mode==='blank'||!!take);
 return <SafeAreaView style={{flex:1,backgroundColor:theme.background}}>
  <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{...workspaceCanvas(width),paddingTop:12,paddingBottom:95,gap:20}}>
   <PageHeader onBack={close} title="Un nouveau morceau"/>
   <TextInput autoFocus value={title} onChangeText={setTitle} editable={!busy} maxLength={120} accessibilityLabel="Titre du morceau" placeholder="Écris ton titre ici" placeholderTextColor={theme.muted}
     style={{fontSize:compact?26:34,fontWeight:'700',color:theme.foreground,paddingVertical:14,minHeight:65}}/>
   <Pressable onPress={selectCover} disabled={busy||!web} accessibilityRole="button" accessibilityState={{disabled:busy||!web}} accessibilityLabel={cover?'Changer la pochette':'Ajouter une pochette'}
    style={{flexDirection:'row',gap:13,alignItems:'center',paddingVertical:4,opacity:web?1:.5}}>
    <View style={{width:92,height:92,borderRadius:16,overflow:'hidden',backgroundColor:theme.dark?'#3D3039':'#F5E8ED',justifyContent:'center',alignItems:'center'}}>
     {coverPreview?<Image source={{uri:coverPreview}} style={{width:'100%',height:'100%'}} resizeMode="cover"/>:<Ionicons name="image-outline" color={pink} size={28}/>}
    </View>
    <View style={{flex:1,gap:5}}><Text style={{color:theme.foreground,fontSize:13,fontWeight:'700'}}>{cover?'Changer la pochette':'Ajouter une pochette'}</Text>
    <Text style={{color:theme.muted,fontSize:11,lineHeight:18}}>{cover?cover.name:web?'JPG, PNG ou WebP · 8 Mio maximum':'Disponible depuis le navigateur web'}</Text></View>
    <Ionicons name="add-circle-outline" color={pink} size={22}/>
   </Pressable>
   <View style={{gap:7}}><Text style={{color:theme.foreground,fontSize:12,fontWeight:'700'}}>Description</Text>
    <TextInput value={description} onChangeText={setDescription} editable={!busy} multiline maxLength={2000} textAlignVertical="top" placeholder="Notes sur ce morceau (facultatif)" placeholderTextColor={theme.muted} style={{...field,minHeight:72}}/></View>
   <View style={{gap:8}}><Text style={{color:theme.foreground,fontSize:12,fontWeight:'700'}}>Langue originale</Text>
    <ScrollView horizontal showsHorizontalScrollIndicator keyboardShouldPersistTaps="handled" contentContainerStyle={{gap:8,paddingVertical:3}}>
     {languages.map(value=><Pressable key={value} disabled={busy} onPress={()=>setLanguage(value)} accessibilityRole="radio" accessibilityState={{checked:language===value}} style={{paddingHorizontal:15,paddingVertical:11,borderRadius:20,borderWidth:1,borderColor:language===value?pink:theme.border,backgroundColor:language===value?(theme.dark?'#422D36':'#F8EAF0'):theme.surface}}>
      <Text style={{color:language===value?pink:theme.foreground,fontSize:13,fontWeight:language===value?'700':'500'}}>{value}</Text></Pressable>)}
    </ScrollView></View>
   <View style={{gap:10}}><Text style={{color:theme.foreground,fontSize:12,fontWeight:'700'}}>Commencer avec</Text>
    {modes.map(item=>{const disabled=busy||recordingDraft||(!web&&item.id!=='blank');return <Pressable key={item.id} disabled={disabled} onPress={()=>{if(mode!==item.id){setMode(item.id);setTake(null);setError('');}}} accessibilityRole="radio" accessibilityState={{checked:mode===item.id,disabled}} style={{borderWidth:1,borderColor:mode===item.id?pink:theme.border,borderRadius:14,padding:14,flexDirection:'row',gap:12,alignItems:'center',backgroundColor:theme.surface,opacity:disabled&&mode!==item.id?.5:1}}>
     <Ionicons name={item.icon} size={23} color={mode===item.id?pink:theme.foreground}/><View style={{flex:1,gap:4}}><Text style={{fontSize:14,fontWeight:'700',color:theme.foreground}}>{item.label}</Text><Text style={{fontSize:12,color:theme.muted}}>{!web&&item.id!=='blank'?'Disponible depuis le navigateur web':item.detail}</Text></View><Ionicons name={mode===item.id?'radio-button-on':'radio-button-off'} size={19} color={mode===item.id?pink:theme.muted}/>
    </Pressable>;})}
    {mode==='upload'?<Pressable disabled={busy} onPress={chooseAudio} accessibilityRole="button" style={{minHeight:43,borderRadius:10,borderWidth:1,borderColor:pink,justifyContent:'center',alignItems:'center'}}><Text style={{fontSize:13,fontWeight:'700',color:pink}}>{take?'Changer le fichier audio':'Choisir un fichier audio'}</Text></Pressable>:null}
    {mode==='record'&&!take?<MusicAudioCapture onDraftChange={setRecordingDraft} onPrepared={(file,duration,markers,name)=>{setTake({file,duration,markers,title:name,id:newMusicId()});setRecordingDraft(false);}}/>:null}
    {mode!=='blank'&&take?<View style={{flexDirection:'row',gap:9,alignItems:'center'}}><Ionicons name="checkmark-circle" size={18} color="#237B56"/><Text style={{flex:1,color:theme.foreground,fontSize:13}}>{take.title} · prêt à enregistrer</Text><Pressable disabled={busy} onPress={()=>setTake(null)}><Text style={{color:pink,fontSize:12}}>Retirer</Text></Pressable></View>:null}
   </View>
   {storageError||error?<Text accessibilityRole="alert" style={{color:'#B34D67',fontSize:12}}>{error||storageError}</Text>:null}
   <Pressable onPress={()=>void save()} disabled={!canSave} accessibilityRole="button" accessibilityState={{disabled:!canSave}} style={{minHeight:48,borderRadius:11,flexDirection:'row',gap:8,alignItems:'center',justifyContent:'center',backgroundColor:canSave?pink:theme.border}}>
    {busy||!ready?<ActivityIndicator color="#fff"/>:<><Text style={{color:'#fff',fontWeight:'700',fontSize:13}}>{projectId.current?'Terminer mon morceau':'Créer mon morceau'}</Text><Ionicons name="arrow-forward" color="#fff" size={16}/></>}
   </Pressable>
  </ScrollView><Nav/>
 </SafeAreaView>;
}
