import {Text} from '@/i18n/LocalizedText';
import React,{useState} from 'react';
import {ActivityIndicator,Pressable,ScrollView,View,useWindowDimensions} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {Ionicons} from '@expo/vector-icons';
import {router,useLocalSearchParams} from 'expo-router';
import {InlineProfileField} from '@/components/profile/InlineProfileField';
import {EditableProfileAvatar} from '@/components/profile/EditableProfileAvatar';
import {Nav} from '@/components/navigation/Nav';
import {PageHeader} from '@/components/navigation/PageHeader';
import {useApp} from '@/context/AppContext';
import {useAuth} from '@/context/AuthProvider';
import {useAppTheme} from '@/theme/AppTheme';
import {useLocale} from '@/i18n/locale';
import {workspaceCanvas,workspaceLayout} from '@/theme/workspaceLayout';
import {ProfileTalents} from '@/components/profile/ProfileTalents';
import {ProfilePublications} from '@/components/profile/ProfilePublications';
import {MusicLibrary} from '@/components/profile/ProfileMusic';
import {Prayers} from '@/components/profile/ProfilePrayers';
import {ProfileMarkedVerses} from '@/components/profile/ProfileMarkedVerses';
import {Settings} from '@/components/profile/ProfileSettings';

const personal=[
  {id:'music',title:'Ma musique',subtitle:'Ma bibliothèque musicale',icon:'musical-note-outline',color:'#7364A6'},
  {id:'bible',title:'Ma Bible',subtitle:'Lire, étudier et méditer',icon:'book-outline',color:'#B88962'},
  {id:'prayers',title:'Mes prières',subtitle:'Mon cheminement spirituel',icon:'heart-outline',color:'#C83D77'},
  {id:'fire',title:'Ma Fire List',subtitle:'Retrouver mes inspirations',icon:'flame-outline',color:'#CB245C'},
] as const;
type Field='name'|'bio'|'church';
export default function Profile(){
  const app=useApp(),auth=useAuth(),theme=useAppTheme(),{t}=useLocale();
  const {width}=useWindowDimensions(),ws=workspaceLayout(width);
  const {section}=useLocalSearchParams<{section?:string}>();
  const [canvasWidth,setCanvasWidth]=useState(0);
  const contentWidth=canvasWidth||Math.max(100,Math.min(ws.maxWidth??width,width-(ws.desktop?236:0))-ws.contentGutter-ws.gutter);
  const [signingOut,setSigningOut]=useState(false);
  const signOut=async()=>{if(signingOut)return;setSigningOut(true);try{await auth.signOut();}finally{setSigningOut(false);}};
  const field=(key:Field,label:string,placeholder:string,size:number,bold=false)=>(
    <InlineProfileField key={key} value={app[key]} label={label} placeholder={placeholder} size={size}
      bold={bold} multiline={key==='bio'} required={key==='name'} onSave={value=>app.edit({[key]:value})}/>
  );
  const open=(id:string)=>{
    if(id==='music')router.push('/music-library');
    else if(id==='fire')router.push('/fire');
    else router.push({pathname:'/profile',params:{section:id}});
  };
  const detail=section==='music'||section==='bible'||section==='prayers'||section==='settings'||section==='publications';
  const title=section==='settings'?'Paramètres du compte':section==='publications'?'Mes publications':personal.find(p=>p.id===section)?.title||'Mon profil';
  return <SafeAreaView style={{flex:1,backgroundColor:theme.background}}>
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{...workspaceCanvas(width),paddingTop:12,paddingBottom:ws.desktop?100:75,gap:16}}>
      <PageHeader title={detail?title:'Mon profil'}/>
      <View onLayout={e=>setCanvasWidth(e.nativeEvent.layout.width)} style={{gap:16}}>
        {detail?<View style={{gap:16}}>
          {section==='music'?<MusicLibrary embedded contentWidth={contentWidth}/>:null}
          {section==='prayers'?<Prayers/>:null}
          {section==='bible'?<>
            <Pressable onPress={()=>router.push('/bible-library')} accessibilityRole="button" style={{flexDirection:'row',alignItems:'center',gap:10,padding:14,borderWidth:1,borderColor:theme.border,borderRadius:10}}>
              <Ionicons name="book-outline" size={23} color="#B88962"/><Text style={{flex:1,fontSize:15,fontWeight:'600',color:theme.foreground}}>Lire la Bible</Text><Ionicons name="chevron-forward" size={17} color={theme.muted}/>
            </Pressable><ProfileMarkedVerses/>
          </>:null}
          {section==='publications'?<ProfilePublications contentWidth={contentWidth}/>:null}
          {section==='settings'?<>
            <Settings/>
            <Pressable accessibilityRole="button" accessibilityLabel={t('logout')} accessibilityState={{disabled:signingOut,busy:signingOut}} disabled={signingOut} onPress={()=>void signOut()} style={{minHeight:44,alignItems:'center',justifyContent:'center',flexDirection:'row',gap:8}}>
              {signingOut?<ActivityIndicator size="small" color={theme.muted}/>:<Ionicons name="log-out-outline" size={20} color={theme.foreground}/>}<Text style={{fontSize:14,color:theme.foreground,fontWeight:'600'}}>{t('logout')}</Text>
            </Pressable>
          </>:null}
        </View>:<>
          <View style={{alignItems:'center',gap:5,marginTop:8}}>
            <EditableProfileAvatar/>
            {field('name','Mon nom','À compléter',26,true)}
            {field('bio','Ma présentation','Ajouter une présentation',14)}
            {field('church','Mon église','Ajouter mon église',12)}
          </View>
          <ProfileTalents key={section==='talents'?'manage':'overview'} contentWidth={contentWidth} initiallyManaging={section==='talents'}/>
          <Pressable onPress={()=>router.push('/profile-preview')} accessibilityRole="button" style={{alignSelf:'center',minHeight:40,paddingHorizontal:14,borderWidth:1,borderColor:theme.border,borderRadius:22,flexDirection:'row',alignItems:'center',gap:8}}>
            <Ionicons name="eye-outline" size={17} color={theme.foreground}/><Text style={{fontSize:13,fontWeight:'600',color:theme.foreground}}>Voir mon profil public</Text><Ionicons name="chevron-forward" size={13} color={theme.muted}/>
          </Pressable>
          <View style={{borderTopWidth:1,borderColor:theme.border,paddingTop:17,gap:12,marginTop:5}}>
            <Text accessibilityRole="header" style={{fontSize:20,fontWeight:'700',color:theme.foreground}}>Mon espace personnel</Text>
            <View style={{flexDirection:'row',flexWrap:'wrap',gap:10}}>
              {personal.map(item=><Pressable key={item.id} onPress={()=>open(item.id)} accessibilityRole="button" accessibilityLabel={item.title}
                style={{width:Math.floor((contentWidth-(contentWidth>=850?30:10))/(contentWidth>=850?4:2)),minHeight:108,padding:12,borderWidth:1,borderColor:theme.border,borderRadius:12,backgroundColor:theme.surface,gap:8}}>
                <View style={{flexDirection:'row',justifyContent:'space-between',alignItems:'center'}}>
                  <View style={{width:38,height:38,borderRadius:11,backgroundColor:theme.background,justifyContent:'center',alignItems:'center'}}><Ionicons name={item.icon} size={21} color={item.color}/></View>
                  <Ionicons name="chevron-forward-outline" size={17} color={theme.muted}/>
                </View>
                <View style={{gap:4}}><Text style={{fontSize:14,fontWeight:'700',color:theme.foreground}}>{item.title}</Text><Text style={{fontSize:11,color:theme.muted}}>{item.subtitle}</Text></View>
              </Pressable>)}
            </View>
          </View>
          <Pressable onPress={()=>router.push('/space')} accessibilityRole="button" style={{flexDirection:'row',alignItems:'center',gap:10,paddingVertical:10}}><Ionicons name="chatbubble-outline" size={18} color={theme.muted}/><Text style={{flex:1,fontSize:13,color:theme.muted}}>Mes messages</Text><Ionicons name="chevron-forward" size={15} color={theme.muted}/></Pressable>
          <Pressable onPress={()=>open('settings')} accessibilityRole="button" style={{marginTop:12,borderTopWidth:1,borderColor:theme.border,paddingVertical:17,flexDirection:'row',alignItems:'center',gap:10}}>
            <Text style={{flex:1,fontSize:13,color:theme.muted}}>Paramètres du compte</Text><Ionicons name="settings-outline" size={18} color={theme.muted}/>
          </Pressable>
        </>}
      </View>
    </ScrollView><Nav/>
  </SafeAreaView>;
}
