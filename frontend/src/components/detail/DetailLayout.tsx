import React, { useEffect } from 'react';
import { router,useLocalSearchParams } from 'expo-router';
import {Ionicons} from '@expo/vector-icons';
import { Platform, Pressable, ScrollView, Text, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { Publication } from '@/domain/publication';
import { DreamReactionRail } from './DreamReactionRail';
import { PublicationPrimaryAction } from './PublicationPrimaryAction';
import { DetailHero } from './DetailHero';
import { Nav } from '@/components/navigation/Nav';
import { DetailAuthorHeader } from './DetailAuthorHeader';
import { PublicationGallery } from '@/components/publication/PublicationGallery';
import { useAppTheme } from '@/theme/AppTheme';
import {workspaceCanvas,workspaceLayout} from '@/theme/workspaceLayout';
import { useDiscovery } from '@/lib/api/hooks';

/**
 * Shared editorial detail layout. The featured image mirrors Discovery,
 * followed by a legible, uncluttered body and the existing reaction actions.
 */
export function DetailLayout({
  item,
  children,
  featured,
  hero,
  headerIcon,
  onCoverPress,
  musicPlaying = false,
  previewOnly = false,
}: {
  item: Publication;
  children: React.ReactNode;
  featured?: React.ReactNode;
  /** Optional editorial content within the canonical detail canvas (Bible reading). */
  hero?: React.ReactNode;
  headerIcon?: React.ReactNode;
  onCoverPress?: () => void;
  musicPlaying?: boolean;
  previewOnly?: boolean;
}) {
  const theme = useAppTheme();
  const { from } = useLocalSearchParams<{ from?: string }>();
  // Music opened from Discovery keeps related inspiration. Only the Music tab and Fire list are focused spaces.
  const showRelated = from !== 'music-tab' && from !== 'fire';
  // Related stories use the same source and editorial order as Discovery.
  // This prevents detail pages from silently falling back to an obsolete mock-only feed.
  const relatedFeed = useDiscovery();
  const relatedItems = relatedFeed.state === 'ready' ? relatedFeed.items : [];
  const isDream = item.type === 'dream';
  const isFloraison = isDream && item.phase === 'Témoignage';
  const isSeed = isDream && item.phase === 'Rêve';
  const { width: screenWidth } = useWindowDimensions();
  const ws=workspaceLayout(screenWidth);
  const visibleWidth=Math.max(0,screenWidth-(ws.desktop?236:0));
  // Related inspiration belongs to Discovery's grid language, not the
  // narrower publication reading column.
  const relatedWidth=Math.max(0,Math.min(
    ws.maxWidth??visibleWidth,visibleWidth)-ws.contentGutter-ws.gutter);
  const width=Math.min(760,relatedWidth);
  useEffect(()=>{
    // A publication must open at its beginning, not inherit Discovery scroll.
    if(Platform.OS==='web'&&typeof window!=='undefined')window.scrollTo(0,0);
  },[item.id]);
  const heroWidth = Math.max(0, width - 32);
  // Let Floraison photography meet the detail-page edges; other content keeps its insets.
  const coverWidth = isFloraison ? width : heroWidth;
  const heroHeight =
    item.type === 'dream'
      ? Math.min(530, Math.max(280, heroWidth * 0.70))
      : item.type === 'bible'
        ? Math.min(420, Math.max(275, heroWidth * 0.62))
        : Math.min(330, Math.max(210, heroWidth * 0.50));

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.background }}>
      <View style={{ flex: 1, position: 'relative' }}>
      <ScrollView key={item.id} showsVerticalScrollIndicator={false}
        contentContainerStyle={{
          ...workspaceCanvas(screenWidth),
          paddingTop:ws.desktop?12:0,
          paddingBottom:40,
        }}
      >
        <View style={{maxWidth:760,width:'100%',alignSelf:'center',zIndex:1000,overflow:'visible'}}>
          <DetailAuthorHeader item={item} flushToImage={isFloraison} previewOnly={previewOnly} />
          {item.type==='music'&&item.repostedBy?<Pressable accessibilityRole="button" accessibilityLabel={'Republié par '+item.repostedBy.displayName} onPress={()=>router.push({pathname:'/member/[name]',params:{name:item.repostedBy!.handle}})} style={{flexDirection:'row',alignItems:'center',gap:6,alignSelf:'center',paddingBottom:8}}><Ionicons name="repeat-outline" size={15} color={theme.muted}/><Text style={{fontSize:12,color:theme.muted}}>{item.repostedBy.displayName}</Text></Pressable>:null}
        </View>

        <View style={{maxWidth:760,width:'100%',alignSelf:'center',
          paddingHorizontal:16}}>
          <View style={{ position: 'relative', marginHorizontal: isFloraison ? -16 : 0 }}>
          {hero??<DetailHero item={item} width={coverWidth} height={heroHeight} onMusicPress={onCoverPress} musicPlaying={musicPlaying} />}

          <View style={{
            paddingTop: item.type === 'music' ? 4 : item.type === 'dream' ? 0 : 22,
            // Talent actions share the cover edges; other publication insets remain unchanged.
            paddingHorizontal: item.type === 'talent' ? 0 : isFloraison
              ? (heroWidth < 440 ? 23 : 32) + 16
              : !isSeed ? (heroWidth < 440 ? 0 : 32) : 0,
            marginTop: 0,
            position: 'relative',
            zIndex: 1,
          }}>
            {featured}
            {/* For Floraison, the photograph continues under "En savoir plus"
                and fades out just above the main participation buttons. */}
            <View style={{
              paddingTop: isDream ? 8 : 3,
              marginTop: isFloraison ? -84 : 0,
              position: 'relative',
              zIndex: isFloraison ? 2 : 1,
            }}>
              {children}
            </View>
            {!isSeed && (
              <View style={{ flexDirection: 'row', alignItems: 'stretch', gap: 10 }}>
                {/* Both columns share the same top/bottom; the rail cannot drift above the buttons. */}
                {previewOnly ? <View style={{paddingTop:10, paddingBottom:15, flex:1}}>
                  <Text style={{color:theme.muted,fontSize:12,lineHeight:19}}>
                    Aperçu en lecture seule · aucune demande ni collaboration réelle ne peut être envoyée.
                  </Text>
                </View> : <>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <PublicationPrimaryAction item={item} />
                  </View>
                  <View style={{ width: 40, paddingTop: 7, justifyContent: 'center' }}>
                    <DreamReactionRail item={item} />
                  </View>
                </>}

              </View>
            )}
          </View>
          </View>
        </View>
        {showRelated ? (
          <View style={{
            marginTop:isDream?30:42,
            paddingTop:21,
            width:relatedWidth,
            maxWidth:'100%',
            alignSelf:'center',
          }}>
            <Text
              style={{
                color: theme.foreground,
                fontFamily: 'serif',
                fontSize: 25,
                lineHeight: 32,
                marginBottom: 20,
              }}
            >
              Continuer l’inspiration
            </Text>
            <PublicationGallery
              layout="masonry"
              flushEdges
              contentWidth={relatedWidth}
              items={relatedItems.filter(p =>
                p.id !== item.id && (p.type !== 'dream' || p.phase !== 'Rêve'))}
            />
          </View>
        ) : null}
      </ScrollView>
      </View>
      <Nav />
    </SafeAreaView>
  );
}
