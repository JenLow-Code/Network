import { Text } from '@/i18n/LocalizedText';
import React, { useEffect, useState } from 'react';
import { Alert, Pressable, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import {api} from '@/lib/api/client';
import { useApp } from '@/context/AppContext';
import { useAppTheme } from '@/theme/AppTheme';
import { useLocale, Language, LANGUAGE_KEY } from '@/i18n/locale';
import { readMusicLibraryLayout, writeMusicLibraryLayout, type MusicLibraryLayout } from '@/domain/musicLibraryPreferences';
const choices: { id: Language; label: string }[] = [
  { id: 'fr', label: 'Français' },
  { id: 'en', label: 'English' },
  { id: 'de', label: 'Deutsch' },
  { id: 'pt', label: 'Português' },
];
export function Settings({onMusicLayoutChange}: {onMusicLayoutChange?:(value:MusicLibraryLayout)=>void}) {
  const { language, setLanguage, t, tr } = useLocale();
  const { logout, email } = useApp();
  type Privacy={profileVisibility:'private'|'members'|'public';showChurch:boolean};
  const [privacy,setPrivacy]=useState<Privacy|null>(null);
  const [privacyBusy,setPrivacyBusy]=useState(false),[privacyError,setPrivacyError]=useState('');
  const privacyLock=React.useRef(false),privacyGeneration=React.useRef(0);
  useEffect(()=>{
    const generation=++privacyGeneration.current;setPrivacy(null);setPrivacyError('');setPrivacyBusy(false);privacyLock.current=false;
    void api<{user:Privacy}>('/api/me',{auth:'required'}).then(r=>{if(generation===privacyGeneration.current)setPrivacy(r.user);}).catch(()=>{if(generation===privacyGeneration.current)setPrivacyError('Confidentialité indisponible.');});
    return()=>{privacyGeneration.current++;};
  },[email]);
  const changePrivacy=async(patch:Partial<Privacy>)=>{
    if(privacyLock.current||!privacy)return;
    const generation=privacyGeneration.current;privacyLock.current=true;setPrivacyBusy(true);setPrivacyError('');
    try{const r=await api<{user:Privacy}>('/api/me',{method:'PATCH',auth:'required',body:patch});if(generation===privacyGeneration.current)setPrivacy(r.user);}
    catch{if(generation===privacyGeneration.current)setPrivacyError('Modification non confirmée.');}
    finally{if(generation===privacyGeneration.current){privacyLock.current=false;setPrivacyBusy(false);}}
  };
  const [musicLayout, setMusicLayout] = useState<MusicLibraryLayout>('cards');
  useEffect(() => {
    let live = true;
    setMusicLayout('cards');
    void readMusicLibraryLayout(email).then(value => { if (live) setMusicLayout(value); }).catch(() => {});
    return () => { live = false; };
  }, [email]);
  const changeMusicLayout = (value: MusicLibraryLayout) => {
    setMusicLayout(value);
    onMusicLayoutChange?.(value);
    void writeMusicLibraryLayout(email, value).catch(() => {});
  };
  const {
    preference: appearance,
    setPreference: chooseAppearance,
    dark,
    background,
    foreground,
    muted,
    surface,
    border,
  } = useAppTheme();
  return (
    <View>
        <Text style={{ color:foreground, fontSize: 16, fontWeight: '700', marginBottom: 12 }}>{t('language')}</Text>
        <View
          style={{ borderWidth: 1, borderColor: border, borderRadius: 12, overflow: 'hidden' }}
        >
          {choices.map((option, i) => (
            <Pressable
              key={option.id}
              onPress={() => setLanguage(option.id)}
              accessibilityRole="button"
              style={{
                padding: 14,
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                borderBottomWidth: i === choices.length - 1 ? 0 : 1,
                borderColor: border,
              }}
            >
              <Text style={{ fontSize: 14, color: foreground }}>{option.label}</Text>
              <Ionicons
                name={language === option.id ? 'radio-button-on' : 'radio-button-off'}
                size={20}
                color={language === option.id ? '#D71D77' : muted}
              />
            </Pressable>
          ))}
        </View>
        <Text style={{ fontSize: 11, lineHeight: 17, color: muted, marginTop: 11 }}>
          {tr('settingsHelp')}
        </Text>
        <Text style={{ color:foreground, fontSize: 16, fontWeight: '700', marginTop: 28, marginBottom: 12 }}>
          Apparence
        </Text>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {[
            { id: 'light' as const, label: 'Clair' },
            { id: 'dark' as const, label: 'Sombre' },
            { id: 'system' as const, label: 'Système' },
          ].map(o => (
            <Pressable
              key={o.id}
              onPress={() => chooseAppearance(o.id)}
              style={{
                flex: 1,
                borderWidth: 1,
                borderColor: appearance === o.id ? '#CB245C' : border,
                backgroundColor:
                  appearance === o.id ? (dark ? '#4E2A3E' : '#FAEAF0') : dark ? '#252525' : '#fff',
                borderRadius: 9,
                padding: 12,
                alignItems: 'center',
              }}
            >
              <Text style={{ color: foreground, fontSize: 12 }}>{o.label}</Text>
            </Pressable>
          ))}
        </View>
        <Text style={{ fontSize: 16, fontWeight: '700', color: foreground, marginTop: 30, marginBottom: 10 }}>
          Affichage de mes morceaux
        </Text>
        <Text style={{ fontSize: 12, color: muted, marginBottom: 12 }}>
          Choisis comment afficher ta bibliothèque musicale. Les cartes sont sélectionnées par défaut.
        </Text>
        <View style={{ flexDirection: 'row', gap: 9 }}>
          {([{ id: 'cards', label: 'Cartes', icon: 'grid-outline' },
             { id: 'list', label: 'Liste', icon: 'list-outline' }] as const).map(option => (
            <Pressable key={option.id} accessibilityRole="button"
              accessibilityLabel={'Afficher mes morceaux en ' + option.label.toLowerCase()}
              accessibilityState={{ selected: musicLayout === option.id }}
              onPress={() => changeMusicLayout(option.id)}
              style={{ flex: 1, borderWidth: 1, borderColor: musicLayout === option.id ? '#CB245C' : border,
                borderRadius: 11, paddingVertical: 13, paddingHorizontal: 14, minHeight: 46,
                backgroundColor: musicLayout === option.id ? (dark ? '#422736' : '#F9EBF0') : (dark ? '#202227' : '#FFFFFF'),
                flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
              <Ionicons name={option.icon} size={18} color={musicLayout === option.id ? '#CB245C' : foreground}/>
              <Text style={{ color: musicLayout === option.id ? '#CB245C' : foreground, fontSize: 13,
                fontWeight: musicLayout === option.id ? '700' : '500' }}>{option.label}</Text>
            </Pressable>
          ))}
        </View>
        <Text style={{color:foreground,fontSize:16,fontWeight:'700',marginTop:30,marginBottom:10}}>Visibilité du profil</Text>
        <Text style={{fontSize:12,color:muted,marginBottom:10}}>Les contacts s’ajoutent uniquement avec un code. Choisis les informations que les autres membres peuvent consulter.</Text>
        {privacy?<View style={{borderWidth:1,borderColor:border,borderRadius:10,overflow:'hidden'}}>
          {([{id:'private',label:'Privé — nom uniquement pour les contacts acceptés'},{id:'members',label:'Membres — profil visible aux membres'},{id:'public',label:'Public — profil partageable'}] as const).map(o=><Pressable key={o.id} disabled={privacyBusy} accessibilityRole="radio" accessibilityState={{checked:privacy.profileVisibility===o.id}} onPress={()=>void changePrivacy({profileVisibility:o.id})} style={{padding:12,borderBottomWidth:1,borderColor:border,flexDirection:'row',alignItems:'center',gap:10}}><Text style={{flex:1,color:foreground,fontSize:12}}>{o.label}</Text><Ionicons name={privacy.profileVisibility===o.id?'radio-button-on':'radio-button-off'} size={18} color={privacy.profileVisibility===o.id?'#CB245C':muted}/></Pressable>)}
          <Pressable disabled={privacyBusy} accessibilityRole="checkbox" accessibilityState={{checked:privacy.showChurch}} onPress={()=>void changePrivacy({showChurch:!privacy.showChurch})} style={{padding:12,flexDirection:'row',alignItems:'center',gap:10}}><Text style={{flex:1,fontSize:12,color:foreground}}>Afficher mon église sur le profil partagé</Text><Ionicons name={privacy.showChurch?'checkbox-outline':'square-outline'} size={18} color={muted}/></Pressable>
        </View>:null}
        {!!privacyError&&<Text accessibilityRole="alert" style={{fontSize:12,color:'#CB245C'}}>{privacyError}</Text>}
        <Text style={{ color:foreground, fontSize: 16, fontWeight: '700', marginTop: 34, marginBottom: 12 }}>
          {t('account')}
        </Text>
        <View style={{ padding: 14, backgroundColor: surface, borderRadius: 10, marginTop: 12 }}>
          <Text style={{ color:foreground, fontSize: 14, fontWeight: '600' }}>{t('deleteAccount')}</Text>
          <Text style={{ fontSize: 12, color: muted, lineHeight: 19, marginTop: 7 }}>
            La suppression du compte n’est pas disponible depuis cette interface.
          </Text>
        </View>
    </View>
  );
}
