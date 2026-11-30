import React,{useEffect,useRef,useState} from 'react';
import {ActivityIndicator,Pressable,Text,TextInput,View} from 'react-native';
import {Ionicons} from '@expo/vector-icons';
import {useAppTheme} from '@/theme/AppTheme';

type Props={value:string;label:string;placeholder:string;size:number;bold?:boolean;multiline?:boolean;required?:boolean;onSave:(value:string)=>Promise<boolean>};
/** Keep editing in the identity header. Debounce writes, flush on blur/Enter and retain failed drafts. */
export function InlineProfileField({value,label,placeholder,size,bold=false,multiline=false,required=false,onSave}:Props){
 const theme=useAppTheme();
 const [editing,setEditing]=useState(false),[draft,setDraft]=useState(value),[busy,setBusy]=useState(false),[error,setError]=useState(false);
 const latest=useRef(value),confirmed=useRef(value),focused=useRef(false),running=useRef(false),queued=useRef(false);
 const timer=useRef<ReturnType<typeof setTimeout>|null>(null);
 const saveRef=useRef(onSave);saveRef.current=onSave;
 const mounted=useRef(true);
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;if(timer.current)clearTimeout(timer.current);};},[]);
 useEffect(()=>{if(!editing){latest.current=value;confirmed.current=value;setDraft(value);}},[value,editing]);
 const clear=()=>{if(timer.current){clearTimeout(timer.current);timer.current=null;}};
 const flush=async()=>{
   clear();
   if(running.current){queued.current=true;return;}
   const next=latest.current.trim();
   if(required&&next.length<2){if(mounted.current)setError(true);return;}
   if(next===confirmed.current){if(!focused.current&&mounted.current){setEditing(false);setError(false);}return;}
   running.current=true;if(mounted.current){setBusy(true);setError(false);}
   let ok=false;
   try{ok=await saveRef.current(next);}catch{}
   if(ok)confirmed.current=next;
   if(mounted.current){
     setBusy(false);setError(!ok);
     if(ok&&!focused.current&&latest.current.trim()===next)setEditing(false);
   }
   running.current=false;
   if(queued.current){queued.current=false;if(mounted.current&&latest.current.trim()!==next)void flush();}
 };
 const change=(next:string)=>{latest.current=next;setDraft(next);setError(false);clear();timer.current=setTimeout(()=>void flush(),850);};
 const close=()=>{focused.current=false;void flush();};
 return <View style={{alignItems:'center',maxWidth:440,width:'100%'}}>
  {editing?<View style={{flexDirection:'row',alignItems:'center',gap:4,width:'100%'}}>
    <TextInput autoFocus accessibilityLabel={label} value={draft} onChangeText={change} onFocus={()=>{focused.current=true;}} onBlur={close}
      multiline={multiline} returnKeyType={multiline?'default':'done'} onSubmitEditing={multiline?undefined:close}
      maxLength={multiline?2000:required?100:160}
      style={{flex:1,fontSize:size,fontWeight:bold?'700':'400',color:theme.foreground,textAlign:'center',borderBottomWidth:1,borderColor:theme.border,paddingVertical:4}}/>
    {busy?<ActivityIndicator size="small" color={theme.muted}/>:null}
    {error?<Pressable onPress={()=>void flush()} accessibilityRole="button" accessibilityLabel="Réessayer l’enregistrement" style={{padding:8}}><Ionicons name="refresh-outline" size={18} color="#CB245C"/></Pressable>:null}
  </View>:<Pressable onPress={()=>{latest.current=value;confirmed.current=value;setDraft(value);focused.current=true;setEditing(true);setError(false);}} accessibilityRole="button" accessibilityLabel={'Modifier : '+label} style={{minHeight:30,flexDirection:'row',alignItems:'center',justifyContent:'center',gap:6,maxWidth:'100%'}}>
    <Text style={{flexShrink:1,fontSize:size,fontWeight:bold?'700':'400',color:bold?theme.foreground:theme.muted,textAlign:'center'}}>{value||placeholder}</Text>
    <Ionicons name="pencil-outline" size={12} color={theme.muted}/>
  </Pressable>}
  {error?<Text accessibilityRole="alert" style={{fontSize:11,color:'#CB245C',textAlign:'center'}}>{required&&draft.trim().length<2?'Indique au moins deux caractères.':'Enregistrement non confirmé. Réessaie.'}</Text>:null}
 </View>;
}
