import {MusicFolderCover} from './MusicFolderCover';
import React from 'react';
import {Text,View,useWindowDimensions} from 'react-native';
import {Ionicons} from '@expo/vector-icons';
import {MusicCassetteDraft} from './MusicCassetteDraft';
import type {MusicProject} from '@/domain/musicWorkspace';
export function MusicCollaborationSummary({project,count,albumTitle}:{project:MusicProject;count?:number;albumTitle?:string|null}){
 const {width}=useWindowDimensions();
 const size=Math.min(300,Math.max(180,width-56));
 const started=new Date(project.createdAt);
 return <View style={{width:size,alignSelf:'flex-start',borderRadius:12,overflow:'hidden'}}>
   {project.coverUrl||project.coverLocalId?<MusicFolderCover project={project} size={size}/>:<MusicCassetteDraft width={size} variant="tile"/>}
   <View pointerEvents="none" style={{position:'absolute',top:0,left:0,right:0,paddingHorizontal:13,paddingVertical:11,gap:5,backgroundColor:'rgba(38,30,30,.66)'}}>
    <Text numberOfLines={1} style={{color:'#fff',fontSize:15,fontWeight:'700'}}>{project.title}</Text>
    {albumTitle?<View style={{flexDirection:'row',alignItems:'center',gap:6}}><Ionicons name="disc-outline" size={14} color="#fff"/><Text numberOfLines={1} style={{color:'#fff',fontSize:12,flex:1}}>{albumTitle}</Text></View>:null}
    {count!==undefined&&count>1?<View style={{flexDirection:'row',alignItems:'center',gap:6}}><Ionicons name="people-outline" size={14} color="#fff"/><Text style={{fontSize:12,color:'#fff'}}>{count} participants</Text></View>:null}
    {Number.isFinite(started.getTime())?<View style={{flexDirection:'row',alignItems:'center',gap:6}}><Ionicons name="calendar-outline" size={14} color="#fff"/><Text style={{fontSize:12,color:'#fff'}}>Depuis le {started.toLocaleDateString('fr-FR')}</Text></View>:null}
   </View>
 </View>;
}
