import React,{useState} from 'react';
import {Modal,Pressable,ScrollView,Text,View} from 'react-native';
import {Ionicons} from '@expo/vector-icons';
import {useAppTheme} from '@/theme/AppTheme';
import BiblePassagePicker from '@/components/bible/BiblePassagePicker';
import {bibleBookName,type BiblePassage} from '@/domain/bibleLibrary';
import {useApp} from '@/context/AppContext';
import {ProfileMarkedVerses,markedVerseLocation} from '@/components/profile/ProfileMarkedVerses';

/** Optional private song reference, using the existing Bible reader. */
export function MusicBibleReference({passage,onChange,compactAction=false}:{passage?:BiblePassage;onChange?:(value: BiblePassage|undefined)=>void;compactAction?:boolean}){
 const theme=useAppTheme(),[open,setOpen]=useState(false);
 const {markedBibleVerses}=useApp();
 const [tab,setTab]=useState<'marked'|'bible'>('marked');
 if(!passage&&!onChange)return null;
 const picker=onChange?<View style={{gap:10}}>
   {markedBibleVerses.length?<View style={{flexDirection:'row',gap:12}}>
    {(['marked','bible'] as const).map(value=><Pressable key={value} accessibilityRole="button" accessibilityState={{selected:tab===value}} onPress={()=>setTab(value)} style={{paddingVertical:8,borderBottomWidth:tab===value?2:0,borderColor:theme.accent}}><Text style={{color:tab===value?theme.accent:theme.muted,fontWeight:'600'}}>{value==='marked'?'Versets marqués':'Bible'}</Text></Pressable>)}
   </View>:null}
   {tab==='marked'&&markedBibleVerses.length?<ProfileMarkedVerses onOpen={verse=>{
    const location=markedVerseLocation(verse);
    if(!location.book||!location.chapter||!location.verse){setTab('bible');return;}
    onChange({bookCode:location.book,bookName:bibleBookName(location.book),chapter:Number(location.chapter),verse:Number(location.verse),text:verse.text});setOpen(false);
   }}/>:<BiblePassagePicker compact showHeading={false} showHint={false} selectedPassage={passage} onSelect={v=>{onChange(v);setOpen(false);}}/>}
  </View>:null;
 if(compactAction&&onChange)return <View style={{flexDirection:'row',alignItems:'center',gap:4,minHeight:40}}>
  <Pressable onPress={()=>setOpen(true)} accessibilityRole="button" accessibilityLabel={passage?'Changer le verset':'Ajouter un verset biblique'} style={{minHeight:40,flexDirection:'row',alignItems:'center',gap:8,paddingRight:8}}>
   <Ionicons name="book-outline" size={23} color={theme.accent}/>
   {passage?<Text numberOfLines={1} style={{fontSize:13,color:theme.foreground,flexShrink:1}}>{passage.bookName} {passage.chapter}:{passage.verse}</Text>:null}
  </Pressable>
  {passage?<Pressable accessibilityRole="button" accessibilityLabel="Retirer le verset" onPress={()=>onChange(undefined)} style={{padding:8}}><Ionicons name="close" size={18} color={theme.muted}/></Pressable>:null}
  <Modal visible={open} transparent animationType="fade" onRequestClose={()=>setOpen(false)}>
   <View style={{flex:1,justifyContent:'center',padding:16,backgroundColor:'rgba(0,0,0,.45)'}}>
    <View style={{width:'100%',maxWidth:620,maxHeight:'85%',alignSelf:'center',backgroundColor:theme.surface,borderRadius:14,padding:16,gap:8}}>
     <Pressable accessibilityRole="button" accessibilityLabel="Fermer" onPress={()=>setOpen(false)} style={{alignSelf:'flex-end',padding:6}}><Ionicons name="close" size={24} color={theme.foreground}/></Pressable>
     <ScrollView keyboardShouldPersistTaps="handled">{picker}</ScrollView>
    </View>
   </View>
  </Modal>
 </View>;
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
  {open?picker:null}
 </View>;
}
