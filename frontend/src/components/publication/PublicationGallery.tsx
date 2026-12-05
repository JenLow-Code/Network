import React, { useId } from 'react';
import { Image, Platform, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Svg, { ClipPath, Defs, G, Image as SvgImage, LinearGradient, Rect, Stop } from 'react-native-svg';
import {usePublicationAudio} from '@/lib/api/publicationAudio';
import { useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { router } from 'expo-router';
import type { Publication } from '@/domain/publication';
import { PHASE_LABELS } from '@/domain/publication';
import { DreamPhaseIcon } from '@/icons/DreamPhaseIcon';
import { TalentArt } from '@/components/talent/TalentArt';
import { TranslationPair } from '@/components/talent/TranslationPair';
import { NETWORK_MAGENTA } from '@/theme/colors';
import { useAppTheme } from '@/theme/AppTheme';
import { approvedCassetteImage } from '@/assets/approvedCassette';
import { HANDWRITING_FAMILY } from '@/theme/handwriting';
import { DreamPhaseCard } from '@/components/publication/DreamPhaseCard';
import { matchesForMe, type SavedTalent } from '@/domain/personalDiscovery';
import { workspaceLayout, PROFILE_PUBLICATION_CARD_RADIUS } from '@/theme/workspaceLayout';


export const publicationPath = (p: Publication) =>
  p.type === 'dream'
    ? ({ pathname: '/dream/[id]', params: { id: p.id } } as const)
    : p.type === 'music'
      ? ({ pathname: '/music/[id]', params: { id: p.id } } as const)
      : p.type === 'talent'
        ? ({ pathname: '/person/[name]', params: { name: p.source === 'api' ? p.id : p.author } } as const)
        : ({
            pathname: '/bible/[reference]',
            params: { reference: p.referenceId, verse: String(p.highlightedVerse), ...(p.source === 'api' ? { id: p.id } : {}) },
          } as const);

type GalleryOrigin = 'normal' | 'fire';
const GalleryOriginContext = React.createContext<GalleryOrigin>('normal');
/** null outside Discovery: other galleries keep exactly their approved appearance. */
const DiscoveryTalentsContext = React.createContext<SavedTalent[] | null>(null);
function openPublication(item: Publication, origin: GalleryOrigin) {
  const destination = publicationPath(item);
  router.push({
    ...destination,
    params: { ...destination.params, ...(origin === 'fire' ? { from: 'fire' } : {}) },
  } as any);
}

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

function MusicPlayback({ uri, size = 42 }: { index: 0 | 1 | 2; uri?: string; size?: number }) {
  const player = useAudioPlayer(null);
  const audio=usePublicationAudio(uri);
  const loaded=React.useRef<string|null>(null);
  const status = useAudioPlayerStatus(player);
  const toggle = () => {
    if (!uri||audio.loading) return;
    if(loaded.current!==uri){void audio.get().then(source=>{if(source){player.replace(source);loaded.current=uri;player.play();}});return;}
    if (status.playing) player.pause();
    else {
      if (status.didJustFinish) void player.seekTo(0);
      player.play();
    }
  };

  return (
    <Pressable
      onPress={toggle}
      disabled={audio.loading}
      accessibilityRole="button"
      accessibilityLabel={status.playing ? 'Pause' : audio.error?'Réessayer la lecture':'Écouter'}
      style={[styles.playButton, { width: size, height: size, borderRadius: size / 2 }]}
    >
      <Ionicons name={status.playing ? 'pause' : 'play'} size={Math.round(size * 0.50)} color="#FFFFFF" />
    </Pressable>
  );
}

/** Sibling audio control: never nest a button inside the story's Pressable on web. */
function AudioCorner({ item, width, height }: { item: Publication; width: number; height: number }) {
  if (item.type !== 'music' || !item.audioUrl) return null;
  // Center the control on the tape reels, below the handwritten title strip.
  const size = Math.min(42, Math.max(31, width * 0.20));
  const tiny = width < 225;
  return (
    <View style={{
      position: 'absolute', zIndex: 5,
      left: (width - size) / 2,
      top: (height - size) / 2 + (tiny ? 7 : 11),
    }}>
      <MusicPlayback index={item.audioIndex} uri={item.audioUrl} size={size} />
    </View>
  );
}



/**
 * One reusable photographed cassette, not a screenshot of an entire card.
 *
 * Crop the approved image down to its REAL cassette housing: this excludes
 * both the baked-in MUSIQUE heading and the fake play icon. A blank paper
 * label is laid over the original printed one, with the mechanism restored
 * above the user's album image so it stays visibly a cassette.
 *
 * Title, artist and cover artwork all come from the publication data.
 */
export function CassetteArtwork({
  width,
  height,
  title,
  artwork,
  transparent = false,
  technicalLabel = false,
}: {
  width: number;
  height: number;
  title: string;
  artwork?: string;
  transparent?: boolean;
  /** Draft music thumbnails: plain engineering lettering, not final-release BiroScript. */
  technicalLabel?: boolean;
}) {
  const theme = useAppTheme();
  const cassetteId = useId().replace(/[^A-Za-z0-9_-]/g, '');
  const clipId = 'cassette-' + cassetteId;
  const reelId = 'reels-' + cassetteId;
  const tiny = width < 225;
  const cassetteWidth = Math.min(width * (tiny ? 0.86 : 0.74), height * 1.30, 340);
  const cassetteHeight = cassetteWidth * (255 / 420);

  return (
    <View style={[styles.musicCanvas, { width, height, backgroundColor: transparent ? 'transparent' : theme.dark ? '#2C2D33' : '#F0EAE0' }]}>
      <View style={{ width: cassetteWidth, height: cassetteHeight, position: 'relative', transform: [{ translateY: tiny ? 7 : 11 }] }}>
        <Svg width="100%" height="100%" viewBox="0 0 420 255">
          <Defs>
            <ClipPath id={clipId}>
              <Rect x={2} y={2} width={415} height={250} rx={11} />
            </ClipPath>
            <ClipPath id={reelId}>
              <Rect x={94} y={90} width={227} height={68} rx={12} />
            </ClipPath>
          </Defs>
          <G clipPath={'url(#' + clipId + ')'}>
            {/* 480x331 original: the actual shell starts around x=33, y=69. */}
            <SvgImage href={approvedCassetteImage} x={-33} y={-69} width={480} height={331} />
            {/* Neutral, reusable cassette label. No fixed title, author or album art. */}
            <Rect x={29} y={31} width={359} height={120} fill="#F2E7D8" />
            <Rect x={29} y={145} width={359} height={21} fill="#C9847C" />
            {artwork && (
              <SvgImage
                href={artwork}
                x={45}
                y={51}
                width={72}
                height={94}
                preserveAspectRatio="xMidYMid slice"
              />
            )}
            {/* The photographed tape mechanism sits in front of the label. */}
            <SvgImage
              href={approvedCassetteImage}
              x={-33}
              y={-69}
              width={480}
              height={331}
              clipPath={'url(#' + reelId + ')'}
            />
          </G>
        </Svg>
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            left: '34%',
            top: '13%',
            right: '9%',
            height: '24%',
            justifyContent: 'center',
          }}
        >
          <Text
            adjustsFontSizeToFit
            minimumFontScale={0.65}
            numberOfLines={2}
            style={{
              fontFamily: technicalLabel ? 'monospace' : HANDWRITING_FAMILY,
              letterSpacing: technicalLabel ? 0.35 : undefined,
              color: '#28231F',
              fontSize: technicalLabel ? (width < 145 ? 8 : tiny ? 11 : 15) :
                tiny ? 13 : cassetteWidth < 280 ? 17 : 21,
              lineHeight: technicalLabel ? (width < 145 ? 10 : tiny ? 13 : 18) :
                tiny ? 14 : cassetteWidth < 280 ? 18 : 22,
            }}
          >
            {title}
          </Text>
          <View style={{ height: 1, backgroundColor: '#8F8276', opacity: 0.75, marginTop: 2 }} />
        </View>
      </View>
    </View>
  );
}

