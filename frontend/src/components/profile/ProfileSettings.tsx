import { Text } from '@/i18n/LocalizedText';
import React, { useEffect, useState } from 'react';
import { Alert, Pressable, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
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
  const app = useApp();
  const { email } = app;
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
        <Text style={{ fontSize: 11, color: muted, marginTop: 8 }}>
          Le choix est enregistré et appliqué à la navigation.
        </Text>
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
        <Text style={{color:foreground,fontSize:16,fontWeight:'700',marginTop:30,marginBottom:12}}>Confidentialité du profil</Text>
        {!app.profileReady?<Text style={{color:muted}}>Préférences du profil indisponibles.</Text>:<View style={{borderWidth:1,borderColor:border,borderRadius:12,overflow:'hidden'}}>
          {([{id:'public',label:'Public'},{id:'members',label:'Membres JenLow Network'},{id:'private',label:'Privé'}] as const).map(option=><Pressable key={option.id} accessibilityRole="radio" accessibilityState={{checked:app.profileVisibility===option.id,disabled:app.profileSaving||app.profileLoading}} disabled={app.profileSaving||app.profileLoading} onPress={()=>void app.edit({profileVisibility:option.id})} style={{padding:14,flexDirection:'row',justifyContent:'space-between',alignItems:'center',borderBottomWidth:1,borderColor:border}}><Text style={{color:foreground}}>{option.label}</Text><Ionicons name={app.profileVisibility===option.id?'radio-button-on':'radio-button-off'} size={20} color={app.profileVisibility===option.id?'#CB245C':muted}/></Pressable>)}
          {([{key:'showChurch',label:'Afficher ma communauté',checked:app.showChurch},{key:'discoverable',label:'Autoriser la découverte de mon profil',checked:app.discoverable}] as const).map(option=><Pressable key={option.key} accessibilityRole="switch" accessibilityState={{checked:option.checked,disabled:app.profileSaving||app.profileLoading}} disabled={app.profileSaving||app.profileLoading} onPress={()=>void app.edit({[option.key]:!option.checked})} style={{padding:14,flexDirection:'row',justifyContent:'space-between',alignItems:'center',gap:8}}><Text style={{color:foreground,flex:1}}>{option.label}</Text><Ionicons name={option.checked?'checkbox-outline':'square-outline'} size={20} color={option.checked?'#CB245C':muted}/></Pressable>)}
        </View>}
        {app.profileSaving?<Text style={{color:muted,marginTop:6}}>Enregistrement…</Text>:null}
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
