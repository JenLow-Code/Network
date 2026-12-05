import React,{useEffect,useRef,useState} from 'react';
import {ActivityIndicator,Pressable,Text,TextInput,View} from 'react-native';
import {Ionicons} from '@expo/vector-icons';
import {useAppTheme} from '@/theme/AppTheme';

export function inspirationLink(value:string):string|null{
 try{
  const url=new URL(value.trim());
  if(url.protocol!=='https:'||url.username||url.password||!url.hostname.includes('.')||
    /^(localhost|127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.)/.test(url.hostname)||
    /^\d+\.\d+\.\d+\.\d+$/.test(url.hostname)||url.href.length>2048)return null;
  return url.href;
 }catch{return null;}
}

type Upload=(accept:(apply:()=>void)=>void,fail:(message:string)=>void,busy:(value:boolean)=>void)=>void;
/** Shared two-step media source selection and naming, with the same visual controls. */
export function InspirationSourceEditor({selected,editable,uploadLabel,replaceLabel,urlLabel,onUpload,onUrl,onError,onBusyChange,preview,nameField}:{
 selected:boolean;editable:boolean;uploadLabel?:string;replaceLabel:string;urlLabel:string;
 onUpload?:Upload;onUrl:(value:string)=>Promise<()=>void>;onError:(message:string)=>void;
 onBusyChange:(busy:boolean)=>void;preview:React.ReactNode;nameField:React.ReactNode;
}){
 const theme=useAppTheme();
 const [mode,setMode]=useState<'choose'|'url'|null>(selected?null:onUpload?'choose':'url');
 const [url,setUrl]=useState(''),[busy,setBusy]=useState(false);
 const active=useRef(true);
 useEffect(()=>{active.current=true;return()=>{active.current=false;};},[]);
 const changeBusy=(value:boolean)=>{if(active.current){setBusy(value);onBusyChange(value);}};
 const fail=(message:string)=>{if(active.current)onError(message);};
 const accept=(apply:()=>void)=>{if(active.current){apply();onError('');setMode(null);setUrl('');}};
 const upload=()=>{if(!busy&&editable){onError('');onUpload?.(accept,fail,changeBusy);}};
 const useUrl=async()=>{
  if(busy||!editable)return;
  const value=inspirationLink(url);
  if(!value){fail('Saisis une URL HTTPS valide.');return;}
  changeBusy(true);onError('');
  try{accept(await onUrl(value));}catch(e){fail(e instanceof Error?e.message:'Impossible de charger cette référence.');}finally{changeBusy(false);}
 };
 const button=(icon:'cloud-upload-outline'|'link-outline',label:string,onPress:()=>void)=><Pressable
  accessibilityRole="button" disabled={busy||!editable} onPress={onPress}
  style={{flex:1,minHeight:88,alignItems:'center',justifyContent:'center',gap:9,padding:12}}>
  <Ionicons name={icon} size={23} color="#B88962"/>
  <Text style={{fontSize:13,color:theme.foreground,textAlign:'center'}}>{label}</Text>
 </Pressable>;
 return <View style={{gap:12}}>
  <View style={{borderRadius:12,borderWidth:1,borderColor:theme.border,backgroundColor:theme.background,overflow:'hidden'}}>
   {selected?preview:null}
   {busy?<ActivityIndicator color={theme.accent} style={{padding:24}}/>:
    mode==='url'?<View style={{padding:12,gap:10}}>
     <View style={{flexDirection:'row',alignItems:'center',gap:8}}>
      <Ionicons name="link-outline" size={20} color="#B88962"/>
      <TextInput value={url} onChangeText={setUrl} editable={editable} autoCapitalize="none" autoCorrect={false}
       keyboardType="url" accessibilityLabel={urlLabel} placeholder="https://…" placeholderTextColor={theme.muted}
       onSubmitEditing={()=>void useUrl()} style={{flex:1,minWidth:0,minHeight:44,color:theme.foreground,fontSize:14,borderBottomWidth:1,borderColor:theme.border}}/>
      <Pressable accessibilityRole="button" accessibilityLabel="Valider l’URL" disabled={!editable} onPress={()=>void useUrl()} style={{padding:10}}>
       <Ionicons name="checkmark" size={23} color={theme.foreground}/>
      </Pressable>
     </View>
     {onUpload||selected?<Pressable accessibilityRole="button" onPress={()=>{setMode(selected?null:'choose');onError('');}} style={{alignSelf:'flex-start',paddingVertical:6}}>
      <Text style={{fontSize:12,color:theme.muted}}>Retour</Text>
     </Pressable>:null}
    </View>:mode==='choose'||!selected?<View style={{flexDirection:'row',alignItems:'center'}}>
     {onUpload&&uploadLabel?<>{button('cloud-upload-outline',uploadLabel,upload)}<View style={{width:1,height:40,backgroundColor:theme.border}}/></>:null}
     {button('link-outline','Ajouter une URL',()=>{setMode('url');onError('');})}
    </View>:editable?<View style={{flexDirection:'row',justifyContent:'flex-end',padding:6}}>
     <Pressable accessibilityRole="button" accessibilityLabel={replaceLabel} onPress={()=>setMode(onUpload?'choose':'url')} style={{padding:10}}>
      <Ionicons name="pencil-outline" size={19} color="#B88962"/>
     </Pressable>
    </View>:null}
  </View>
  {selected&&!busy?nameField:null}
 </View>;
}
