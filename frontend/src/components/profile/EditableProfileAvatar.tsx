import React,{useEffect,useRef,useState} from 'react';
import {ActivityIndicator,Image,Platform,Pressable,Text,View} from 'react-native';
import {Ionicons} from '@expo/vector-icons';
import {Avatar} from '@/components/ui/Avatar';
import {useAppTheme} from '@/theme/AppTheme';
import {api} from '@/lib/api/client';

/** The deployed Network avatar contract accepts a JSON string containing JPEG data, max 96 KiB. */
async function preparePhoto(file:File):Promise<string>{
 if(!file.type.startsWith('image/')||file.size>25*1024*1024)throw Error('invalid_image');
 const url=URL.createObjectURL(file);
 try{
  const image=document.createElement('img');
  await new Promise<void>((resolve,reject)=>{image.onload=()=>resolve();image.onerror=()=>reject(Error('invalid_image'));image.src=url;});
  const side=Math.min(image.naturalWidth,image.naturalHeight);
  if(!side)throw Error('invalid_image');
  const canvas=document.createElement('canvas');canvas.width=256;canvas.height=256;
  const ctx=canvas.getContext('2d');if(!ctx)throw Error('canvas_unavailable');
  ctx.fillStyle='#FFFFFF';ctx.fillRect(0,0,256,256);
  ctx.drawImage(image,(image.naturalWidth-side)/2,(image.naturalHeight-side)/2,side,side,0,0,256,256);
  for(const quality of [.86,.72,.56,.4]){
    const result=canvas.toDataURL('image/jpeg',quality);
    if(result.startsWith('data:image/jpeg;base64,')&&result.length<=131095)return result;
  }
  throw Error('avatar_too_large');
 }finally{URL.revokeObjectURL(url);}
}
export function EditableProfileAvatar({fallback,email}:{fallback?:string;email:string}){
 const theme=useAppTheme();
 const [avatar,setAvatar]=useState<string|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const mounted=useRef(false),account=useRef(email),locked=useRef(false),revision=useRef(0);
 account.current=email;
 useEffect(()=>{
   mounted.current=true;let active=true;const loadRevision=++revision.current;setAvatar(null);setError('');setBusy(false);locked.current=false;
   void api<{avatar:string|null}>('/api/me/avatar',{auth:'required'}).then(result=>{
     if(active&&revision.current===loadRevision)setAvatar(result.avatar||null);
   }).catch(()=>{if(active&&revision.current===loadRevision)setError('Photo du profil indisponible.');});
   return()=>{active=false;mounted.current=false;};
 },[email]);
 const choose=()=>{
   if(locked.current)return;
   if(Platform.OS!=='web'||typeof document==='undefined'){setError('Le sélecteur de photo est actuellement disponible sur la version web.');return;}
   const owner=email;
   const input=document.createElement('input');input.type='file';input.accept='image/*';
   input.onchange=async()=>{
     const file=input.files?.[0];if(!file||locked.current||!mounted.current||account.current!==owner)return;
     locked.current=true;revision.current++;setBusy(true);setError('');
     try{
       const image=await preparePhoto(file);
       if(!mounted.current||account.current!==owner)return;
       const result=await api<{avatar:string}>('/api/me/avatar',{method:'PATCH',auth:'required',body:image});
       if(result.avatar!==image)throw Error('avatar_not_confirmed');
       if(mounted.current&&account.current===owner)setAvatar(result.avatar);
     }catch{if(mounted.current&&account.current===owner)setError('Photo non enregistrée. Choisis une autre image ou réessaie.');}
     finally{if(account.current===owner){locked.current=false;if(mounted.current)setBusy(false);}}
   };
   input.click();
 };
 const photo=avatar||fallback;
 return <View style={{alignItems:'center',gap:4}}>
   <Pressable onPress={choose} disabled={busy} accessibilityRole="button" accessibilityLabel="Modifier la photo de profil" style={{width:94,height:94}}>
     {photo?<Image source={{uri:photo}} style={{width:94,height:94,borderRadius:47,borderWidth:1,borderColor:theme.border}}/>:<Avatar size={94}/>}
     <View style={{position:'absolute',right:0,bottom:0,width:30,height:30,borderRadius:15,borderWidth:1,borderColor:theme.border,backgroundColor:theme.surface,alignItems:'center',justifyContent:'center'}}>
       {busy?<ActivityIndicator size="small" color={theme.foreground}/>:<Ionicons name="camera-outline" size={16} color={theme.foreground}/>}
     </View>
   </Pressable>
   {!!error&&<Text accessibilityRole="alert" style={{fontSize:11,color:'#CB245C',textAlign:'center'}}>{error}</Text>}
 </View>;
}
