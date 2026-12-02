import React,{useEffect,useState} from 'react';
import {ActivityIndicator,Image,Modal,Platform,Pressable,Text,View} from 'react-native';
import {Ionicons} from '@expo/vector-icons';
import {useAppTheme} from '@/theme/AppTheme';
import {importSongFile} from '@/domain/musicImportedFiles';
import type {MusicProjectFile} from '@/domain/musicWorkspace';
type Props={visible:boolean;projectId:string;language:string;initialFile?:MusicProjectFile|null;sourceFile?:File|null;onClose:()=>void;onSaved:(file:MusicProjectFile)=>void};
/** Capture and archive a real document. OCR/OMR is not simulated. */
export function MusicDocumentScanner({visible,projectId,language,initialFile,sourceFile,onClose,onSaved}:Props){
 const theme=useAppTheme(),[file,setFile]=useState<File|null>(null),[preview,setPreview]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState('');
 useEffect(()=>{if(visible){setFile(sourceFile||null);setError('');}},[visible,sourceFile]);
 useEffect(()=>{if(!file||!file.type.startsWith('image/')||Platform.OS!=='web'){setPreview('');return;}const uri=URL.createObjectURL(file);setPreview(uri);return()=>URL.revokeObjectURL(uri);},[file]);
 const pick=(camera:boolean)=>{if(Platform.OS!=='web'||typeof document==='undefined')return;const input=document.createElement('input');input.type='file';input.accept=camera?'image/*':'.pdf,.png,.jpg,.jpeg,.webp';if(camera)input.setAttribute('capture','environment');input.onchange=()=>{const next=input.files?.[0];if(next){setFile(next);setError('');}};input.click();};
 const save=async()=>{if(!file||busy)return;setBusy(true);setError('');try{if(!/\.(pdf|png|jpg|jpeg|webp)$/i.test(file.name))throw Error('Choisis une image JPG, PNG, WebP ou un PDF.');const saved=await importSongFile(file,language,projectId);onSaved({...saved,kind:'document',...(initialFile?{id:initialFile.id,createdAt:initialFile.createdAt,sectionIds:initialFile.sectionIds}:{})});}catch(e){setError(e instanceof Error?e.message:'Document non enregistré.');}finally{setBusy(false);}};
 return <Modal visible={visible} onRequestClose={()=>{if(!busy)onClose();}} transparent animationType="slide">
  <View style={{flex:1,backgroundColor:'rgba(0,0,0,.57)',padding:24,alignItems:'center',justifyContent:'center'}}>
   <View style={{width:'100%',maxWidth:540,backgroundColor:theme.background,borderRadius:18,padding:20,gap:16}}>
    <View style={{flexDirection:'row',alignItems:'center',gap:12}}><Ionicons name="scan-outline" color={theme.accent} size={24}/><Text style={{flex:1,fontSize:18,fontWeight:'700',color:theme.foreground}}>Numériser un document</Text><Pressable disabled={busy} onPress={onClose} accessibilityRole="button" accessibilityLabel="Fermer le scanner"><Ionicons name="close" size={23} color={theme.foreground}/></Pressable></View>
    <Text style={{color:theme.muted,fontSize:13,lineHeight:21}}>Photographie ou importe une partition. L’original sera conservé dans le morceau. La reconnaissance automatique des notes et paroles n’est pas encore disponible.</Text>
    <View style={{flexDirection:'row',flexWrap:'wrap',gap:9}}>{[true,false].map(camera=><Pressable key={String(camera)} disabled={busy||Platform.OS!=='web'} onPress={()=>pick(camera)} accessibilityRole="button" style={{padding:12,borderWidth:1,borderColor:theme.border,borderRadius:10}}><Text style={{color:theme.foreground}}>{camera?'Prendre une photo':'Choisir un document'}</Text></Pressable>)}</View>
    {preview?<Image source={{uri:preview}} resizeMode="contain" style={{width:'100%',height:180}}/>:null}
    {file?<Text numberOfLines={1} style={{color:theme.foreground}}>{file.name}</Text>:null}
    {error?<Text accessibilityRole="alert" style={{color:theme.accent}}>{error}</Text>:null}
    <Pressable disabled={!file||busy} onPress={()=>void save()} accessibilityRole="button" style={{alignItems:'center',backgroundColor:file&&!busy?theme.accent:theme.border,borderRadius:9,padding:13}}>{busy?<ActivityIndicator color="#fff"/>:<Text style={{color:'#fff',fontWeight:'700'}}>Conserver le document</Text>}</Pressable>
   </View>
  </View>
 </Modal>;
}
