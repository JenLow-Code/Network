import React, { useEffect, useState } from 'react';
import { Image, Pressable, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAppTheme } from '@/theme/AppTheme';
import { api } from '@/lib/api/client';
import {useApp} from '@/context/AppContext';
import {isRetiredFixture} from '@/lib/api/realRecords';

export type InspirationProfile={
 id?:string;handle:string;displayName:string;avatarUrl?:string|null;
 church?:string|null;isDemo?:boolean;
};
/** Member profiles are deliberately separate from Discovery publications. */
export default function SemenceProfilePicker({onSelect,onBack}:{
 onSelect:(profile:InspirationProfile)=>void;onBack:()=>void;
}){
 const theme=useAppTheme();
 const {contactInbox,profileId}=useApp();
 const [query,setQuery]=useState('');
 const [pageRequest,setPageRequest]=useState<{key:string;cursor:string}|null>(null);
 const [results,setResults]=useState<{key:string;items:InspirationProfile[];nextCursor:string|null;state:'loading'|'ready'|'error'}|null>(null);
 const term=query.trim().replace(/^@/,'');
 const key=JSON.stringify([profileId,term]);
 const cursor=pageRequest?.key===key?pageRequest.cursor:'';
 useEffect(()=>{
   if(!term||!profileId)return;
   const controller=new AbortController();
   setResults(previous=>({key,items:cursor&&previous?.key===key?previous.items:[],nextCursor:null,state:'loading'}));
   const search=async()=>{
     try{
       const result=await api<{items:InspirationProfile[];nextCursor:string|null;viewerProfileId:string}>(
         '/api/users?q='+encodeURIComponent(term)+(cursor?'&cursor='+encodeURIComponent(cursor):''),
         {auth:'required',signal:controller.signal});
       if(controller.signal.aborted)return;
       if(result.viewerProfileId!==profileId||!Array.isArray(result.items))throw Error('Invalid profile search response');
       setResults(previous=>{
         const combined=[...(cursor&&previous?.key===key?previous.items:[]),...result.items.filter(profile=>!isRetiredFixture(profile))];
         return {key,items:[...new Map(combined.map(person=>[person.handle,person])).values()],nextCursor:result.nextCursor,state:'ready'};
       });
     }catch{
       if(!controller.signal.aborted)setResults(previous=>({key,items:cursor&&previous?.key===key?previous.items:[],nextCursor:null,state:'error'}));
     }
   };
   const timeout=setTimeout(()=>void search(),350);
   return ()=>{clearTimeout(timeout);controller.abort();};
 },[term,profileId,key,cursor]);
 const current=results?.key===key?results:null;
 const items=term?current?.items||[]:contactInbox.items.map(relation=>relation.member);
 const state=term?current?.state||'loading':contactInbox.state;
 const changeQuery=(value:string)=>{setPageRequest(null);setQuery(value);};
 return <View style={{gap:13}}>
   <View style={{flexDirection:'row',alignItems:'center',gap:9,paddingHorizontal:12,
     borderWidth:1,borderColor:theme.border,borderRadius:12}}>
     <Ionicons name="search-outline" size={18} color={theme.muted}/>
     <TextInput value={query} onChangeText={changeQuery} autoCapitalize="none"
       accessibilityLabel="Rechercher un profil JenLow"
       placeholder="Nom ou identifiant de profil…" placeholderTextColor={theme.muted}
       style={{color:theme.foreground,minHeight:46,flex:1,fontSize:14}}/>
   </View>
   {items.map(person=><Pressable key={person.handle} accessibilityRole="button"
     onPress={()=>onSelect(person)}
     style={{flexDirection:'row',gap:11,alignItems:'center',
       minHeight:64,borderBottomWidth:0.5,borderColor:theme.border,paddingVertical:8}}>
     {person.avatarUrl?<Image source={{uri:person.avatarUrl}}
       style={{height:45,width:45,borderRadius:23}}/>:
       <View style={{height:45,width:45,borderRadius:23,alignItems:'center',
         justifyContent:'center',backgroundColor:theme.surface}}>
         <Ionicons name="person-outline" size={21} color={theme.muted}/>
       </View>}
     <View style={{flex:1,gap:3}}>
       <Text style={{fontSize:14,fontWeight:'700',color:theme.foreground}}>
         {person.displayName}
       </Text>
       <Text style={{fontSize:12,color:theme.muted}}>@{person.handle}</Text>
     </View>
     <Ionicons name="add-circle-outline" size={21} color="#B88962"/>
   </Pressable>)}
   {term&&current?.state==='ready'&&current.nextCursor?<Pressable accessibilityRole="button" onPress={()=>setPageRequest({key,cursor:current.nextCursor!})} style={{paddingVertical:11}}><Text style={{fontSize:12,color:theme.foreground,textAlign:'center'}}>Voir plus</Text></Pressable>:null}
   {state==='loading'?<Text style={{fontSize:12,color:theme.muted}}>{term?'Recherche…':'Chargement…'}</Text>:null}
   {state==='error'?<Text style={{fontSize:12,color:theme.muted}}>
     {term?'Recherche indisponible. Vérifie ta connexion JenLow.':'Contacts indisponibles.'}
   </Text>:null}
   {state==='ready'&&!items.length?<Text style={{fontSize:12,color:theme.muted}}>
     {term?'Aucun profil trouvé.':'Aucun contact.'}
   </Text>:null}
   <Pressable onPress={onBack} accessibilityRole="button" style={{paddingVertical:11}}>
     <Text style={{fontSize:12,color:theme.muted,textAlign:'center'}}>Retour</Text>
   </Pressable>
 </View>;
}
