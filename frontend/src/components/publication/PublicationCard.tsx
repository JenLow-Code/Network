import React, { useId } from 'react';
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import type { Publication } from '@/domain/publication';
import { PHASE_LABELS } from '@/domain/publication';
import { TalentArt } from '@/components/talent/TalentArt';
import { TranslationPair } from '@/components/talent/TranslationPair';
import { NETWORK_MAGENTA } from '@/theme/colors';
import { useAppTheme } from '@/theme/AppTheme';
import { workspaceLayout } from '@/theme/workspaceLayout';
import { matchesForMe, type SavedTalent } from '@/domain/personalDiscovery';
import { DreamPhaseCard } from './DreamPhaseCard';
import { BibleVerseCard } from './BibleVerseCard';
import { CassetteArtwork } from './CassetteArtwork';
import { AudioCorner } from './PublicationAudioControl';
import { adaptiveTileHeight } from './publicationTileLayout';
import { openPublication, type GalleryOrigin } from './publicationNavigation';

export const GalleryOriginContext = React.createContext<GalleryOrigin>('normal');
/** null outside Discovery: other galleries keep exactly their approved appearance. */
export const DiscoveryTalentsContext = React.createContext<SavedTalent[] | null>(null);

export type PublicationInteraction =
  | { kind: 'open' }
  | { kind: 'select'; onSelect: (item: Publication) => void }
  | { kind: 'preview' };

function category(item: Publication): string {
  switch (item.type) {
    case 'dream':
      return PHASE_LABELS[item.phase];
    case 'music':
      return 'Musique';
    case 'bible':
      return item.reference;
    case 'talent':
      return item.skill;
  }
}

/** A talent card communicates the member's intention; identity stays in the detail. */
function talentIntent(item: Extract<Publication, { type: 'talent' }>): string[] {
  const intentions: string[] = [];
  if (item.seeking.includes('Professeur')) intentions.push('Cherche un professeur');
  if (item.seeking.includes('Élèves')) intentions.push('Cherche des élèves');
  if (item.seeking.includes('Tandem')) {
    const partner = item.instrument === 'guitar'
      ? 'un guitariste'
      : item.instrument === 'drums'
        ? 'un batteur'
        : 'un photographe';
    intentions.push('Tandem avec ' + partner);
  }
  return intentions.slice(0, 2);
}

type StoryScale = 'small' | 'featured' | 'wide';

