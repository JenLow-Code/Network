import React, { useEffect, useRef } from 'react';
import { ActivityIndicator, Platform, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { supabase } from '@/lib/supabaseClient';
import { useAuth } from '@/context/AuthProvider';
import { classifyOAuthNotice, type OAuthNotice } from '@/lib/api/oauthNotice';

/** PKCE code is single-use; all failures return to the ordinary login page. */
export default function AuthCallback() {
  const params = useLocalSearchParams<{
    code?: string;
    error?: string;
    error_code?: string;
    error_description?: string;
  }>();
  const { user, completeOAuthSession, initialized } = useAuth();
  const attempted = useRef(false);
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  useEffect(() => {
    if (!initialized) return;
    if (user) {
      router.replace('/discover');
      return;
    }
    if (attempted.current) return;
    const fail=(notice:OAuthNotice)=>{
      if (!mounted.current) return;
      attempted.current=true;
      router.replace({pathname:'/login',params:{oauthNotice:notice}});
    };
    // Supabase may return an error in the fragment instead of the query.
    const hash=Platform.OS==='web'&&typeof window!=='undefined'&&window.location?new URLSearchParams(window.location.hash.slice(1)):null;
    const providerError=params.error_description||params.error_code||params.error||
      hash?.get('error_description')||hash?.get('error_code')||hash?.get('error');
    if(providerError){fail(classifyOAuthNotice(providerError));return;}
    const code = params.code;
    if (typeof code !== 'string' || !code) {fail('expired');return;}
    attempted.current = true;
    void (async () => {
      if (!supabase) {fail('unavailable');return;}
      try {
        const { data, error: exchangeError } = await supabase.auth.exchangeCodeForSession(code);
        if (exchangeError) throw exchangeError;
        if (!data.session) {fail('verification');return;}
        if (Platform.OS==='web' && typeof window !== 'undefined' && window.location) {
          const clean = new URL(window.location.href);
          clean.searchParams.delete('code');
          window.history.replaceState(window.history.state, '', clean.pathname + clean.search + clean.hash);
        }
        const accepted = await completeOAuthSession(data.session);
        if (!accepted && mounted.current) fail('verification');
      } catch (e) {
        fail(classifyOAuthNotice(e instanceof Error?e.message:''));
      }
    })();
  }, [initialized, user, params.code, params.error, params.error_code, params.error_description, completeOAuthSession]);

  return (
    <View style={{flex:1,justifyContent:'center',alignItems:'center',backgroundColor:'#fff'}}>
      <ActivityIndicator />
    </View>
  );
}
