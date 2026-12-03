import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { Publication } from '@/domain/publication';
import { useAppTheme } from '@/theme/AppTheme';
import { PublicationCard } from './PublicationCard';
import { adaptiveTileHeight } from './publicationTileLayout';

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
  roundedCards = false,
}: {
  items: Publication[];
  contentWidth: number;
  featuredId?: string | null;
  onFeature?: (id: string | null) => void;
  grid?: boolean;
  /** Rounded only in the personal-profile presentation, not Discovery. */
  roundedCards?: boolean;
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
            <View style={roundedCards?{borderRadius:16,overflow:'hidden'}:undefined}>
              <PublicationCard item={item} width={tileWidth}
                height={Math.max(145, Math.round(tileWidth * 1.10))}
                scale="small" adaptive />
            </View>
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
              <View style={roundedCards?{borderRadius:16,overflow:'hidden'}:undefined}>
                <PublicationCard
                  item={item}
                  width={coverWidth}
                  height={adaptiveTileHeight(item, coverWidth)}
                  scale="small"
                  adaptive
                />
              </View>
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

