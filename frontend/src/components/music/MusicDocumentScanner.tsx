import React,{useEffect,useState} from 'react';
import {Modal,Platform,Pressable,ScrollView,Text,TextInput,View,Image} from 'react-native';
import {Ionicons} from '@expo/vector-icons';
import {useAppTheme} from '@/theme/AppTheme';
import {importSongFile} from '@/domain/musicImportedFiles';
import {getDraftAttachment} from '@/domain/musicLocalStorage';
import {recognizeScoreDocument,scoreDocumentType,scoreRecognitionAvailable,type RecognizedScore,type ScanRotation} from '@/domain/musicScoreRecognition';
import {MusicCaptureScoreStrip} from './MusicCaptureScoreStrip';
import type {MusicProjectFile} from '@/domain/musicWorkspace';

type Props={
  visible:boolean;
  projectId?:string;
  language?:string;
  initialFile?:MusicProjectFile|null;
  sourceFile?:File|null;
  onClose:()=>void;
  onSaved:(file:MusicProjectFile)=>void;
};
const pink='#D71D77';
const extensions:Record<string,string>={'image/png':'png','image/jpeg':'jpg','image/webp':'webp','application/pdf':'pdf'};
const accept='.pdf,.png,.jpg,.jpeg,.webp,.doc,.docx,.txt,.md,.musicxml,.xml';

