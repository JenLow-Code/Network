import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {useFocusEffect} from 'expo-router';
import { isOwnTalent, type Publication } from '@/domain/publication';
import { useApp } from '@/context/AppContext';
import { api, ApiRequestError } from './client';
import {isRetiredFixture} from './realRecords';
import { toPublication, toPublications, type ApiFeedItem, type ApiProfile } from './adapters';
/** Items already loaded by a list are reused by detail screens for an instant first paint. */
const cache = new Map<string, Publication>();
export const cachedPublication = (id: string) => cache.get(id);

export type LoadState = 'loading' | 'ready' | 'error';

/** Discovery only displays records returned by the authenticated application API. */
export function useDiscovery(params: { type?: string; q?: string; includeMine?:boolean } = {}) {
  const {profileId}=useApp();
  const [snapshot, setSnapshot] = useState<{profileId:typeof profileId;items:Publication[]}>({profileId,items:[]});
  const items=snapshot.profileId===profileId?snapshot.items:[];
  const [state, setState] = useState<LoadState>('loading');
  const [error, setError] = useState<string | null>(null);
  const [pageCursor,setPageCursor]=useState<{key:string;profileId:typeof profileId;value:string|null}|null>(null);
  const loadingMore = useRef(false);
  const requestId = useRef(0);
  const query = new URLSearchParams();
  if (params.type) query.set('type', params.type);
  if (params.q) query.set('q', params.q);
  if(params.includeMine)query.set('includeMine','1');
  const key = query.toString();
  const cursor=pageCursor?.key===key&&pageCursor.profileId===profileId?pageCursor.value:null;

  const load = useCallback(async () => {
    const request = ++requestId.current;
    setPageCursor(null);
    setState('loading');
    setError(null);
    try {
      const page = await api<{ items: ApiFeedItem[]; nextCursor: string | null }>(`/api/discovery?limit=40${key ? '&' + key : ''}`);
      if (request !== requestId.current) return;
      const mapped = toPublications(page.items);
      mapped.forEach(p => cache.set(p.id, p));
      setSnapshot({profileId,items:mapped});
      setPageCursor({key,profileId,value:page.nextCursor});
      setState('ready');
    } catch (e) {
      if (request !== requestId.current) return;
      if(e instanceof ApiRequestError&&[401,403].includes(e.status))setSnapshot({profileId,items:[]});
      setError(e instanceof ApiRequestError ? e.code : 'request_failed');
      setState('error');
    }
  }, [key,profileId]);

  const loadMore = useCallback(async () => {
    if (!cursor || state!=='ready' || loadingMore.current) return;
    loadingMore.current = true;
    const request = requestId.current;
    try {
      const page = await api<{ items: ApiFeedItem[]; nextCursor: string | null }>(`/api/discovery?limit=40&cursor=${encodeURIComponent(cursor)}${key ? '&' + key : ''}`);
      if (request !== requestId.current) return;
      const mapped = toPublications(page.items);
      mapped.forEach(p => cache.set(p.id, p));
      setSnapshot(prev => ({profileId,items:[...(prev.profileId===profileId?prev.items:[]), ...mapped.filter(m => prev.profileId!==profileId||!prev.items.some(p => p.id === m.id))]}));
      setPageCursor({key,profileId,value:page.nextCursor});
    } catch {
      /* keep what is shown; the next scroll retries */
    } finally {
      loadingMore.current = false;
    }
  }, [cursor, key,profileId,state]);

  useFocusEffect(useCallback(()=>{void load();return()=>{requestId.current++;};},[load]));

  // The backend excludes owned items by default; independently verify talent ownership
  // against the account's confirmed Network profile, including when it loads later.
  const visibleItems = useMemo(() => params.includeMine ? items : items.filter(item => !isOwnTalent(item, profileId)), [items, profileId, params.includeMine]);
  return { items: visibleItems, state, error, retry: load, loadMore, hasMore: state==='ready'&&!!cursor };
}