export function BibleVerseCard({
  item,
  width,
  height,
  adaptive = false,
  showReference = true,
}: {
  item: Extract<Publication, { type: 'bible' }>;
  width: number;
  height: number;
  adaptive?: boolean;
  showReference?: boolean;
}) {
  const compact = width < 230;
  const theme = useAppTheme();
  return (
    <View
      style={{
        width,
        height,
        backgroundColor: theme.dark ? '#2C2D33' : '#F0EAE0',
        paddingHorizontal: compact ? 14 : 26,
        paddingVertical: compact ? 18 : 27,
        justifyContent: 'center',
      }}
    >
      {/* On Discovery the reference already occupies the shared top-right label. */}
      <View>
        {showReference && <Text
          numberOfLines={1}
          style={[styles.bibleReference, {
            color: theme.dark ? '#CFC9C4' : '#6B625B',
            fontSize: compact ? 9 : 11,
            marginBottom: compact ? 8 : 10,
          }]}
        >
          {item.reference.toUpperCase()}
        </Text>}
        <Text
          numberOfLines={adaptive ? undefined : compact ? 7 : 9}
          adjustsFontSizeToFit={!adaptive}
          minimumFontScale={0.7}
          style={{
            fontFamily: 'serif',
            fontSize: compact ? 17 : Math.min(32, width * 0.06),
            lineHeight: compact ? 23 : Math.min(42, width * 0.082),
            color: theme.dark ? NETWORK_MAGENTA : '#D71D77',
          }}
        >
          {(item.excerpt || 'Texte du verset indisponible.')}
        </Text>
      </View>
    </View>
  );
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
function StoryCover({
  item,
  width,
  height,
  scale,
  adaptive = false,
  onOpen,
}: {
  item: Publication;
  width: number;
  height: number;
  scale: StoryScale;
  adaptive?: boolean;
  /** undefined: navigation; null: static reference; callback: selection. */
  onOpen?: (()=>void)|null;
}) {
  const shadeId = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const theme = useAppTheme();
  const origin = React.useContext(GalleryOriginContext);
  const { width: viewportWidth } = useWindowDimensions();
  const device = workspaceLayout(viewportWidth);
  const edgeBadge = !device.desktop && !device.tablet;
  const personalizedTalents = React.useContext(DiscoveryTalentsContext);
  const forYou = personalizedTalents !== null && matchesForMe(item, personalizedTalents);
  if (item.type === 'dream') {
    return <DreamPhaseCard item={item} width={width} variant="tile"
      forYou={forYou} onOpen={onOpen===null?undefined:onOpen??(()=>openPublication(item,origin))} />;
  }
  const isTalent = item.type === 'talent';
  const isBible = item.type === 'bible';
  const isMusic = item.type === 'music';
  const illustrated = isTalent || isBible || isMusic;
  const ink = illustrated ? (theme.dark ? '#ECE7E1' : '#26211D') : '#FFFFFF';
  const small = scale === 'small';
  const inset = small ? (width < 205 ? 13 : 17) : scale === 'wide' ? 24 : 21;
  const titleSize = small
    ? width < 195 ? 17 : 20
    : scale === 'wide'
      ? width < 480 ? 29 : 37
      : width < 430 ? 30 : 39;

  const visual = <>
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
              <TalentArt
                kind={item.instrument}
                size={Math.min(155, width * 0.54, height * 0.52)}
              />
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
  </>;
  return <View style={{width,height,position:'relative'}}>
    {onOpen===null?<View style={styles.storyLink}>{visual}</View>:
      <Pressable accessibilityRole="button" accessibilityLabel={onOpen?'Sélectionner '+item.title:'Open '+item.title}
        onPress={onOpen??(()=>openPublication(item,origin))} style={styles.storyLink}>{visual}</Pressable>}
    {/* Only the normal navigation card has an independent audio control. */}
    {onOpen===undefined?<AudioCorner item={item} width={width} height={height}/>:null}
  </View>;
}

export function PublicationTile({
  item,
  width,
  imageHeight,
  onOpen,
}: {
  item: Publication;
  width: number;
  imageHeight: number;
  onOpen?: (()=>void)|null;
}) {
  return <StoryCover item={item} width={width} height={imageHeight} scale="small" onOpen={onOpen}/>;
}

function CoverStory({ item, width, height }: { item: Publication; width: number; height: number }) {
  return <StoryCover item={item} width={width} height={height} scale="featured" />;
}

function WideStory({
  item,
  width,
  compact,
}: {
  item: Publication;
  width: number;
  compact: boolean;
}) {
  const height = compact
    ? Math.max(245, Math.min(320, Math.round(width * 0.76)))
    : Math.min(405, Math.round(width * 0.43));
  return <StoryCover item={item} width={width} height={height} scale="wide" />;
}

function ArticleRow({
  items,
  width,
  compact,
}: {
  items: Publication[];
  width: number;
  compact: boolean;
}) {
  const gap = compact ? 14 : 22;
  const count = Math.min(compact ? 2 : 3, items.length);
  const colWidth = (width - gap * (count - 1)) / count;
  const height = Math.max(200, Math.min(320, Math.round(colWidth * (compact ? 1.2 : 1.0))));
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap }}>
      {items.map(item => (
        <PublicationTile key={item.id} item={item} width={colWidth} imageHeight={height} />
      ))}
    </View>
  );
}

