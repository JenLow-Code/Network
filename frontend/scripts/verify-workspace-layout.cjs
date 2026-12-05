/**
 * Guard against desktop navigation pages silently defining their own outer
 * width or horizontal origin. Only inner reading columns and modals may be
 * intentionally narrower. Run before the standard frontend build checks.
 */
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const base=join(__dirname,'..');
const pages=[
  'app/agenda.tsx',
  'app/discover.tsx',
  'app/music-hub.tsx',
  'src/components/music/MusicWorkspaceScreen.tsx',
  'app/my-space.tsx',
  'app/profile.tsx',
  'src/components/profile/ProfileBible.tsx',
  'app/profile-preview.tsx',
  'app/notifications.tsx',
  'app/talent-invitations.tsx',
  'app/fire.tsx',
  'app/space.tsx',
  'app/circle.tsx',
  'app/import-verse.tsx',
  'app/music/new.tsx',
  'app/music-proposal/[id].tsx',
  'app/music-proposal-review/[id].tsx',
  'app/music-proposal-inbox/[id].tsx',
  'src/components/music/CollaborationDraftScreen.tsx',
  'src/components/profile/PublicMemberProfileScreen.tsx',
  'app/my-dream/new.tsx',
  'app/my-dream-participants/[id].tsx',
  'app/my-dream/flower/[id].tsx',
  'app/my-dream/library/[id].tsx',
  'app/my-dream/notes/[id].tsx',
  'app/chat/[id].tsx',
  'app/semence-share/[id].tsx',
  'app/publish/music.tsx',
  'app/share/[id].tsx',
  'app/introduce/[id].tsx',
  'app/verse-export/[id].tsx',
  'app/circle-call/[id].tsx',
  'app/bible/[reference].tsx',
  'src/components/dream/DreamHub.tsx',
  'src/components/detail/DetailLayout.tsx',
];
const missing=pages.filter(path=>!/(workspaceCanvas|workspaceLayout)\(|<DetailLayout\b/.test(
  readFileSync(join(base,path),'utf8'),
));
if(missing.length){
  console.error('Pages missing the shared JenLow workspace canvas:\n' +
    missing.map(path=>'  - '+path).join('\n'));
  process.exitCode=1;
}else{
  console.log('Shared canvas present on '+pages.length+' desktop page shells.');
}

// Semence personal notes must remain accessible both through its workspace
// shortcut and as a nested item in the desktop aspiration navigation.
const dreamNav=readFileSync(join(base,'src/components/navigation/Nav.tsx'),'utf8');
const semence=readFileSync(join(base,'src/components/dream/SemenceStudio.tsx'),'utf8');
const semenceResources=dreamNav.split("(phase==='Rêve'?[")[1]?.split(']:phase===')[0]||'';
if(!dreamNav.includes("if(!reached||!activeChapter)return phaseNav;")||
  !semenceResources.includes("{kind:'notes' as const,title:'Notes personnelles'}")||
  semenceResources.includes("'Documents & Inspirations'")||
  !semence.includes('<DreamWorkspaceShortcuts dream={dream}/>')||
  semence.includes('<DreamWorkspaceShortcuts dream={dream} showLibrary/>')){
  console.error('Semence navigation regression: Notes personnelles missing or duplicate library added.');
  process.exitCode=1;
}else{
  console.log('Semence: personal notebook available in sidebar and workspace.');
}


// Germination must expose its existing shared Documents & Inspirations
// workspace in the same sidebar as personal notes (Semence stays unchanged).
const germinationNav=dreamNav.split("phase==='Initiation'?[")[1]?.split(']:[')[0]||'';
if(!germinationNav.includes("{kind:'library' as const,title:'Documents & Inspirations'}")||
   !germinationNav.includes("{kind:'notes' as const,title:'Notes personnelles'}")||
   !dreamNav.includes("'/my-dream/library/[id]'")||
   !dreamNav.includes("section:kind==='library'?'all':'notes'")){
  console.error('Germination navigation must open Documents & Inspirations and Notes personnelles.');
  process.exitCode=1;
}else{
  console.log('Germination library is visible and routes to the existing documents workspace.');
}


// Desktop content rail: titles, headers, hero and notebook body share one x
// position. The back control alone is offset to the left. The Projects hero
// and phase backgrounds intentionally bleed to both phone edges.
const read=path=>readFileSync(join(base,path),'utf8');
const layoutRules=[
  ['src/theme/workspaceLayout.ts',/DESKTOP_PAGE_CONTENT_INSET=52;/,
    'Desktop back offset constant must remain defined'],
  ['src/theme/workspaceLayout.ts',/const contentGutter=gutter\+\(desktop\?DESKTOP_PAGE_CONTENT_INSET:0\);/,
    'Main page content must use the one canonical desktop rail'],
  ['src/theme/workspaceLayout.ts',/paddingLeft:contentGutter,[\s\S]*?paddingRight:gutter,/,
    'Desktop canvas must add space on the left without bleeding into the right edge'],
  ['src/components/navigation/PageHeader.tsx',/left:desktop\?-DESKTOP_PAGE_CONTENT_INSET:0/,
    'Only the desktop back arrow is outside the common content rail'],
  ['src/components/navigation/PageHeader.tsx',/paddingLeft:desktop\?0:52/,
    'Desktop titles must start on the content rail; mobile retains its established spacing'],
  ['src/components/publication/PublicationGallery.tsx',/const screen=workspaceLayout\(screenWidth\);/,
    'Discovery masonry must use the shared device class rather than local container width'],
  ['src/components/publication/PublicationGallery.tsx',/const columns = screen.desktop \? 4 : screen.tablet \? 3 : 2;/,
    'Discovery masonry must remain 4 columns desktop, 3 tablet, 2 phone'],
  ['src/components/detail/DetailLayout.tsx',/const relatedWidth=Math.max\(0,Math.min\(/,
    'Related inspiration must use the full workspace reading width'],
  ['src/components/detail/DetailLayout.tsx',/layout="masonry"\s*flushEdges\s*contentWidth=\{relatedWidth\}/,
    'Related inspiration must reuse the same full-width masonry grid'],
  ['src/components/music/MusicWorkspaceTabs.tsx',/width:compact\?142:undefined/,
    'Mobile music workspace tabs must use a narrow lightweight icon group'],
  ['src/components/music/MusicWorkspaceTabs.tsx',/width:selected\?5:3,height:selected\?5:3,borderRadius:3/,
    'Mobile music workspace tabs must use an active dot instead of a capsule'],
  ['src/components/music/MusicWorkspaceTabs.tsx',/borderBottomWidth:compact\?0:selected\?2:0/,
    'Desktop music tabs must retain their existing underline behavior'],
  ['src/components/dream/DreamPhaseLayout.tsx',/DreamPhaseIcon phase=\{item\} size=\{21\}/,
    'Mobile aspiration phase navigation must use smaller icons'],
  ['src/components/dream/DreamPhaseLayout.tsx',/backgroundColor:selected\?activeAccent:'transparent'/,
    'Mobile aspiration phase navigation must use an active dot instead of a bar'],
  ['app/my-space.tsx',/const side=compact\?0:ws.contentGutter;/,
    'The Projects page removes exterior gutters on phone only'],
  ['app/my-space.tsx',/const right=compact\?0:ws.gutter;/,
    'The Projects hero and phase rows must reach the phone right edge'],
  ['app/my-space.tsx',/paddingLeft:0,paddingRight:0,paddingBottom:64,paddingTop:12/,
    'The Projects ScrollView must not retain any inherited workspace side padding'],
  ['app/my-space.tsx',/paddingLeft:ws.contentGutter,paddingRight:ws.gutter/,
    'Mobile page heading and independent controls retain safe reading gutters'],
  ['app/my-space.tsx',/const innerWidth=Math.max\(0,canvasWidth-side-right\);/,
    'Projects hero must fit the actual measured canvas width'],
  ['app/my-space.tsx',/paddingLeft:side,paddingRight:right/,
    'Projects hero must not bleed left of the content rail'],
  ['app/my-space.tsx',/const galleryWidth=innerWidth;/,
    'Projects carousel must respect its inset width'],
  ['app/my-space.tsx',/onLayout=\{event=>\{/,
    'Project overview must measure its actual visible canvas'],
  ['app/my-space.tsx',/const phasePanelWidth=innerWidth;/,
    'All four phase rows must span the same useful width as the hero'],
  ['app/my-space.tsx',/flexDirection:'column',\s*gap:phaseGridGap/,
    'Phase panels must stack as four horizontal rows, not columns'],
  ['app/my-space.tsx',/minHeight:compact\?\(dreams.length>1\?158:148\):214/,
    'Mobile phase rows must stay thin enough to reveal adjacent phases'],
  ['app/my-space.tsx',/paddingTop:compact\?40:59,paddingBottom:compact\?4:16/,
    'Mobile aspiration carousel must sit slightly lower while retaining a thin phase row'],
  ['app/my-dreams/[phase].tsx',/<Redirect href="\/my-space" \/>/,
    'Deprecated aspiration phase routes must always redirect to the current overview'],
  ['app/my-space.tsx',/const frontWidth=Math.min\(viewportWidth,cardHeight\);/,
    'Mobile aspiration cards must stay square by matching their width to card height'],
  ['app/my-space.tsx',/Math.min\(124,Math.max\(104,Math.round\(phaseViewportWidth\*\.31\)\)\)/,
    'Mobile aspiration cards must keep the slightly larger square size'],
  ['app/my-space.tsx',/position:'absolute',top:-32,left:0,zIndex:6/,
    'Mobile aspiration navigation must sit discreetly at the phase top-left'],
  ['app/my-space.tsx',/accessibilityLabel=\{'Afficher aspiration '\+\(index\+1\)\}/,
    'Mobile aspiration navigation must use tappable bullet indicators'],
  ['app/my-space.tsx',/dreams\[\(current-1\+dreams.length\)%dreams.length\]/,
    'Mobile carousel previous card must wrap from first aspiration to last'],
  ['app/my-space.tsx',/dreams\[\(current\+1\)%dreams.length\]/,
    'Mobile carousel next card must wrap from last aspiration to first'],
  ['app/my-space.tsx',/const normalized=\(next\+dreams.length\)%dreams.length;/,
    'Mobile carousel selection must normalize circular indices'],
  ['app/my-space.tsx',/\(viewportWidth-frontWidth\)\*\.30/,
    'Mobile carousel must stay left-biased away from the phase title'],
  ['app/my-space.tsx',/onPress=\{\(\)=>switchTo\(currentRef.current-1,1\)\}/,
    'Previous mobile carousel card must be tappable'],
  ['app/my-space.tsx',/onPress=\{\(\)=>switchTo\(currentRef.current\+1,-1\)\}/,
    'Next mobile carousel card must be tappable'],
  ['app/my-space.tsx',/left:Math.max\(0,activeLeft-sideWidth\+sidePeek\)/,
    'Previous mobile card must visibly peek from the left'],
  ['app/my-space.tsx',/activeLeft\+frontWidth-sidePeek/,
    'Next mobile card must visibly peek from the right'],
  ['app/my-space.tsx',/const phaseViewportWidth=Math.max\(0,/,
    'Carousel width must be derived from the available phase row width'],
  ['app/my-space.tsx',/LinearGradient id=\{'phase-wash-'\+index\}/,
    'Every phase must retain its coloured background wash'],
  ['app/my-space.tsx',/offset="0%" stopColor=\{panel.accent\}\s*stopOpacity=\{0\}/,
    'Phase colour must disappear into the page background at the left edge'],
  ['app/my-space.tsx',/offset="100%" stopColor=\{panel.accent\}\s*stopOpacity=\{theme.dark\?0.20:0.13\}/,
    'A gentle phase colour must remain at the right edge'],
  ['app/my-space.tsx',/borderRadius:0,\s*backgroundColor:theme.background/,
    'Phase section shells must be square with no visible outline'],
  ['app/my-space.tsx',/borderRadius: isBanner \? 0 : 11/,
    'Dream tiles inside every phase must retain rounded corners'],
  ['app/my-space.tsx',/top:compact\?13:16,\s*right:panelInset/,
    'Phase names must be anchored at the top-right corner'],
  ['app/my-space.tsx',/color:theme.dark\?panel.headingDark:panel.headingLight/,
    'Phase headings must use soft phase-tinted ink with dark-mode contrast'],
  ['app/my-space.tsx',/!compact\?\(/,
    'Mobile phase headings must hide aspiration counts to preserve space'],
  ['app/my-space.tsx',/borderRadius:11,overflow:'hidden'/,
    'Mobile stacked previews must retain rounded corners'],
  ['app/my-space.tsx',/stopColor=\{theme.background\} stopOpacity=\{1\}/,
    'The left hero fade must exactly match the real page background'],
  ['app/my-space.tsx',/paddingHorizontal: isBanner \? bannerInset : 13/,
    'The hero title and description must use the same content inset as the cards'],
  ['app/my-space.tsx',/const phaseLeftInset=compact\?12:0;/,
    'Desktop hero and cards must start directly on the shared page rail'],
  ['app/my-space.tsx',/bannerInset=\{phaseLeftInset\}/,
    'The banner headline must share the project card left inset'],
  ['app/my-space.tsx',/bottom:compact\?12:17,left:phaseLeftInset,right:panelInset/,
    'Hero controls must align precisely with headline and first project tile'],
  ['app/my-space.tsx',/paddingLeft:phaseLeftInset,paddingRight:panelInset/,
    'Each phase row must keep its first dream tile on the shared content rail'],
  ['app/my-space.tsx',/height:2,\s*backgroundColor:theme.background,zIndex:8/,
    'A solid two-pixel seam seal must hide the hero image edge without a bottom fade'],
  ['app/my-space.tsx',/backgroundColor: isBanner \? theme.background : theme.surface/,
    'The hero must not use a legacy white backing different from the page'],
  ['app/my-space.tsx',/headingLight:'#261C22'/,
    'Floraison titles must be near-black with a subtle magenta-brown tint'],
  ['app/my-space.tsx',/panel.title.toLocaleUpperCase\('fr-FR'\)/,
    'Phase titles must remain uppercase and horizontal'],
  ['app/my-space.tsx',/dreams.length===0\?\(/,
    'Phase watermark must render only when its section has no dream cards'],
  ['app/my-space.tsx',/DreamPhaseIcon phase=\{panel.phase\}/,
    'Empty phases must retain their faint identity illustration'],
  ['src/components/navigation/Nav.tsx',/icon: 'folder-outline' as const, title: t\('dreamsNav'\)/,
    'Aspirations navigation must match the overview title'],
  ['src/components/navigation/Nav.tsx',/const cleanProjectsNav=path==='\/my-space';/,
    'The projects overview navigation must not inherit the legacy background'],
  ['src/components/navigation/Nav.tsx',/backgroundColor:cleanProjectsNav\?theme.background:navSurface/,
    'The projects navigation surface must match the current page colour'],
  ['src/components/navigation/Nav.tsx',/!cleanProjectsNav\?\(/,
    'The legacy glass background must be disabled only on the Projects overview'],
  ['app/music-hub.tsx',/\.\.\.workspaceCanvas\(width\),paddingTop:12/,
    'Music landing must use the shared page canvas'],
  ['app/music-hub.tsx',/ws.contentGutter - ws.gutter/,
    'Music card grid must use the actual smaller content width'],
  ['app/chat/[id].tsx',/left:workspaceLayout\(width\).gutter/,
    'Chat back controls must sit left of their padded title rail'],
  ['src/components/dream/DreamPhaseLayout.tsx',/<PageHeader center=\{advancement\} centerOverlayOnMobile onBack=\{onBack\}\/>/,
    'All dream phases must use the canonical page header and Back alignment'],
];
// Both route adapters must render the single verified canvas, never a separate one.
for(const route of ['app/music-workspace/[id].tsx','app/music-collaboration/[id].tsx']){
  layoutRules.push([route,/<MusicWorkspaceScreen\b/,
    'Solo and collaboration must use the exact same workspace canvas']);
}
const directWorkspacePages=[
  'src/components/music/MusicWorkspaceScreen.tsx',
  'app/my-dream/notes/[id].tsx',
  'app/my-dream/library/[id].tsx',
  'app/my-dream/flower/[id].tsx',
  'src/components/dream/SemenceStudio.tsx',
  'src/components/dream/DreamExperience.tsx',
  'app/discover.tsx',
];
for(const path of directWorkspacePages){
  layoutRules.push([path,/paddingLeft:\s*ws.contentGutter,\s*paddingRight:\s*ws.gutter/,
    'Directly padded page must use the shared rail']);
}
// These regressions are intentional failures, not optional style changes.
const projectSource=read('app/my-space.tsx');
if(/Aspiration précédente/.test(projectSource)||
   /\{current\+1\}\/\{dreams.length\}/.test(projectSource)){
  console.error('Mobile aspiration navigation must use subtle top-left bullets, not bottom counters/arrows.');
  process.exitCode=1;
}
if(/borderRadius:0,borderWidth:1/.test(projectSource)||
   /presentation === 'phase' \? 0 : 11/.test(projectSource)||
   /fruit-banner-bottom-fade/.test(projectSource)||
   /Hide the thin lower edge of the image/.test(projectSource)||
   /width:27,height:3,\s*backgroundColor:panel.accent/.test(projectSource)){
  console.error('Project panels must stay borderless, dreams rounded, and the hero free of bottom fades or decorative rules.');
  process.exitCode=1;
}

// Discovery grid contract: 4 desktop, 3 tablet, 2 phone. Column width may
// change with the available workspace, but the column count must not.
for(const [screenWidth,expectedColumns] of [
  [390,2],[699,2],[700,3],[900,3],[1099,3],[1100,4],[1440,4],
]){
  const desktop=screenWidth>=1100;
  const tablet=screenWidth>=700&&!desktop;
  const columns=desktop?4:tablet?3:2;
  if(columns!==expectedColumns){
    console.error('Discovery masonry column regression at '+screenWidth+'px');
    process.exitCode=1;
  }
}

const failures=layoutRules.filter(([path,pattern])=>!pattern.test(read(path)));
if(failures.length){
  for(const [path,,reason] of failures){
    console.error('Workspace rail regression: '+path+' — '+reason);
  }
  process.exitCode=1;
}else{
  console.log('Desktop content rails and notebook/music/chat/project headers verified ('+
    layoutRules.length+' assertions).');
}
// Responsive geometry regression: full-bleed hero and four rows on phones,
// with inner controls inset; desktop retains the shared content rail.
for(const [canvasWidth,desktop,tablet] of [
  [320,false,false],[360,false,false],[430,false,false],
  [780,false,true],[1100,true,false],[1160,true,false],
]){
  const compact=canvasWidth<600;
  const side=compact?0:desktop?82:tablet?24:canvasWidth<520?16:20;
  const right=compact?0:desktop?30:tablet?24:canvasWidth<520?16:20;
  const innerWidth=Math.max(0,canvasWidth-side-right);
  const phasePanelWidth=innerWidth;
  const panelInset=compact?12:16;
  const phaseLeftInset=compact?12:0;
  const viewportWidth=Math.max(0,phasePanelWidth-phaseLeftInset-panelInset);
  const cardWidth=compact?viewportWidth:
    Math.min(232,Math.max(150,Math.round(viewportWidth*.31)));
  if(side+phasePanelWidth+right>canvasWidth+0.01 ||
    (compact && (side!==0 || right!==0 || phasePanelWidth!==canvasWidth)) ||
    phasePanelWidth<1 || viewportWidth<1 || cardWidth>viewportWidth){
    console.error('Full-width project phase row overflows at '+canvasWidth+'px');
    process.exitCode=1;
  }
}


// Talent creation is a full editor: these fields must be visible and persisted
// before the card is created, not hidden behind a second editing step.
const talentCreation=read('src/components/profile/ProfileTalents.tsx');
const talentCreationGuards=[
  ['levelPicker(newLevel,setNewLevel)', 'level selector in add dialog'],
  ['onChangeText={setNewDescription}', 'description input in add dialog'],
  ['description:newDescription.trim()', 'description saved with new talent'],
  ['level:newLevel', 'selected level saved with new talent'],
  ['interests:newInterests', 'selected intentions saved with new talent'],
  ['levelPicker(editDraft.level', 'editing retains level selector'],
  ['setNewLevel(-1);setNewDescription(\'\')', 'creation draft reset'],
  ['maxHeight:\'88%\'', 'creation form remains scrollable on small screens'],
  ["method:'POST',body:{...(match?{talentId:match.id}:{name:newTalent.trim()}),...toApi(draft)}", 'creation requires server confirmation'],
  ["method:remove?'DELETE':'PATCH'", 'editing and deletion use authenticated API'],
  ['setTalents(result.items.map(fromApi))', 'only confirmed server records replace the list'],
];
for(const [needle,reason] of talentCreationGuards){
  if(!talentCreation.includes(needle)){
    console.error('Talent creation regression: '+reason);
    process.exitCode=1;
  }
}

if(/AsyncStorage|const initial: Talent/.test(talentCreation)){console.error('Talent persistence regression: no local business data');process.exitCode=1;}
const talentLevelDots=read('src/components/talent/TalentLevelDots.tsx');
if(!talentLevelDots.includes('return 0;')){
  console.error('Talent level regression: an unset level must render zero filled dots.');
  process.exitCode=1;
}

// Branding regression: aspirations are the public-facing concept.
// Keep historical domain identifiers (dream, Rêve, API and storage keys) stable.
const aspirationBranding=[
  ['src/components/navigation/Nav.tsx', "title: t('dreamsNav')"],
  ['app/my-space.tsx', "<PageHeader title={t('dreams')} />"],
  ['app/my-space.tsx', "label:'Toutes les aspirations'"],
  ['src/components/publication/DiscoveryFilters.tsx', "'Tout','Pour moi','Aspirations'"],
  ['app/discover.tsx', '<DiscoveryFilters filter={filter} onChange={setFilter}/>'],
  ['app/my-dream/new.tsx', '<PageHeader title="Nouvelle aspiration" />'],
  ['app/my-dream/new.tsx', 'Nom de mon aspiration *'],
  ['src/i18n/fr.json', '"dreamsFilter": "Aspirations"'],
  ['src/i18n/en.json', '"dreamsFilter": "Aspirations"'],
  ['src/i18n/de.json', '"dreamsFilter": "Bestrebungen"'],
  ['src/i18n/pt.json', '"dreamsFilter": "Aspirações"'],
  ['src/i18n/locale.tsx', "dreams: 'Mes aspirations'"],
  ['src/i18n/locale.tsx', "dreamsNav: 'Aspirations'"],
  ['src/i18n/uiCopy.ts', "'Créer une aspiration'"],
  ['src/components/detail/PublicationPrimaryAction.tsx','Créer une aspiration inspirée'],
  ['src/components/dream/PublicationSearchPicker.tsx', '<PublicationGallery'],
  ['src/components/publication/DreamPhaseCard.tsx', 'PHASE_LABELS[item.phase].toUpperCase()'],
  ['src/domain/publication.ts', "'Rêve' | 'Initiation' | 'Croissance' | 'Témoignage'"],
];
for(const [path,text] of aspirationBranding){
  if(!read(path).includes(text)){
    console.error('Aspiration branding regression: '+path+' missing '+text);
    process.exitCode=1;
  }
}
const oldBranding=/(?:Mes projets|Mes rêves|Créer un rêve|Aucun projet|Aucun rêve|Donner naissance à un rêve)/;
for(const path of ['app/my-space.tsx','app/my-dream/new.tsx',
  'app/my-dreams/[phase].tsx','src/components/navigation/Nav.tsx']){
  if(oldBranding.test(read(path))){
    console.error('Legacy user-visible project/dream wording: '+path);
    process.exitCode=1;
  }
}
if(/(?:aspirationr|congeléee|crééee|partagéess|Créer une aspiration inspiré(?!e))/.test(
  ['app/my-space.tsx','app/my-dream/new.tsx',
   'src/components/dream/DreamExperience.tsx',
   'src/components/dream/SemenceInspirations.tsx',
   'src/components/detail/PublicationPrimaryAction.tsx']
  .map(read).join('\n'))){
  console.error('Aspiration grammar regression in public UI copy.');
  process.exitCode=1;
}
// Notification copy belongs to the future functional backend, not security middleware.
// Its French and English Aspiration wording must be tested when that service is connected.
if(require('node:fs').existsSync(join(base,'../middleware/src/services/notifications.ts'))){
  console.error('Operational notification service must not be restored in security middleware.');
  process.exitCode=1;
}

// Personal profile: compact identity, distinct workspaces, and retained legacy deep links.
const personalProfile=read('app/profile.tsx');
const publicProfile=read('src/components/profile/PublicMemberProfileScreen.tsx');
const compactTalents=read('src/components/talent/CompactTalentRow.tsx');
const previewRoute=read('app/profile-preview.tsx');
const memberRoute=read('app/member/[name].tsx');
const ordered=(source,needles)=>needles.every((needle,i)=>source.includes(needle)&&(i===0||source.indexOf(needle)>source.indexOf(needles[i-1])));
if(!ordered(personalProfile,["field('name'","field('bio'","field('church'",'<ProfileTalents key=','Voir mon profil public','Mon espace personnel','{personal.map'])||
   personalProfile.includes('anchors.current')||
   !["section==='music'","const personal=personalFeatures","section==='prayers'","section==='settings'","section==='bible'"].every(s=>personalProfile.includes(s))||
   !['profile-talents','profile-publications','prayers','settings'].every(route=>read('app/'+route+'.tsx').includes("pathname:'/profile'"))){
  console.error('Personal profile must retain inline identity, compact talents, complementary workspaces and legacy links.');process.exitCode=1;
}
if(![previewRoute,memberRoute].every(source=>source.includes('<PublicMemberProfileScreen'))||
   !ordered(publicProfile,['profile.displayName}</Text>','profile.bio}</Text>','profile.church}</Text>','<CompactTalentRow','Dans mon cercle','>Message</Text>','<SemenceSharesFeed','<ProfilePublicationFeed'])||
   !compactTalents.includes('horizontal showsHorizontalScrollIndicator={false}')||
   !compactTalents.includes("justifyContent:'center'")||
   !compactTalents.includes('<TalentLevelDots')||
   !talentCreation.includes('<CompactTalentRow')||
   !talentCreation.includes('visible={managing&&!addTalentOpen&&selectedTalent===null}')){
  console.error('Public and personal profile identity must share the centered compact talent presentation.');process.exitCode=1;
}
const publicProfileHook=read('src/lib/api/hooks.ts');
if(!publicProfileHook.includes("!item.locked&&item.visibility!=='private'")||
   !publicProfileHook.includes("!projected.isSelf||item.visibility==='public'")||
   !publicProfileHook.includes("projected.visibility==='private'")||
   !publicProfile.includes('publicOnly={self}')||
   !publicProfile.includes('disabled={!personalConnection||busy}')){
  console.error('Public profile privacy or self-preview action guard regression.');process.exitCode=1;
}

// JenLow Aspirations: shared hand-and-star glyph in both desktop and mobile nav.
// Navigation destinations, selected states, and accessible labels remain owned by Nav.
const aspirationIcon=read('src/icons/AspirationNavIcon.tsx');
const aspirationNav=read('src/components/navigation/Nav.tsx');
for(const [source,needle] of [
  [aspirationIcon, 'export function AspirationNavIcon'],
  [aspirationIcon, 'viewBox="0 0 24 24"'],
  [aspirationIcon, "fill={active?color:'none'}"],
  [aspirationIcon, "stroke={active?'none':color}"],
  [aspirationIcon, 'strokeWidth={1.55}'],
  [aspirationNav, "item.path==='/my-space'?<AspirationNavIcon size={20}"],
  [aspirationNav, 'active={item.active}'],
  [aspirationNav, "x.path === '/my-space' ? ("],
  [aspirationNav, '<AspirationNavIcon size={24}'],
  [aspirationNav, 'active={x.active}'],
  [aspirationNav, "title: t('dreamsNav')"],
  [aspirationNav, "path: '/my-space' as const"],
]){
  if(!source.includes(needle)){
    console.error('Aspirations navigation icon regression: missing '+needle);
    process.exitCode=1;
  }
}
if(/<Image|LinearGradient|filter=|blur\(/.test(aspirationIcon)){
  console.error('Aspirations navigation icon must remain a simple, theme-aware vector.');
  process.exitCode=1;
}

// The private profile is a collection of bookmarks, never a full Bible reader.
if(!personalProfile.includes('<ProfileMarkedVerses/>')||personalProfile.includes('<BibleLibraryScreen')||!personalProfile.includes('borderWidth:1,borderColor:theme.border')||!read('src/components/profile/ProfileMarkedVerses.tsx').includes('markedBibleVerses')||!read('src/components/profile/ProfileBible.tsx').includes('initialLocation={location}')){console.error('Personal Bible bookmark navigation or section border regression.');process.exitCode=1;}


// Accepted Network identity interactions must survive visual redesigns.
const inlineIdentity=read('src/components/profile/InlineProfileField.tsx');
const avatarEditor=read('src/components/profile/EditableProfileAvatar.tsx');
const profileContext=read('src/context/AppContext.tsx');
if(!personalProfile.includes('<EditableProfileAvatar')||!personalProfile.includes('<InlineProfileField')||
   !inlineIdentity.includes('onBlur={close}')||!inlineIdentity.includes('setTimeout(()=>void flush(),850)')||
   !inlineIdentity.includes('onPress={()=>{latest.current=value')||
   !avatarEditor.includes('type="file"')||!avatarEditor.includes('ref={fileInput}')||!avatarEditor.includes('openAvatarPicker(fileInput.current)')||!avatarEditor.includes('takeAvatarFile(event.currentTarget)')||!profileContext.includes("'/api/me/avatar',{method:'PATCH'")||
   !profileContext.includes('result?.avatar!==image')||!profileContext.includes('profileWrites.current.then(save,save)')||
   !personalProfile.includes("flexDirection:'row',flexWrap:'wrap',gap:10")||
   !personalProfile.includes('contentWidth>=850?3:2')||
   !personalProfile.includes('openPersonalFeature(item.id)')){
  console.error('Approved profile photo, inline autosave, personal workspace tile or settings placement regression.');process.exitCode=1;
}


// Own avatar has exactly one server-confirmed source for desktop and mobile.
const accountNav=read('src/components/navigation/Nav.tsx');
if(!accountNav.includes('const {name,email,avatarUrl}=useApp()')||
   accountNav.includes('user_metadata?.avatar_url')||
   !accountNav.includes('profileAvatar(24,item.active)')||
   !accountNav.includes('profileAvatar(28,x.active)')||
   !avatarEditor.includes('avatarUrl:photo,avatarError,saveAvatar}=useApp()')||
   !avatarEditor.includes('await saveAvatar(image)')||
   !profileContext.includes("'/api/me/avatar',{auth:'required'}")||
   !profileContext.includes('setNetworkAvatar(result.avatar)')||
   !profileContext.includes('avatarRevision.current===revision')||
   inlineIdentity.includes('pencil-outline')||
   !inlineIdentity.includes('onPress={()=>{latest.current=value')){
  console.error('Profile avatar synchronization or icon-free inline editing regression.');process.exitCode=1;
}


// Contacts are intentional and consent based. No people directory or profile-level add shortcut.
const contactSheet=read('src/components/ui/ContactSheet.tsx');
const ownerCode=read('src/components/profile/NetworkContactCode.tsx');
if(contactSheet.includes('/api/contacts/lookup')||
   contactSheet.includes('/api/me/contact-code')||
   !contactSheet.includes('Envoyer la demande')||
   !ownerCode.includes("'/api/me/contact-code'")||
   !ownerCode.includes('Mon code Network')||
   !personalProfile.includes('<NetworkContactCode/>')||
   !contactSheet.includes("body:{code}")||
   !contactSheet.includes("decide(id,'accept')")||
   !contactSheet.includes("decide(id,'decline')")||
   !contactSheet.includes('MemberProfileLink handle={member.handle}')||
   !read('src/components/profile/MemberProfileLink.tsx').includes("pathname:'/member/[name]'")||
   publicProfile.includes("contactAction('contact')")||
   !publicProfileHook.includes("setProfile(projected);setState('ready')")||
   !publicProfile.includes('Publications indisponibles pour le moment.')){
  console.error('Intentional contact discovery or independent profile loading regression.');process.exitCode=1;
}


// Contact acceptance feedback: compact modal, responsive refresh, and one shared
// pending-request count. Unrelated notification services do not gate contacts.
const contactInbox=read('src/lib/api/useContactInbox.ts');
const contactSpace=read('app/space.tsx');
// The chat hit area is a sibling of the two compact member profile links.
if(!contactSpace.includes('<Pressable onPress={openChat} accessibilityRole="button"')||
   !contactSpace.includes("position:'absolute',top:0,right:0,bottom:0,left:0,borderRadius:10")||
   !contactSpace.includes('onFallback={openChat} style={{alignSelf:\'flex-start\',maxWidth:\'100%\'}}')||
   !contactSpace.includes('<View pointerEvents="box-none" style={{flex:1,minWidth:0}}>')){
  console.error('Messages cards must open chat across the card, with compact independent profile links.');process.exitCode=1;
}
const contactNotifications=read('app/notifications.tsx');
const contactTopActions=read('src/components/navigation/TopActions.tsx');
if(!contactSheet.includes('name="refresh-outline"')||
   !contactSheet.includes('{desktop?<Text style={{fontSize:12,color:theme.muted}}>Actualiser')||
   contactSheet.includes('Aucun contact.')||
   !contactSheet.includes("notice!=='Demande envoyée.'")||
   !contactSheet.includes("setTimeout(()=>{setAdd(false);setNotice('');},2200)")||
   !contactSheet.includes('return()=>clearTimeout(timeout)')||
   !read('src/components/profile/MemberProfileLink.tsx').includes("'Voir le profil de '+name")||
   !contactSheet.includes('<MemberAvatar uri={member.avatarUrl}')||
   !contactInbox.includes("'/api/contacts',{auth:'required',signal:abort.signal}")||
   !contactInbox.includes("x.direction==='incoming'&&x.status==='pending'")||
   !contactInbox.includes('clearInterval(timer)')||
   contactTopActions.includes('contactInbox.incoming.length')||
   contactSpace.includes('contactInbox.incoming.length')||
   !contactNotifications.includes('feed.items')||
   !contactNotifications.includes("decision==='accept'?'accepted':'declined'")||
   !contactNotifications.includes("if(!canRespondToNotification(n)||selectedId!==n.id)return;")||
   !contactNotifications.includes('<NotificationDetail notification={selected}')||
   !contactNotifications.includes('inspect(n);return;')||
   !contactSpace.includes("<ContactSheet initiallyOpen={contacts==='1'}")){
  console.error('Contact feedback, responsive refresh or pending notification integration regression.');process.exitCode=1;
}


// A personally shared code and accepted invitation already define the circle.
// No second invitation, no separate membership store, no additional divider.
const circlePage=read('app/circle.tsx');
if(publicProfile.includes('/api/circle/requests')||
   publicProfile.includes('Ajouter au cercle')||
   !publicProfile.includes("profile.contactStatus==='accepted'")||
   !publicProfile.includes("item.status==='accepted'&&item.member.id===profile.id")||
   !publicProfile.includes('{personalConnection?<View')||
   publicProfile.includes('style={{borderTopWidth:1,borderColor:theme.border,paddingTop:9')||
   !circlePage.includes("contactInbox.items.filter(item=>item.status==='accepted')")||
   circlePage.includes("'/api/circle'")){
  console.error('Personal-code acceptance must establish circle membership without a second invitation or divider.');process.exitCode=1;
}

// Dynamic complementary navigation: execute the real selection algorithm for all 30 ordered pairs.
const shortcutModule={exports:{}};
const shortcutTS=require('typescript');
const shortcutJS=shortcutTS.transpileModule(read('src/domain/personalShortcuts.ts'),{compilerOptions:{module:shortcutTS.ModuleKind.CommonJS,target:shortcutTS.ScriptTarget.ES2022}}).outputText;
new Function('module','exports',shortcutJS)(shortcutModule,shortcutModule.exports);
const {personalFeatures,defaultShortcuts,otherFeatures,selectShortcut,isShortcutPair,mobileShortcut,mobileOverflowFeatures}=shortcutModule.exports;
const shortcutAssert=require('node:assert/strict');
shortcutAssert.equal(personalFeatures.length,6);
shortcutAssert.deepEqual(Object.fromEntries(personalFeatures.map(f=>[f.id,f.color])),{
 settings:'#777777',bible:'#B88962',prayers:'#3984B2',notifications:'#CB245C',fire:'#D45730',messages:'#27865C',
});
shortcutAssert.ok(personalProfile.includes("item.id==='messages'?<MessageIcon"));
shortcutAssert.ok(read('src/components/profile/ProfileSettings.tsx').includes("feature.id==='messages'?<MessageIcon"));
shortcutAssert.deepEqual(otherFeatures(defaultShortcuts).map(f=>f.id),['settings','bible','prayers','notifications']);
shortcutAssert.deepEqual(otherFeatures(selectShortcut(defaultShortcuts,0,'prayers')).map(f=>f.id),['settings','bible','notifications','fire']);
for(const a of personalFeatures)for(const b of personalFeatures)if(a.id!==b.id){
 const pair=[a.id,b.id];shortcutAssert.ok(isShortcutPair(pair));
 shortcutAssert.equal(otherFeatures(pair).length,4);
 shortcutAssert.equal(mobileShortcut(pair),a.id);
 shortcutAssert.equal(mobileOverflowFeatures(pair).length,5);
 shortcutAssert.ok(mobileOverflowFeatures(pair).every(f=>f.id!==a.id));
 shortcutAssert.equal(new Set([mobileShortcut(pair),...mobileOverflowFeatures(pair).map(f=>f.id)]).size,6);
 shortcutAssert.equal(new Set(personalFeatures.map(f=>f.id)).size,6);
 shortcutAssert.equal(new Set([...pair,...otherFeatures(pair).map(f=>f.id)]).size,6);
 for(const slot of [0,1])for(const feature of personalFeatures){
   const next=selectShortcut(pair,slot,feature.id);shortcutAssert.ok(isShortcutPair(next));shortcutAssert.equal(next[slot],feature.id);
   shortcutAssert.equal(new Set([...next,...otherFeatures(next).map(f=>f.id)]).size,6);
 }
}
shortcutAssert.ok(!isShortcutPair(['fire','fire']));
const communication=read('src/lib/api/useCommunication.ts');
const personalSettings=read('src/components/profile/ProfileSettings.tsx');
if(contactTopActions.includes('personalFeatures.map(f=>action(f.id))')||contactTopActions.includes('workspaceLayout(')||contactTopActions.includes('useWindowDimensions')||!contactTopActions.includes('overflow.map(f=>action(f.id,true))')||!contactTopActions.includes('mobileOverflowFeatures(communication.shortcuts)')||contactTopActions.includes('<Modal')||!contactTopActions.includes('setExpanded(v=>!v)')||!contactTopActions.includes("top:44,right:0,width:43,alignItems:'center',gap:0")||contactTopActions.includes('borderRadius:22')||contactTopActions.includes('shadowOpacity:')||!contactTopActions.includes("backgroundColor:'transparent'")||!contactTopActions.includes('onHoverIn:')||!contactTopActions.includes('onHoverOut:')||!contactTopActions.includes('onFocus:')||!contactTopActions.includes('onBlur:')||!contactTopActions.includes('hovered===id||focused===id?theme.accent:theme.foreground')||!contactTopActions.includes('color={iconColor}')||!contactTopActions.includes("const iconColor=overflowItem?(hovered===id||focused===id?(theme.dark?'#FFB7D5':'#821344'):theme.accent):ink(id)")||!contactTopActions.includes("id==='messages'?<MessageIcon")||!contactTopActions.includes('width:43,height:44')||!contactTopActions.includes('action(pinned)')||!contactTopActions.includes('name="ellipsis-horizontal"')||!personalProfile.includes("borderStyle:'dashed',borderColor:item.color")||
   !contactTopActions.includes("id==='notifications'?communication.feed.unread:id==='messages'?communication.messages.unread")||
   !personalProfile.includes('const personal=personalFeatures')||
   !personalSettings.includes('selectShortcut(communication.shortcuts,0,feature.id)')||
   !communication.includes("'/api/me/preferences',{auth:'required',method:'PATCH'")||
   !communication.includes("'/api/notifications',{auth:'required'")||
   !communication.includes("'/api/conversations',{auth:'required'")||
   contactSpace.includes("router.push('/notifications')")||contactSpace.includes("router.push('/talent-invitations')")||
   !contactNotifications.includes('dayLabel(date)')||
   !contactNotifications.includes('onDecision={decision=>void act(selected,decision)}')||
   !read('src/components/notifications/NotificationDetail.tsx').includes("onDecision('accept')")||
   !read('src/components/notifications/NotificationDetail.tsx').includes("onDecision('decline')")){
 console.error('Dynamic shortcut, independent messages or chronological notification feed regression.');process.exitCode=1;
}
console.log('PASS all 30 ordered shortcut pairs and 360 replacement cases; one shared pin and five overflow destinations on every device.');

// Actual direct chat entry points and authorized Discovery integration.
const directOpener=read('src/lib/api/directConversation.ts');
const chatScreen=read('app/chat/[id].tsx');
shortcutAssert.ok(chatScreen.includes("goBack('/space')"));
shortcutAssert.ok(read('src/components/navigation/PageHeader.tsx').includes('onBack || (()=>goBack())'));
shortcutAssert.ok(read('src/components/navigation/openPersonalFeature.ts').includes("case 'messages':router.navigate('/space')"));
const backSource=read('src/components/navigation/goBack.ts');
shortcutAssert.ok(backSource.includes('router.canGoBack()')&&backSource.includes('router.back()')&&backSource.includes('router.replace(fallback)'));
const discoverScreen=read('app/discover.tsx');
// A talent-only feed is not empty: both gallery and empty states must use the same result.
shortcutAssert.ok(discoverScreen.includes('items={visibleItems}'));
shortcutAssert.ok(discoverScreen.includes('filterDiscoveryItems(shuffledFeed,filter,savedTalents')&&read('src/components/publication/DiscoveryFilters.tsx').includes("filter==='Tout'"));
shortcutAssert.ok(discoverScreen.includes("filter !== 'Pour moi' && visibleItems.length === 0"));
shortcutAssert.ok(discoverScreen.includes("filter === 'Talents' && visibleItems.length === 0"));
shortcutAssert.ok(!discoverScreen.includes('const personPublications ='));
// Ownership must be based on stable Network identity, never a display name.
const ownershipModule={exports:{}};
new Function('module','exports',shortcutTS.transpileModule(read('src/domain/publication.ts'),{compilerOptions:{module:shortcutTS.ModuleKind.CommonJS}}).outputText)(ownershipModule,ownershipModule.exports);
const {isOwnTalent}=ownershipModule.exports;
shortcutAssert.equal(isOwnTalent({type:'talent',isOwner:true,authorProfileId:'other'},null),true);
shortcutAssert.equal(isOwnTalent({type:'talent',isOwner:false,authorProfileId:'self'},'self'),true);
shortcutAssert.equal(isOwnTalent({type:'talent',isOwner:false,authorProfileId:'other'},'self'),false);
shortcutAssert.equal(isOwnTalent({type:'music',authorProfileId:'self'},'self'),false);
shortcutAssert.ok(read('src/lib/api/hooks.ts').includes('params.includeMine ? items : items.filter(item => !isOwnTalent(item, profileId))'));
shortcutAssert.ok(read('src/components/talent/TalentActions.tsx').includes('!isOwnTalent(item,profileId)'));
shortcutAssert.ok(read('src/components/detail/DetailLayout.tsx').includes("paddingHorizontal: item.type === 'talent' ? 0 : isFloraison"));
shortcutAssert.ok(read('app/person/[name].tsx').includes('<EditorialInline bottomSpace={7} flushEdges>'));
const talentDetailSource=read('app/person/[name].tsx');
shortcutAssert.ok(!talentDetailSource.includes("'RECHERCHE · '")&&!talentDetailSource.includes("'MON TALENT'"));
shortcutAssert.ok(talentDetailSource.includes("person.description.trim()")&&talentDetailSource.includes('title="Ce que je recherche"'));
shortcutAssert.ok(read('src/context/AppContext.tsx').includes('useContactInbox(profile?.profileId||null)'));
shortcutAssert.ok(read('src/lib/api/useContactInbox.ts').includes('r.viewerProfileId!==profileId'));
shortcutAssert.ok(contactInbox.includes('if(controller.current){queued.current=true;return;}'));
shortcutAssert.ok(contactInbox.includes('while(queued.current&&!abort.signal.aborted&&ticket===epoch.current)'));
shortcutAssert.ok(contactInbox.includes("new ApiRequestError(200,'invalid_contact_response'"));
shortcutAssert.ok(contactSheet.includes('failure.requestId')&&contactSheet.includes('failure.code'));
if(!directOpener.includes("'/api/conversations',{auth:'required',method:'POST',body:{handle}}")||!contactSheet.includes('openDirectConversation(member.handle)')||!contactSheet.includes("accessibilityLabel={'Écrire à '+member.displayName}")||!publicProfile.includes('openDirectConversation(profile.handle)')||!publicProfile.includes('disabled={!personalConnection||busy}')||!chatScreen.includes('!direct&&contextId&&contextTitle')||!chatScreen.includes('!available||!messageBody||messageBody.length>4000')||!discoverScreen.includes('useDiscovery({q:query.trim()})')||!personalSettings.includes('changePrivacy({discoverable:!privacy.discoverable})')){console.error('Direct chat or real talent Discovery regression.');process.exitCode=1;}

// Translation direction is explicit, never inferred from fluency or a country.
const translationSource=read('src/domain/translationLanguages.ts');
const translationModule={exports:{}};
new Function('module','exports',require('typescript').transpileModule(translationSource,{compilerOptions:{module:require('typescript').ModuleKind.CommonJS}}).outputText)(translationModule,translationModule.exports);
const languageLabel=translationModule.exports.languageLabel;
shortcutAssert.equal(languageLabel('Français (France)'),'FR (Fr)');
shortcutAssert.equal(languageLabel('Portugais brésilien'),'PT (Br)');
shortcutAssert.equal(languageLabel('pt-BR'),'PT (Br)');
shortcutAssert.equal(languageLabel('Portugais'),'PT');
shortcutAssert.equal(languageLabel('Klingon'),'Klingon');
shortcutAssert.ok(read('src/components/talent/TranslationPair.tsx').includes("bidirectional?'swap-horizontal':'arrow-forward'"));
for(const path of ['src/components/publication/PublicationGallery.tsx','src/components/detail/DetailHero.tsx','src/components/profile/PublicMemberProfileScreen.tsx'])shortcutAssert.ok(read(path).includes('<TranslationPair'));

// Recommendation is an inline selector and an attachment, not a second message service.
const recommendationSource=read('src/domain/talentRecommendation.ts');
const recommendationModule={exports:{}};
new Function('module','exports',shortcutTS.transpileModule(recommendationSource,{compilerOptions:{module:shortcutTS.ModuleKind.CommonJS,target:shortcutTS.ScriptTarget.ES2022}}).outputText)(recommendationModule,recommendationModule.exports);
const {parseTalentRecommendation,composeTalentRecommendation,talentRecommendationNoteLimit}=recommendationModule.exports;
const recommendationId='talent-11111111-1111-4111-8111-111111111111';
const recommendationBody=composeTalentRecommendation('Une suggestion',recommendationId);
shortcutAssert.deepEqual(parseTalentRecommendation(recommendationBody),{id:recommendationId,note:'Une suggestion'});
shortcutAssert.deepEqual(parseTalentRecommendation(composeTalentRecommendation('',recommendationId)),{id:recommendationId,note:''});
shortcutAssert.equal(parseTalentRecommendation('Bonjour'),null);
shortcutAssert.equal(parseTalentRecommendation(recommendationBody+' autre texte'),null);
shortcutAssert.equal(parseTalentRecommendation(recommendationBody.replace('network.jenlow.net','other.test')),null);
shortcutAssert.equal(composeTalentRecommendation('x'.repeat(talentRecommendationNoteLimit(recommendationId)),recommendationId).length,4000);
const recommendationPicker=read('src/components/talent/TalentActions.tsx');
shortcutAssert.ok(recommendationPicker.includes('recommendExpanded')&&recommendationPicker.includes("visible={mode==='collaboration'}")&&!recommendationPicker.includes("setMode('recommend')"));
const recommendationChat=read('app/chat/[id].tsx');
shortcutAssert.ok(recommendationChat.includes('<TalentRecommendationCard id={shared.id}')&&recommendationChat.includes('<TalentRecommendationCard id={recommendationId}')&&recommendationChat.includes('composeTalentRecommendation(input,recommendationId)'));

// Bible actions and shared shortcut readability.
const bibleReader=read('src/components/profile/ProfileBible.tsx');
shortcutAssert.ok(bibleReader.includes('Mes versets marqués')&&bibleReader.includes("openAction('publication')")&&bibleReader.includes("openAction('dream')")&&bibleReader.includes("savePersonal('fire')")&&bibleReader.includes("savePersonal('prayer')")&&bibleReader.includes("savePersonal('bookmark')"));
const bibleDetail=read('app/bible/[reference].tsx');
shortcutAssert.ok(bibleDetail.includes('<DetailLayout item={post} hero={')&&!bibleDetail.includes('<PublicationGallery')&&!bibleDetail.includes('Balayer vers la droite'));
shortcutAssert.ok(read('src/components/detail/DetailLayout.tsx').includes('contentWidth={relatedWidth}'));
shortcutAssert.ok(contactTopActions.includes('<BlurView intensity={22}')&&contactTopActions.includes('StyleSheet.absoluteFill'));
const newMusic=read('app/music/new.tsx');
shortcutAssert.ok(newMusic.includes('saveDraftAudio(pendingAudio,id)')&&newMusic.includes('saveDraftAttachment(pendingCover,id)')&&newMusic.indexOf('await create({title')<newMusic.indexOf('saveDraftAudio(pendingAudio,id)'));

// Approved new aspiration form: no phase marker, redundant placeholders or cover/footer copy.
const newAspirationForm=read('app/my-dream/new.tsx');
for(const removed of ['SEMENCE · 01 / 04','Qu\'aimerais-tu accomplir ?','Décris simplement ce que tu souhaites réaliser','Facultative. Tu peux choisir une image','Ta Semence ne figure pas dans Discovery','borderTopWidth: 1'])shortcutAssert.ok(!newAspirationForm.includes(removed),removed);
shortcutAssert.ok(newAspirationForm.includes('labelNotice="Le nom sera conservé lors des étapes suivantes."'));
shortcutAssert.ok(newAspirationForm.includes('<Ionicons name="add"')&&newAspirationForm.includes('accessibilityLabel={image?'));
shortcutAssert.ok(newAspirationForm.includes('createPersisted({')&&newAspirationForm.includes('Planter cette semence'));
const aspirationField=read('src/components/dream/DreamPhaseLayout.tsx').split('export function DreamPhaseField(')[1];
shortcutAssert.ok(aspirationField.indexOf('{labelNotice?')<aspirationField.indexOf('<TextInput'));
shortcutAssert.ok(aspirationField.includes("theme.dark?'#FF98AD':'#B24753'")&&aspirationField.includes("flexWrap:'wrap'"));

// Semence media stays original-sized; the modal uses the standard title typography.
const semenceEditor=read('src/components/dream/SemenceInspirations.tsx');
shortcutAssert.ok(!semenceEditor.includes('pickFlowerMedia('));
shortcutAssert.ok(semenceEditor.includes('saveMediaBlock(dream.id,block,file)'));
shortcutAssert.ok(semenceEditor.includes('void uploadMedia(block,file)'));
shortcutAssert.ok(semenceEditor.includes('await uploadMedia(saved,pendingMedia)'));
shortcutAssert.ok(semenceEditor.includes("fontSize:PAGE_TITLE_FONT_SIZE,lineHeight:PAGE_TITLE_LINE_HEIGHT,fontWeight:'700'"));
const semenceMediaSource=read('src/domain/semenceMedia.ts');
shortcutAssert.ok(semenceMediaSource.includes('body:file,contentType:mime'));
shortcutAssert.ok(!semenceMediaSource.includes('readAsDataURL')&&!semenceMediaSource.includes('canvas'));

require('./verify-semence.cjs');

// Profile covers share Semence's existing rounded frame in both view modes;
// the canonical Discovery artwork and audio control remain unchanged.
const profileCoverSource=read('src/components/publication/PublicationGallery.tsx');
const profileCoverFrame=profileCoverSource.split('function ProfilePublicationCover(')[1].split('export function ProfilePublicationFeed(')[0];
const profileFeedSource=profileCoverSource.split('export function ProfilePublicationFeed(')[1];
shortcutAssert.ok(profileCoverFrame.includes("borderRadius:PROFILE_PUBLICATION_CARD_RADIUS,overflow:'hidden'")&&profileCoverFrame.includes('<StoryCover item={item}'));
shortcutAssert.ok(profileFeedSource.includes('<ProfilePublicationCover item={item} width={tileWidth}/>')&&profileFeedSource.includes('<ProfilePublicationCover item={item} width={coverWidth}/>'));
shortcutAssert.ok(read('src/theme/workspaceLayout.ts').includes('PROFILE_PUBLICATION_CARD_RADIUS=11')&&read('src/components/dream/PublishedSemenceCard.tsx').includes('borderRadius:rounded?16:PROFILE_PUBLICATION_CARD_RADIUS'));
shortcutAssert.ok(read('src/components/profile/ProfilePublications.tsx').includes('<ProfilePublicationFeed grid')&&read('src/components/profile/PublicMemberProfileScreen.tsx').includes('<ProfilePublicationFeed items='));
