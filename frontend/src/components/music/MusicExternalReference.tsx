import React,{useState} from 'react';
import {Linking,Platform,Pressable,Text,TextInput,View,Modal} from 'react-native';
import {Ionicons} from '@expo/vector-icons';
import {useAppTheme} from '@/theme/AppTheme';
import {musicExternalReference} from '@/domain/musicExternalReference';

export function MusicReferenceInput({onAdd,onClose}:{onAdd:(title:string,url:string)=>void;onClose:()=>void}){
 const theme=useAppTheme(),[title,setTitle]=useState(''),[url,setUrl]=useState('');
 const ref=musicExternalReference(url);
 const field={borderWidth:1,borderColor:theme.border,borderRadius:10,padding:12,color:theme.foreground,backgroundColor:theme.surface} as const;
 return <View style={{gap:10,padding:14,borderWidth:1,borderColor:theme.border,borderRadius:13}}>
  <View style={{flexDirection:'row',alignItems:'center',justifyContent:'space-between'}}><Text style={{color:theme.foreground,fontWeight:'700'}}>Lien musical</Text><Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="Fermer"><Ionicons name="close" size={24} color={theme.foreground}/></Pressable></View>
  <TextInput value={title} onChangeText={setTitle} maxLength={200} placeholder="Titre" placeholderTextColor={theme.muted} style={field}/>
  <TextInput value={url} onChangeText={setUrl} maxLength={2000} autoCapitalize="none" autoCorrect={false} keyboardType="url" placeholder="https://…" placeholderTextColor={theme.muted} style={field}/>
  {ref?<Text style={{color:theme.foreground,fontSize:12}}>{ref.provider}</Text>:url.trim()?<Text accessibilityRole="alert" style={{color:theme.accent,fontSize:12}}>Lien YouTube, Spotify ou SoundCloud non reconnu.</Text>:null}
  <Pressable disabled={!ref||!title.trim()} accessibilityRole="button" onPress={()=>{if(ref&&title.trim())onAdd(title.trim(),ref.url);}} style={{padding:12,borderRadius:9,backgroundColor:theme.accent,opacity:ref&&title.trim()?1:.45,alignItems:'center'}}><Text style={{color:'#fff',fontWeight:'700'}}>Ajouter</Text></Pressable>
 </View>;
}
export function MusicReferencePlayer({title,url,onClose}:{title:string;url:string;onClose:()=>void}){
 const theme=useAppTheme(),ref=musicExternalReference(url);
 return <Modal visible transparent animationType="fade" onRequestClose={onClose}>
 <View style={{flex:1,justifyContent:'center',alignItems:'center',padding:16,backgroundColor:'rgba(18,12,17,.5)'}}>
  <View style={{width:'100%',maxWidth:650,backgroundColor:theme.background,borderRadius:14,padding:15,gap:12}}>
   <View style={{flexDirection:'row',alignItems:'center',gap:10}}><Text numberOfLines={2} style={{flex:1,color:theme.foreground,fontWeight:'700',fontSize:17}}>{title}</Text><Pressable accessibilityRole="button" accessibilityLabel="Fermer" onPress={onClose}><Ionicons name="close" size={24} color={theme.foreground}/></Pressable></View>
   {ref&&Platform.OS==='web'?React.createElement('iframe',{src:ref.embedUrl,title:title+' — '+ref.provider,style:{width:'100%',height:ref.height,minHeight:ref.provider==='YouTube'?200:undefined,border:0,borderRadius:8},allow:'autoplay; encrypted-media; fullscreen; picture-in-picture',allowFullScreen:true,referrerPolicy:'strict-origin-when-cross-origin'}):null}
   {ref?<Pressable accessibilityRole="link" onPress={()=>void Linking.openURL(ref.url)} style={{flexDirection:'row',alignItems:'center',gap:8,padding:8}}><Ionicons name="open-outline" color={theme.accent} size={18}/><Text style={{color:theme.accent}}>Ouvrir dans {ref.provider}</Text></Pressable>:<Text accessibilityRole="alert" style={{color:theme.muted}}>Lien indisponible.</Text>}
  </View>
 </View></Modal>;
}
