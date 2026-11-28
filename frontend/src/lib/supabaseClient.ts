import 'react-native-url-polyfill/auto';
import { AppState, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

/**
 * Supabase is used ONLY for identity, not for JenLow's Dream database.
 * Publishable/anon keys identify a public app, never a privileged server.
 */
const url = (
  process.env.EXPO_PUBLIC_SUPABASE_URL || 'https://ldliraxelqftisjofwgv.supabase.co'
).trim();
const key = (
  process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
  'sb_publishable_cpxxQyXcEYEy3mwWAaTG9w_QNFg9tC9'
).trim();
export const authConfigured = Boolean(
  /^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/i.test(url) && key && !key.includes('REPLACE_'),
);
// Store provider sessions, never the entered password. On web an unchecked
// preference keeps the session only in the current browser tab. On native it
// remains in memory until the app process ends. Existing sessions retain their
// prior persistent default. Explicit logout clears either storage location.
const REMEMBER_KEY='jenlow.network.auth.session-mode.v1';
let nativeRemember=true;
const nativeTemporary=new Map<string,string>();
function rememberSession():boolean{
  return Platform.OS==='web'&&typeof window!=='undefined'
    ?window.sessionStorage.getItem(REMEMBER_KEY)!=='temporary'
    :nativeRemember;
}
export function setRememberSession(remember:boolean):void{
  if(Platform.OS==='web'&&typeof window!=='undefined'){
    if(remember)window.sessionStorage.removeItem(REMEMBER_KEY);
    else window.sessionStorage.setItem(REMEMBER_KEY,'temporary');
  }else nativeRemember=remember;
}
const authStorage={
  async getItem(key:string):Promise<string|null>{
    if(Platform.OS==='web'&&typeof window!=='undefined')
      return (rememberSession()?window.localStorage:window.sessionStorage).getItem(key);
    return rememberSession()?AsyncStorage.getItem(key):nativeTemporary.get(key)??null;
  },
  async setItem(key:string,value:string):Promise<void>{
    if(Platform.OS==='web'&&typeof window!=='undefined'){
      const remember=rememberSession();
      const destination=remember?window.localStorage:window.sessionStorage;
      const previous=remember?window.sessionStorage:window.localStorage;
      destination.setItem(key,value);previous.removeItem(key);return;
    }
    if(rememberSession()){await AsyncStorage.setItem(key,value);nativeTemporary.delete(key);}
    else{nativeTemporary.set(key,value);await AsyncStorage.removeItem(key);}
  },
  async removeItem(key:string):Promise<void>{
    if(Platform.OS==='web'&&typeof window!=='undefined'){
      window.localStorage.removeItem(key);window.sessionStorage.removeItem(key);return;
    }
    nativeTemporary.delete(key);await AsyncStorage.removeItem(key);
  },
};
export const supabase: SupabaseClient | null = authConfigured
  ? createClient(url, key, {
      auth: {
        storage: authStorage,
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: false,
        flowType: 'pkce',
      },
    })
  : null;

// Set up only once: background tasks must not keep refreshing auth sessions.
if (supabase && Platform.OS !== 'web') {
  AppState.addEventListener('change', state => {
    if (state === 'active') supabase.auth.startAutoRefresh();
    else supabase.auth.stopAutoRefresh();
  });
}
