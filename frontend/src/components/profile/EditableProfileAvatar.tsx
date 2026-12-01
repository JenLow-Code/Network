import React,{useEffect,useRef,useState} from 'react';
import {ActivityIndicator,Image,Platform,Pressable,Text,View} from 'react-native';
import {Ionicons} from '@expo/vector-icons';
import {Avatar} from '@/components/ui/Avatar';
import {useAppTheme} from '@/theme/AppTheme';
import {useApp} from '@/context/AppContext';
import {openAvatarPicker,prepareAvatarPhoto,takeAvatarFile} from '@/lib/avatarPhoto';

export function EditableProfileAvatar(){
 const theme=useAppTheme();
 const {email,avatarUrl:photo,avatarError,saveAvatar}=useApp();
 const [busy,setBusy]=useState(false),[error,setError]=useState('');
 const mounted=useRef(false),account=useRef(email),locked=useRef(false);
 const fileInput=useRef<HTMLInputElement>(null);
 account.current=email;
 useEffect(()=>{
   mounted.current=true;setError('');setBusy(false);locked.current=false;
   return()=>{mounted.current=false;};
 },[email]);
 const choose=()=>{
   if(locked.current)return;
   if(Platform.OS!=='web'||!fileInput.current){setError('Le sélecteur de photo est actuellement disponible sur la version web.');return;}
   openAvatarPicker(fileInput.current);
 };
 const selected=async(event:React.ChangeEvent<HTMLInputElement>)=>{
   const file=takeAvatarFile(event.currentTarget);
   const owner=email;
   if(!file||locked.current||!mounted.current||account.current!==owner)return;
   locked.current=true;setBusy(true);setError('');
   try{
     const image=await prepareAvatarPhoto(file);
     if(!mounted.current||account.current!==owner)return;
     // Keep the previous photo unless the authenticated server confirms the replacement.
     if(!await saveAvatar(image))return;
   }catch(e){
     if(mounted.current&&account.current===owner){
       const code=e instanceof Error?e.message:'invalid_image';
       setError(code==='source_too_large'?'Image d’origine trop volumineuse (25 Mo maximum).':code==='image_decode_timeout'?'Lecture de la photo trop lente. Réessaie.':'Impossible de lire ou de compresser cette image. Essaie une photo JPEG ou PNG.');
     }
   }finally{if(account.current===owner){locked.current=false;if(mounted.current)setBusy(false);}}
 };
 return <View style={{alignItems:'center',gap:4}}>
   {Platform.OS==='web'?<input ref={fileInput} type="file" accept="image/*" tabIndex={-1} aria-hidden="true" style={{position:'absolute',width:1,height:1,opacity:0,pointerEvents:'none'}} onChange={selected}/>:null}
   <Pressable onPress={choose} disabled={busy} accessibilityRole="button" accessibilityLabel="Modifier la photo de profil" style={{width:94,height:94}}>
     <View pointerEvents="none" style={{width:94,height:94}}>
       {photo?<Image source={{uri:photo}} style={{width:94,height:94,borderRadius:47,borderWidth:1,borderColor:theme.border}}/>:<Avatar size={94}/>}
     </View>
     <View pointerEvents="none" style={{position:'absolute',right:0,bottom:0,width:30,height:30,borderRadius:15,borderWidth:1,borderColor:theme.border,backgroundColor:theme.surface,alignItems:'center',justifyContent:'center'}}>
       {busy?<ActivityIndicator size="small" color={theme.foreground}/>:<Ionicons name="camera-outline" size={16} color={theme.foreground}/>}
     </View>
   </Pressable>
   {!!(error||avatarError)&&<Text accessibilityRole="alert" style={{fontSize:11,color:'#CB245C',textAlign:'center'}}>{error||avatarError}</Text>}
 </View>;
}
