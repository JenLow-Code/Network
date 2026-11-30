import {Text,TextInput} from '@/i18n/LocalizedText';
import React,{useRef,useState} from 'react';
import {ActivityIndicator,Image,Pressable,ScrollView,View,useWindowDimensions} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {Ionicons} from '@expo/vector-icons';
import {router,useLocalSearchParams} from 'expo-router';
import {Avatar} from '@/components/ui/Avatar';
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
  {id:'music',title:'Ma musique',subtitle:'Créer et collaborer',icon:'musical-note-outline',color:'#7364A6'},
  {id:'bible',title:'Ma Bible',subtitle:'Lire, étudier et méditer',icon:'book-outline',color:'#B88962'},
  {id:'prayers',title:'Mes prières',subtitle:'Mon cheminement spirituel',icon:'heart-outline',color:'#C83D77'},
  {id:'fire',title:'Ma Fire List',subtitle:'Retrouver mes inspirations',icon:'flame-outline',color:'#CB245C'},
] as const;
type Field='name'|'bio'|'church'|'city';
export default function Profile(){
  const app=useApp(),auth=useAuth(),theme=useAppTheme(),{t}=useLocale();
  const {width}=useWindowDimensions(),ws=workspaceLayout(width);
  const {section}=useLocalSearchParams<{section?:string}>();
  const [canvasWidth,setCanvasWidth]=useState(0);
  const contentWidth=canvasWidth||Math.max(100,Math.min(ws.maxWidth??width,width-(ws.desktop?236:0))-ws.contentGutter-ws.gutter);
  const [edit,setEdit]=useState<Field|null>(null),[draft,setDraft]=useState(''),[saving,setSaving]=useState(false);
  const saveLock=useRef(false);
  const [signingOut,setSigningOut]=useState(false);
  const start=(key:Field)=>{if(saveLock.current)return;setDraft(app[key]||'');setEdit(key);};
  const save=async()=>{
    if(!edit||saveLock.current||(edit==='name'&&!draft.trim()))return;
    if(draft.trim()===app[edit]){setEdit(null);return;}
    saveLock.current=true;setSaving(true);
    try{if(await app.edit({[edit]:draft.trim()}))setEdit(null);}
    finally{saveLock.current=false;setSaving(false);}
  };
  const signOut=async()=>{if(signingOut)return;setSigningOut(true);try{await auth.signOut();}finally{setSigningOut(false);}};
  const field=(key:Field,label:string,placeholder:string,size:number,bold=false)=>(
    edit===key?<View style={{flexDirection:'row',alignItems:'center',gap:4,width:'100%',maxWidth:440,justifyContent:'center'}}>
      <TextInput autoFocus value={draft} onChangeText={setDraft} editable={!saving} accessibilityLabel={label}
        multiline={key==='bio'} returnKeyType={key==='bio'?'default':'done'} onSubmitEditing={key==='bio'?undefined:()=>void save()}
        style={{flex:1,minWidth:80,fontSize:size,fontWeight:bold?'700':'400',color:theme.foreground,borderBottomWidth:1,borderColor:theme.border,paddingVertical:4,textAlign:'center'}}/>
      <Pressable onPress={()=>void save()} disabled={saving||(key==='name'&&!draft.trim())} accessibilityRole="button" accessibilityLabel={'Enregistrer : '+label} style={{width:44,height:44,alignItems:'center',justifyContent:'center'}}>
        {saving?<ActivityIndicator size="small" color={theme.muted}/>:<Ionicons name="checkmark" size={20} color={theme.foreground}/>}
      </Pressable>
      <Pressable onPress={()=>setEdit(null)} disabled={saving} accessibilityRole="button" accessibilityLabel="Annuler" style={{width:44,height:44,alignItems:'center',justifyContent:'center'}}><Ionicons name="close-outline" size={20} color={theme.muted}/></Pressable>
    </View>:<Pressable onPress={()=>start(key)} accessibilityRole="button" accessibilityLabel={'Modifier : '+label} style={{maxWidth:440,minHeight:26,justifyContent:'center'}}>
      <Text style={{fontSize:size,fontWeight:bold?'700':'400',color:bold?theme.foreground:theme.muted,textAlign:'center'}}>{app[key]||placeholder}</Text>
    </Pressable>
  );
  const avatar=typeof auth.user?.user_metadata?.avatar_url==='string'?auth.user.user_metadata.avatar_url:undefined;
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
            <View style={{gap:4}}><Text style={{fontSize:12,color:theme.muted}}>Ma ville</Text>{field('city','Ma ville','À compléter',14)}</View>
            <Settings/>
            <Pressable accessibilityRole="button" accessibilityLabel={t('logout')} accessibilityState={{disabled:signingOut,busy:signingOut}} disabled={signingOut} onPress={()=>void signOut()} style={{minHeight:44,alignItems:'center',justifyContent:'center',flexDirection:'row',gap:8}}>
              {signingOut?<ActivityIndicator size="small" color={theme.muted}/>:<Ionicons name="log-out-outline" size={20} color={theme.foreground}/>}<Text style={{fontSize:14,color:theme.foreground,fontWeight:'600'}}>{t('logout')}</Text>
            </Pressable>
          </>:null}
        </View>:<>
          <View style={{alignItems:'center',gap:5,marginTop:8}}>
            {avatar?<Image source={{uri:avatar}} style={{width:94,height:94,borderRadius:47,borderWidth:1,borderColor:theme.border}}/>:<Avatar size={94}/>}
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
            {personal.map(item=><Pressable key={item.id} onPress={()=>open(item.id)} accessibilityRole="button" style={{flexDirection:'row',alignItems:'center',gap:12,minHeight:57}}>
              <View style={{width:44,height:44,borderRadius:10,backgroundColor:item.color+'20',alignItems:'center',justifyContent:'center'}}><Ionicons name={item.icon} size={23} color={item.color}/></View>
              <View style={{flex:1,gap:3}}><Text style={{fontSize:15,fontWeight:'600',color:theme.foreground}}>{item.title}</Text><Text style={{fontSize:12,color:theme.muted}}>{item.subtitle}</Text></View>
              <Ionicons name="chevron-forward" size={18} color={theme.muted}/>
            </Pressable>)}
          </View>
          <Pressable onPress={()=>open('settings')} accessibilityRole="button" style={{marginTop:12,borderTopWidth:1,borderColor:theme.border,paddingVertical:17,flexDirection:'row',alignItems:'center',gap:10}}>
            <Ionicons name="settings-outline" size={20} color={theme.muted}/><Text style={{flex:1,fontSize:13,color:theme.muted}}>Paramètres du compte</Text><Ionicons name="chevron-forward" size={15} color={theme.muted}/>
          </Pressable>
        </>}
      </View>
    </ScrollView><Nav/>
  </SafeAreaView>;
}
