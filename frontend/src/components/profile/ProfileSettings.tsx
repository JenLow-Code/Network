import { Text } from '@/i18n/LocalizedText';
import React, { useEffect, useState } from 'react';
import { Alert, Pressable, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import {api} from '@/lib/api/client';
import { useApp } from '@/context/AppContext';
import { useAppTheme } from '@/theme/AppTheme';
import { useLocale, Language, LANGUAGE_KEY } from '@/i18n/locale';
import {HEADER_SHORTCUTS,type HeaderSlots,type HeaderShortcut} from '@/domain/headerShortcuts';
import { readMusicLibraryLayout, writeMusicLibraryLayout, type MusicLibraryLayout } from '@/domain/musicLibraryPreferences';
const choices: { id: Language; label: string }[] = [
  { id: 'fr', label: 'Français' },
  { id: 'en', label: 'English' },
  { id: 'de', label: 'Deutsch' },
  { id: 'pt', label: 'Português' },
];
export function Settings({onMusicLayoutChange}: {onMusicLayoutChange?:(value:MusicLibraryLayout)=>void}) {
  const { language, setLanguage, t, tr } = useLocale();
  const { logout, email,headerSlots,headerSlotsReady,saveHeaderSlots } = useApp();
  const [shortcutBusy,setShortcutBusy]=useState(false);
  const [shortcutError,setShortcutError]=useState('');
  const chooseShortcut=async(slot:0|1,id:HeaderShortcut)=>{
    if(shortcutBusy||!headerSlotsReady)return;
    const next:HeaderSlots=[...headerSlots];
    if(next[slot]===id)return;
    const other=slot===0?1:0;
    if(next[other]===id)next[other]=next[slot];
    next[slot]=id;
    setShortcutBusy(true);setShortcutError('');
    try{if(!await saveHeaderSlots(next))setShortcutError('Impossible d’enregistrer les raccourcis.');}finally{setShortcutBusy(false);}
  };
  type Visibility='public'|'members'|'private';
  const [visibility,setVisibility]=useState<Visibility|null>(null);
  const [privacyBusy,setPrivacyBusy]=useState(false);
  const [privacyError,setPrivacyError]=useState('');
  useEffect(()=>{
    let live=true;setVisibility(null);setPrivacyError('');
    if(email)void api<{user:{profileVisibility:Visibility}}>('/api/me',{auth:'required'}).then(result=>{if(live)setVisibility(result.user.profileVisibility);}).catch(()=>{if(live)setPrivacyError('Confidentialité indisponible.');});
    return()=>{live=false;};
  },[email]);
  const chooseVisibility=async(value:Visibility)=>{
    if(!visibility||privacyBusy||value===visibility)return;
    setPrivacyBusy(true);setPrivacyError('');
    try{const result=await api<{user:{profileVisibility:Visibility}}>('/api/me',{auth:'required',method:'PATCH',body:{profileVisibility:value}});setVisibility(result.user.profileVisibility);}
    catch{setPrivacyError('Modification de confidentialité non confirmée.');}finally{setPrivacyBusy(false);}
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
        <Text style={{fontSize:16,fontWeight:'700',color:foreground,marginTop:30,marginBottom:10}}>Confidentialité du profil</Text>
        <Text style={{fontSize:12,color:muted,marginBottom:12}}>Choisis si les autres membres peuvent consulter ton profil. L’aperçu respecte ce réglage.</Text>
        <View style={{gap:8}}>{([{id:'private',label:'Privé'},{id:'members',label:'Membres Network'},{id:'public',label:'Public'}] as const).map(option=><Pressable key={option.id} accessibilityRole="radio" accessibilityState={{selected:visibility===option.id,disabled:!visibility||privacyBusy}} disabled={!visibility||privacyBusy} onPress={()=>void chooseVisibility(option.id)}
          style={{padding:11,borderWidth:1,borderRadius:9,borderColor:visibility===option.id?'#CB245C':border,flexDirection:'row',alignItems:'center',gap:8}}>
          <Ionicons name={visibility===option.id?'radio-button-on':'radio-button-off'} size={18} color={visibility===option.id?'#CB245C':muted}/><Text style={{color:foreground,fontSize:13}}>{option.label}</Text>
        </Pressable>)}</View>
        {!!privacyError&&<Text accessibilityRole="alert" style={{fontSize:12,color:muted}}>{privacyError}</Text>}
        <Text style={{fontSize:16,fontWeight:'700',color:foreground,marginTop:30,marginBottom:10}}>Mes raccourcis</Text>
        <Text style={{fontSize:12,color:muted,marginBottom:12}}>Choisis les deux icônes de l’en-tête. Les autres espaces restent accessibles depuis ton profil. Préférence enregistrée sur cet appareil.</Text>
        {([0,1] as const).map(slot=><View key={slot} style={{gap:8,marginBottom:12}}>
          <Text style={{fontSize:13,fontWeight:'600',color:foreground}}>Raccourci {slot+1}</Text>
          <View style={{flexDirection:'row',flexWrap:'wrap',gap:8}}>{HEADER_SHORTCUTS.map(option=><Pressable key={option.id} accessibilityRole="radio" accessibilityState={{selected:headerSlots[slot]===option.id,disabled:shortcutBusy||!headerSlotsReady}} disabled={shortcutBusy||!headerSlotsReady} onPress={()=>void chooseShortcut(slot,option.id)}
            style={{flexDirection:'row',alignItems:'center',gap:7,padding:11,borderWidth:1,borderRadius:9,borderColor:headerSlots[slot]===option.id?'#CB245C':border}}>
            <Ionicons name={option.icon} size={18} color={headerSlots[slot]===option.id?'#CB245C':foreground}/><Text style={{fontSize:12,color:foreground}}>{option.label}</Text>
          </Pressable>)}</View>
        </View>)}
        {!!shortcutError&&<Text accessibilityRole="alert" style={{fontSize:12,color:muted}}>{shortcutError}</Text>}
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
