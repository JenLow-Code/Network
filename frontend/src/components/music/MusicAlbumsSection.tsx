import React,{useCallback,useRef,useState} from 'react';
import {Pressable,Text,TextInput,View} from 'react-native';
import {Ionicons} from '@expo/vector-icons';
import {router,useFocusEffect} from 'expo-router';
import {useAppTheme} from '@/theme/AppTheme';
import {api} from '@/lib/api/client';
import {useMusicWorkspaces} from '@/domain/musicWorkspace';
import {MusicCassetteDraft} from './MusicCassetteDraft';

type Album={id:string;title:string;songIds:string[]};
const endpoint='/api/music-workspaces/albums';
export function MusicAlbumsSection(){
 const theme=useAppTheme(),{items,roles,ready}=useMusicWorkspaces();
 const [albums,setAlbums]=useState<Album[]>([]),[title,setTitle]=useState(''),[creating,setCreating]=useState(false),[expanded,setExpanded]=useState(''),[selecting,setSelecting]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const lock=useRef(false);
 const load=useCallback(async()=>{const r=await api<{items:Album[]}>(endpoint,{auth:'required'});setAlbums(r.items);},[]);
 useFocusEffect(useCallback(()=>{let live=true;void api<{items:Album[]}>(endpoint,{auth:'required'}).then(r=>{if(live){setAlbums(r.items);setError('');}}).catch(()=>{if(live)setError('Albums indisponibles.');});return()=>{live=false;};},[]));
 const own=items.filter(s=>roles[s.id]==='owner');
 const assigned=new Set(albums.flatMap(a=>a.songIds));
 const mutate=async(action:()=>Promise<unknown>)=>{if(lock.current)return;lock.current=true;setBusy(true);setError('');try{await action();await load();}catch{setError('Modification de l’album non confirmée.');}finally{lock.current=false;setBusy(false);}};
 const create=()=>void mutate(async()=>{const a=await api<Album>(endpoint,{auth:'required',method:'POST',body:{title:title.trim()}});setTitle('');setCreating(false);setExpanded(a.id);});
 const assign=(albumId:string,workspaceId:string,included:boolean)=>void mutate(()=>api(endpoint+'/'+albumId,{auth:'required',method:'PATCH',body:{workspaceId,included}}));
 return <View style={{gap:14}}>
  <View style={{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:12}}>
   <Text style={{fontWeight:'800',fontSize:20,color:theme.foreground}}>Albums</Text>
   <Pressable disabled={!ready||busy} accessibilityRole="button" accessibilityLabel="Créer un album" onPress={()=>setCreating(v=>!v)}><Ionicons name={creating?'close':'add-circle-outline'} size={25} color={theme.accent}/></Pressable>
  </View>
  {creating?<View style={{flexDirection:'row',gap:8,alignItems:'center'}}><TextInput value={title} onChangeText={setTitle} maxLength={120} placeholder="Nom de l’album" placeholderTextColor={theme.muted} style={{flex:1,minHeight:44,color:theme.foreground,borderBottomWidth:1,borderColor:theme.border}}/><Pressable disabled={!title.trim()||busy} accessibilityRole="button" onPress={create}><Text style={{color:theme.accent,fontWeight:'700'}}>Créer</Text></Pressable></View>:null}
  {albums.map(a=><View key={a.id} style={{gap:8,borderBottomWidth:1,borderColor:theme.border,paddingVertical:9}}>
   <Pressable accessibilityRole="button" accessibilityState={{expanded:expanded===a.id}} onPress={()=>{setExpanded(expanded===a.id?'':a.id);setSelecting('');}} style={{flexDirection:'row',alignItems:'center',gap:12,minHeight:48}}>
    <Ionicons name="disc-outline" size={30} color={theme.accent}/><View style={{flex:1}}><Text style={{color:theme.foreground,fontWeight:'700'}}>{a.title}</Text><Text style={{color:theme.muted,fontSize:12}}>{a.songIds.length} {a.songIds.length===1?'morceau':'morceaux'}</Text></View><Ionicons name={expanded===a.id?'chevron-up':'chevron-down'} size={18} color={theme.muted}/>
   </Pressable>
   {expanded===a.id?<View style={{gap:9,paddingLeft:12}}>
    {a.songIds.map(id=>{const song=own.find(s=>s.id===id);return song?<View key={id} style={{flexDirection:'row',alignItems:'center',gap:10}}>
     <Pressable accessibilityRole="button" onPress={()=>router.push({pathname:'/music-workspace/[id]',params:{id}})} style={{flex:1,flexDirection:'row',alignItems:'center',gap:10}}><MusicCassetteDraft width={54}/><Text style={{flex:1,color:theme.foreground}}>{song.title}</Text></Pressable>
     <Pressable disabled={busy} accessibilityRole="button" accessibilityLabel={'Retirer '+song.title+' de l’album'} onPress={()=>assign(a.id,id,false)}><Ionicons name="remove-circle-outline" size={22} color={theme.muted}/></Pressable>
    </View>:null;})}
    <Pressable disabled={busy} accessibilityRole="button" onPress={()=>setSelecting(selecting===a.id?'':a.id)} style={{flexDirection:'row',alignItems:'center',gap:6}}><Ionicons name="add" size={20} color={theme.accent}/><Text style={{color:theme.accent,fontWeight:'600'}}>Ajouter un morceau</Text></Pressable>
    {selecting===a.id?own.filter(s=>!assigned.has(s.id)).map(s=><Pressable key={s.id} disabled={busy} accessibilityRole="button" onPress={()=>assign(a.id,s.id,true)} style={{flexDirection:'row',gap:10,alignItems:'center',minHeight:40}}><MusicCassetteDraft width={45}/><Text style={{color:theme.foreground,flex:1}}>{s.title}</Text><Ionicons name="add-circle-outline" size={21} color={theme.accent}/></Pressable>):null}
   </View>:null}
  </View>)}
  {error?<Text accessibilityRole="alert" style={{color:theme.accent,fontSize:12}}>{error}</Text>:null}
 </View>;
}
