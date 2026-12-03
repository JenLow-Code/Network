import { Text } from '@/i18n/LocalizedText';
import React from 'react';
import { Image, Pressable, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import {PrayerIcon} from '@/icons/PrayerIcon';
import {markedVerseLocation} from './ProfileMarkedVerses';
import { useApp } from '@/context/AppContext';
import { publicationPath } from '@/components/publication/PublicationGallery';
import { useAppTheme } from '@/theme/AppTheme';
export function Prayers() {
  const theme = useAppTheme();
  const { prayerPublications:publications,prayerError,prayerIds, togglePrayer, prayerRepetitions, setPrayerRepetition,prayerBibleVerses,prayerBibleError,removeBibleVerseFromPrayer } = useApp();
  const items = publications.filter(p => prayerIds.includes(p.id));
  return (
    <View style={{gap:6}}>
        <Text style={{fontSize:12,color:theme.muted,lineHeight:18}}>Les personnes et les intentions que je porte dans la prière.</Text>
        {prayerError?<Text style={{color:theme.accent,fontSize:12}}>{prayerError}</Text>:!items.length&&!prayerBibleVerses.length ? (
          <View style={{flexDirection:'row',alignItems:'center',gap:12,paddingVertical:10}}>
            <PrayerIcon size={26} color={theme.muted}/>
            <View style={{flex:1,gap:4}}>
              <Text style={{color:theme.foreground,fontWeight:'600',fontSize:13}}>Un espace pour prendre soin des autres.</Text>
              <Text style={{color:theme.muted,fontSize:12,lineHeight:18}}>Les sujets de prière que tu enregistres dans Découvrir apparaîtront ici.</Text>
            </View>
            <Pressable onPress={()=>router.push('/discover')} accessibilityRole="button" accessibilityLabel="Découvrir">
              <Ionicons name="arrow-forward-outline" size={20} color={theme.foreground}/>
            </Pressable>
          </View>
        ) : (
          items.map(p => (
            <View
              key={p.id}
              style={{
                flexDirection: 'row',
                gap: 11,
                alignItems: 'center',
                padding: 10,
                borderWidth: 1,
                borderColor: theme.border,
                borderRadius: 12,
                backgroundColor:theme.surface,
                marginBottom: 6,
              }}
            >
              <Pressable onPress={() => router.push(publicationPath(p) as any)}>
                <Image
                  source={{ uri: p.image }}
                  style={{ width: 67, height: 67, borderRadius: 8 }}
                />
              </Pressable>
              <View style={{ flex: 1 }}>
                <Text style={{ color:theme.foreground, fontWeight: '700', fontSize: 13 }}>{p.title}</Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 5, marginTop: 8 }}>
                  {[
                    { id: 'once' as const, label: 'Une fois' },
                    { id: 'daily' as const, label: 'Chaque jour' },
                    { id: 'weekly' as const, label: 'Chaque semaine' },
                  ].map(o => (
                    <Pressable
                      key={o.id}
                      onPress={() => setPrayerRepetition(p.id, o.id)}
                      style={{
                        borderWidth: 1,
                        borderColor:
                          (prayerRepetitions[p.id] || 'daily') === o.id ? theme.accent : theme.border,
                        paddingHorizontal: 6,
                        paddingVertical: 5,
                        borderRadius: 8,
                      }}
                    >
                      <Text style={{ fontSize: 9, color: theme.foreground }}>{o.label}</Text>
                    </Pressable>
                  ))}
                </View>
              </View>
              <Pressable
                onPress={() => togglePrayer(p.id)}
                accessibilityLabel="Remove from today's prayers"
              >
                <Ionicons name="checkmark-circle" color="#698b6d" size={26} />
              </Pressable>
            </View>
          ))
        )}
        {prayerBibleError?<Text accessibilityRole="alert" style={{color:theme.accent,fontSize:12}}>{prayerBibleError}</Text>:null}
        {prayerBibleVerses.map(verse=><View key={verse.id} style={{flexDirection:'row',alignItems:'center',gap:12,padding:12,borderWidth:1,borderColor:theme.border,borderRadius:12,backgroundColor:theme.surface}}>
          <PrayerIcon size={23} color={theme.muted}/>
          <Pressable accessibilityRole="button" accessibilityLabel={'Lire '+verse.reference} onPress={()=>router.push({pathname:'/bible-library',params:markedVerseLocation(verse)})} style={{flex:1,gap:5}}>
            <Text style={{color:theme.foreground,fontWeight:'700',fontSize:12}}>{verse.reference}</Text>
            <Text style={{color:theme.foreground,fontFamily:'serif',fontSize:15,lineHeight:22}}>{verse.text}</Text>
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel={'Retirer '+verse.reference+' de mes prières'} onPress={()=>void removeBibleVerseFromPrayer(verse.id)}><Ionicons name="checkmark-circle" size={26} color="#698b6d"/></Pressable>
        </View>)}
        {items.length?<Text style={{fontSize:11,color:theme.muted,marginTop:4}}>Mes rythmes de prière proviennent de ma liste enregistrée sur le serveur.</Text>:null}
    </View>
  );
}
