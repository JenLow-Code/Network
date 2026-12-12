import React,{useState} from 'react';
import {Pressable,Text,View} from 'react-native';
import {Ionicons} from '@expo/vector-icons';
import {useAppTheme} from '@/theme/AppTheme';
import {keyTonicLabel,musicKeyLabel} from '@/domain/musicTonality';
import type {MusicKey,MusicTonality} from '@/domain/musicTonality';

const PINK='#CB245C';
type Props={value?:MusicTonality;estimated?:MusicKey|null;disabled?:boolean;
  canTranspose?:boolean;allowEstimatedTranspose?:boolean;unavailableReason?:string;
  onDeclare:(key:MusicKey)=>void;onTranspose:(key:MusicKey)=>void;onRestore:()=>void};

export function MusicTonalityControl({value,estimated,disabled=false,canTranspose=true,
  allowEstimatedTranspose=false,unavailableReason,onDeclare,onTranspose,onRestore}:Props){
  const theme=useAppTheme();
  const [open,setOpen]=useState<'source'|'target'|null>(null);
  const [mode,setMode]=useState<MusicKey['mode']>('major');
  const current=value?.key;
  const source=current??(allowEstimatedTranspose?estimated??undefined:undefined);
  const button=(label:string,action:()=>void,active=false,blocked=false)=>
    <Pressable key={label} accessibilityRole="button" disabled={disabled||blocked}
      accessibilityState={{selected:active,disabled:disabled||blocked}}
      onPress={action} style={{minHeight:39,borderWidth:1,
        borderColor:active?PINK:theme.border,backgroundColor:active?PINK:theme.surface,
        borderRadius:9,paddingHorizontal:11,justifyContent:'center',opacity:disabled||blocked?.45:1}}>
      <Text style={{fontSize:12,fontWeight:active?'700':'500',color:active?'#fff':theme.foreground}}>{label}</Text>
    </Pressable>;
  const choose=(key:MusicKey)=>{
    if(open==='target')onTranspose(key);else onDeclare(key);
    setOpen(null);
  };
  return <View style={{gap:8}}>
    <View style={{flexDirection:'row',alignItems:'center',gap:7,flexWrap:'wrap'}}>
      <Text style={{fontSize:13,fontWeight:'700',color:theme.foreground}}>Tonalité</Text>
      <Pressable accessibilityRole="button" accessibilityLabel="Définir la tonalité actuelle"
        accessibilityState={{expanded:open==='source'}} disabled={disabled}
        onPress={()=>{setMode(current?.mode||estimated?.mode||'major');setOpen(open==='source'?null:'source');}}
        style={{minHeight:39,flexDirection:'row',alignItems:'center',gap:7,paddingHorizontal:10,
          borderWidth:1,borderColor:theme.border,borderRadius:9,opacity:disabled?.45:1}}>
        <Text style={{fontSize:12,color:theme.foreground}}>{current?musicKeyLabel(current):estimated?'≈ '+musicKeyLabel(estimated):'—'}</Text>
        <Ionicons name="chevron-down" size={14} color={theme.muted}/>
      </Pressable>
      {!current&&estimated?button('Confirmer',()=>onDeclare(estimated)):null}
      {button('Transposer',()=>{if(!source)return;setMode(source.mode);setOpen(open==='target'?null:'target');},open==='target',!source||!canTranspose)}
      {value?.semitones?button('Tonalité originale',()=>{onRestore();setOpen(null);},false,!canTranspose):null}
    </View>
    {open==='source'&&!disabled?<View style={{flexDirection:'row',gap:6}}>
      {button('Majeur',()=>setMode('major'),mode==='major')}
      {button('Mineur',()=>setMode('minor'),mode==='minor')}
    </View>:null}
    {open&&!disabled&&(open==='source'||canTranspose&&source)?<View style={{flexDirection:'row',gap:6,flexWrap:'wrap'}}>
      {Array.from({length:12},(_,tonic)=>button(keyTonicLabel(tonic,mode),
        ()=>choose({tonic,mode}),current?.tonic===tonic&&current.mode===mode))}
    </View>:null}
    {!canTranspose&&unavailableReason?<Text style={{fontSize:11,color:theme.muted}}>{unavailableReason}</Text>:null}
  </View>;
}
