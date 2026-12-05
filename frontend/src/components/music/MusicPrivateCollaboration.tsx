import {MusicWorkspaceConversation} from './MusicWorkspaceConversation';
import {musicRoleLabels as labels,respondMusicInvitation} from '@/domain/musicInvitation';
import React,{useCallback,useEffect,useRef,useState} from 'react';
import {Pressable,ScrollView,Text,TextInput,View} from 'react-native';
import {Ionicons} from '@expo/vector-icons';
import {MusicCollaborationSummary} from './MusicCollaborationSummary';
import {router,useFocusEffect} from 'expo-router';
import {useAppTheme} from '@/theme/AppTheme';
import {useApp} from '@/context/AppContext';
import {api} from '@/lib/api/client';
import {useMusicWorkspaces,type MusicProject,type PrivateMusicRole} from '@/domain/musicWorkspace';
import {MusicMemberLink} from './MusicMemberLink';

const path='/api/music-workspaces';
type Member={id:string;profileId:string;displayName:string;handle:string;role:PrivateMusicRole;status:string;avatarUrl?:string|null;self?:boolean};
type Invitation={id:string;workspaceId:string;role:PrivateMusicRole;inviter:string;title:string};
function Action({label,run,disabled=false}:{label:string;run:()=>void;disabled?:boolean}){
 const theme=useAppTheme();
 return <Pressable disabled={disabled} accessibilityRole="button" accessibilityState={{disabled}} onPress={run} style={{borderRadius:9,borderWidth:1,borderColor:theme.border,padding:10,opacity:disabled?.5:1}}><Text style={{color:theme.accent,fontSize:12,fontWeight:'600'}}>{label}</Text></Pressable>;
}
export function MusicPrivateInvitations(){
 const theme=useAppTheme();
 const {refresh,ready}=useMusicWorkspaces();
 const {communication}=useApp();
 const [items,setItems]=useState<Invitation[]>([]);
 const [busy,setBusy]=useState(false),[error,setError]=useState('');
 const refreshRef=useRef(refresh);refreshRef.current=refresh;
 const load=useCallback(async()=>{try{const r=await api<{items:Invitation[]}>(path+'/invitations');setItems(r.items);setError('');}catch{setError('Invitations musicales indisponibles.');}},[]);
 useFocusEffect(useCallback(()=>{void load();if(ready)void refreshRef.current();},[load,ready]));
 const decide=async(i:Invitation,decision:'accept'|'decline')=>{
   if(busy)return;setBusy(true);setError('');
   try{await respondMusicInvitation(i.id,decision);
     await load();await communication.refreshFeed();
     if(decision==='accept'&&await refresh())router.push({pathname:'/music-workspace/[id]',params:{id:i.workspaceId}});
   }catch{setError('La réponse n’a pas été confirmée.');}finally{setBusy(false);}
 };
 if(!items.length&&!error)return null;
 return <View style={{gap:10}}><Text style={{color:theme.foreground,fontWeight:'700',fontSize:16}}>Invitations musicales</Text>
 {items.map(i=><View key={i.id} style={{gap:7,padding:13,borderWidth:1,borderColor:theme.border,borderRadius:12}}>
 <Text style={{color:theme.foreground,fontWeight:'600'}}>{i.title}</Text><Text style={{color:theme.muted,fontSize:12}}>{i.inviter} · {labels[i.role]}</Text>
 <View style={{flexDirection:'row',gap:8}}><Action disabled={busy} label="Accepter" run={()=>void decide(i,'accept')}/><Action disabled={busy} label="Refuser" run={()=>void decide(i,'decline')}/></View></View>)}
 {error?<Text accessibilityRole="alert" style={{color:theme.muted,fontSize:12}}>{error}</Text>:null}</View>;
}
export function MusicPrivateMembers({project,role}:{project:MusicProject;role:PrivateMusicRole}){
 const theme=useAppTheme();
 const {contactInbox,avatarUrl,communication}=useApp();
 const [members,setMembers]=useState<Member[]>([]);
 const [loaded,setLoaded]=useState(false);
 const [albumTitle,setAlbumTitle]=useState<string|null>(null);
 const [open,setOpen]=useState(false);
 const [query,setQuery]=useState('');
 const [selected,setSelected]=useState('');
 const [targetRole,setTargetRole]=useState<Exclude<PrivateMusicRole,'owner'>>('active');
 const [busy,setBusy]=useState(false),[error,setError]=useState('');
 const lock=useRef(false);
 const manager=role==='owner'||role==='co-owner';
 const endpoint=path+'/'+project.id+'/members';
 const load=useCallback(async()=>{try{const r=await api<{members:Member[];albumTitle?:string|null}>(endpoint);setMembers(r.members);setAlbumTitle(r.albumTitle||null);setLoaded(true);setError('');}catch{setError('Participants indisponibles.');}},[endpoint]);
 useEffect(()=>{setLoaded(false);setMembers([]);setAlbumTitle(null);setSelected('');setOpen(false);void load();},[load]);
 const candidates=contactInbox.items.filter(c=>c.status==='accepted'&&!members.some(m=>m.profileId===c.member.id));
 const chosen=candidates.find(c=>c.member.id===selected)?.member;
 const visible=candidates.filter(c=>(c.member.displayName+' '+c.member.handle).toLocaleLowerCase('fr').includes(query.trim().toLocaleLowerCase('fr')));
 const accepted=members.filter(m=>m.status==='accepted');
 const pending=members.filter(m=>m.status==='pending');
 const roles:Exclude<PrivateMusicRole,'owner'>[]=role==='owner'?['co-owner','active','passive']:['active','passive'];
 const mutate=async(id:string|undefined,body:unknown)=>{
  if(lock.current)return;lock.current=true;setBusy(true);setError('');
  try{await api(endpoint+(id?'/'+id:''),{method:id?'PATCH':'POST',body});setSelected('');setQuery('');setOpen(false);await load();if(!id)void communication.refreshMessages();}
  catch{setError('Modification non confirmée. Vérifie le contact ou les permissions.');}
  finally{lock.current=false;setBusy(false);}
 };
 const row=(m:Member)=><View key={m.profileId} style={{gap:8,paddingVertical:9,borderBottomWidth:1,borderColor:theme.border}}>
    <MusicMemberLink size={36} person={{displayName:m.self?'Moi':m.displayName,handle:m.handle,avatarUrl:m.self?avatarUrl||m.avatarUrl:m.avatarUrl,self:m.self}} subtitle={labels[m.role]+(m.status==='pending'?' · Invitation en attente':'')}/>
    {manager&&m.role!=='owner'&&!m.self&&(role==='owner'||m.role!=='co-owner')?<View style={{flexDirection:'row',flexWrap:'wrap',gap:6}}>
    {roles.filter(r=>r!==m.role).map(r=><Action key={r} label={labels[r]} disabled={busy} run={()=>void mutate(m.id,{role:r})}/>)}
    <Action label="Retirer l’accès" disabled={busy} run={()=>void mutate(m.id,{revoke:true})}/></View>:null}
  </View>;
 return <View style={{gap:14}}>
  <MusicCollaborationSummary project={project} count={loaded?accepted.length:undefined} albumTitle={albumTitle}/>
  <Text style={{color:theme.foreground,fontWeight:'700',fontSize:17}}>Collaborateurs</Text>
  {accepted.map(row)}
  {manager&&loaded?<View style={{gap:9}}>
   <Pressable disabled={busy} accessibilityRole="button" accessibilityState={{expanded:open}} onPress={()=>{setOpen(v=>!v);setQuery('');}} style={{minHeight:48,paddingHorizontal:13,borderWidth:1,borderColor:theme.border,borderRadius:10,flexDirection:'row',alignItems:'center',gap:10}}>
    <Ionicons name="person-add-outline" size={20} color={theme.accent}/>
    <Text style={{flex:1,color:theme.foreground,fontWeight:'600'}}>Inviter un contact</Text>
    <Ionicons name={open?'chevron-up':'chevron-down'} size={19} color={theme.muted}/>
   </Pressable>
   {open?<View style={{gap:8,borderWidth:1,borderColor:theme.border,borderRadius:10,padding:10}}>
    <View style={{flexDirection:'row',alignItems:'center',gap:8,paddingHorizontal:8,borderBottomWidth:1,borderColor:theme.border}}>
     <Ionicons name="search-outline" size={18} color={theme.muted}/><TextInput value={query} onChangeText={setQuery} placeholder="Rechercher un contact" placeholderTextColor={theme.muted} style={{flex:1,minHeight:42,color:theme.foreground}}/>
    </View>
    <ScrollView nestedScrollEnabled keyboardShouldPersistTaps="handled" style={{maxHeight:260}}>
     {visible.map(({member})=><Pressable key={member.id} disabled={busy} accessibilityRole="radio" accessibilityState={{checked:selected===member.id}} onPress={()=>setSelected(member.id)} style={{flexDirection:'row',alignItems:'center',gap:8,padding:8,borderBottomWidth:1,borderColor:theme.border}}>
      <View style={{flex:1}}><MusicMemberLink size={36} person={{displayName:member.displayName,avatarUrl:member.avatarUrl}}/></View>
      <Ionicons name={selected===member.id?'checkmark-circle':'add-circle-outline'} size={22} color={theme.accent}/>
     </Pressable>)}
     {!visible.length?<Text style={{padding:10,color:theme.muted,fontSize:12}}>Aucun contact disponible.</Text>:null}
    </ScrollView>
    {chosen?<><View style={{flexDirection:'row',flexWrap:'wrap',gap:7}}>{roles.map(r=><Pressable key={r} accessibilityRole="radio" accessibilityState={{checked:targetRole===r}} onPress={()=>setTargetRole(r)} style={{padding:9,borderWidth:1,borderRadius:8,borderColor:r===targetRole?theme.accent:theme.border}}><Text style={{color:theme.foreground,fontSize:12}}>{labels[r]}</Text></Pressable>)}</View>
    <Action label="Envoyer l’invitation" disabled={busy} run={()=>void mutate(undefined,{profileId:selected,role:targetRole})}/></>:null}
   </View>:null}
  </View>:null}
  {pending.length?<View style={{gap:5}}><Text style={{fontWeight:'700',color:theme.foreground}}>Invitations envoyées</Text>{pending.map(row)}</View>:null}
  {loaded&&accepted.length>1?<MusicWorkspaceConversation projectId={project.id} readOnly={role==='passive'}/>:null}
  {error?<Text accessibilityRole="alert" style={{color:theme.muted,fontSize:12}}>{error}</Text>:null}
 </View>;
}