/** One publication (any type) by id, as returned by GET /api/publications/:id. */
export function usePublication(id: string | undefined) {
  const [item, setItem] = useState<Publication | null>(null);
  const [detail, setDetail] = useState<any>(null);
  const requestId=useRef(0);
  const [state, setState] = useState<LoadState>('loading');
  const load = useCallback(async () => {
    const request=++requestId.current;
    setItem(null);setDetail(null);setState('loading');
    if (!id || isRetiredFixture({id})) {setState('error');return;}
    try {
      const res = await api<{ item: ApiFeedItem; dream?: unknown; chapter?: unknown }>(`/api/publications/${encodeURIComponent(id)}`);
      if(request!==requestId.current)return;
      const mapped = toPublication({ ...res.item, ...((res.dream as object) || {}) } as ApiFeedItem);
      if (!mapped || mapped.id !== id) {setState('error');return;}
      if (mapped) cache.set(id, mapped);
      setItem(mapped);
      setDetail(res);
      setState(mapped ? 'ready' : 'error');
    } catch {
      if(request!==requestId.current)return;
      cache.delete(id);
      setItem(null);
      setDetail(null);
      setState('error');
    }
  }, [id]);
  useEffect(() => {
    void load();
    return ()=>{requestId.current++;};
  }, [load]);
  return { item:item?.id===id?item:null, detail:item?.id===id?detail:null, state, retry: load };
}

/** Server-authorized profile and publication feed; self preview never includes locked drafts. */
export function useMemberProfile(handle: string | undefined, notificationId?:string) {
  const [profile,setProfile]=useState<ApiProfile|null>(null);
  const [posts,setPosts]=useState<Publication[]>([]);
  const [state,setState]=useState<LoadState|'not_found'>('loading');
  const [publicationsState,setPublicationsState]=useState<LoadState>('loading');
  const requestId=useRef(0);
  const load=useCallback(async()=>{
    const id=++requestId.current;
    setProfile(null);setPosts([]);setState('loading');setPublicationsState('loading');
    if(!handle){setState('not_found');return;}
    try{
      const p=await api<{profile:ApiProfile}>(`/api/users/${encodeURIComponent(handle)}${notificationId?'?notification='+encodeURIComponent(notificationId):''}`,{auth:'required'});
      if(id!==requestId.current)return;
      if(isRetiredFixture(p.profile)){setState('not_found');return;}
      const projected=p.profile;
      setProfile(projected);setState('ready');
      // The server already projects allowed talents. Do not query another user's
      // private workspace or let an unavailable publication service hide a profile.
      if(projected.visibility==='private'){setPublicationsState('ready');return;}
      try{
        const feed=await api<{items:ApiFeedItem[];featuredId?:string|null}>(`/api/users/${encodeURIComponent(handle)}/publications?limit=50`,{auth:'required'});
        if(id!==requestId.current)return;
        const mapped=toPublications(feed.items.filter(item=>!item.locked&&item.visibility!=='private'&&(!projected.isSelf||item.visibility==='public')));
        mapped.forEach(x=>cache.set(x.id,x));
        setProfile({...projected,featured:feed.items.find(item=>item.id===feed.featuredId&&!item.locked&&item.visibility!=='private')||null});
        setPosts(mapped);setPublicationsState('ready');
      }catch{if(id===requestId.current)setPublicationsState('error');}
    }catch(e){
      if(id!==requestId.current)return;
      setProfile(null);setPosts([]);setState(e instanceof ApiRequestError&&e.status===404?'not_found':'error');
    }
  },[handle,notificationId]);
  useEffect(()=>{void load();return()=>{requestId.current++;};},[load]);
  const current=profile?.handle.toLocaleLowerCase()===handle?.toLocaleLowerCase()?profile:null;
  return {profile:current,posts:current?posts:[],state:!current&&state==='ready'?'loading' as const:state,publicationsState,retry:load};
}
