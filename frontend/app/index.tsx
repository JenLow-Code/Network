import React from 'react';
import { Redirect } from 'expo-router';
import { ActivityIndicator, View, Platform } from 'react-native';
import { useAuth } from '@/context/AuthProvider';
import { classifyOAuthNotice } from '@/lib/api/oauthNotice';

/** All OAuth returns, including Supabase's fallback site URL, use one callback. */
export default function Index() {
  const { user, initialized } = useAuth();
  if (Platform.OS === 'web' && typeof window !== 'undefined' && window.location) {
    const params=new URLSearchParams(window.location.search);
    const hash=new URLSearchParams(window.location.hash.slice(1));
    const oauthError=params.get('error_description')||params.get('error_code')||params.get('error')||
      hash.get('error_description')||hash.get('error_code')||hash.get('error');
    if(oauthError)return <Redirect href={{pathname:'/login',params:{oauthNotice:classifyOAuthNotice(oauthError)}}}/>;
    const code=params.get('code');
    if(code)return <Redirect href={{pathname:'/auth/callback',params:{code}}}/>;
  }
  if (!initialized)
    return <View style={{flex:1,justifyContent:'center'}}><ActivityIndicator /></View>;
  return <Redirect href={user ? '/discover' : '/login'} />;
}