/**
 * One column per card, without featured spans. Only the Discovery screen uses
 * this variation; detail-page related publications retain the editorial gallery.
 * Heights estimate the full copy so long Dreams and Bible verses are not clipped.
 */
function estimatedLines(copy: string, width: number, fontSize: number): number {
  const maxChars = Math.max(8, Math.floor(width / (fontSize * 0.56)));
  let lines = 1;
  let used = 0;
  for (const word of copy.split(/\s+/).filter(Boolean)) {
    const length = word.length;
    if (used > 0 && used + 1 + length > maxChars) {
      lines += 1;
      used = 0;
    }
    if (length > maxChars) {
      lines += Math.floor((length - 1) / maxChars);
      used = length % maxChars || maxChars;
    } else {
      used += (used ? 1 : 0) + length;
    }
  }
  return lines;
}

function adaptiveTileHeight(item: Publication, width: number): number {
  if (item.type === 'bible') {
    const compact = width < 230;
    const fontSize = compact ? 17 : Math.min(32, width * 0.06);
    const lineHeight = compact ? 23 : Math.min(42, width * 0.082);
    const verseWidth = width - (compact ? 28 : 52);
    const lines = estimatedLines((item.excerpt || 'Texte du verset indisponible.'), verseWidth, fontSize);
    return Math.max(160, Math.ceil(lines * lineHeight + (compact ? 94 : 112)));
  }
  if (item.type === 'dream') {
    const fontSize = width < 195 ? 17 : 20;
    const inset = width < 220 ? 11 : 14;
    const lines = estimatedLines(item.title, width - inset * 2, fontSize);
    // Room for the phase badge, readable title, and photography.
    return Math.max(Math.round(width * 1.08), 98 + lines * (fontSize + 6));
  }
  if (item.type === 'music') return Math.max(184, Math.round(width * 1.12));
  return Math.max(190, Math.round(width * 1.17));
}

