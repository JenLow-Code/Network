import React from 'react';
import { View, useWindowDimensions } from 'react-native';
import type { Publication } from '@/domain/publication';
import type { SavedTalent } from '@/domain/personalDiscovery';
import { workspaceLayout } from '@/theme/workspaceLayout';
import { PublicationCard, PublicationTile, GalleryOriginContext, DiscoveryTalentsContext } from './PublicationCard';
import type { GalleryOrigin } from './publicationNavigation';
import { adaptiveTileHeight } from './publicationTileLayout';

// Compatibility exports for existing route and feature consumers.
export { publicationPath } from './publicationNavigation';
export { BibleVerseCard } from './BibleVerseCard';
export { CassetteArtwork } from './CassetteArtwork';
export { PublicationTile } from './PublicationCard';
export { ProfilePublicationFeed } from './ProfilePublicationFeed';

function CoverStory({ item, width, height }: { item: Publication; width: number; height: number }) {
  return <PublicationCard item={item} width={width} height={height} scale="featured" />;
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
  return <PublicationCard item={item} width={width} height={height} scale="wide" />;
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

function MasonryGallery({ items, viewportWidth, flushEdges = false }: { items: Publication[]; viewportWidth: number; flushEdges?: boolean }) {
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
          {stack.map(item => (
            <PublicationCard
              key={item.id}
              item={item}
              width={columnWidth}
              height={adaptiveTileHeight(item, columnWidth)}
              scale="small"
              adaptive
            />
          ))}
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
export function PublicationGallery({ items: receivedItems, layout = 'editorial', contentWidth: requestedWidth, origin = 'normal', personalizedTalents, flushEdges = false }: { items: Publication[]; layout?: 'editorial' | 'masonry'; contentWidth?: number; origin?: GalleryOrigin; personalizedTalents?: SavedTalent[]; flushEdges?: boolean }) {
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
        <MasonryGallery items={items} viewportWidth={requestedWidth === undefined ? contentWidth + 30 : contentWidth} flushEdges={flushEdges} />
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


