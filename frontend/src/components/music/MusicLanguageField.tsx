import React,{useEffect,useRef,useState} from 'react';
import {Platform,Pressable,ScrollView,Text,TextInput,View} from 'react-native';
import {Ionicons} from '@expo/vector-icons';
import {useAppTheme} from '@/theme/AppTheme';
import {musicLanguageDisplay,musicLanguageOptions,searchMusicLanguages,uniqueMusicLanguage} from '@/domain/musicLanguages';

const languages=musicLanguageOptions();
/** One editable field, one result list. Only a confirmed or unambiguous language is persisted. */
export function MusicLanguageField({value,onChange,disabled=false}:{value:string;onChange:(value:string)=>void;disabled?:boolean}){
 const theme=useAppTheme();
 const input=useRef<React.ComponentRef<typeof TextInput>>(null),list=useRef<React.ComponentRef<typeof ScrollView>>(null),root=useRef<React.ComponentRef<typeof View>>(null);
 const previous=useRef(value),closing=useRef(false);
 const [open,setOpen]=useState(false),[query,setQuery]=useState(''),[typing,setTyping]=useState(false),[active,setActive]=useState(0);
 const matches=searchMusicLanguages(languages,typing?query:'');
 const options=matches.length?matches:query.trim()?[query.trim()]:[];
 const begin=()=>{
  if(open||disabled||closing.current)return;
  previous.current=value;setQuery(musicLanguageDisplay(value));setTyping(false);setActive(Math.max(0,languages.indexOf(musicLanguageDisplay(value))));setOpen(true);
 };
 const select=(choice:string)=>{
  closing.current=true;
  onChange(choice);setOpen(false);setTyping(false);setQuery('');input.current?.blur();
  closing.current=false;
 };
 const cancel=()=>{
  closing.current=true;onChange(previous.current);setOpen(false);setTyping(false);input.current?.blur();closing.current=false;
 };
 // Close on an actual outside click or focus transfer, never a timer.
 useEffect(()=>{
  if(!open||Platform.OS!=='web'||typeof document==='undefined')return;
  const dismiss=(event:Event)=>{
   const node=root.current as unknown as HTMLElement|null;
   if(!node||!(event.target instanceof Node)||node.contains(event.target))return;
   if(value)select(value);else cancel();
  };
  document.addEventListener('pointerdown',dismiss);
  document.addEventListener('focusin',dismiss);
  return()=>{document.removeEventListener('pointerdown',dismiss);document.removeEventListener('focusin',dismiss);};
 },[open,value]);
 const edit=(text:string)=>{
  setQuery(text);setTyping(true);setActive(0);list.current?.scrollTo({y:0,animated:false});
  onChange(uniqueMusicLanguage(languages,text)||'');
 };
 const key=(event:{nativeEvent:{key:string};preventDefault?:()=>void})=>{
  if(!open)return;
  const k=event.nativeEvent.key;
  if(k==='Escape'){event.preventDefault?.();cancel();}
  else if(k==='ArrowDown'||k==='ArrowUp'){
   event.preventDefault?.();const next=Math.max(0,Math.min(options.length-1,active+(k==='ArrowDown'?1:-1)));
   setActive(next);list.current?.scrollTo({y:Math.max(0,next*40-80),animated:false});
  }
 };
 return <View ref={root} style={{gap:7}}>
  <Text style={{color:theme.foreground,fontSize:12,fontWeight:'700'}}>Langue originale</Text>
  <View style={{borderWidth:1,borderColor:open?theme.accent:theme.border,backgroundColor:theme.surface,borderRadius:11,overflow:'hidden'}}>
   <View style={{flexDirection:'row',alignItems:'center',minHeight:44}}>
    <TextInput ref={input} value={open?query:musicLanguageDisplay(value)} editable={!disabled}
     accessibilityLabel="Langue originale" accessibilityState={{expanded:open}} selectTextOnFocus autoCorrect={false} autoCapitalize="none" maxLength={80}
     placeholder="Choisir une langue" placeholderTextColor={theme.muted}
     onFocus={begin} onChangeText={edit} onKeyPress={key}
     onSubmitEditing={()=>{if(open&&options[active])select(options[active]);}}
     blurOnSubmit={false}
     style={{flex:1,minWidth:0,paddingHorizontal:13,paddingVertical:11,color:theme.foreground,fontSize:14,...(Platform.OS==='web'?{outlineWidth:0}:{})}}/>
    <Pressable disabled={disabled} accessibilityRole="button" accessibilityLabel={open?'Fermer les langues':'Ouvrir les langues'} accessibilityState={{expanded:open}} onPress={()=>{if(open){if(value)select(value);else cancel();}else{begin();input.current?.focus();}}} style={{width:44,minHeight:44,alignItems:'center',justifyContent:'center'}}>
     <Ionicons name={open?'chevron-up':'chevron-down'} size={18} color={theme.muted}/>
    </Pressable>
   </View>
   {open?<ScrollView ref={list} nestedScrollEnabled keyboardShouldPersistTaps="always" style={{maxHeight:280}} contentContainerStyle={{paddingHorizontal:6,paddingBottom:6}}>
    {options.map((choice,index)=><Pressable key={choice} accessibilityRole="button" accessibilityState={{selected:index===active}} onPress={()=>select(choice)} style={({pressed})=>({minHeight:40,paddingHorizontal:12,borderRadius:7,justifyContent:'center',backgroundColor:pressed||index===active?(theme.dark?'#422D36':'#F8EAF0'):'transparent'})}>
     <Text style={{fontSize:14,color:index===active?theme.accent:theme.foreground}}>{choice}</Text>
    </Pressable>)}
   </ScrollView>:null}
  </View>
 </View>;
}