function MasonryGallery({ items, viewportWidth, flushEdges = false, onSelect }: { items: Publication[]; viewportWidth: number; flushEdges?: boolean; onSelect?: (item: Publication) => void }) {
  const {width:screenWidth}=useWindowDimensions();
  const screen=workspaceLayout(screenWidth);
  // Column count follows the actual device class, never the local gallery width.
  // This keeps Discovery and related inspiration consistent:
  // desktop 4 · tablet 3 · phone 2.
  const columns = screen.desktop ? 4 : screen.tablet ? 3 : 2;
  const gap = viewportWidth < 700 ? 12 : viewportWidth < 1100 ? 17 : 19;
  const inset = flushEdges ? 0 : 15;
  const contentWidth = Math.max(0, viewportWidth - inset * 2);
  const columnWidth = Math.max(0, (contentWidth - (columns - 1) * gap) / columns);
  const stacks: Publication[][] = Array.from({ length: columns }, () => []);
  const heights = Array.from({ length: columns }, () => 0);
  // Keep the masonry columns balanced *and* avoid repeating the same
  // publication phase/type down a single column. This also applies to
  // "Continuer l'inspiration" on detail pages, not only Discovery.
  const family = (p: Publication) => p.type === 'dream' ? 'dream:' + p.phase : p.type;
  for (const item of items) {
    const cardHeight = adaptiveTileHeight(item, columnWidth);
    let target = 0;
    let bestScore = Infinity;
    for (let column = 0; column < columns; column += 1) {
      const stack = stacks[column];
      const previous = stack[stack.length - 1];
      const repetitionPenalty = previous && family(previous) === family(item)
        ? Math.min(145, cardHeight * 0.45) : 0;
      const score = heights[column] + repetitionPenalty;
      if (score < bestScore) {
        bestScore = score;
        target = column;
      }
    }
    stacks[target].push(item);
    heights[target] += cardHeight + gap;
  }
  return (
    <View style={{ width: '100%', paddingHorizontal: inset, paddingBottom: 18, flexDirection: 'row', alignItems: 'flex-start', gap }}>
      {stacks.map((stack, index) => (
        <View key={'column-' + index} style={{ width: columnWidth, gap }}>
          {stack.map(item => {
            const cover = <StoryCover
              key={item.id}
              item={item}
              width={columnWidth}
              height={adaptiveTileHeight(item, columnWidth)}
              scale="small"
              adaptive
              onOpen={onSelect ? () => onSelect(item) : undefined}
            />;
            // Preserve the selector's existing rounded outer frame.
            return onSelect ? <View key={item.id} style={{width:columnWidth,borderRadius:11,overflow:'hidden'}}>{cover}</View> : cover;
          })}
        </View>
      ))}
    </View>
  );
}

