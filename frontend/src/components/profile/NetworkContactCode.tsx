import React,{useEffect,useState} from 'react';
import {ActivityIndicator,Pressable,Text,View} from 'react-native';
import {useApp} from '@/context/AppContext';
import {useAppTheme} from '@/theme/AppTheme';
import {api} from '@/lib/api/client';

/** Owner-only code, never included in the public profile. */
export function NetworkContactCode({compact=false}:{compact?:boolean}={}){
 const {email}=useApp(),theme=useAppTheme();
 const [record,setRecord]=useState<{email:string;code:string}|null>(null);
 const [failed,setFailed]=useState(false),[retry,setRetry]=useState(0);
 useEffect(()=>{
   let active=true;setRecord(null);setFailed(false);
   if(email)void api<{code:string}>('/api/me/contact-code',{method:'POST',auth:'required'}).then(r=>{
     if(!/^\d{4}-[A-HJ-NP-Z]{4}$/.test(r.code))throw Error('invalid code');
     if(active)setRecord({email,code:r.code});
   }).catch(()=>{if(active)setFailed(true);});
   return()=>{active=false;};
 },[email,retry]);
 return <View style={{alignItems:'center',gap:4,marginTop:8}}>
   {!compact?<Text style={{fontSize:11,color:theme.muted}}>Mon code Network</Text>:null}
   {record?.email===email?<Text selectable style={{fontSize:16,fontWeight:'600',letterSpacing:2,color:theme.foreground}}>{record.code}</Text>:failed?<Pressable onPress={()=>setRetry(n=>n+1)} accessibilityRole="button"><Text style={{fontSize:12,color:theme.muted}}>Réessayer</Text></Pressable>:<ActivityIndicator size="small" color={theme.muted}/>}
 </View>;
}
