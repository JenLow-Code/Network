import {useCallback,useEffect,useRef,useState} from 'react';
import {api} from './client';
import type {FireBibleVerse} from '@/context/AppContext';
const path='/api/me/bible/bookmarks';
type Result={items:FireBibleVerse[]};
/** AccountProvider is keyed by the verified account ID; never share cached bookmarks. */
export function useBibleBookmarks(ready:boolean){
 const [items,setItems]=useState<FireBibleVerse[]>([]);
 const [state,setState]=useState<'loading'|'ready'|'error'>('loading');
 const [busy,setBusy]=useState(false);
 const alive=useRef(false),lock=useRef(false),epoch=useRef(0);
 const refresh=useCallback(async()=>{
  if(!ready||lock.current)return;
  const ticket=++epoch.current;
  try{
   const result=await api<Result>(path,{auth:'required'});
   if(!Array.isArray(result.items))throw Error('invalid_bookmarks');
   if(alive.current&&ticket===epoch.current){setItems(result.items);setState('ready');}
  }catch{if(alive.current&&ticket===epoch.current)setState('error');}
 },[ready]);
 useEffect(()=>{alive.current=true;void refresh();return()=>{alive.current=false;epoch.current++;};},[refresh]);
 const mutate=async(method:'POST'|'DELETE',id:string,text?:string)=>{
  if(!ready||lock.current)return false;
  lock.current=true;const ticket=++epoch.current;setBusy(true);
  try{
   const result=await api<Result>(method==='POST'?path:path+'/'+encodeURIComponent(id),{auth:'required',method,...(method==='POST'?{body:{id,text}}:{})});
   if(!Array.isArray(result.items)||result.items.some(v=>v.id===id)!==(method==='POST'))throw Error('not_confirmed');
   if(!alive.current||ticket!==epoch.current)return false;
   setItems(result.items);setState('ready');return true;
  }catch{if(alive.current&&ticket===epoch.current)setState('error');return false;}
  finally{lock.current=false;if(alive.current)setBusy(false);}
 };
 return {items,state,busy,refresh,save:(v:FireBibleVerse)=>mutate('POST',v.id,v.text),remove:(id:string)=>mutate('DELETE',id)};
}
