import {MusicAlbumsSection} from '@/components/music/MusicAlbumsSection';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { Nav } from '@/components/navigation/Nav';
import { PageHeader } from '@/components/navigation/PageHeader';
import {MusicPrivateInvitations} from '@/components/music/MusicPrivateCollaboration';
import { MusicSongCard } from '@/components/music/MusicSongCard';
import { MusicTile } from '@/components/music/MusicTile';
import type { MusicCollaborator } from '@/components/music/MusicCollaboratorAvatars';
import { readMusicLibraryLayout, type MusicLibraryLayout } from '@/domain/musicLibraryPreferences';
import { useMusicWorkspaces, type MusicProject } from '@/domain/musicWorkspace';

import { useApp } from '@/context/AppContext';
import {toPublications,type ApiFeedItem} from '@/lib/api/adapters';
import {isRealProposal} from '@/lib/api/realRecords';
import { api } from '@/lib/api/client';
import { useAppTheme } from '@/theme/AppTheme';
import { workspaceLayout, workspaceCanvas } from '@/theme/workspaceLayout';
import type { MusicPublication } from '@/domain/publication';

const PINK = '#CB245C';

type Proposal = {
  id: string;
  trackTitle: string;
  trackPublicationId: string;
  workspaceId?:string;
  description: string;
  status: string;
  createdAt?: string;
  reviewState?: string;
  proposer?: MusicCollaborator;
  publisher?: MusicCollaborator;
};
type ProposalItem = Proposal & { direction: 'received' | 'sent' };
type SharedPiece = {
  publicationId: string;
  title: string;
  primary: ProposalItem;
  participants: MusicCollaborator[];
  pending: boolean;
};

/**
 * The music home has just two families:
 * - Mes créations: privately owned workspaces + authorised shared pieces.
 * - Ma musique: published music owned by this account.
 *
 * An accepted proposal is a property of the SONG, never a third category.
 * A submitted proposal is not collaboration membership.
 */
