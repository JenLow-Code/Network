import React,{useCallback,useEffect,useRef,useState} from 'react';
import {AppState,Platform} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import {router,useRootNavigationState} from 'expo-router';
import {useApp} from '@/context/AppContext';
import {api} from '@/lib/api/client';
import {AndroidPushContext} from './pushContext';

const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const channel='network-activity';
const configured=Platform.OS==='android'&&Constants.expoConfig?.extra?.androidPushEnabled===true;
type Action='restore'|'enable'|'disable';
type PushPayload={recipientId?:unknown;kind?:unknown;conversationId?:unknown};

export function AndroidPushProvider({children}:{children:React.ReactNode}){
 const {profileId,communication}=useApp();
 const navigation=useRootNavigationState();
 const key=profileId?'jenlow.network.android-push.v1.'+profileId:null;
 const [enabled,setEnabled]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const lock=useRef(false),generation=useRef(0);
 const controller=useRef<AbortController|null>(null);
 const sync=useCallback(async(action:Action)=>{
  if(!configured||!profileId||!key||lock.current)return;
  lock.current=true;const ticket=generation.current;
  const abort=new AbortController();controller.current=abort;
  const current=()=>ticket===generation.current&&!abort.signal.aborted;
  setBusy(true);setError('');
  try{
   const previous=await AsyncStorage.getItem(key);
   if(!current())return;
   const remove=async()=>{
    if(previous){
     const result=await api<{registered:boolean}>('/api/me/push-device',{method:'DELETE',auth:'required',signal:abort.signal,body:{profileId,token:previous}});
     if(result.registered!==false)throw Error('push_revoke_unconfirmed');
    }
    if(!current())return;
    await AsyncStorage.removeItem(key);
    if(current())setEnabled(false);
   };
   if(action==='disable'){await remove();return;}
   if(action==='restore'&&!previous){setEnabled(false);return;}
   await Notifications.setNotificationChannelAsync(channel,{name:'Notifications',importance:Notifications.AndroidImportance.HIGH});
   let permission=await Notifications.getPermissionsAsync();
   if(action==='enable'&&!permission.granted)permission=await Notifications.requestPermissionsAsync();
   if(!current())return;
   if(!permission.granted){
    await remove();
    if(current()&&action==='enable')setError('Notifications non autorisées sur cet appareil.');
    return;
   }
   const projectId=Constants.easConfig?.projectId??Constants.expoConfig?.extra?.eas?.projectId;
   if(typeof projectId!=='string'||!projectId)throw Error('push_project_missing');
   const token=(await Notifications.getExpoPushTokenAsync({projectId})).data;
   if(!current())return;
   // Persist explicit consent before the network request, allowing retry after a transient outage.
   await AsyncStorage.setItem(key,token);
   if(!current())return;
   setEnabled(true);
   const result=await api<{registered:boolean}>('/api/me/push-device',{method:'POST',auth:'required',signal:abort.signal,body:{profileId,token}});
   if(result.registered!==true)throw Error('push_registration_unconfirmed');
  }catch{
   if(current())setError(action==='disable'?'Désactivation non confirmée. Réessaie.':'Activation des notifications non confirmée. Réessaie.');
  }finally{if(current()){lock.current=false;controller.current=null;setBusy(false);}}
 },[profileId,key]);

 useEffect(()=>{
  if(!configured||!key)return;
  setEnabled(false);setError('');setBusy(false);lock.current=false;
  void sync('restore');
  const state=AppState.addEventListener('change',value=>{if(value==='active')void sync('restore');});
  const token=Notifications.addPushTokenListener(()=>{void sync('restore');});
  return()=>{generation.current++;controller.current?.abort();controller.current=null;lock.current=false;state.remove();token.remove();};
 },[key,sync]);

 useEffect(()=>{
  if(!configured||!profileId)return;
  Notifications.setNotificationHandler({handleNotification:async()=>({shouldShowBanner:false,shouldShowList:false,shouldPlaySound:false,shouldSetBadge:false})});
  const received=Notifications.addNotificationReceivedListener(n=>{
   const data=n.request.content.data as PushPayload;
   if(data.recipientId!==profileId)return;
   if(data.kind==='message')void communication.refreshMessages();
   else if(data.kind==='notification')void communication.refreshFeed();
  });
  return()=>{received.remove();};
 },[profileId,communication.refreshMessages,communication.refreshFeed]);

 useEffect(()=>{
  if(!configured||!profileId||!navigation?.key)return;
  let alive=true;
  const open=(response:Notifications.NotificationResponse|null)=>{
   if(!alive||!response)return;
   const data=response.notification.request.content.data as PushPayload;
   // Never navigate to an arbitrary URL or display the previous account's event.
   if(data.recipientId===profileId){
    if(data.kind==='message'&&typeof data.conversationId==='string'&&uuid.test(data.conversationId))
     router.push({pathname:'/chat/[id]',params:{id:data.conversationId}});
    else if(data.kind==='notification')router.push('/notifications');
   }
   void Notifications.clearLastNotificationResponseAsync().catch(()=>{});
  };
  const sub=Notifications.addNotificationResponseReceivedListener(open);
  void Notifications.getLastNotificationResponseAsync().then(open).catch(()=>{});
  return()=>{alive=false;sub.remove();};
 },[profileId,navigation?.key]);

 const value={available:configured&&!!profileId,enabled,busy,error,setEnabled:(next:boolean)=>sync(next?'enable':'disable')};
 return <AndroidPushContext.Provider value={value}>{children}</AndroidPushContext.Provider>;
}
