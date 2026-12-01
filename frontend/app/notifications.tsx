import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { PageHeader } from '@/components/navigation/PageHeader';
import { Nav } from '@/components/navigation/Nav';
import { api, ApiRequestError } from '@/lib/api/client';
import {useApp} from '@/context/AppContext';
import { useAppTheme } from '@/theme/AppTheme';
import {workspaceCanvas,PAGE_TITLE_FONT_SIZE,PAGE_TITLE_LINE_HEIGHT} from '@/theme/workspaceLayout';

type Notification={
  id:string;type:string;category?:string;
  title:string;body:string;read:boolean;createdAt:string;
  deepLink?:string|null;
};
export default function Notifications(){
  const theme=useAppTheme();
  const {contactInbox}=useApp();
  const refreshContacts=contactInbox.refresh;
  useFocusEffect(useCallback(()=>{void refreshContacts();},[refreshContacts]));
  const {width}=useWindowDimensions();
  const [items,setItems]=useState<Notification[]>([]);
  const [loading,setLoading]=useState(true);
  const [error,setError]=useState('');
  const refresh=useCallback(async()=>{
    try{
      const response=await api<{items:Notification[]}>('/api/notifications',{auth:'required'});
      setItems(response.items);setError('');
    }catch(e){
      setError(e instanceof ApiRequestError&&e.status===401
        ? 'Connecte-toi à JenLow Network pour consulter tes notifications.'
        : 'Les autres notifications ne sont pas disponibles pour le moment.');
    }finally{setLoading(false);}
  },[]);
  useEffect(()=>{void refresh();},[refresh]);
  const read=async(n:Notification)=>{
    try{
      if(!n.read)await api('/api/notifications/'+encodeURIComponent(n.id)+'/read',
        {auth:'required',method:'POST'});
      setItems(prev=>prev.map(item=>item.id===n.id?{...item,read:true}:item));
    }catch{return;}
    const path=n.deepLink;
    if(path && /^\/(my-space|talent-invitations|my-dream|space)(\/|$)/.test(path)){
      router.push(path as '/my-space');
    }
  };
  return <SafeAreaView style={{flex:1,backgroundColor:theme.background}}>
    <ScrollView style={{flex:1}} contentContainerStyle={{...workspaceCanvas(width),paddingTop:12,paddingBottom:92}}>
      <PageHeader title="Notifications" onBack={()=>router.back()}/>
      <Text style={{fontSize:12,color:theme.muted,lineHeight:20,marginBottom:19}}>
        Invitations, demandes de contact et nouvelles de tes projets.
      </Text>
      {loading?<ActivityIndicator color="#D71D77" style={{marginTop:22}}/>:null}
      {!!error?<View style={{padding:17,borderWidth:1,borderColor:theme.border,borderRadius:11,gap:9}}>
        <Text style={{color:theme.foreground,fontSize:12,lineHeight:19}}>{error}</Text>
        <Pressable accessibilityRole="button" onPress={()=>void refresh()}>
          <Text style={{color:'#D71D77',fontWeight:'700',fontSize:12}}>Réessayer</Text>
        </Pressable>
      </View>:null}
      {!loading&&!error&&items.length===0&&contactInbox.incoming.length===0?<Text style={{paddingVertical:18,color:theme.muted,fontSize:13}}>
        Aucune notification pour le moment.
      </Text>:null}
      <View style={{gap:9}}>
        {contactInbox.incoming.map(request=><Pressable key={'contact:'+request.id} accessibilityRole="button"
          onPress={()=>router.push({pathname:'/space',params:{contacts:'1'}})}
          style={{padding:15,borderWidth:1,borderColor:'#D71D77',backgroundColor:theme.surface,borderRadius:11,gap:8}}>
          <View style={{flexDirection:'row',alignItems:'center',gap:8}}>
            <Ionicons name="person-add-outline" size={18} color="#D71D77"/>
            <Text style={{color:theme.foreground,fontSize:14,fontWeight:'700',flex:1}}>Demande de contact</Text>
            <View style={{width:7,height:7,borderRadius:4,backgroundColor:'#D71D77'}}/>
          </View>
          <Text style={{fontSize:12,color:theme.foreground}}>{request.member.displayName} souhaite t’ajouter à ses contacts.</Text>
        </Pressable>)}
        {items.map(n=><Pressable key={n.id} accessibilityRole="button"
          onPress={()=>void read(n)}
          style={{padding:15,borderWidth:1,borderColor:n.read?theme.border:'#D71D77',
            backgroundColor:theme.surface,borderRadius:11,gap:8}}>
          <View style={{flexDirection:'row',alignItems:'center',gap:8}}>
            <Ionicons name={n.category==='collaboration'?'people-outline':'notifications-outline'}
              size={18} color={n.read?theme.muted:'#D71D77'}/>
            <Text style={{color:theme.foreground,fontSize:14,fontWeight:'700',flex:1}}>
              {n.title}
            </Text>
            {!n.read?<View style={{width:7,height:7,borderRadius:4,backgroundColor:'#D71D77'}}/>:null}
          </View>
          <Text style={{fontSize:12,color:theme.foreground,lineHeight:19}}>{n.body}</Text>
          <Text style={{fontSize:10,color:theme.muted}}>
            {n.createdAt ? new Date(n.createdAt).toLocaleDateString('fr-FR',
              {day:'numeric',month:'short',year:'numeric'}) : ''}
          </Text>
        </Pressable>)}
      </View>
    </ScrollView>
    <Nav/>
  </SafeAreaView>;
}
