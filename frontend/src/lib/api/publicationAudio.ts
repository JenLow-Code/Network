import {useEffect,useRef,useState} from 'react';
import {Platform} from 'react-native';
import {apiBinary,refreshAccessToken} from './client';
import {currentAccessToken} from './session';
import {API_BASE} from '@/lib/authApi';
/** Resolve only our authenticated music publication endpoint. Fetch on play, not on feed mount. */
export function usePublicationAudio(uri?:string){
 const [loading,setLoading]=useState(false),[error,setError]=useState(false);
 const resolved=useRef<{uri:string;headers?:Record<string,string>}|null>(null),generation=useRef(0);
 useEffect(()=>{generation.current++;resolved.current=null;setError(false);setLoading(false);return()=>{generation.current++;if(resolved.current?.uri.startsWith('blob:'))URL.revokeObjectURL(resolved.current.uri);resolved.current=null;};},[uri]);
 const get=async()=>{
  if(!uri)return null;
  if(resolved.current)return resolved.current;
  const g=generation.current;setLoading(true);setError(false);
  try{
   const url=new URL(uri);if(url.origin!==new URL(API_BASE).origin||!/^\/api\/publications\/music-[a-f0-9-]{36}\/audio$/.test(url.pathname))throw Error('unsupported_audio');
   let source:{uri:string;headers?:Record<string,string>};
   if(Platform.OS==='web'){const result=await apiBinary(url.pathname);source={uri:URL.createObjectURL(await result.blob())};}
   else{const token=currentAccessToken()??await refreshAccessToken();if(!token)throw Error('not_authenticated');source={uri,headers:{Authorization:'Bearer '+token}};}
   if(g!==generation.current){if(source.uri.startsWith('blob:'))URL.revokeObjectURL(source.uri);return null;}
   resolved.current=source;return source;
  }catch{if(g===generation.current)setError(true);return null;}finally{if(g===generation.current)setLoading(false);}
 };
 return {get,loading,error};
}
