import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { useAppTheme } from '@/theme/AppTheme';
import { usePublication } from '@/lib/api/hooks';
import { PublicationTile } from '@/components/publication/PublicationCard';
import { adaptiveTileHeight } from '@/components/publication/publicationTileLayout';

/** A reference resolves to the current canonical card. Its parent owns all actions. */
export default function SemencePublicationCover({
  publicationId, fallbackTitle, large = false, tileHeight,
}: {
  publicationId: string;
  fallbackTitle?: string;
  /** Historical snapshot fields accepted for compatibility, never rendered as current content. */
  fallbackImage?: string;
  fallbackType?: string;
  large?: boolean;
  tileHeight?: number;
}) {
  const theme = useAppTheme();
  const [width, setWidth] = useState(0);
  const { item, state } = usePublication(publicationId.trim() || undefined);
  const current = state === 'ready' && item?.id === publicationId.trim() ? item : undefined;
  const minimumHeight = tileHeight ?? (large ? 268 : 168);
  return (
    <View onLayout={event => setWidth(event.nativeEvent.layout.width)} style={{ width: '100%' }}>
      {current && width > 0 ? (
        <PublicationTile item={current} width={width}
          imageHeight={Math.max(minimumHeight, adaptiveTileHeight(current, width))}
          adaptive interaction={{ kind: 'preview' }} />
      ) : (
        <View style={{ minHeight: minimumHeight, padding: 14, gap: 6,
          backgroundColor: theme.background, justifyContent: 'center' }}>
          <Text style={{ color: theme.foreground, fontWeight: '600' }}>{fallbackTitle || 'Publication'}</Text>
          <Text style={{ color: theme.muted, fontSize: 12 }}>
            {state === 'loading' || (current && !width) ? 'Chargement…' : 'Publication indisponible · référence conservée'}
          </Text>
        </View>
      )}
    </View>
  );
}