/** Preserve the original and require review before a genuine Core result is saved. */
export function MusicDocumentScanner({visible,projectId,language,initialFile,sourceFile,onClose,onSaved}:Props){
  const theme=useAppTheme();
  const [file,setFile]=useState<File|null>(null);
  const [text,setText]=useState('');
  const [preview,setPreview]=useState('');
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  const [available,setAvailable]=useState<boolean|null>(null);
  const [recognized,setRecognized]=useState<RecognizedScore|null>(null);
  const [rotation,setRotation]=useState<ScanRotation>(0);
  const web=Platform.OS==='web';
  const select=(next:File)=>{setFile(next);setText('');setError('');setRecognized(null);setRotation(0);};
  useEffect(()=>{
    if(!visible)return;
    setFile(sourceFile||null);setText('');setError('');setRecognized(null);setRotation(0);
    setAvailable(null);
    if(!web||!projectId)return;
    let active=true;
    void scoreRecognitionAvailable(projectId).then(value=>{if(active)setAvailable(value);})
      .catch(()=>{if(active)setAvailable(false);});
    if(initialFile?.localFileId&&scoreDocumentType(initialFile.originalFilename||'',initialFile.mimeType)){
      void getDraftAttachment(initialFile.localFileId).then(blob=>{
        if(active&&blob)setFile(new File([blob],initialFile.originalFilename||'Document',{
          type:scoreDocumentType(initialFile.originalFilename||'',initialFile.mimeType),
        }));
      }).catch(()=>{if(active)setError('Le document original ne peut pas être chargé.');});
    }
    return()=>{active=false;};
  },[visible,sourceFile,initialFile?.id,projectId,web]);
  useEffect(()=>{
    if(!web||!file||!scoreDocumentType(file.name,file.type)){setPreview('');return;}
    const url=URL.createObjectURL(file);setPreview(url);
    return()=>URL.revokeObjectURL(url);
  },[file,web]);
  useEffect(()=>{
    if(!visible||!web||initialFile||busy)return;
    const paste=(event:ClipboardEvent)=>{
      const item=Array.from(event.clipboardData?.files||[]).find(f=>extensions[f.type]);
      if(!item)return;
      event.preventDefault();
      select(new File([item],'Document.'+extensions[item.type],{type:item.type}));
    };
    document.addEventListener('paste',paste);
    return()=>document.removeEventListener('paste',paste);
  },[visible,web,initialFile,busy]);
  const choose=(camera=false)=>{
    if(!web||busy)return;
    const picker=document.createElement('input');
    picker.type='file';picker.accept=camera?'image/*':accept;
    if(camera)picker.setAttribute('capture','environment');
    picker.onchange=()=>{const chosen=picker.files?.[0];if(chosen)select(chosen);};
    picker.click();
  };
  const paste=async()=>{
    if(!web||busy)return;
    try{
      const clipboard=navigator.clipboard;
      if(!clipboard)throw Error();
      if(typeof clipboard.read==='function'){
        const items=await clipboard.read();
        for(const item of items){
          const type=item.types.find(t=>extensions[t]);
          if(type){const blob=await item.getType(type);select(new File([blob],'Document.'+extensions[type],{type}));return;}
        }
      }
      const value=await clipboard.readText();
      if(!value.trim())throw Error();
      setFile(null);setText(value);setError('');setRecognized(null);setRotation(0);
    }catch{setError('Colle le texte dans le champ ou utilise le raccourci de collage du navigateur.');}
  };
  const type=file?scoreDocumentType(file.name,file.type):'';
  const analyze=async()=>{
    if(busy||!projectId||!file||!type||available!==true)return;
    setBusy(true);setError('');setRecognized(null);
    try{setRecognized(await recognizeScoreDocument(projectId,file,type,rotation));}
    catch(e){setError(e instanceof Error?e.message:'Reconnaissance impossible.');}
    finally{setBusy(false);}
  };
  const save=async()=>{
    if(busy||!projectId||(!recognized&&(initialFile||(!file&&!text.trim()))))return;
    setBusy(true);setError('');
    try{
      const input=file||new File([text],'Texte.txt',{type:'text/plain'});
      // Existing scans retain their identity and authenticated original bytes.
      const saved=initialFile||await importSongFile(input,language||'Français',projectId);
      onSaved(recognized?{...saved,...recognized}:saved);
    }catch(e){setError(e instanceof Error?e.message:'Import impossible.');}
    finally{setBusy(false);}
  };
  const action=(icon:keyof typeof Ionicons.glyphMap,label:string,onPress:()=>void,disabled=false)=>
    <Pressable disabled={busy||disabled} onPress={onPress} accessibilityRole="button"
      style={{flexDirection:'row',alignItems:'center',gap:7,padding:12,borderWidth:1,
        borderColor:theme.border,borderRadius:9,opacity:busy||disabled?.5:1}}>
      <Ionicons name={icon} size={19} color={pink}/>
      <Text style={{color:theme.foreground,fontWeight:'600'}}>{label}</Text>
    </Pressable>;
  const canSave=!!projectId&&!busy&&!!(recognized||(!initialFile&&(file||text.trim())));
  const reviewFile:MusicProjectFile|null=recognized?{id:'review',title:initialFile?.title||file?.name||'Partition',sectionIds:[],createdAt:'',...recognized}:null;
  return <Modal visible={visible} onRequestClose={()=>{if(!busy)onClose();}} transparent animationType="slide">
    <View style={{flex:1,backgroundColor:'rgba(0,0,0,.57)',padding:16,alignItems:'center',justifyContent:'center'}}>
      <View style={{width:'100%',maxWidth:540,maxHeight:'95%',backgroundColor:theme.background,borderRadius:18,padding:20,gap:16}}>
        <View style={{flexDirection:'row',alignItems:'center',gap:12}}>
          <Ionicons name="scan-outline" color={pink} size={24}/>
          <Text style={{flex:1,fontSize:18,fontWeight:'700',color:theme.foreground}}>Numériser un document</Text>
          <Pressable disabled={busy} accessibilityRole="button" accessibilityLabel="Fermer le scanner" onPress={onClose} style={{padding:8}}>
            <Ionicons name="close" size={23} color={theme.foreground}/>
          </Pressable>
        </View>
        <ScrollView contentContainerStyle={{gap:14}} keyboardShouldPersistTaps="handled">
          {initialFile?<Text style={{color:theme.foreground,fontWeight:'600'}}>{initialFile.title}</Text>:web&&projectId?<>
            <View style={{flexDirection:'row',flexWrap:'wrap',gap:8}}>
              {action('cloud-upload-outline','Importer',()=>choose())}
              {action('camera-outline','Photographier',()=>choose(true))}
              {action('clipboard-outline','Coller',()=>{void paste();})}
            </View>
            {file?<Text numberOfLines={1} style={{color:theme.foreground}}>{file.name}</Text>:
              <TextInput multiline editable={!busy} value={text} onChangeText={value=>{setText(value);setRecognized(null);}} accessibilityLabel="Coller du texte"
                placeholder="Coller du texte" placeholderTextColor={theme.muted}
                style={{minHeight:108,textAlignVertical:'top',padding:12,borderWidth:1,borderColor:theme.border,borderRadius:9,color:theme.foreground}}/>}
          </>:<Text style={{color:theme.muted}}>L’import est disponible dans la version web.</Text>}
          {preview&&type.startsWith('image/')?<View style={{height:250,overflow:'hidden',alignItems:'center',justifyContent:'center'}}>
            <Image source={{uri:preview}} resizeMode="contain" style={{width:rotation===90||rotation===270?250:'100%',height:250,transform:[{rotate:rotation+'deg'}]}}/>
          </View>:null}
          {preview&&type==='application/pdf'?action('document-outline','Fichier original',()=>{window.open(preview,'_blank','noopener,noreferrer');}):null}
          {web&&type?<View style={{flexDirection:'row',flexWrap:'wrap',gap:8}}>
            {type.startsWith('image/')?action('refresh-outline','Pivoter',()=>{setRotation(old=>((old+90)%360) as ScanRotation);setRecognized(null);}):null}
            {action('scan-outline',busy?'Analyse en cours…':'Numériser',()=>{void analyze();},available!==true)}
          </View>:null}
          {web&&available===false&&(type||initialFile)&&!recognized?<Text accessibilityRole="alert" style={{color:theme.muted,fontSize:13,lineHeight:20}}>Le moteur de reconnaissance des partitions est indisponible. Le document original est conservé.</Text>:null}
          {reviewFile?<View style={{gap:8}}>
            <MusicCaptureScoreStrip file={reviewFile}/>
            {recognized?.conversionWarning?<Text style={{color:theme.muted,fontSize:12}}>{recognized.conversionWarning}</Text>:null}
          </View>:null}
          {error?<Text accessibilityRole="alert" style={{color:theme.foreground}}>{error}</Text>:null}
        </ScrollView>
        {(!initialFile||recognized)&&web&&projectId?<Pressable disabled={!canSave} accessibilityRole="button" accessibilityState={{disabled:!canSave}}
          onPress={()=>{void save();}} style={{alignSelf:'flex-start',backgroundColor:canSave?pink:theme.border,borderRadius:9,paddingHorizontal:18,paddingVertical:12}}>
          <Text style={{color:canSave?'#FFFFFF':theme.muted,fontWeight:'700'}}>{busy?'Enregistrement…':recognized?'Valider la partition':'Enregistrer'}</Text>
        </Pressable>:null}
      </View>
    </View>
  </Modal>;
}
