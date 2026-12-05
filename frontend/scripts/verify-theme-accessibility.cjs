/* Check the shared palette and the highest-risk navigation / theme invariants.
 * This complements, but does not replace, real screenshots on devices. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const source = name => fs.readFileSync(path.join(root, name), 'utf8');

const theme = source('src/theme/AppTheme.tsx');
const names = ['background', 'surface', 'foreground', 'muted', 'accent'];
const palette = {};
for (const name of names) {
  const expression = new RegExp(name + ": dark \\? '(#[0-9a-fA-F]{3}(?:[0-9a-fA-F]{3})?)' : '(#[0-9a-fA-F]{3}(?:[0-9a-fA-F]{3})?)'");
  const match = theme.match(expression);
  assert.ok(match, 'Theme token not found: ' + name);
  palette[name] = { dark: match[1], light: match[2] };
}
function luminance(value) {
  const hex = value.length === 4 ? value.slice(1).split('').map(ch => ch + ch).join('') : value.slice(1);
  const components = hex.match(/../g).map(v => parseInt(v, 16) / 255)
    .map(v => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  return .2126 * components[0] + .7152 * components[1] + .0722 * components[2];
}
function contrast(a, b) {
  const [lighter, darker] = [luminance(a), luminance(b)].sort((a, b) => b - a);
  return (lighter + .05) / (darker + .05);
}
for (const mode of ['light', 'dark']) {
  for (const base of ['background', 'surface']) {
    for (const text of ['foreground', 'muted', 'accent']) {
      const ratio = contrast(palette[base][mode], palette[text][mode]);
      assert.ok(ratio >= 4.5, mode + ': ' + text + ' on ' + base +
        ' contrast is only ' + ratio.toFixed(2) + ':1');
    }
  }
}
const nav = source('src/components/navigation/PageHeader.tsx');
assert.ok(nav.includes('left:desktop?-DESKTOP_PAGE_CONTENT_INSET:0') &&
  nav.includes('paddingLeft:desktop?0:52'),
  'Shared Back and title alignment must stay consistent');
const hero = source('src/components/dream/DreamPhaseLayout.tsx');
assert.ok(hero.includes('<PageHeader center={advancement} centerOverlayOnMobile onBack={onBack}/>') &&
  hero.includes("import { PageHeader } from '@/components/navigation/PageHeader';") &&
  hero.includes('const phasesInTopRow = width >= 760;') &&
  !hero.includes('{!phasesInTopRow ?') &&
  hero.includes('accessibilityRole="tablist"') &&
  hero.includes("accessibilityState={{selected,disabled:!reached||!onNavigate}}") &&
  hero.indexOf('const advancement =') < hero.indexOf('return <View style={{marginBottom:desktop?17:18}}>') &&
  hero.indexOf('{dream.title}') > hero.indexOf('style={{width:coverSize,height:coverSize') &&
  !hero.includes('<PageHeader title={dream.title}'),
  'Dream progress belongs at the top; title and description beside photo; phases remain accessible');
// Mobile tabs remain icons only so narrow headers never clip the selected label.
// Text labels and tab selection semantics stay available to assistive technology.
const musicTabs = source('src/components/music/MusicWorkspaceTabs.tsx');
assert.ok(musicTabs.includes("accessibilityRole=\"tablist\"") &&
  musicTabs.includes('accessibilityLabel={item.title}') &&
  musicTabs.includes('accessibilityState={{selected}}') &&
  musicTabs.includes("width:compact?142:undefined") &&
  musicTabs.includes("flexDirection:compact?'column':'row'") &&
  musicTabs.includes("backgroundColor:selected?'#CB245C':'transparent'") &&
  musicTabs.includes("color={selected?'#CB245C':theme.muted}"),
  'Phone Music tabs must keep accessible magenta icon-and-dot selection');
const discover = source('app/discover.tsx');
const discoveryFilters=source('src/components/publication/DiscoveryFilters.tsx');
const publicationPicker=source('src/components/dream/PublicationSearchPicker.tsx');
assert.ok(discover.includes('<DiscoveryFilters filter={filter} onChange={setFilter}/>') &&
  publicationPicker.includes('<DiscoveryFilters filter={filter} onChange={setFilter}/>') &&
  discoveryFilters.includes('accessibilityRole="tablist"') &&
  discoveryFilters.includes('<Pill key={f} text={title(f)} active={filter===f}') &&
  discoveryFilters.includes('onPress={()=>onChange(f)}'),
  'Discovery must preserve the current accessible, labelled filter pills on phone and desktop');
assert.ok(hero.includes('const iconOnlyPhases = narrow;') &&
  hero.includes("tintColor={selected?activeAccent:reached?theme.muted:theme.border}") &&
  hero.includes('accessibilityLabel={\'Ouvrir \'+PHASE_LABELS[item]}') &&
  hero.includes("accessibilityState={{selected,disabled:!reached||!onNavigate}}") &&
  hero.includes('minHeight:iconOnlyPhases?34:') &&
  hero.includes("backgroundColor:selected?activeAccent:'transparent'") &&
  hero.includes('{iconOnlyPhases ?'),
  'Dream phase tabs must be icon-only on phones while preserving phase colours and locking');

// The four aspiration icons and their selected stage dot live inside the single
// PageHeader on phones. Music gets its own pill/segment surface, separate from
// the global Back, Fire, and Chat buttons.
assert.ok(hero.includes('<PageHeader center={advancement} centerOverlayOnMobile onBack={onBack}/>') &&
  !hero.includes('>{advancement}</View>') &&
  /\{iconOnlyPhases \?[\s\S]*?DreamPhaseIcon[\s\S]*?backgroundColor:selected\?activeAccent:'transparent'/.test(hero),
  'Mobile phase icons and selected progress dot must share the top header');
assert.ok(musicTabs.includes("backgroundColor:'transparent',borderWidth:0,padding:0") &&
  musicTabs.includes("width:compact?142:undefined") &&
  musicTabs.includes('accessibilityRole="tablist"'),
  'Mobile Music tabs need their own light icon-only group, separate from global actions');

// Semence must display the existing inspiration moodboard, its + control,
// and the original chooser for links, documents, images, verses and references.
const semence = source('src/components/dream/SemenceStudio.tsx');
const inspirations = source('src/components/dream/SemenceInspirations.tsx');
assert.ok(semence.includes("import SemenceInspirations from './SemenceInspirations'") &&
  semence.includes('<SemenceInspirations dream={dream} editable={editable} addRequestToken={addRequestToken}') &&
  semence.includes('stickyHeaderIndices={[2]}') &&
  semence.includes('onPress={()=>setAddRequestToken(value=>value+1)}') &&
  semence.indexOf('<SemenceInspirations') < semence.indexOf('{!ws.desktop?footer:null}') &&
  inspirations.includes('accessibilityLabel="Ajouter une inspiration"') &&
  source('src/components/dream/semenceInspirationKinds.ts').includes("kind:'document'") &&
  source('src/components/dream/semenceInspirationKinds.ts').includes("kind:'link'"),
  'Semence must restore its saved inspiration board and full add-inspiration menu');
assert.ok(nav.includes('centerOverlayOnMobile') &&
  nav.includes('left:desktop?0:52,right:desktop?224:90') &&
  hero.includes('centerOverlayOnMobile onBack={onBack}'),
  'Mobile dream phase tabs must occupy the same top header row between Back and Fire/Chat');

// Empty Semence keeps the complete inspiration picker one tap away. Actions
// sit below the scrolling inspiration canvas, rather than midway down the page.
const navTree = source('src/components/navigation/Nav.tsx');
const publishedCard = source('src/components/dream/PublishedSemenceCard.tsx');
const sharePanel = source('src/components/dream/SemenceShare.tsx');
assert.ok(semence.includes('accessibilityLabel="Ajouter une inspiration"') &&
  inspirations.includes('accessibilityRole="link"') &&
  inspirations.includes('Ajouter une inspiration') &&
  inspirations.includes("setChoosing(true);setMessage('');"),
  'Empty inspirations need a working inline link to the original media/link/document picker');
assert.ok(semence.indexOf('{!ws.desktop?footer:null}') < semence.indexOf('</ScrollView>') &&
  semence.indexOf('</ScrollView>') < semence.indexOf('{ws.desktop?footer:null}') &&
  semence.includes('<DreamMilestoneActions anchored={ws.desktop} equalUtilityButtons secondaryFirst') &&
  semence.includes('primaryLabel="Faire germer cette semence"') &&
  semence.includes('secondaryLabel={hasPublication?"Mettre à jour la publication":"Publier cette semence"}') &&
  semence.includes('destructiveLabel="Arracher"'),
  'Semence actions must anchor only on desktop, scroll below inspirations on touch layouts, and keep equal utility widths');
assert.ok(navTree.includes("phase==='Rêve'?[") &&
  navTree.includes("{kind:'notes' as const,title:'Notes personnelles'}") &&
  !navTree.includes("||phase==='Rêve')return phaseNav;"),
  'Semence personal notes must be reachable from the sidebar');
assert.ok(publishedCard.includes("justifyContent:'flex-start'") &&
  sharePanel.includes("<View style={{alignItems:'flex-start'}}>"),
  'Semence publication headers and the publication preview default to left alignment');

// The personal shortcut icons once rendered as isolated symbols on the far left
// of full-width pages. Only those two rows should omit their leading icon.
const shortcuts = source('src/components/dream/DreamWorkspaceShortcuts.tsx');
assert.ok(shortcuts.includes('!hideLeadingIcon ?') &&
  /label="Notes personnelles"[\s\S]{0,100}hideLeadingIcon/.test(shortcuts) &&
  /label="Documents & Inspirations"[\s\S]{0,100}hideLeadingIcon/.test(shortcuts) &&
  shortcuts.includes("name={icon}"),
  'Notes and Documents links must stay right-aligned without leading icons');
// Stage advancement belongs in a dedicated in-flow destination across the
// full reading rail. The forward action is visually last on desktop, first on
// mobile. Pausing and destroying remain smaller utility actions.
const milestone = source('src/components/dream/DreamMilestoneActions.tsx');
assert.ok(!milestone.includes('PROCHAINE ÉTAPE') &&
  !milestone.includes("fontFamily:'serif'") &&
  milestone.includes("minWidth:desktop?194:undefined") &&
  milestone.includes("backgroundColor:pressed?'#292929':'#151515'") &&
  milestone.includes('secondaryFirst ? <>{secondary}{destructive}</> : <>{destructive}{secondary}</>') &&
  milestone.includes("equalUtilityButtons ? 174") &&
  milestone.includes("marginTop:anchored?0:desktop?30:23") &&
  milestone.includes("accessibilityState={{disabled:primaryDisabled}}"),
  'The three actions must retain their hierarchy with optional equal-width Semence utilities');
for (const [file,nextStage] of [
  ['src/components/dream/SemenceStudio.tsx','Germination'],
  ['src/components/dream/DreamExperience.tsx','Croissance'],
  ['app/my-dream/flower/[id].tsx','Publication'],
]) {
  const content = source(file);
  assert.ok(content.includes('DreamMilestoneActions') &&
    content.includes('nextStage="' + nextStage + '"'),
    'Dream stage must identify the next milestone instead of a floating action row: ' + file);
}
assert.ok(source('src/components/dream/DreamExperience.tsx').includes('nextStage="Floraison"'),
  'Croissance needs the same full-width milestone footer before Floraison');

for (const file of ['app/space.tsx','app/login.tsx','app/chat/[id].tsx','app/agenda.tsx']) {
  const contents = source(file);
  assert.ok(!/<SafeAreaView style=\{\{[^}]*backgroundColor: ['"]#fff['"]/.test(contents),
    'Fixed white page background breaks dark mode: ' + file);
}
assert.ok(!source('app/agenda.tsx').includes('DEMO_AGENDA'),
  'Demo-only appointments must not appear in the real dated Agenda');
console.log('Theme foreground, muted and accent contrast >=4.5:1 on both surfaces.');
console.log('Shared Back alignment, dream advancement/header and page surfaces verified.');
