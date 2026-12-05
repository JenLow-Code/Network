/**
 * Regression guard for the exact JenLow Music UX contract:
 * - Never render fabricated collaborations or sample cassettes;
 * - ordinary creations retain three tabs; private adaptation drafts open their dedicated editor;
 * - Ma musique contains actual published music.
 * Application data must originate from authenticated APIs.
 */
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const base=join(__dirname,'..');
const read=path=>readFileSync(join(base,path),'utf8');
const home=read('app/music-hub.tsx');
const shared=read('app/music-collaboration/[id].tsx');
const personal=read('app/music-workspace/[id].tsx');
const workspace=read('src/components/music/MusicWorkspaceScreen.tsx');
const collaborate=read('src/components/music/MusicCollaborateExperience.tsx');
const authProvider=read('src/context/AuthProvider.tsx');
const detail=read('app/music/[id].tsx');
const owned=read('src/components/music/MusicSongCard.tsx');
const capture=read('src/components/music/MusicCaptureExperience.tsx');
const audioPreview=read('src/components/music/MusicAudioPreview.tsx');
const hooks=read('src/lib/api/hooks.ts');
const more=read('src/components/music/MusicMoreDetails.tsx');
const listener=read('src/components/music/MusicListeningDetail.tsx');
const outgoing=read('app/music-proposal/[id].tsx');
const review=read('app/music-proposal-review/[id].tsx');
const adaptation=read('src/components/music/CollaborationDraftScreen.tsx');
const listenPage=read('app/music-listen/[id].tsx');
const layout=read('app/_layout.tsx');
const nav=read('src/components/navigation/Nav.tsx');

