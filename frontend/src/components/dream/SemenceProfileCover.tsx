import React,{useEffect,useState} from 'react';
import {ActivityIndicator,Text,View} from 'react-native';
import {useAppTheme} from '@/theme/AppTheme';
import {api} from '@/lib/api/client';
import {MemberAvatar} from '@/components/profile/MemberProfileLink';
import {NetworkContactCode} from '@/components/profile/NetworkContactCode';

type Profile={handle:string;displayName:string;avatarUrl?:string|null;isSelf?:boolean};
/** A profile is a person, not a full-bleed publication cover. */
export default function SemenceProfileCover({handle,height=165,showContactCode=true}:{
 handle:string;name?:string;avatar?:string;height?:number;showContactCode?:boolean;
}){
 const theme=useAppTheme();
 const [member,setMember]=useState<Profile|null>(null);
 const [failed,setFailed]=useState(false);
 useEffect(()=>{
  const clean=handle.replace(/^@/,'').trim();
  setMember(null);setFailed(false);
  if(!clean||!/^[a-zA-Z0-9_.-]+$/.test(clean)){setFailed(true);return;}
  let live=true;
  void api<{profile:Profile}>('/api/users/'+encodeURIComponent(clean),{auth:'required'})
   .then(result=>{if(live)setMember(result.profile);})
   .catch(()=>{if(live){setMember(null);setFailed(true);}});
  return()=>{live=false;};
 },[handle]);
 const current=member?.handle.toLowerCase()===handle.replace(/^@/,'').trim().toLowerCase()?member:null;
 if(!current)return <View style={{minHeight:height,width:'100%',alignItems:'center',justifyContent:'center',padding:12}}>
  {failed?<Text style={{fontSize:12,color:theme.muted}}>Profil indisponible</Text>:<ActivityIndicator color={theme.muted}/>}
 </View>;
 return <View style={{minHeight:height,width:'100%',padding:Math.min(14,height*.08),alignItems:'center',justifyContent:'center',gap:Math.min(9,height*.05)}}>
  <MemberAvatar uri={current.avatarUrl} size={Math.min(96,Math.round(height*(current.isSelf?.33:.46)))}/>
  <Text numberOfLines={2} style={{fontSize:15,lineHeight:20,fontWeight:'700',color:theme.foreground,textAlign:'center'}}>{current.displayName}</Text>
  {showContactCode&&current.isSelf?<NetworkContactCode compact/>:null}
 </View>;
}
