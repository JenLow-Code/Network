import React from 'react';
import { Image, Platform } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { useAppTheme } from '@/theme/AppTheme';

/** Original JenLow talent drawings, stored directly in frontend/assets. */
const drawings = {
  camera: require('../../../assets/camera.png'),
  drums: require('../../../assets/drums.png'),
  cello: require('../../../assets/cello.png'),
  trumpet: require('../../../assets/trumpet.png'),
  'acoustic-guitar': require('../../../assets/acoustic-guitar.png'),
  singing: require('../../../assets/singing.png'),
  bass: require('../../../assets/bass.png'),
  violin: require('../../../assets/violin.png'),
  saxophone: require('../../../assets/saxophone.png'),
  piano: require('../../../assets/piano.png'),
  'double-bass': require('../../../assets/double-bass.png'),
  ukulele: require('../../../assets/ukulele.png'),
  'electric-guitar': require('../../../assets/electric-guitar.png'),
} as const;

export type TalentIllustration =
  | keyof typeof drawings
  | 'guitar'
  | 'cavaquinho'
  | 'viola'
  | 'translator';

// Vectorized contours of the approved hand-drawn translator artwork.
const translatorPath = [
  'M22.2,67.1 20.1,74.2 21.0,74.0 23.3,68.4 24.9,74.0 28.6,80.1 34.0,85.2 38.8,87.9 44.4,89.4 50.8,89.4 56.6,87.8 59.9,85.4 55.0,87.4 49.7,88.4 43.9,88.1 39.0,86.5 34.2,83.6 28.2,77.4 25.8,72.9 24.6,67.1 30.8,71.4 32.1,71.4 32.1,70.6 24.2,64.7 23.4,65.0Z',
  'M69.8,44.1 66.3,48.4 62.8,55.4 54.3,77.4 53.5,82.2 54.2,82.6 54.8,82.2 59.1,71.1 71.8,67.4 78.8,66.5 82.3,78.6 85.2,82.3 87.1,82.6 87.9,82.2 88.1,80.9 86.6,81.0 84.9,79.4 83.0,74.8 81.0,67.1 81.2,66.5 84.4,66.5 83.4,65.7 80.4,65.0 73.7,46.2 71.8,44.1Z',
  'M71.0,45.5 72.6,47.9 78.5,65.0 70.2,66.3 59.8,69.7 60.4,66.3 65.4,54.0 68.6,47.9Z',
  'M56.9,17.7 56.9,18.5 62.6,18.2 68.7,19.6 74.0,22.6 77.4,26.0 81.8,33.2 83.3,39.1 76.6,35.9 75.3,35.9 75.1,36.9 79.9,39.0 83.6,41.5 85.0,40.7 86.5,36.2 87.1,29.0 86.0,29.7 84.6,37.7 83.4,33.7 81.2,29.0 78.8,25.7 73.8,21.0 68.7,18.3 64.6,17.2 59.3,17.0Z',
  'M56.9,22.0 55.8,21.5 48.1,22.2 37.8,21.8 39.8,12.2 39.0,10.6 37.8,11.0 37.2,12.4 35.9,21.8 19.8,20.6 14.5,20.9 11.6,22.6 12.1,23.9 17.0,22.8 21.2,22.6 43.9,24.2 41.2,32.7 37.5,39.6 34.3,44.1 28.4,35.3 26.5,29.2 25.5,28.6 24.7,29.0 24.4,31.3 25.2,33.7 33.0,45.8 27.9,51.4 23.0,55.1 17.0,57.8 12.7,58.3 12.4,59.1 14.0,59.9 16.4,59.8 22.2,57.7 27.8,54.0 34.3,47.4 39.6,53.4 44.9,57.7 50.0,60.2 54.2,60.4 54.8,59.8 54.5,59.1 52.6,59.3 49.7,58.3 44.2,55.0 40.1,51.1 35.6,45.7 39.9,39.3 43.3,32.7 46.0,24.4 54.8,23.6 56.7,22.8Z',
].join(' ');

/** Original illustrations, without a colored disc or background. */
export function TalentArt({
  kind = 'guitar',
  size = 110,
}: {
  kind?: TalentIllustration;
  size?: number;
}) {
  const theme = useAppTheme();
  // The supplied drawings are transparent black line art.
  // Recolor strokes without altering their alpha or geometry.
  const lineColor = theme.dark ? '#F5EFE4' : '#26211D';
  if (kind === 'translator') {
    return (
      <Svg width={size} height={size} viewBox="0 0 100 100" accessibilityLabel="Traducteur">
        <Path d={translatorPath} fill={lineColor} fillRule="evenodd" />
      </Svg>
    );
  }
  const key =
    kind === 'guitar'
      ? 'acoustic-guitar'
      : kind === 'cavaquinho'
        ? 'ukulele'
        : kind === 'viola'
          ? 'violin'
          : kind;
  return (
    <Image
      source={drawings[key]}
      style={{ width: size, height: size, tintColor: lineColor,
        ...(Platform.OS === 'web' && theme.dark ? { filter: 'brightness(0) invert(0.95) sepia(0.12)' } : {}) } as any}
      resizeMode="contain"
      accessibilityLabel={key.replace(/-/g, ' ')}
    />
  );
}