const personalBlock=home.split('const openMyPiece = ')[1]?.split('const sectionTitle = ')[0]||'';
const checks=[
  ['My pieces are derived from server-accepted proposals, never demo projects',
    home.includes("p.status === 'accepted' || p.status === 'published'")&&home.includes('accepted.forEach(p => ensure(p,false))')&&!/demoPreview|acceptedWithDemo|fetchDemo/.test(home)],
  ['Ma musique is backed by the authenticated personal publication catalogue',
    home.includes("'/api/me/publications?limit=100'")&&home.includes("sectionTitle('Ma musique',library.length)")&&!home.includes('demoPreview')],
  ['Discovery, shared workspace and audio preview reject synthetic sources',
    !/fetchDemo|demoFeed|previewDiscovery/.test(hooks)&&!/fetchDemo|demoId|demoAudioAsset/.test(shared)&&
    !audioPreview.includes('demoAudioModules')&&!audioPreview.includes('assets/audio/')&&!collaborate.includes('demo-sarah')],
  ['Personal tiles invoke openMyPiece',
    home.includes('onPress={() => openMyPiece(piece.primary)}')],
  ['Shared tiles open the workspace, never the player',
    personalBlock.includes("pathname:'/music-collaboration/[id]'")&&
    !personalBlock.includes("pathname:'/music/[id]'")],
  ['Owned workspaces preserve Capture, Create and Collaborate',
    personalBlock.includes("pathname:'/music-workspace/[id]'")&&
    owned.includes("pathname: '/music-workspace/[id]'")],
  ['Shared projects require server-authorized conversation and use the same three tabs',
    shared.includes("+'/conversation'")&&shared.includes('!conversationId||!music')&&
    shared.includes('<MusicWorkspaceScreen')&&workspace.includes('<MusicWorkspaceTabs')],
  ['Unauthorized workspaces show an honest error and never mount another project',
    shared.includes('Espace partagé indisponible')&&shared.includes('if(error||!project)')&&
    !shared.includes("if(!loading&&error?.kind==='permission')router.replace('/music-hub')")],
  ['Anonymous users never mount shared workspace or start API calls',
    shared.includes("if(initialized&&!user&&!validationError)router.replace('/login')")&&
    shared.includes('if(!initialized||!user)return')&&
    shared.includes('return <AuthorizedSharedMusicFolder/>')&&
    authProvider.includes('client().auth.getUser(candidate.access_token)')],
  ['Backend 401 must not be mistaken for a rejected collaboration',
    shared.includes("e.status===401||e.code==='not_authenticated'")&&
    shared.includes("kind:'api_session'")&&
    shared.includes('Votre connexion JenLow Network est active')&&
    !shared.includes('Une candidature ne donne pas accès au projet avant acceptation')],
  ['Collaborator permissions and backend outages are separate states',
    shared.includes("e.status===403||e.status===404")&&
    shared.includes("kind:'permission'")&&
    shared.includes("kind:'unavailable'")],
  ['Failed authentication hides workspace tabs and offers return or retry',
    shared.indexOf('if(error||!project)return')<shared.indexOf('return <MusicWorkspaceScreen')&&
    shared.includes('Retour à Musique')&&shared.includes('Réessayer')],

  ['Collaborative Capture identifies who added a resource',
    capture.includes('Modifié par')&&workspace.includes('showEditor={showEditor||!!shared}')],
  ['Collaborate shows the participant roster',
    shared.includes('members:collaborators')&&collaborate.includes('collaborators.length')],
  ['Both routes mount exactly the same editor components, never an alternative workspace',
    personal.includes('<MusicWorkspaceScreen')&&shared.includes('<MusicWorkspaceScreen')&&
    !shared.includes('<MusicWorkspaceTabs')&&!shared.includes('captureRows.map')&&
    workspace.includes('<MusicCaptureExperience')&&workspace.includes('<MusicCreateExperience')&&workspace.includes('<MusicCollaborateExperience')],
  ['Shared read-only adapter cannot mutate owner files or navigate to local editors',
    workspace.includes('if(shared||addingRef.current||file.externalUrl)return;')&&workspace.includes('readOnly={!!shared||passive}')&&
    capture.includes('if(readOnly||!deleteCandidate')&&
    capture.includes('{!readOnly?<Pressable onPress={()=>setActionsOpen')&&
    shared.includes('No private')&&shared.includes('update={()=>{}}')],
  ['Accepted contributions use actual audio, credit and creation date; not a note',
    shared.includes("kind:'audio' as const")&&shared.includes("createdAt:p.createdAt||''")&&shared.includes('title:p.contribution||p.credits')&&
    shared.includes('externalUrl:p.audioUrl')&&capture.includes('audioUrl:file.externalUrl')&&
    !shared.includes("kind:'note' as const,title:p.trackTitle")],
  ['Capture sidebar actions start folded and have a separate plus toggle',
    nav.includes('useState(false)')&&nav.includes('captureTreeOpen&&!passiveSong?([')&&nav.includes('setCaptureTreeOpen(open=>!open)')&&!nav.includes('<MusicFolderCover')],
  ['Capture sidebar uses contextual icons, without shared add affordances',
    nav.includes("icon:'chatbubble-ellipses-outline'")&&
    nav.includes("icon:'mic-outline'")&&
    nav.includes("icon:'document-text-outline'")&&
    nav.includes("icon:'bulb-outline'")&&
    nav.includes("name={action.icon}")&&
    nav.includes("isSharedSong?(captureTreeOpen?'chevron-up':'chevron-down')")&&
    nav.includes("{!isSharedSong&&!passiveSong?<Pressable accessibilityRole=\"button\"")],
  ['The music workspace displays only a known role or its read-only limitation',
    workspace.includes("roleLabel={privateRole==='owner'?undefined:roleLabel}")&&
    workspace.includes("'Rôle non vérifié'")&&
    workspace.includes("musicWorkspaceRoleLabel(shared.viewerRole)")&&
    shared.includes("'/v1/auth/me'")&&
    shared.includes("members.find(person=>person.id===me.user?.id)")],
  ['Capture table editor is sortable and shares row-column widths',
    capture.includes("type CaptureSort='name'|'date'|'type'|'editor'")&&
    capture.includes("sortBy==='editor'")&&
    capture.includes("id:'editor' as const,label:'Modifié par',width:editorWidth")&&
    capture.includes("width={editorWidth}")&&
    capture.includes("roleLabel?<View")],
  ['Capture attribution uses a linked member identity',
    capture.includes('<MusicMemberLink person={editor}')&&shared.includes('editedByHandle:p.proposer?.handle')],
  ['Ma musique cassette and Infos navigate to the published music detail',
    home.includes("pathname:'/music/[id]'")&&home.includes('onPress={()=>openPublished(song.id)}')&&home.includes('onLearnMore={()=>openPublished(song.id)}')&&home.includes("mode:'upload',publish:'1'")&&home.includes('<MusicAlbumsSection/>')&&!home.includes('<MusicListeningDetail')],
  ['Dedicated page renders the compact player with Discovery author header',
    listenPage.includes('<DetailAuthorHeader item={song}')&&
    listenPage.includes('<MusicListeningDetail song={song}')&&
    listenPage.includes('<ScrollView key={id}')],
  ['New listening route requires the same verified login as every private screen',
    layout.includes("'music-listen/[id]'")&&
    layout.includes('<Stack.Protected guard={!!user&&!validationError} redirectTo="/login">')],
  ['Music navigation remains active within the listening page',
    nav.includes("path.startsWith('/music-listen/')")],
  ['Listening view preserves the same full Discover More sections as Discovery',
    listener.includes('<MusicMoreDetails item={song}/>')&&
    detail.includes('<MusicMoreDetails item={item}/>')&&
    more.includes('À propos du morceau')&&
    more.includes('Talents recherchés')&&
    more.includes('Paroles complètes')&&
    more.includes('Partitions')],
  ['Desktop uses a compact cassette and seek line, with actions on the right',
    listener.includes('<CassetteArtwork width={mediaWidth} height={mediaHeight}')&&
    listener.includes('<MusicWaveform key={song.id}')&&
    listener.includes("flexDirection:mobile?'column':'row'")&&
    listener.includes('Collaborer sur ce morceau')],
  ['On mobile users can swipe directly to the next music project',
    listener.includes('PanResponder.create')&&
    listener.includes('onPanResponderRelease')&&
    listener.includes('onSelect(next.id)')&&
    listener.includes('onSelect(previous.id)')],
  ['Listening page has no Continue discovering or related-project shelf',
    !listener.includes('Continuer à découvrir')&&
    !listener.includes('related.slice(0,12).map')&&
    !listener.includes('<MusicTile')],
  ['Right-side collaboration and encouragement controls open the real draft',
    listener.includes("button('Collaborer sur ce morceau'")&&listener.includes("'Encourager l’artiste'")&&
    listener.includes("pathname:'/music-proposal/[id]'")&&!listener.includes('<MusicOutgoingCollabDraft')],
  ['Drafts are persisted and reopened in the private adaptation editor',
    outgoing.includes('store.create(')&&outgoing.includes('collaborationSourceId:song.id')&&
    personal.includes('<CollaborationDraftScreen')&&adaptation.includes('store.flush()')],
  ['Unavailable original and self-collaboration are blocked',
    outgoing.includes('!song||song.isOwner||!song.audioUrl')&&review.includes("store.roles[p.id]==='owner'")],
  ['Final review plays the exact submitted audio at the confirmed revision',
    review.includes('renderReviewedMix(')&&review.includes('audioUrl:mix.uri')&&
    review.includes('body:mix.blob')&&review.includes('store.confirmedRevision(project.id)!==mix.revision')],
  ['Adaptation hides capture and collaboration navigation',
    !adaptation.includes('MusicWorkspaceTabs')&&nav.includes('currentSong&&!currentSong.collaborationSourceId')],
  ['No extra summary panel or duplicated audio player',
    !home.includes('<MusicWaveform key={expandedSong.id}')&&
    !home.includes('borderRadius:15,backgroundColor:theme.surface,gap:14,maxWidth:780')],
  ['Bottom cassette Info uses the focused page, not a side panel',
    home.includes('onLearnMore={()=>openPublished(song.id)}')&&
    !home.includes('expandedForMe')],
  ['Real collaboration CTA opens a draft, rather than navigating into an inbox',
    listener.includes("pathname:'/music-proposal/[id]'")&&outgoing.includes("pathname:'/music-workspace/[id]'")],
  ['Real cassette details retain authorized contact through the dedicated page',
    listener.includes("Contacter l’artiste")&&
    listenPage.includes("api<{conversationId:string}>('/api/conversations'")&&
    listenPage.includes("method:'POST',auth:'required',body:{handle}")],
  ['Legacy player links still check actual authenticated membership',
    detail.includes("+'/conversation'")&&detail.includes("auth:'required'")],
];
let failures=0;
for(const [label,passes] of checks){
  if(passes)console.log('PASS',label);
  else{console.error('FAIL',label);failures++;}
}
if(failures)process.exitCode=1;

// A service-unavailable state must not offer a functioning-looking creation action.
for(const [file,source] of [['music-hub',require('node:fs').readFileSync(require('node:path').resolve(__dirname,'../app/music-hub.tsx'),'utf8')],['profile music',require('node:fs').readFileSync(require('node:path').resolve(__dirname,'../src/components/profile/ProfileMusic.tsx'),'utf8')]]){
  if(!source.includes('disabled={!canCreate}')||!source.includes('accessibilityState={{disabled:!canCreate}}'))throw Error(file+': create action must be disabled while workspaces are unavailable');
}

// New private passive roles have no capture or arrangement mutation affordances.
if(!workspace.includes('if(passive)return;')||!nav.includes('!passiveSong?<Pressable')||!read('src/components/music/MusicEditorPage.tsx').includes("roles[project.id]==='passive'"))throw Error('Passive workspace role must remain read-only');
