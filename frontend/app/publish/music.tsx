import { Text, TextInput } from '@/i18n/LocalizedText';
import React, { useState } from 'react';
import { Pressable, ScrollView, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { router,useLocalSearchParams } from 'expo-router';
import {api,ApiRequestError} from '@/lib/api/client';
import {useMusicWorkspaces} from '@/domain/musicWorkspace';
import {useAppTheme} from '@/theme/AppTheme';
import { Nav } from '@/components/navigation/Nav';
import { PageHeader } from '@/components/navigation/PageHeader';
import {workspaceCanvas} from '@/theme/workspaceLayout';
export default function MusicSubmission() {
  const {width}=useWindowDimensions();
  const theme=useAppTheme();
  const {workspaceId,assetId}=useLocalSearchParams<{workspaceId?:string;assetId?:string}>();
  const workspaces=useMusicWorkspaces();
  const project=workspaces.items.find(x=>x.id===workspaceId&&workspaces.roles[x.id]==='owner');
  const [asset,setAsset]=useState(assetId||''),[busy,setBusy]=useState(false),[error,setError]=useState('');
  const files=(project?.files||[]).filter(f=>(f.kind==='audio'||f.kind==='track')&&/^r2:music-[a-z0-9-]+:[a-f0-9-]{36}$/.test(f.localFileId||'')&&(!f.mimeType||/^audio\/(wav|mpeg|mp4|ogg|webm|aac)$/.test(f.mimeType)));
  const [title, setTitle] = useState(project?.title||''),
    [creator, setCreator] = useState(project?.ownerName||''),
    [source, setSource] = useState(''),
    [rights, setRights] = useState(''),
    [credit, setCredit] = useState('');
  const publish=async()=>{if(busy)return;setBusy(true);setError('');try{if(workspaceId&&(!project||!asset||!await workspaces.flush()))throw new Error('Sélectionne un enregistrement synchronisé.');const response=await api<{item:{id:string}}>('/api/music/posts',{method:'POST',auth:'required',body:{title:title.trim(),creator:creator.trim(),rights:rights.trim(),credits:credit.trim(),...(workspaceId?{workspaceId,assetId:asset}:{source:source.trim()})}});if(!response.item?.id)throw Error('Publication non confirmée.');router.replace({pathname:'/music/[id]',params:{id:response.item.id}});}catch(e){setError(e instanceof ApiRequestError?(e.code==='profile_private'?'Rends ton profil visible pour publier.':'La publication n’a pas été confirmée ('+e.code+').'):e instanceof Error?e.message:'Publication non confirmée.');}finally{setBusy(false);}};
  function field(label: string, value: string, set: (x: string) => void, placeholder: string) {
    return (
      <View style={{ marginBottom: 15 }}>
        <Text style={{ fontSize: 12, fontWeight: '600', marginBottom: 6,color:theme.foreground }}>{label}</Text>
        <TextInput
          value={value}
          onChangeText={set}
          placeholder={placeholder}
          style={{
            borderWidth: 1,
            borderColor: theme.border,
            color:theme.foreground,backgroundColor:theme.surface,
            borderRadius: 8,
            padding: 12,
            fontSize: 13,
          }}
        />
      </View>
    );
  }
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.background }}>
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{...workspaceCanvas(width),paddingTop:12,paddingBottom:65}}>
        <PageHeader title="Partager une musique" />
        <Text style={{ fontSize: 13, color: '#666', lineHeight: 20, marginBottom: 24 }}>
          Tu peux partager une musique venant d'une application externe si tu identifies la personne
          qui en détient les droits et disposes de l'autorisation nécessaire. Partager n'autorise
          pas son téléchargement.
        </Text>
        {field('Titre de la musique', title, setTitle, 'Titre')}
        {field('Créateur / titulaire des droits', creator, setCreator, 'Nom réel ou artiste')}
        {workspaceId?<View style={{gap:8,marginBottom:15}}><Text style={{color:theme.foreground,fontWeight:'600'}}>Enregistrement à publier</Text>{files.map(f=>{const id=f.localFileId!.split(':').pop()!;return <Pressable key={f.id} onPress={()=>setAsset(id)} style={{padding:12,borderWidth:1,borderRadius:8,borderColor:asset===id?'#CB245C':theme.border}}><Text style={{color:theme.foreground}}>{asset===id?'✓ ':''}{f.title}</Text></Pressable>})}{!files.length?<Text style={{color:theme.muted}}>Aucun enregistrement audio synchronisé disponible.</Text>:null}</View>:field('Lien vers la source officielle', source, setSource, 'https://…')}
        {field('Autorisation / licence de partage', rights, setRights, 'Licence ou accord précis')}
        {field('Crédits obligatoires', credit, setCredit, 'Composition, instruments, voix…')}
        <Pressable
          disabled={busy||!title.trim()||!creator.trim()||rights.trim().length<3||(workspaceId?!asset||!project:!source.startsWith('https://'))}
          onPress={()=>void publish()}
          style={{
            padding: 15,
            backgroundColor:busy?'#bbb':'#CB245C',
            borderRadius: 9,
            alignItems: 'center',
          }}
        >
          <Text style={{ color: '#fff' }}>{busy?'Publication…':'Publier la musique'}</Text>
        </Pressable>
        {error?<Text accessibilityRole="alert" style={{marginTop:17,color:'#B34759'}}>{error}</Text>:null}
        <Text style={{ fontSize: 11, color: '#999', marginTop: 21 }}>
          V1 : aucun bouton Télécharger pour les chansons. Les propositions d'adaptation ne
          permettent pas de republier sans crédit et contrôle du créateur original.
        </Text>
      </ScrollView>
      <Nav />
    </SafeAreaView>
  );
}
