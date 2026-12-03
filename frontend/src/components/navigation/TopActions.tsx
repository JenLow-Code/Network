import React,{useEffect,useState} from 'react';
import {BlurView} from 'expo-blur';
import {Platform,StyleSheet,Pressable,View,Text} from 'react-native';
import {Ionicons} from '@expo/vector-icons';
import {usePathname} from 'expo-router';
import {PrayerIcon} from '@/icons/PrayerIcon';
import {MessageIcon} from '@/icons/MessageIcon';
import {useApp} from '@/context/AppContext';
import {useAppTheme} from '@/theme/AppTheme';
import {personalFeatures,mobileShortcut,mobileOverflowFeatures,type ShortcutId} from '@/domain/personalShortcuts';
import {openPersonalFeature} from './openPersonalFeature';

/** All screen sizes share one personalized shortcut and a non-modal column of five unpinned icons. */
export function TopActions(_props:{showFire?:boolean}={}){
 const theme=useAppTheme();
 const {communication}=useApp();
 const pathname=usePathname();
 const [expanded,setExpanded]=useState(false);
 const [hovered,setHovered]=useState<ShortcutId|'menu'|null>(null);
 const [focused,setFocused]=useState<ShortcutId|'menu'|null>(null);
 const ink=(id:ShortcutId|'menu')=>hovered===id||focused===id?theme.accent:theme.foreground;
 const interaction=(id:ShortcutId|'menu')=>({onHoverIn:()=>setHovered(id),onHoverOut:()=>setHovered(v=>v===id?null:v),onFocus:()=>setFocused(id),onBlur:()=>setFocused(v=>v===id?null:v)});
 const pinned=mobileShortcut(communication.shortcuts);
 const overflow=mobileOverflowFeatures(communication.shortcuts);
 useEffect(()=>{setExpanded(false);setHovered(null);setFocused(null);},[pathname,pinned]);
 const countFor=(id:ShortcutId)=>id==='notifications'?communication.feed.unread:id==='messages'?communication.messages.unread:0;
 const navigate=(id:ShortcutId)=>{setExpanded(false);openPersonalFeature(id);};
 const action=(id:ShortcutId,overflowItem=false)=>{
  const feature=personalFeatures.find(f=>f.id===id)!;
  const count=countFor(id);
  const iconColor=overflowItem?(hovered===id||focused===id?(theme.dark?'#FFB7D5':'#821344'):theme.accent):ink(id);
  return <Pressable key={id} accessibilityRole="button" accessibilityLabel={feature.title+(count?' ('+count+' non lues)':'')}
    {...interaction(id)} onPress={()=>navigate(id)} style={{width:43,height:44,alignItems:'center',justifyContent:'center',backgroundColor:'transparent'}}>
    {id==='messages'&&!overflowItem?<MessageIcon size={22} color={iconColor}/>:id==='prayers'?<PrayerIcon size={22} color={iconColor}/>:<Ionicons name={feature.icon} size={22} color={iconColor}/>}
    {count>0?<View style={{position:'absolute',top:1,right:0,minWidth:16,height:16,paddingHorizontal:3,borderRadius:8,backgroundColor:'#CB245C',alignItems:'center',justifyContent:'center'}}><Text style={{fontSize:10,fontWeight:'700',color:'#fff'}}>{count>99?'99+':count}</Text></View>:null}
  </Pressable>;
 };
 const hiddenUnread=overflow.reduce((sum,f)=>sum+countFor(f.id),0);
 return <View style={{flexDirection:'row',alignItems:'center',gap:2,position:'relative',zIndex:1000,overflow:'visible'}}>
  {action(pinned)}
   <Pressable accessibilityRole="button" accessibilityLabel={expanded?'Fermer les raccourcis':'Afficher les autres raccourcis'} accessibilityState={{expanded}} {...interaction('menu')} onPress={()=>{setExpanded(v=>!v);setHovered(null);}} style={{width:43,height:44,alignItems:'center',justifyContent:'center'}}>
    <Ionicons name="ellipsis-horizontal" size={24} color={ink('menu')}/>
    {hiddenUnread>0?<View style={{position:'absolute',top:3,right:3,width:8,height:8,borderRadius:4,backgroundColor:'#CB245C'}}/>:null}
   </Pressable>
   {expanded?<View pointerEvents="box-none" accessibilityLabel="Autres raccourcis" style={{position:'absolute',top:44,right:0,width:43,alignItems:'center',gap:0,zIndex:1001,overflow:'visible'}}>
    <View pointerEvents="none" style={[StyleSheet.absoluteFill,{overflow:'hidden',backgroundColor:theme.dark?'rgba(26,24,27,.20)':'rgba(250,247,240,.20)'}]}>{Platform.OS==='web'||Platform.OS==='ios'?<BlurView intensity={22} tint={theme.dark?'dark':'light'} style={StyleSheet.absoluteFill}/>:null}</View>
    {overflow.map(f=>action(f.id,true))}
   </View>:null}
 </View>;
}
