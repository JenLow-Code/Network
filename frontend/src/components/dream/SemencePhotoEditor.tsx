import React,{useEffect,useRef,useState} from 'react';
import {ActivityIndicator,Image,Pressable,Text,TextInput,View} from 'react-native';
import {Ionicons} from '@expo/vector-icons';
import {useAppTheme} from '@/theme/AppTheme';
import {pickDreamImage} from '@/lib/pickDreamImage';
import {InspirationPhoto} from './InspirationPhoto';

function imageLink(value:string):string|null{
 try{
  const url=new URL(value.trim());
  if(url.protocol!=='https:'||url.username||url.password||!url.hostname.includes('.')||
    /^(localhost|127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.)/.test(url.hostname)||
    /^\d+\.\d+\.\d+\.\d+$/.test(url.hostname)||url.href.length>2048)return null;
  return url.href;
 }catch{return null;}
}

/** One source selection area. Naming follows a valid image selection. */
export function SemencePhotoEditor({uri,editable,onChange,onBusyChange,onError,nameField}:{
 uri:string;editable:boolean;onChange:(uri:string)=>void;onBusyChange:(busy:boolean)=>void;
 onError:(message:string)=>void;nameField:React.ReactNode;
}){
 const theme=useAppTheme();
 const [mode,setMode]=useState<'choose'|'url'|null>(uri?null:'choose');
 const [url,setUrl]=useState('');
 const [busy,setBusy]=useState(false);
 const active=useRef(true);
 useEffect(()=>{active.current=true;return()=>{active.current=false;};},[]);
 const changeBusy=(value:boolean)=>{if(active.current){setBusy(value);onBusyChange(value);}};
 const fail=(message:string)=>{if(active.current)onError(message);};
 const accept=(value:string)=>{if(active.current){onChange(value);onError('');setMode(null);setUrl('');}};
 const upload=()=>{
  if(busy||!editable)return;
  onError('');
  pickDreamImage(accept,fail,changeBusy);
 };
 const useUrl=()=>{
  if(busy||!editable)return;
  const value=imageLink(url);
  if(!value){onError('Saisis une URL HTTPS valide.');return;}
  changeBusy(true);onError('');
  Image.getSize(value,(w,h)=>{
   if(!active.current)return;
   changeBusy(false);
   if(w>0&&h>0)accept(value);else fail('Impossible de charger cette image.');
  },()=>{changeBusy(false);fail('Impossible de charger cette image.');});
 };
 const button=(icon:'cloud-upload-outline'|'link-outline',label:string,onPress:()=>void)=><Pressable
   accessibilityRole="button" disabled={busy||!editable} onPress={onPress}
   style={{flex:1,minHeight:88,alignItems:'center',justifyContent:'center',gap:9,padding:12}}>
   <Ionicons name={icon} size={23} color="#B88962"/>
   <Text style={{fontSize:13,color:theme.foreground,textAlign:'center'}}>{label}</Text>
 </Pressable>;
 return <View style={{gap:12}}>
  <View style={{borderRadius:12,borderWidth:1,borderColor:theme.border,backgroundColor:theme.background,overflow:'hidden'}}>
   {uri?<InspirationPhoto uri={uri} label="Aperçu de la photo" maxHeight={340}/>:null}
   {busy?<ActivityIndicator accessibilityLabel="Chargement de la photo" color={theme.accent} style={{padding:24}}/>:
    mode==='url'?<View style={{padding:12,gap:10}}>
     <View style={{flexDirection:'row',alignItems:'center',gap:8}}>
      <Ionicons name="link-outline" size={20} color="#B88962"/>
      <TextInput value={url} onChangeText={setUrl} editable={editable} autoCapitalize="none" autoCorrect={false}
       keyboardType="url" accessibilityLabel="URL de l’image" placeholder="https://…" placeholderTextColor={theme.muted}
       onSubmitEditing={useUrl} style={{flex:1,minWidth:0,minHeight:44,color:theme.foreground,fontSize:14,borderBottomWidth:1,borderColor:theme.border}}/>
      <Pressable accessibilityRole="button" accessibilityLabel="Valider l’URL" disabled={!editable} onPress={useUrl} style={{padding:10}}>
       <Ionicons name="checkmark" size={23} color={theme.foreground}/>
      </Pressable>
     </View>
     <Pressable accessibilityRole="button" onPress={()=>{setMode(uri?null:'choose');onError('');}} style={{alignSelf:'flex-start',paddingVertical:6}}>
      <Text style={{fontSize:12,color:theme.muted}}>Retour</Text>
     </Pressable>
    </View>:mode==='choose'||!uri?<View style={{flexDirection:'row',alignItems:'center'}}>
     {button('cloud-upload-outline','Importer une photo',upload)}
     <View style={{width:1,height:40,backgroundColor:theme.border}}/>
     {button('link-outline','Ajouter une URL',()=>{setMode('url');onError('');})}
    </View>:editable?<View style={{flexDirection:'row',justifyContent:'flex-end',padding:6}}>
     <Pressable accessibilityRole="button" accessibilityLabel="Remplacer la photo" onPress={()=>setMode('choose')} style={{padding:10}}>
      <Ionicons name="pencil-outline" size={19} color="#B88962"/>
     </Pressable>
    </View>:null}
  </View>
  {!!uri&&!busy?nameField:null}
 </View>;
}
