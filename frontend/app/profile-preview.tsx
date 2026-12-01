import React,{useEffect,useState} from 'react';
import {ActivityIndicator,Pressable,ScrollView,Text,useWindowDimensions} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {PublicMemberProfileScreen} from '@/components/profile/PublicMemberProfileScreen';
import {useApp} from '@/context/AppContext';
import {useAppTheme} from '@/theme/AppTheme';
import {workspaceCanvas} from '@/theme/workspaceLayout';
import {PageHeader} from '@/components/navigation/PageHeader';
import {Nav} from '@/components/navigation/Nav';
import {api} from '@/lib/api/client';
import {router} from 'expo-router';

/** Resolve only the authenticated account's server handle, never its display name. */
export default function ProfilePreview(){
  const {email}=useApp(),theme=useAppTheme();
  const {width}=useWindowDimensions();
  const [handle,setHandle]=useState<string|null>(null);
  const [failed,setFailed]=useState(false);
  const [privateProfile,setPrivateProfile]=useState(false);
  const [attempt,setAttempt]=useState(0);
  useEffect(()=>{
    let active=true;setHandle(null);setFailed(false);setPrivateProfile(false);
    void api<{user:{handle:string;email:string;profileVisibility:string}}>('/api/me',{auth:'required'}).then(result=>{
      if(!active)return;
      if(!result.user?.handle||result.user.email.toLowerCase()!==email.toLowerCase()){setFailed(true);return;}
      if(result.user.profileVisibility==='private'){setPrivateProfile(true);return;}
      setHandle(result.user.handle);
    }).catch(()=>{if(active)setFailed(true);});
    return()=>{active=false;};
  },[email,attempt]);
  if(handle)return <PublicMemberProfileScreen key={handle} handle={handle}/>;
  return <SafeAreaView style={{flex:1,backgroundColor:theme.background}}>
    <ScrollView contentContainerStyle={{...workspaceCanvas(width),paddingTop:12,paddingBottom:85,gap:16}}>
      <PageHeader title="Profil public"/>
      {privateProfile?<><Text style={{color:theme.muted}}>Ton profil est privé : les autres membres ne peuvent pas le consulter.</Text><Pressable accessibilityRole="button" onPress={()=>router.push({pathname:'/profile',params:{section:'settings'}})}><Text style={{color:'#CB245C'}}>Paramètres de confidentialité</Text></Pressable></>:failed?<><Text style={{color:theme.muted}}>Impossible de charger l’aperçu public.</Text><Pressable onPress={()=>setAttempt(v=>v+1)} accessibilityRole="button"><Text style={{color:'#CB245C'}}>Réessayer</Text></Pressable></>:<ActivityIndicator color={theme.foreground}/>}
    </ScrollView><Nav/>
  </SafeAreaView>;
}