export default function MusicHub() {
  const theme = useAppTheme();
  const { width } = useWindowDimensions();
  const ws = workspaceLayout(width);
  const narrow = width < 700;
  // Unlike the former 1/2/3 layout, five small tiles fit the desktop music shelf.
  const columns = width < 340 ? 1 : width < 700 ? 2 :
    width < 950 ? 3 : width < 1100 ? 4 : 5;
  const availableWidth = Math.max(0,Math.min(width, ws.maxWidth || width) - ws.contentGutter - ws.gutter);
  const gutter = 14;
  // Keep three cassette thumbnails fully visible across a phone viewport.
  // Extra items scroll horizontally like a music streaming app.
  const tileWidth = narrow
    ? Math.min(142, Math.max(70, Math.floor((availableWidth - 16) / 3)))
    : Math.min(188, Math.max(150,
        Math.floor((availableWidth - (columns - 1) * gutter) / columns)));
  const app = useApp();
  const { items, ready, error } = useMusicWorkspaces();
  const [library,setLibrary]=useState<MusicPublication[]>([]),[libraryState,setLibraryState]=useState<'loading'|'ready'|'error'>('loading');
  useFocusEffect(useCallback(()=>{let active=true;setLibraryState('loading');void api<{items:ApiFeedItem[]}>('/api/me/publications?limit=100',{auth:'required'}).then(r=>{if(active){setLibrary(toPublications(r.items).filter((p):p is MusicPublication=>p.type==='music'));setLibraryState('ready');}}).catch(()=>{if(active)setLibraryState('error');});return()=>{active=false;};},[app.email]));
  const canCreate = ready && !error;
  const [layout, setLayout] = useState<MusicLibraryLayout>('cards');

  const [sent, setSent] = useState<Proposal[]>([]);
  const [received, setReceived] = useState<Proposal[]>([]);
  const [requestsError, setRequestsError] = useState(false);


  useFocusEffect(useCallback(() => {
    let active = true;
    void readMusicLibraryLayout(app.email).then(preferred => {
      if (!active) return;
      setLayout(preferred);

    }).catch(() => {
      if (active) { setLayout('cards'); }
    });
    return () => { active = false; };
  }, [app.email]));

  useFocusEffect(useCallback(() => {
    let live = true;
    setSent([]); setReceived([]); setRequestsError(false);
    void Promise.allSettled([
      api<{items: Proposal[]}>('/api/me/music-proposals?role=sent', {auth:'required'}),
      api<{items: Proposal[]}>('/api/me/music-proposals?role=received', {auth:'required'}),
    ]).then(([outgoing, incoming]) => {
      if (!live) return;
      setSent(outgoing.status === 'fulfilled' ? (outgoing.value.items || []).filter(isRealProposal) : []);
      setReceived(incoming.status === 'fulfilled' ? (incoming.value.items || []).filter(isRealProposal) : []);
      setRequestsError(outgoing.status === 'rejected' || incoming.status === 'rejected');

    });
    return () => { live = false; };
  }, [app.email]));

  const songs = useMemo(() => items.filter(p=>!sent.some(s=>s.workspaceId===p.id)).sort((a,b) =>
    (b.updatedAt || b.createdAt).localeCompare(a.updatedAt || a.createdAt)), [items,sent]);
  const proposals = useMemo<ProposalItem[]>(() => [
    ...received.map(p => ({...p, direction:'received' as const})),
    ...sent.map(p => ({...p, direction:'sent' as const})),
  ].sort((a,b) => (b.createdAt || '').localeCompare(a.createdAt || '')), [sent, received]);

  const accepted = proposals.filter(p => p.status === 'accepted' || p.status === 'published');
  const publishedLocalIds = new Set(songs.map(song => song.publishedId).filter(
    (id): id is string => !!id,
  ));

  const peopleForLocal = (song: MusicProject): MusicCollaborator[] => {
    const acceptedPeople = song.publishedId ? accepted
      .filter(p => p.trackPublicationId === song.publishedId)
      .flatMap(p => p.direction === 'received' ? [p.proposer] : [p.publisher])
      .filter((person): person is MusicCollaborator => !!person?.displayName) : [];
    // Attribution entered by the owner on a local track is a real contributor
    // reference; a private invitation draft is NOT an accepted participant.
    const credited = song.layers.filter(layer => layer.contributor?.trim() &&
      layer.contributor.trim().toLowerCase() !== song.ownerName.trim().toLowerCase() &&
      !['moi','me','you'].includes(layer.contributor.trim().toLowerCase()))
      .map(layer => ({displayName:layer.contributor.trim()}));
    return [...acceptedPeople, ...credited];
  };

  // One remote/shared song card even when several contributors have joined it.
  const sharedPieces = useMemo(() => {
    const grouped = new Map<string, SharedPiece>();
    const ensure = (proposal: ProposalItem, pending: boolean) => {
      const id = proposal.trackPublicationId;
      if (!id || publishedLocalIds.has(id)) return null;
      let piece = grouped.get(id);
      if (!piece) {
        piece = {
          publicationId:id, title:proposal.trackTitle, primary:proposal,
          participants:[], pending,
        };
        grouped.set(id,piece);
      }
      // Never turn an unaccepted application into a confirmed collaborator.
      if (!pending) {
        for (const person of [proposal.publisher, proposal.proposer]) {
          if (person?.displayName && !piece.participants.some(p =>
            p.displayName === person.displayName)) piece.participants.push(person);
        }
        piece.pending = false;
        piece.primary = proposal;
      }
      return piece;
    };
    accepted.forEach(p => ensure(p,false));
    proposals.filter(p=>p.direction==='sent'&&['submitted','rejected'].includes(p.status)&&p.workspaceId).forEach(p=>ensure(p,true));
    // Received requests still refer to a song I own, but are not collaborations yet.
    proposals.filter(p => p.direction === 'received' &&
      (p.status === 'submitted' || p.status === 'draft')).forEach(p => ensure(p,true));
    return [...grouped.values()];
  }, [accepted, proposals, songs]);

  const myCount = songs.length + sharedPieces.length;
  const openPublished=(id:string)=>router.push({pathname:'/music/[id]',params:{id,from:'music-tab'}});
  // A personal music tile is ALWAYS a workspace entry, never the Discovery
  // player. The latter is exclusively for music the viewer is exploring.
  const openMyPiece = (p: ProposalItem) => {
    if(p.workspaceId){router.push({pathname:'/music-proposal-inbox/[id]',params:{id:p.trackPublicationId}});return;}
    const project=items.find(song=>song.publishedId===p.trackPublicationId);
    if(project){
      router.push({pathname:'/music-workspace/[id]',
        params:{id:project.id,tab:p.direction==='received'?'collaborate':'capture'}});
      return;
    }
    router.push({pathname:'/music-collaboration/[id]',
      params:{id:p.trackPublicationId,
        tab:p.direction==='received'?'collaborate':'capture'}});
  };
  const sectionTitle = (title:string,count:number) => <View style={{
    flexDirection:'row',alignItems:'baseline',gap:9,
  }}>
    <Text style={{fontWeight:'800',fontSize:narrow?20:22,color:theme.foreground,
      letterSpacing:-0.5}}>{title}</Text>
    <Text style={{fontSize:12,fontWeight:'600',color:theme.muted}}>{count}</Text>
  </View>;

  const empty = (label:string,action:string,onPress:()=>void) =>
    <Pressable onPress={onPress} accessibilityRole="button"
      style={{flexDirection:'row',gap:11,alignItems:'center',borderRadius:14,
        backgroundColor:theme.dark?'#24242A':'#F4EDE7',
        paddingHorizontal:15,paddingVertical:13,maxWidth:480}}>
      <Ionicons name="musical-notes-outline" size={19} color={PINK}/>
      <View style={{gap:5,flex:1}}>
        <Text style={{color:theme.foreground,fontSize:12}}>{label}</Text>
        <Text style={{color:PINK,fontSize:12,fontWeight:'700'}}>{action}</Text>
      </View>
      <Ionicons name="arrow-forward-outline" size={17} color={PINK}/>
    </Pressable>;

  const tileContainer = {flexDirection:'row' as const,flexWrap:'wrap' as const,
    columnGap:gutter,rowGap:22,alignItems:'flex-start' as const};
  const musicShelf = (tiles:React.ReactNode[]) => layout === 'list'
    ? <View style={{gap:1}}>{tiles}</View>
    : narrow
      ? <ScrollView horizontal showsHorizontalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          style={{flexGrow:0,marginRight:-ws.gutter}}
          contentContainerStyle={{gap:8,paddingRight:ws.gutter+8,paddingBottom:4}}>
          {tiles}
        </ScrollView>
      : <View style={tileContainer}>{tiles}</View>;

  return <SafeAreaView style={{flex:1,backgroundColor:theme.background}}>
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{
      ...workspaceCanvas(width),paddingTop:12,paddingBottom:125,
      gap:narrow?30:37,
    }}>
      <PageHeader title="Musique"/>
      <MusicPrivateInvitations/>

      <View style={{gap:17}}>
        <View style={{flexDirection:'row',justifyContent:'space-between',
          gap:12,alignItems:'center'}}>
          {sectionTitle('Mes créations',myCount)}
          <Pressable accessibilityRole="button"
            accessibilityLabel="Créer un nouveau morceau"
            accessibilityState={{disabled:!canCreate}}
            disabled={!canCreate}
            onPress={canCreate ? () => router.push('/music/new') : undefined}
            style={{minHeight:37,borderRadius:20,backgroundColor:canCreate?PINK:theme.border,
              paddingHorizontal:14,flexDirection:'row',alignItems:'center',gap:5}}>
            <Ionicons name="add" size={19} color={canCreate?'#FFFFFF':theme.muted}/>
            <Text style={{color:canCreate?'#FFFFFF':theme.muted,fontSize:12,fontWeight:'700'}}>Créer</Text>
          </Pressable>
        </View>
        {!ready ? <ActivityIndicator color={PINK}/> : null}
        {error ? <Text style={{color:theme.muted,fontSize:12}}>{error}</Text> : null}
        {myCount ? musicShelf([
          ...songs.map(song => <MusicSongCard key={song.id}
            song={song} layout={layout}
            width={tileWidth} participants={peopleForLocal(song)}
            pendingCount={proposals.filter(p => p.direction === 'received' &&
              p.status === 'submitted' && p.trackPublicationId === song.publishedId).length}/>),
          ...sharedPieces.map(piece => <MusicTile
            key={'shared-'+piece.publicationId} width={tileWidth}
            title={piece.title} mode="draft" layout={layout}
            byline=""
            participants={piece.participants}
            status={piece.pending?(piece.primary.status==='rejected'?'Refusée':piece.primary.direction==='sent'?'Envoyée':'À examiner'):undefined}
            onPress={() => openMyPiece(piece.primary)}/>)
        ]) : ready && !error ? empty('Ton premier morceau commence ici.',
          'Créer un morceau',() => router.push('/music/new')) : null}
        {requestsError ? <Text style={{color:theme.muted,fontSize:10}}>
          Les morceaux partagés nécessitent une session API connectée.
        </Text> : null}
      </View>

      <MusicAlbumsSection/>
      <View style={{gap:16}}>
        <View style={{flexDirection:'row',alignItems:'center',justifyContent:'space-between',flexWrap:'wrap',gap:10}}>
          {sectionTitle('Ma musique',library.length)}
          <Pressable accessibilityRole="button" accessibilityLabel="Ajouter un morceau à ma musique" disabled={!canCreate} accessibilityState={{disabled:!canCreate}} onPress={()=>router.push({pathname:'/music/new',params:{mode:'upload',publish:'1'}})} style={{minHeight:37,borderRadius:20,backgroundColor:PINK,paddingHorizontal:14,flexDirection:'row',alignItems:'center',gap:5}}>
            <Ionicons name="add" size={19} color="#fff"/><Text style={{color:'#fff',fontSize:12,fontWeight:'700'}}>Ajouter</Text>
          </Pressable>
        </View>
        {library.length?musicShelf(library.map(song=><MusicTile key={song.id} width={tileWidth} layout={layout} mode="cassette" title={song.title} byline={song.songAuthor||song.author} artwork={song.coverArt||song.image} audioUrl={song.audioUrl} onPress={()=>openPublished(song.id)} onLearnMore={()=>openPublished(song.id)}/>)):libraryState==='loading'?<ActivityIndicator color={PINK}/>:libraryState==='error'?<Text style={{color:theme.muted,fontSize:12}}>Ma musique est momentanément indisponible.</Text>:<Text style={{color:theme.muted,fontSize:12}}>Tes morceaux publiés apparaîtront ici.</Text>}
        <View style={{flexDirection:'row',flexWrap:'wrap',gap:15}}>
          <Pressable accessibilityRole="button" onPress={()=>router.push({pathname:'/discover',params:{filter:'Musique'}})}><Text style={{color:PINK,fontWeight:'600',fontSize:12}}>Découvrir des musiques →</Text></Pressable>
        </View>
      </View>
    </ScrollView>
    <Nav/>
  </SafeAreaView>;
}
