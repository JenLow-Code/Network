import React,{useEffect,useRef,useState} from 'react';
import {ActivityIndicator,Pressable,Text,TextInput,View,Platform} from 'react-native';
import {router,useLocalSearchParams} from 'expo-router';
import {supabase} from '@/lib/supabaseClient';
import {useAuth} from '@/context/AuthProvider';
import {useAppTheme} from '@/theme/AppTheme';

/** Recovery is an explicit, single-use PKCE flow, never a fallback to an old browser session. */
export default function PasswordRecovery(){
 const {code,error,error_description}=useLocalSearchParams<{code?:string;error?:string;error_description?:string}>();
 const {initialized,completeOAuthSession,signOut,user}=useAuth();
 const theme=useAppTheme();
 const attempted=useRef(false),saving=useRef(false);
 const recoveryUser=useRef<string|null>(null);
 const [ready,setReady]=useState(false),[busy,setBusy]=useState(false),[message,setMessage]=useState('');
 const [password,setPassword]=useState(''),[confirmation,setConfirmation]=useState('');
 useEffect(()=>{
   if(!initialized||attempted.current)return;
   attempted.current=true;
   if(error||error_description||typeof code!=='string'||!code||!supabase){
     setMessage('Lien de récupération invalide ou expiré. Demandez un nouveau lien.');return;
   }
   const client=supabase;
   void (async()=>{
     try{
       const {data,error:exchangeError}=await client.auth.exchangeCodeForSession(code);
       if(exchangeError||!data.session)throw Error('recovery_exchange_failed');
       if(Platform.OS==='web'&&typeof window!=='undefined'){
         const clean=new URL(window.location.href);clean.searchParams.delete('code');
         window.history.replaceState(window.history.state,'',clean.pathname+clean.search+clean.hash);
       }
       if(!await completeOAuthSession(data.session))throw Error('recovery_identity_failed');
       recoveryUser.current=data.session.user.id;setReady(true);
     }catch{setMessage('La récupération n’a pas pu être vérifiée. Demandez un nouveau lien depuis la connexion.');}
   })();
 },[initialized,code,error,error_description,completeOAuthSession]);
 const update=async()=>{
   if(!ready||saving.current)return;
   if(!supabase||!recoveryUser.current||user?.id!==recoveryUser.current){setReady(false);setMessage('La session de récupération a changé. Demandez un nouveau lien.');return;}
   if(password.length<12||password.length>128||password!==confirmation){setMessage('Les deux mots de passe doivent correspondre (12 à 128 caractères).');return;}
   saving.current=true;setBusy(true);setMessage('');
   try{
     const {data,error:identityError}=await supabase.auth.getUser();
     if(identityError||data.user?.id!==recoveryUser.current){setReady(false);throw Error('recovery_identity_changed');}
     const {error:updateError}=await supabase.auth.updateUser({password});
     if(updateError)throw updateError;
     setPassword('');setConfirmation('');setReady(false);recoveryUser.current=null;
     await signOut();router.replace('/login');
   }catch{setMessage('Le changement du mot de passe n’a pas pu être confirmé.');}
   finally{saving.current=false;setBusy(false);}
 };
 return <View style={{flex:1,padding:28,alignItems:'center',justifyContent:'center',backgroundColor:theme.background,gap:12}}>
   <Text style={{fontSize:23,fontWeight:'700',color:theme.foreground}}>Nouveau mot de passe</Text>
   {message?<Text accessibilityRole="alert" style={{color:theme.foreground,textAlign:'center'}}>{message}</Text>:null}
   {ready?<View style={{width:'100%',maxWidth:420,gap:12}}>
     <TextInput value={password} onChangeText={setPassword} secureTextEntry autoComplete="new-password" placeholder="Nouveau mot de passe" placeholderTextColor={theme.muted} style={{fontSize:16,padding:14,borderWidth:1,borderColor:theme.border,borderRadius:8,color:theme.foreground}}/>
     <TextInput value={confirmation} onChangeText={setConfirmation} secureTextEntry autoComplete="new-password" placeholder="Confirmer le mot de passe" placeholderTextColor={theme.muted} style={{fontSize:16,padding:14,borderWidth:1,borderColor:theme.border,borderRadius:8,color:theme.foreground}}/>
     <Pressable disabled={busy} accessibilityRole="button" onPress={()=>void update()} style={{padding:14,backgroundColor:'#CB245C',borderRadius:8,alignItems:'center',opacity:busy?.55:1}}>
       <Text style={{color:'#fff',fontWeight:'600'}}>{busy?'Enregistrement…':'Enregistrer le mot de passe'}</Text>
     </Pressable>
   </View>:!message?<ActivityIndicator color="#CB245C"/>:null}
   {!busy?<Pressable accessibilityRole="button" onPress={()=>router.replace('/login')}><Text style={{color:theme.muted,padding:12}}>Retour à la connexion</Text></Pressable>:null}
 </View>;
}
