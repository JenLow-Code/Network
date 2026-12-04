import React,{useCallback,useState} from 'react';
import {ActivityIndicator,ScrollView,Text,View,useWindowDimensions} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {router,useFocusEffect,useLocalSearchParams} from 'expo-router';
import {useApp} from '@/context/AppContext';
import {api} from '@/lib/api/client';
import {useAppTheme} from '@/theme/AppTheme';
import {workspaceCanvas} from '@/theme/workspaceLayout';
import {PageHeader} from '@/components/navigation/PageHeader';
import {Nav} from '@/components/navigation/Nav';
import {MusicCollaborationRequestCard,type CollaborationRequest,type CollaborationDecision} from '@/components/music/MusicCollaborationRequestCard';
import {MusicAudioPreview} from '@/components/music/MusicAudioPreview';

type Proposal=CollaborationRequest&{publisher?:{id:string};proposer?:{id?:string;handle?:string;displayName?:string}};
export default function MusicProposalInbox(){
 const {id}=useLocalSearchParams<{id:string}>(),app=useApp(),theme=useAppTheme(),{width}=useWindowDimensions();
 const [items,setItems]=useState<Proposal[]>([]),[loading,setLoading]=useState(true),[error,setError]=useState(''),[selected,setSelected]=useState(''),[busy,setBusy]=useState('');
 useFocusEffect(useCallback(()=>{let live=true;setLoading(true);setItems([]);setError('');
  void api<{items:Proposal[]}>('/api/music/'+encodeURIComponent(id)+'/proposals',{auth:'required'}).then(r=>{if(live)setItems(r.items);}).catch(()=>{if(live)setError('Propositions indisponibles.');}).finally(()=>{if(live)setLoading(false);});
  return()=>{live=false;};
 },[id,app.profileId]));
 const action=async(p:Proposal,decision:CollaborationDecision)=>{
  if(busy||p.publisher?.id!==app.profileId||decision==='archive')return;
  setBusy(p.id);setError('');
  try{
   const r=await api<{proposal:Proposal}>('/api/music-proposals/'+p.id+'/'+(decision==='test'?'review':decision),{auth:'required',method:'POST',body:decision==='test'?{action:'test'}:{}});
   setItems(old=>old.map(x=>x.id===p.id?r.proposal:x));
   if(decision==='test')setSelected(p.id);
  }catch{setError('Action non confirmée.');}finally{setBusy('');}
 };
 return <SafeAreaView style={{flex:1,backgroundColor:theme.background}}>
  <ScrollView contentContainerStyle={{...workspaceCanvas(width),paddingTop:12,paddingBottom:100,gap:14}}>
   <PageHeader title={items[0]?.trackTitle||'Propositions musicales'} onBack={()=>router.replace('/music-hub')}/>
   {loading?<ActivityIndicator color={theme.accent}/>:items.map(p=>{
    const url='https://api-network.jenlow.net/api/music-proposals/'+p.id+'/audio';
    return p.publisher?.id===app.profileId?<MusicCollaborationRequestCard key={p.id} request={p} audioOpen={selected===p.id} audioUrl={selected===p.id?url:''} busy={busy===p.id}
     onListen={()=>setSelected(old=>old===p.id?'':p.id)} onAction={d=>void action(p,d)} onProfile={()=>{if(p.proposer?.handle)router.push({pathname:'/member/[name]',params:{name:p.proposer.handle}});}}/>:
     <View key={p.id} style={{gap:10}}><Text style={{fontWeight:'600',color:theme.foreground}}>{p.status==='accepted'?'Proposition acceptée':p.status==='rejected'?'Proposition refusée':'Proposition envoyée'}</Text><MusicAudioPreview source={{audioUrl:url}}/></View>;
   })}
   {!!error&&<Text accessibilityRole="alert" style={{color:theme.accent}}>{error}</Text>}
  </ScrollView><Nav/>
 </SafeAreaView>;
}
