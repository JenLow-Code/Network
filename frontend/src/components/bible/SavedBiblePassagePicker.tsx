import React,{useState} from 'react';
import {Pressable,Text,View} from 'react-native';
import {useAppTheme} from '@/theme/AppTheme';
import {useApp} from '@/context/AppContext';
import {BIBLE_EDITION,bibleBookName,type BiblePassage} from '@/domain/bibleLibrary';
import {ProfileMarkedVerses,markedVerseLocation} from '@/components/profile/ProfileMarkedVerses';
import BiblePassagePicker from './BiblePassagePicker';

/** Select an existing account bookmark or browse the same Bible reader. */
export default function SavedBiblePassagePicker({onSelect,selectedPassage}:{
 onSelect:(passage:BiblePassage,edition:string)=>void;
 selectedPassage?:BiblePassage|null;
}){
 const theme=useAppTheme();
 const {markedBibleVerses}=useApp();
 const [tab,setTab]=useState<'marked'|'bible'>('marked');
 const hasMarked=markedBibleVerses.length>0;
 return <View style={{gap:10}}>
   {hasMarked?<View style={{flexDirection:'row',gap:12}}>
     {(['marked','bible'] as const).map(value=><Pressable key={value}
       accessibilityRole="button" accessibilityState={{selected:tab===value}}
       onPress={()=>setTab(value)}
       style={{paddingVertical:8,borderBottomWidth:tab===value?2:0,borderColor:theme.accent}}>
       <Text style={{color:tab===value?theme.accent:theme.muted,fontWeight:'600'}}>
         {value==='marked'?'Versets marqués':'Bible'}
       </Text>
     </Pressable>)}
   </View>:null}
   {tab==='marked'&&hasMarked?<ProfileMarkedVerses onOpen={verse=>{
     const location=markedVerseLocation(verse);
     if(!location.book||!location.chapter||!location.verse){setTab('bible');return;}
     onSelect({bookCode:location.book,bookName:bibleBookName(location.book),
       chapter:Number(location.chapter),verse:Number(location.verse),text:verse.text},verse.edition);
   }}/>:<BiblePassagePicker compact showHeading={false} showHint={false}
     selectedPassage={selectedPassage} onSelect={verse=>onSelect(verse,BIBLE_EDITION)}/>}
 </View>;
}