/** Editorial Discovery cover: visual, category and content, with authors shown in the detail header. */
export function PublicationCard({
  item,
  width,
  height,
  scale,
  adaptive = false,
  interaction = { kind: 'open' },
}: {
  item: Publication;
  width: number;
  height: number;
  scale: StoryScale;
  adaptive?: boolean;
  interaction?: PublicationInteraction;
}) {
  const shadeId = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const theme = useAppTheme();
  const origin = React.useContext(GalleryOriginContext);
  const { width: viewportWidth } = useWindowDimensions();
  const device = workspaceLayout(viewportWidth);
  const edgeBadge = !device.desktop && !device.tablet;
  const personalizedTalents = React.useContext(DiscoveryTalentsContext);
  const forYou = personalizedTalents !== null && matchesForMe(item, personalizedTalents);
  const previewOnly = interaction.kind === 'preview';
  const onOpen = interaction.kind === 'select' ? () => interaction.onSelect(item)
    : previewOnly ? undefined : () => openPublication(item, origin);
  const actionLabel = (interaction.kind === 'select' ? 'Sélectionner ' : 'Ouvrir ') + item.title;
  if (item.type === 'dream') {
    return <DreamPhaseCard item={item} width={width} variant="tile"
      forYou={forYou} onOpen={onOpen} openLabel={actionLabel} />;
  }
  const isTalent = item.type === 'talent';
  const isBible = item.type === 'bible';
  const isMusic = item.type === 'music';
  const illustrated = isTalent || isBible || isMusic;
  const small = scale === 'small';
  const inset = small ? (width < 205 ? 13 : 17) : scale === 'wide' ? 24 : 21;

  const content = (<>
        <View
          style={[
            styles.photoFrame,
            {
              backgroundColor: illustrated
                  ? (theme.dark ? '#2C2D33' : '#F0EAE0')
                  : theme.dark ? '#2B2B2B' : '#E8E2DA',
            },
          ]}
        >
          {isTalent ? (
            <View style={[styles.talentImage, { paddingBottom: small ? 55 : 80 }]}>
              <View style={{ transform: [{ translateY: small ? 9 : 11 }] }}>
                <TalentArt
                  kind={item.instrument}
                  size={Math.min(155, width * 0.54, height * 0.52)}
                />
              </View>
              <View
                style={styles.talentLevels}
                accessibilityLabel={'Niveau : ' + item.level}
              >
                {['#268B60', '#38C975', '#E8BD11', '#F18A2B', '#D71D77'].map((color, i) => {
                  const level = item.level === 'Débutant' ? 2 : item.level === 'Intermédiaire' ? 3 : 4;
                  return (
                    <View
                      key={i}
                      style={{
                        width: 8,
                        height: 8,
                        borderRadius: 4,
                        backgroundColor: i < level ? color : (theme.dark ? '#64666B' : '#D5D4D1'),
                      }}
                    />
                  );
                })}
              </View>
              {item.skill.toLocaleLowerCase('fr')==='traducteur'?<TranslationPair source={item.sourceLanguage} target={item.targetLanguage} bidirectional={item.translationBidirectional} compact/>:null}
            </View>
          ) : isBible ? (
            <BibleVerseCard item={item} width={width} height={height} adaptive={adaptive} showReference={false} />
          ) : isMusic ? (
            <CassetteArtwork
              width={width}
              height={height}
              title={item.title}
              artwork={item.coverArt || item.image}
            />
          ) : null}
        </View>
        {!illustrated && (
          <Svg pointerEvents="none" width="100%" height="100%" style={StyleSheet.absoluteFill}>
            <Defs>
              <LinearGradient id={shadeId} x1="0%" y1="0%" x2="0%" y2="100%">
                <Stop offset="0%" stopColor="#000" stopOpacity={0.02} />
                <Stop offset="45%" stopColor="#000" stopOpacity={0.06} />
                <Stop offset="72%" stopColor="#000" stopOpacity={0.46} />
                <Stop offset="100%" stopColor="#000" stopOpacity={0.92} />
              </LinearGradient>
            </Defs>
            <Rect width="100%" height="100%" fill={'url(#' + shadeId + ')'} />
          </Svg>
        )}
        {/* Consistent taxonomy in the top-right, next to the phase or play control. */}
        <View
          pointerEvents="none"
          style={[
            styles.topMeta,
            {
              // Match the category inset used on all Dream phase tiles.
              top: inset,
              right: inset,
              left: inset,
            },
          ]}
        >
          <Text
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.75}
            style={[styles.kicker, { color: theme.dark ? '#CFC9C4' : '#6B625B', textAlign: 'right', fontSize: small ? 9 : 11, fontWeight: '700', letterSpacing: 1.3 }]}
          >
            {category(item).toUpperCase()}
          </Text>
        </View>
        {forYou ? <View pointerEvents="none" style={{
          position:'absolute',top:edgeBadge?0:inset,left:edgeBadge?0:inset,zIndex:5,
          backgroundColor:theme.dark?NETWORK_MAGENTA:'#D71D77',borderRadius:7,
          borderTopLeftRadius:edgeBadge?0:7,
          paddingHorizontal:7,paddingVertical:4,
        }}>
          <Text style={{color:'#FFFFFF',fontSize:9,fontWeight:'700',letterSpacing:.2}}>
            C’est pour toi
          </Text>
        </View> : null}
        {isTalent && (
          <View pointerEvents="none" style={{ position: 'absolute', left: inset, right: inset, bottom: inset, gap: 3 }}>
            {talentIntent(item).map((line, i) => (
              <Text
                key={line}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.73}
                style={{
                  fontSize: small && width < 220 ? 11 : 13,
                  lineHeight: 18,
                  color: theme.dark ? (i === 0 ? '#ECE7E1' : '#B5B0AC') : (i === 0 ? '#26211D' : '#776E64'),
                  fontWeight: i === 0 ? '600' : '400',
                }}
              >
                {line}
              </Text>
            ))}
          </View>
        )}
  </>);
  return (
    <View style={{ width, height, position: 'relative' }}>
      {previewOnly ? (
        <View style={styles.storyLink}>{content}</View>
      ) : (
        <Pressable accessibilityRole="button" accessibilityLabel={actionLabel}
          onPress={onOpen} style={styles.storyLink}>{content}</Pressable>
      )}
      {/* Selection and embedded previews do not start playback or navigate. */}
      {interaction.kind === 'open' ? <AudioCorner item={item} width={width} height={height} /> : null}
    </View>
  );
}

export function PublicationTile({
  item,
  width,
  imageHeight,
  interaction,
  adaptive = false,
}: {
  item: Publication;
  width: number;
  imageHeight?: number;
  interaction?: PublicationInteraction;
  adaptive?: boolean;
}) {
  return <PublicationCard item={item} width={width}
    height={imageHeight ?? adaptiveTileHeight(item, width)} scale="small"
    interaction={interaction} adaptive={adaptive || imageHeight === undefined} />;
}

const styles = StyleSheet.create({
  storyLink: { width: '100%', height: '100%', overflow: 'hidden', position: 'relative' },
  photoFrame: { ...StyleSheet.absoluteFill, overflow: 'hidden' },
  talentImage: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  topMeta: { position: 'absolute', zIndex: 3, alignItems: 'flex-end' },
  talentLevels: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 10 },
  kicker: { fontWeight: '600', letterSpacing: 1.2, lineHeight: 14 },
});