/**
 * Deliberate reading rhythm:
 *   featured cover + two smaller image covers;
 *   occasional full-width feature with integrated typography;
 *   otherwise orderly, borderless image-cover pairs/triples.
 *
 * Filtering works at every length without empty cells or anonymous image blocks.
 */
export function PublicationGallery({ items: receivedItems, layout = 'editorial', contentWidth: requestedWidth, origin = 'normal', personalizedTalents, flushEdges = false, onSelect }: { items: Publication[]; contentWidth?: number; origin?: GalleryOrigin; personalizedTalents?: SavedTalent[]; flushEdges?: boolean } & ({layout:'masonry'; onSelect?: (item:Publication)=>void} | {layout?:'editorial'; onSelect?:never})) {
  // Semence remains link-accessible but never appears in public Discovery/recommendation galleries.
  const items = receivedItems.filter(item => item.type !== 'dream' || item.phase !== 'Rêve');
  const { width: windowWidth } = useWindowDimensions();
  const compact = windowWidth < 700;
  const contentWidth = requestedWidth ?? Math.max(0, Math.min(920, windowWidth) - 30);
  // Larger gaps between complete stories, small gaps inside each story.
  const gap = compact ? 28 : 36;

  if (!items.length) return null;
  // When width is supplied by DetailLayout, it already includes the masonry
  // outer padding. Adding 30px again caused the final grid to overflow right.
  if (layout === 'masonry') return (
    <GalleryOriginContext.Provider value={origin}>
      <DiscoveryTalentsContext.Provider value={personalizedTalents ?? null}>
        <MasonryGallery items={items} viewportWidth={requestedWidth === undefined ? contentWidth + 30 : contentWidth} flushEdges={flushEdges} onSelect={onSelect} />
      </DiscoveryTalentsContext.Provider>
    </GalleryOriginContext.Provider>
  );

  const sections: React.ReactNode[] = [];
  let index = 0;

  if (items.length >= 4) {
    const featured = items[0];
    const companions = items.slice(1, 3);
    sections.push(
      <View
        key="opening"
        style={{
          flexDirection: compact ? 'column' : 'row',
          gap: compact ? 20 : 22,
          alignItems: 'flex-start',
        }}
      >
        <CoverStory
          item={featured}
          width={compact ? contentWidth : contentWidth * 0.56}
          height={compact ? Math.min(390, Math.round(contentWidth * 1.04)) : 488}
        />
        <View
          style={{
            width: compact ? contentWidth : contentWidth * 0.44 - 22,
            flexDirection: compact ? 'row' : 'column',
            alignItems: 'flex-start',
            gap: compact ? 14 : 18,
          }}
        >
          {companions.map(item => (
            <PublicationTile
              key={item.id}
              item={item}
              width={compact ? (contentWidth - 14) / 2 : contentWidth * 0.44 - 22}
              imageHeight={compact ? Math.max(200, Math.round(((contentWidth - 14) / 2) * 1.2)) : 235}
            />
          ))}
        </View>
      </View>,
    );
    index = 3;
  }

  let rowNo = 0;
  while (index < items.length) {
    const remaining = items.length - index;
    const featuredRow = remaining >= 2 && (index === 3 || rowNo === 2);
    if (featuredRow) {
      sections.push(
        <WideStory
          key={'wide-' + items[index].id}
          item={items[index]}
          width={contentWidth}
          compact={compact}
        />,
      );
      index++;
    } else {
      const count = Math.min(compact ? 2 : 3, remaining);
      sections.push(
        <ArticleRow
          key={'row-' + items[index].id}
          items={items.slice(index, index + count)}
          width={contentWidth}
          compact={compact}
         />,
      );
      index += count;
      rowNo++;
    }
  }

  return (
    <GalleryOriginContext.Provider value={origin}>
      <DiscoveryTalentsContext.Provider value={personalizedTalents ?? null}>
        <View style={{ width: '100%', gap, paddingBottom: 18 }}>{sections}</View>
      </DiscoveryTalentsContext.Provider>
    </GalleryOriginContext.Provider>
  );
}


