import { router } from 'expo-router';
import type { Publication } from '@/domain/publication';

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

export type GalleryOrigin = 'normal' | 'fire';
export function openPublication(item: Publication, origin: GalleryOrigin) {
  const destination = publicationPath(item);
  router.push({
    ...destination,
    params: { ...destination.params, ...(origin === 'fire' ? { from: 'fire' } : {}) },
  } as any);
}

