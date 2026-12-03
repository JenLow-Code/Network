import React,{useState} from 'react';
import {Pressable,Text,View} from 'react-native';
import {Ionicons} from '@expo/vector-icons';
import {useAppTheme} from '@/theme/AppTheme';
import BiblePassagePicker from '@/components/bible/BiblePassagePicker';
import type {BiblePassage} from '@/domain/bibleLibrary';

/** Optional private song reference, using the existing Bible reader. */
export function MusicBibleReference({passage,onChange}:{passage?:BiblePassage;onChange?:(value: BiblePassage|undefined)=>void}){
 const theme=useAppTheme(),[open,setOpen]=useState(false);
 if(!passage&&!onChange)return null;
 return <View style={{gap:8}}>
  {passage?<View style={{gap:5}}>
   <View style={{flexDirection:'row',alignItems:'center',gap:9}}>
    <Ionicons name="book-outline" size={18} color={theme.accent}/>
    <Text style={{flex:1,fontSize:13,fontWeight:'600',color:theme.foreground}}>{passage.bookName} {passage.chapter}:{passage.verse}</Text>
    {onChange?<><Pressable accessibilityRole="button" accessibilityLabel="Changer le verset" onPress={()=>setOpen(!open)} style={{padding:8}}><Ionicons name="pencil-outline" size={18} color={theme.muted}/></Pressable><Pressable accessibilityRole="button" accessibilityLabel="Retirer le verset" onPress={()=>{onChange(undefined);setOpen(false);}} style={{padding:8}}><Ionicons name="close" size={19} color={theme.muted}/></Pressable></>:null}
   </View>
   <Text style={{fontSize:14,lineHeight:22,color:theme.foreground,fontFamily:'serif'}}>{passage.text}</Text>
  </View>:<Pressable accessibilityRole="button" accessibilityState={{expanded:open}} onPress={()=>setOpen(!open)} style={{minHeight:44,flexDirection:'row',alignItems:'center',gap:8}}>
   <Ionicons name="book-outline" size={20} color={theme.accent}/><Text style={{flex:1,color:theme.accent,fontSize:13,fontWeight:'600'}}>Ajouter un verset biblique</Text><Ionicons name={open?'chevron-up':'add-circle-outline'} size={21} color={theme.accent}/>
  </Pressable>}
  {open&&onChange?<BiblePassagePicker compact showHeading={false} showHint={false} selectedPassage={passage} onSelect={v=>{onChange(v);setOpen(false);}}/>:null}
 </View>;
}
