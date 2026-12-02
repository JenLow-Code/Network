import React,{useCallback,useEffect,useRef,useState} from 'react';
import {Pressable,Text,View} from 'react-native';
import {router,useFocusEffect} from 'expo-router';
import {useAppTheme} from '@/theme/AppTheme';
import {useApp} from '@/context/AppContext';
import {api} from '@/lib/api/client';
import {useMusicWorkspaces,type PrivateMusicRole} from '@/domain/musicWorkspace';
import {MusicMemberLink} from './MusicMemberLink';

const path='/api/music-workspaces';
const labels:Record<PrivateMusicRole,string>={owner:'Propriétaire','co-owner':'Co-propriétaire',active:'Participant actif',passive:'Participant passif'};
type Member={id:string;profileId:string;displayName:string;handle:string;role:PrivateMusicRole;status:string};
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
   try{const r=await api<{status:string}>(path+'/invitations/'+i.id,{method:'PATCH',body:{decision}});
     if(r.status!==(decision==='accept'?'accepted':'declined'))throw Error('not confirmed');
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
export function MusicPrivateMembers({projectId,role}:{projectId:string;role:PrivateMusicRole}){
 const theme=useAppTheme();
 const {contactInbox}=useApp();
 const [members,setMembers]=useState<Member[]>([]);
 const [selected,setSelected]=useState('');
 const [targetRole,setTargetRole]=useState<Exclude<PrivateMusicRole,'owner'>>('active');
 const [busy,setBusy]=useState(false),[error,setError]=useState('');
 const manager=role==='owner'||role==='co-owner';
 const endpoint=path+'/'+projectId+'/members';
 const load=useCallback(async()=>{try{const r=await api<{members:Member[]}>(endpoint);setMembers(r.members);setError('');}catch{setError('Participants indisponibles.');}},[endpoint]);
 useEffect(()=>{void load();},[load]);
 const candidates=contactInbox.items.filter(c=>c.status==='accepted'&&!members.some(m=>m.profileId===c.member.id));
 const roles:Exclude<PrivateMusicRole,'owner'>[]=role==='owner'?['co-owner','active','passive']:['active','passive'];
 const mutate=async(id:string|undefined,body:unknown)=>{
  if(busy)return;setBusy(true);setError('');
  try{await api(endpoint+(id?'/'+id:''),{method:id?'PATCH':'POST',body});setSelected('');await load();}
  catch{setError('Modification non confirmée. Vérifie le contact ou les permissions.');}
  finally{setBusy(false);}
 };
 return <View style={{gap:14}}>
  <Text style={{color:theme.foreground,fontWeight:'700',fontSize:17}}>Collaborateurs</Text>
  <Text style={{color:theme.muted,fontSize:12}}>Votre rôle : {labels[role]}</Text>
  {members.map(m=><View key={m.profileId} style={{gap:8,paddingVertical:9,borderBottomWidth:1,borderColor:theme.border}}>
    <MusicMemberLink person={{displayName:m.displayName,handle:m.handle,self:false}} subtitle={labels[m.role]+(m.status==='pending'?' · Invitation en attente':'')}/>
    {manager&&m.role!=='owner'&&(role==='owner'||m.role!=='co-owner')?<View style={{flexDirection:'row',flexWrap:'wrap',gap:6}}>
    {roles.filter(r=>r!==m.role).map(r=><Action key={r} label={labels[r]} disabled={busy} run={()=>void mutate(m.id,{role:r})}/>)}
    <Action label="Retirer l’accès" disabled={busy} run={()=>void mutate(m.id,{revoke:true})}/></View>:null}
  </View>)}
  {manager?<View style={{gap:9}}><Text style={{color:theme.foreground,fontWeight:'600'}}>Inviter un contact</Text>
  {!candidates.length?<Text style={{color:theme.muted,fontSize:12}}>Aucun contact accepté disponible.</Text>:null}
  {candidates.map(c=><Pressable key={c.member.id} onPress={()=>setSelected(c.member.id)} accessibilityRole="radio" accessibilityState={{checked:selected===c.member.id}} style={{padding:11,borderWidth:1,borderColor:selected===c.member.id?theme.accent:theme.border,borderRadius:9}}>
    <Text style={{color:theme.foreground}}>{c.member.displayName}</Text></Pressable>)}
  {selected?<><View style={{flexDirection:'row',flexWrap:'wrap',gap:7}}>{roles.map(r=><Pressable key={r} accessibilityRole="radio" accessibilityState={{checked:targetRole===r}} onPress={()=>setTargetRole(r)} style={{padding:9,borderWidth:1,borderRadius:8,borderColor:r===targetRole?theme.accent:theme.border}}><Text style={{color:theme.foreground,fontSize:12}}>{labels[r]}</Text></Pressable>)}</View>
  <Action label="Envoyer l’invitation" disabled={busy} run={()=>void mutate(undefined,{profileId:selected,role:targetRole})}/></>:null}</View>:null}
  <Action label="Actualiser les participants" disabled={busy} run={()=>void load()}/>
  {error?<Text accessibilityRole="alert" style={{color:theme.muted,fontSize:12}}>{error}</Text>:null}
 </View>;
}
