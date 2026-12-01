import React,{useState} from 'react';
import {Modal,Pressable,View,Text,Platform,useWindowDimensions} from 'react-native';
import {Ionicons} from '@expo/vector-icons';
import {MessageIcon} from '@/icons/MessageIcon';
import {useApp} from '@/context/AppContext';
import {useAppTheme} from '@/theme/AppTheme';
import {personalFeatures,mobileShortcut,type ShortcutId} from '@/domain/personalShortcuts';
import {workspaceLayout} from '@/theme/workspaceLayout';
import {openPersonalFeature} from './openPersonalFeature';

/** Desktop: all six destinations. Touch layout: one pinned shortcut and all six in the menu. */
export function TopActions(_props:{showFire?:boolean}={}){
 const theme=useAppTheme();
 const {communication}=useApp();
 const {width}=useWindowDimensions();
 const desktop=Platform.OS==='web'&&workspaceLayout(width).desktop;
 const [expanded,setExpanded]=useState(false);
 const pinned=mobileShortcut(communication.shortcuts);
 const countFor=(id:ShortcutId)=>id==='notifications'?communication.feed.unread:id==='messages'?communication.messages.unread:0;
 const navigate=(id:ShortcutId)=>{setExpanded(false);openPersonalFeature(id);};
 const action=(id:ShortcutId,menu=false)=>{
  const feature=personalFeatures.find(f=>f.id===id)!;
  const count=countFor(id);
  return <Pressable key={id} accessibilityRole="button" accessibilityLabel={feature.title+(count?' ('+count+' non lues)':'')}
    onPress={()=>navigate(id)} style={menu?{minHeight:46,flexDirection:'row',alignItems:'center',gap:12,paddingHorizontal:13}:{width:desktop?36:43,height:44,alignItems:'center',justifyContent:'center'}}>
    {id==='messages'?<MessageIcon size={22} color={theme.foreground}/>:<Ionicons name={feature.icon} size={22} color={theme.foreground}/>}
    {menu?<Text style={{color:theme.foreground,fontSize:13,flex:1}}>{feature.title}</Text>:null}
    {count>0?<View style={{...(menu?{}:{position:'absolute' as const,top:3,right:0}),minWidth:16,height:16,paddingHorizontal:3,borderRadius:8,backgroundColor:'#CB245C',alignItems:'center',justifyContent:'center'}}><Text style={{fontSize:10,fontWeight:'700',color:'#fff'}}>{count>99?'99+':count}</Text></View>:null}
  </Pressable>;
 };
 const hiddenUnread=personalFeatures.filter(f=>f.id!==pinned).reduce((sum,f)=>sum+countFor(f.id),0);
 return <View style={{flexDirection:'row',alignItems:'center',gap:2}}>
  {desktop?personalFeatures.map(f=>action(f.id)):<>{action(pinned)}
   <Pressable accessibilityRole="button" accessibilityLabel="Espace personnel — tous les raccourcis" accessibilityState={{expanded}} onPress={()=>setExpanded(true)} style={{width:43,height:44,alignItems:'center',justifyContent:'center'}}>
    <Ionicons name="ellipsis-horizontal" size={24} color={theme.foreground}/>
    {hiddenUnread>0?<View style={{position:'absolute',top:3,right:3,width:8,height:8,borderRadius:4,backgroundColor:'#CB245C'}}/>:null}
   </Pressable>
   <Modal visible={expanded&&!desktop} transparent animationType="fade" onRequestClose={()=>setExpanded(false)}>
    <View style={{flex:1,alignItems:'flex-end',paddingTop:58,paddingRight:12}}>
     <Pressable accessibilityLabel="Fermer le menu" onPress={()=>setExpanded(false)} style={{position:'absolute',top:0,bottom:0,left:0,right:0,backgroundColor:'rgba(0,0,0,.14)'}}/>
     <View accessibilityLabel="Espace personnel" style={{width:220,maxWidth:'90%',backgroundColor:theme.surface,borderColor:theme.border,borderWidth:1,borderRadius:14,paddingVertical:6,elevation:6,shadowColor:'#000',shadowOpacity:.12,shadowRadius:8}}>
      {personalFeatures.map(f=>action(f.id,true))}
     </View>
    </View>
   </Modal>
  </>}
 </View>;
}
