import React,{useEffect,useState} from 'react';
import {Modal,Platform,Pressable,ScrollView,Text,TextInput,View,Image} from 'react-native';
import {Ionicons} from '@expo/vector-icons';
import {useAppTheme} from '@/theme/AppTheme';
import {importSongFile} from '@/domain/musicImportedFiles';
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

/** Capture originals via the same authenticated importer as every other file.
 * OCR/OMR is intentionally not claimed until the private Core service exists. */
export function MusicDocumentScanner({visible,projectId,language,initialFile,sourceFile,onClose,onSaved}:Props){
  const theme=useAppTheme();
  const [file,setFile]=useState<File|null>(null);
  const [text,setText]=useState('');
  const [preview,setPreview]=useState('');
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  const web=Platform.OS==='web';
  const select=(next:File)=>{setFile(next);setText('');setError('');};
  useEffect(()=>{
    if(!visible)return;
    setFile(sourceFile||null);setText('');setError('');
  },[visible,sourceFile,initialFile?.id]);
  useEffect(()=>{
    if(!web||!file||!file.type.startsWith('image/')){setPreview('');return;}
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
      setFile(null);setText(value);setError('');
    }catch{setError('Colle le texte dans le champ ou utilise le raccourci de collage du navigateur.');}
  };
  const save=async()=>{
    if(busy||!projectId||initialFile||(!file&&!text.trim()))return;
    setBusy(true);setError('');
    try{
      const input=file||new File([text],'Texte.txt',{type:'text/plain'});
      const saved=await importSongFile(input,language||'Français',projectId);
      onSaved(saved);
    }catch(e){setError(e instanceof Error?e.message:'Import impossible.');}
    finally{setBusy(false);}
  };
  const action=(icon:keyof typeof Ionicons.glyphMap,label:string,onPress:()=>void)=>
    <Pressable disabled={busy} onPress={onPress} accessibilityRole="button"
      style={{flexDirection:'row',alignItems:'center',gap:7,padding:12,borderWidth:1,
        borderColor:theme.border,borderRadius:9,opacity:busy?.5:1}}>
      <Ionicons name={icon} size={19} color={pink}/>
      <Text style={{color:theme.foreground,fontWeight:'600'}}>{label}</Text>
    </Pressable>;
  const canSave=!!projectId&&!initialFile&&!busy&&!!(file||text.trim());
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
              <TextInput multiline editable={!busy} value={text} onChangeText={setText} accessibilityLabel="Coller du texte"
                placeholder="Coller du texte" placeholderTextColor={theme.muted}
                style={{minHeight:108,textAlignVertical:'top',padding:12,borderWidth:1,borderColor:theme.border,borderRadius:9,color:theme.foreground}}/>}
            {preview?<Image source={{uri:preview}} resizeMode="contain" style={{width:'100%',height:250}}/>:null}
          </>:<Text style={{color:theme.muted}}>L’import est disponible dans la version web.</Text>}
          <Text accessibilityRole="alert" style={{color:theme.muted,fontSize:13,lineHeight:20}}>La reconnaissance automatique des images et des PDF est indisponible. Tu peux conserver le document original.</Text>
          {error?<Text accessibilityRole="alert" style={{color:theme.foreground}}>{error}</Text>:null}
        </ScrollView>
        {!initialFile&&web&&projectId?<Pressable disabled={!canSave} accessibilityRole="button" accessibilityState={{disabled:!canSave}}
          onPress={()=>{void save();}} style={{alignSelf:'flex-start',backgroundColor:canSave?pink:theme.border,borderRadius:9,paddingHorizontal:18,paddingVertical:12}}>
          <Text style={{color:canSave?'#FFFFFF':theme.muted,fontWeight:'700'}}>{busy?'Enregistrement…':'Enregistrer'}</Text>
        </Pressable>:null}
      </View>
    </View>
  </Modal>;
}
