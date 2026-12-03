import React, { useId } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { ClipPath, Defs, G, Image as SvgImage, Rect } from 'react-native-svg';
import { useAppTheme } from '@/theme/AppTheme';
import { approvedCassetteImage } from '@/assets/approvedCassette';
import { HANDWRITING_FAMILY } from '@/theme/handwriting';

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

const styles = StyleSheet.create({
  musicCanvas: { backgroundColor: '#F0EAE0', alignItems: 'center', justifyContent: 'center' },
});