/** Profile-only frame: clip the existing cover without changing its artwork or dimensions. */
function ProfilePublicationCover({item,width}:{item:Publication;width:number}){
  return <View style={{width,borderRadius:PROFILE_PUBLICATION_CARD_RADIUS,overflow:'hidden'}}>
    <StoryCover item={item} width={width} height={adaptiveTileHeight(item,width)} scale="small" adaptive/>
  </View>;
}

/**
 * Public profiles reuse the Discovery cover itself, not a duplicate card style.
 * One editorial column, with dates in a separate left gutter on wide screens.
 * An owner-selected featured publication appears first without duplication.
 */
export function ProfilePublicationFeed({
  items,
  contentWidth,
  featuredId,
  onFeature,
  grid = false,
}: {
  items: Publication[];
  contentWidth: number;
  featuredId?: string | null;
  onFeature?: (id: string | null) => void;
  grid?: boolean;
}) {
  const theme = useAppTheme();
  const columns = contentWidth < 350 ? 2 : 3;
  const cardGap = 10;
  const tileWidth = Math.max(90, Math.floor((contentWidth - cardGap * (columns - 1)) / columns));
  const wide = contentWidth >= 680;
  const dateGutter = wide ? 130 : 0;
  const gap = wide ? 22 : 0;
  const coverWidth = Math.min(540, Math.max(0, contentWidth - dateGutter - gap));
  const highlighted = items.find(p => p.id === featuredId);
  const ordered = highlighted ? [highlighted, ...items.filter(p => p.id !== highlighted.id)] : items;
  if (grid) return (
    <View style={{width:'100%',flexDirection:'row',flexWrap:'wrap',gap:cardGap,alignItems:'flex-start'}}>
      {ordered.map(item => {
        const featured = item.id === featuredId;
        return (
          <View key={item.id} style={{width:tileWidth,gap:5}}>
            <ProfilePublicationCover item={item} width={tileWidth}/>
            {onFeature ? <Pressable accessibilityRole="button"
              accessibilityLabel={featured?'Retirer de la une':'Mettre à la une'}
              onPress={()=>onFeature(featured?null:item.id)}
              style={{flexDirection:'row',alignItems:'center',gap:4,alignSelf:'flex-start',minHeight:27}}>
              <Ionicons name={featured?'bookmark':'bookmark-outline'} size={15}
                color={featured?'#D71D77':theme.muted}/>
              <Text style={{color:featured?'#D71D77':theme.muted,fontSize:10}}>
                {featured?'À la une':'Mettre à la une'}
              </Text>
            </Pressable> : null}
          </View>
        );
      })}
    </View>
  );
  return (
    <View style={{ width: '100%', gap: 28 }}>
      {ordered.map(item => {
        const dateValue = item.type === 'dream' ? item.createdAt : undefined;
        const parsed = dateValue ? new Date(dateValue + 'T12:00:00') : null;
        const date = parsed && Number.isFinite(parsed.getTime())
          ? parsed.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })
          : null;
        const featured = item.id === featuredId;
        return (
          <View key={item.id} style={{ flexDirection: 'row', alignItems: 'flex-start', gap }}>
            {wide ? (
              <View style={{ width: dateGutter, paddingTop: 12, gap: 9 }}>
                {date ? <Text style={{ color: theme.muted, fontSize: 12, lineHeight: 18 }}>{date}</Text> : null}
                {featured ? <Text style={{ color: '#D71D77', fontSize: 10, fontWeight: '700', letterSpacing: 1 }}>À LA UNE</Text> : null}
              </View>
            ) : null}
            <View style={{ width: coverWidth, gap: 8 }}>
              {!wide && (date || featured) ? (
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
                  {featured ? <Text style={{ color: '#D71D77', fontSize: 10, fontWeight: '700', letterSpacing: 1 }}>À LA UNE</Text> : <View />}
                  {date ? <Text style={{ fontSize: 11, color: theme.muted }}>{date}</Text> : null}
                </View>
              ) : null}
              <ProfilePublicationCover item={item} width={coverWidth}/>
              {onFeature ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={featured ? 'Retirer cette publication de la une' : 'Mettre cette publication à la une'}
                  onPress={() => onFeature(featured ? null : item.id)}
                  style={{ flexDirection: 'row', gap: 6, alignItems: 'center', alignSelf: 'flex-end', paddingVertical: 7 }}
                >
                  <Ionicons name={featured ? 'bookmark' : 'bookmark-outline'} size={16} color={featured ? '#D71D77' : theme.muted} />
                  <Text style={{ fontSize: 11, color: featured ? '#D71D77' : theme.muted }}>
                    {featured ? 'Retirer de la une' : 'Mettre à la une'}
                  </Text>
                </Pressable>
              ) : null}
            </View>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  musicCanvas: { backgroundColor: '#F0EAE0', alignItems: 'center', justifyContent: 'center' },
  musicKicker: { position: 'absolute', fontWeight: '600', letterSpacing: 1.1, color: '#34302B' },
  bibleReference: { fontWeight: '600', letterSpacing: 1.2, color: '#6B625B' },
  storyLink: { width: '100%', height: '100%', overflow: 'hidden', position: 'relative' },
  photoFrame: { ...StyleSheet.absoluteFill, overflow: 'hidden' },
  photo: { width: '100%', height: '100%' },
  talentImage: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  topMeta: { position: 'absolute', zIndex: 3, alignItems: 'flex-end' },
  bottomTitle: { position: 'absolute', zIndex: 2 },
  talentLevels: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 10 },
  kicker: { fontWeight: '600', letterSpacing: 1.2, lineHeight: 14 },
  storyTitle: { fontFamily: 'serif', fontWeight: '400', letterSpacing: -0.5 },
  handwritten: { fontFamily: HANDWRITING_FAMILY, lineHeight: 30 },
  phase: {
    position: 'absolute',
    right: 9,
    top: 9,
    width: 33,
    height: 33,
    borderRadius: 18,
    backgroundColor: 'rgba(255,252,245,0.93)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  audioCorner: { position: 'absolute', top: 9, right: 9, zIndex: 4 },
  playButton: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: 'rgba(0,0,0,0.63)',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
