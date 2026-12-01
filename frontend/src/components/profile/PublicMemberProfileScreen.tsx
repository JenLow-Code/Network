import React,{useState} from 'react';
import {ActivityIndicator,Image,Modal,Pressable,ScrollView,Text,View,useWindowDimensions} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {router} from 'expo-router';
import {Ionicons} from '@expo/vector-icons';
import {Nav} from '@/components/navigation/Nav';
import {PageHeader} from '@/components/navigation/PageHeader';
import {ProfilePublicationFeed} from '@/components/publication/PublicationGallery';
import SemenceSharesFeed from '@/components/dream/SemenceSharesFeed';
import {TalentArt} from '@/components/talent/TalentArt';
import {CompactTalentRow} from '@/components/talent/CompactTalentRow';
import {TalentLevelDots} from '@/components/talent/TalentLevelDots';
import {useAppTheme} from '@/theme/AppTheme';
import {workspaceCanvas,workspaceLayout} from '@/theme/workspaceLayout';
import type {PersonPublication} from '@/domain/publication';
import {useMemberProfile} from '@/lib/api/hooks';
import {profileTalentToPublication} from '@/lib/api/adapters';
import {api,ApiRequestError} from '@/lib/api/client';

/** Shared read-only public presentation, for visitors and the owner's preview. */
export function PublicMemberProfileScreen({handle}:{handle:string}){
  const remote=useMemberProfile(handle),theme=useAppTheme();
  const {width:screenWidth}=useWindowDimensions(),ws=workspaceLayout(screenWidth);
  const [canvasWidth,setCanvasWidth]=useState(0);
  const width=canvasWidth||Math.max(100,Math.min(ws.maxWidth??screenWidth,screenWidth-(ws.desktop?236:0))-ws.contentGutter-ws.gutter);
  const [selectedTalent,setSelectedTalent]=useState<PersonPublication|null>(null);
  const [grid,setGrid]=useState(true);
  const [busy,setBusy]=useState(false);
  const [actionMessage,setActionMessage]=useState('');
  const [contactRequired,setContactRequired]=useState(false);
  const [circleState,setCircleState]=useState<'ready'|'pending'|'member'>('ready');
  const [semenceCount,setSemenceCount]=useState(0);
  const profile=remote.profile;
  const self=profile?.isSelf===true;
  const skills=profile?.talents.map(t=>profileTalentToPublication(profile,t))??[];
  const contactAction=async(kind:'circle'|'contact'|'message')=>{
    if(!profile||self||busy)return;
    setBusy(true);setActionMessage('');setContactRequired(false);
    try{
      if(kind==='message'){
        const result=await api<{conversationId:string}>('/api/conversations',{auth:'required',method:'POST',body:{handle:profile.handle}});
        if(!result.conversationId)throw Error('missing_conversation');
        router.push({pathname:'/chat/[id]',params:{id:result.conversationId}});
      }else{
        const result=await api<{request:{status:string}}>(kind==='circle'?'/api/circle/requests':'/api/contacts/requests',{auth:'required',method:'POST',body:{handle:profile.handle}});
        if(result.request?.status!=='pending')throw Error('not_confirmed');
        if(kind==='circle')setCircleState('pending');
        setActionMessage(kind==='circle'?'Invitation au cercle envoyée.':'Demande de contact envoyée. Le cercle sera accessible après acceptation.');
      }
    }catch(error){
      const code=error instanceof ApiRequestError?error.code:'';
      if(code==='already_in_circle'){setCircleState('member');setActionMessage('Ce membre fait déjà partie de ton cercle.');}
      else if(code==='request_pending'){if(kind==='circle')setCircleState('pending');setActionMessage('Une demande est déjà en attente.');}
      else if(code==='contact_required'||code==='not_contact'||(kind==='message'&&error instanceof ApiRequestError&&error.status===403)){
        setContactRequired(true);setActionMessage('Vous devez d’abord devenir contacts.');
      }else setActionMessage('Cette action n’a pas pu être confirmée.');
    }finally{setBusy(false);}
  };
  return <SafeAreaView style={{flex:1,backgroundColor:theme.background}}>
    <ScrollView contentContainerStyle={{...workspaceCanvas(screenWidth),paddingTop:12,paddingBottom:85,gap:12}}>
      <PageHeader title="Profil public"/>
      {remote.state==='loading'?<ActivityIndicator color={theme.foreground}/>:!profile?<View style={{gap:12,paddingVertical:20}}>
        <Text style={{color:theme.foreground}}>{remote.state==='not_found'?'Profil introuvable':'Profil indisponible actuellement.'}</Text>
        {remote.state==='error'?<Pressable onPress={()=>void remote.retry()} accessibilityRole="button"><Text style={{color:'#CB245C'}}>Réessayer</Text></Pressable>:null}
      </View>:<View onLayout={e=>setCanvasWidth(e.nativeEvent.layout.width)} style={{gap:12}}>
        <View style={{alignItems:'center',gap:6,paddingTop:10}}>
          {profile.avatarUrl?<Image source={{uri:profile.avatarUrl}} style={{width:94,height:94,borderRadius:47}}/>:
            <View style={{width:94,height:94,borderRadius:47,backgroundColor:theme.dark?'#2A2A2A':'#EFE8DF',alignItems:'center',justifyContent:'center'}}><Text style={{fontSize:35,color:theme.foreground}}>{profile.displayName.trim().slice(0,1).toLocaleUpperCase('fr')}</Text></View>}
          <Text style={{fontSize:24,fontWeight:'800',color:theme.foreground,textAlign:'center'}}>{profile.displayName}</Text>
          {!!profile.bio&&<Text style={{fontSize:14,lineHeight:21,color:theme.muted,textAlign:'center',maxWidth:430}}>{profile.bio}</Text>}
          {!!profile.church&&<Text style={{fontSize:12,color:theme.muted,textAlign:'center'}}>{profile.church}</Text>}
        </View>
        <CompactTalentRow talents={skills.map(skill=>({id:skill.id,name:skill.skill,level:skill.level,art:skill.instrument}))} onSelect={index=>setSelectedTalent(skills[index])}/>
        <View style={{flexDirection:'row',justifyContent:'center',alignItems:'center',gap:8,flexWrap:'wrap'}}>
          <Pressable disabled={self||busy||circleState!=='ready'} accessibilityRole="button" accessibilityState={{disabled:self||busy||circleState!=='ready'}} onPress={()=>void contactAction('circle')} style={{flexDirection:'row',alignItems:'center',gap:7,minHeight:42,paddingHorizontal:13,borderRadius:10,backgroundColor:'#CB245C',opacity:circleState==='ready'?1:.65}}>
            <Ionicons name="person-add-outline" size={16} color="#fff"/><Text style={{fontSize:13,fontWeight:'600',color:'#fff'}}>{circleState==='pending'?'Invitation envoyée':circleState==='member'?'Dans mon cercle':'Ajouter au cercle'}</Text>
          </Pressable>
          <Pressable disabled={self||busy} accessibilityRole="button" accessibilityState={{disabled:self||busy}} onPress={()=>void contactAction('message')} style={{flexDirection:'row',alignItems:'center',gap:7,minHeight:42,paddingHorizontal:13,borderRadius:10,borderWidth:1,borderColor:theme.border}}>
            <Ionicons name="chatbubble-outline" size={16} color={theme.foreground}/><Text style={{fontSize:13,fontWeight:'600',color:theme.foreground}}>Message</Text>
          </Pressable>
        </View>
        {!!actionMessage&&<Text accessibilityRole="alert" style={{fontSize:12,color:theme.muted,textAlign:'center'}}>{actionMessage}</Text>}
        {contactRequired?<Pressable onPress={()=>void contactAction('contact')} disabled={busy} accessibilityRole="button" style={{alignSelf:'center',padding:10}}><Text style={{fontSize:13,color:'#CB245C'}}>Envoyer une demande de contact</Text></Pressable>:null}
        <View style={{borderTopWidth:1,borderColor:theme.border,paddingTop:9,gap:10,marginTop:4}}>
          <View style={{flexDirection:'row',justifyContent:'center',gap:10}}>
            {([true,false] as const).map(value=><Pressable key={String(value)} onPress={()=>setGrid(value)} accessibilityRole="button" accessibilityLabel={value?'Publications en grille':'Publications en liste'} accessibilityState={{selected:grid===value}} style={{width:44,height:40,alignItems:'center',justifyContent:'center'}}><Ionicons name={value?'grid-outline':'list-outline'} size={21} color={grid===value?'#CB245C':theme.muted}/></Pressable>)}
          </View>
          <SemenceSharesFeed handle={profile.handle} publicOnly={self} roundedCards onCountChange={setSemenceCount}/>
          {remote.postsUnavailable?<Text style={{fontSize:12,color:theme.muted,textAlign:'center'}}>Publications indisponibles actuellement.</Text>:remote.posts.length?<ProfilePublicationFeed items={remote.posts} contentWidth={width} grid={grid} roundedCards featuredId={profile.featured?.id}/>:semenceCount===0?<Text style={{fontSize:12,color:theme.muted,textAlign:'center'}}>Aucune publication pour le moment.</Text>:null}
        </View>
      </View>}
    </ScrollView>
    <Modal visible={!!selectedTalent} transparent animationType="fade" onRequestClose={()=>setSelectedTalent(null)}>
      <View style={{flex:1,justifyContent:'center',backgroundColor:'rgba(0,0,0,.6)',padding:20}}>
        <View style={{backgroundColor:theme.surface,borderRadius:16,padding:22,gap:12,maxWidth:460,width:'100%',alignSelf:'center'}}>
          <Pressable onPress={()=>setSelectedTalent(null)} accessibilityLabel="Fermer" style={{alignSelf:'flex-end',padding:6}}><Ionicons name="close" size={22} color={theme.foreground}/></Pressable>
          {selectedTalent?<><View style={{alignSelf:'center',alignItems:'center',gap:9}}><TalentArt kind={selectedTalent.instrument} size={126}/><Text style={{fontSize:23,fontWeight:'700',color:theme.foreground}}>{selectedTalent.skill}</Text><TalentLevelDots level={selectedTalent.level} size={10} spacing={6}/><Text style={{fontSize:12,color:theme.muted}}>Niveau : {selectedTalent.level||'À définir'}</Text></View>
            {!!selectedTalent.description&&<Text style={{color:theme.foreground,fontSize:14,lineHeight:23}}>{selectedTalent.description}</Text>}
            {!!selectedTalent.experience&&<Text style={{color:theme.muted,fontSize:13,lineHeight:21}}>{selectedTalent.experience}</Text>}
            {!!selectedTalent.seeking.length&&<Text style={{color:theme.muted,fontSize:12}}>Recherche : {selectedTalent.seeking.join(' · ')}</Text>}
          </>:null}
        </View>
      </View>
    </Modal><Nav/>
  </SafeAreaView>;
}
