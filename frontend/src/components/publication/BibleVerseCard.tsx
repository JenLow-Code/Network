import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useAppTheme } from '@/theme/AppTheme';
import { NETWORK_MAGENTA } from '@/theme/colors';
import type { Publication } from '@/domain/publication';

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

const styles = StyleSheet.create({
  bibleReference: { fontWeight: '600', letterSpacing: 1.2, color: '#6B625B' },
});
