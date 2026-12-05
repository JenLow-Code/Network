const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const ts=require('typescript');
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');
const load=p=>{
 const mod={exports:{}};
 new Function('module','exports',ts.transpileModule(read(p),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(mod,mod.exports);
 return mod.exports;
};
const {layoutInspirations,reorderInspiration,tileSizeOf,isWideTile,isTallTile,inspirationPhotoHeight,inspirationTileHeight,INSPIRATION_GAP}=load('src/domain/inspirationLayout.ts');
assert.equal(inspirationPhotoHeight(320,{width:800,height:400}),160);
assert.equal(inspirationPhotoHeight(320,{width:400,height:800}),420);
assert.equal(inspirationPhotoHeight(320,{width:800,height:400},560,300),300);
assert.equal(inspirationPhotoHeight(0,null),150);
const {PHASE_LABELS}=load('src/domain/publication.ts');
assert.deepEqual(Object.values(PHASE_LABELS),['Semence','Germination','Croissance','Floraison']);
const card=(id,extra={})=>({id,kind:'quote',content:'Contenu '+id,size:'small',tone:'clear',...extra});
const a=card('a'),b=card('b'),c=card('c',{masonryLane:'right'}),wide=card('w',{tileSize:'2x1'});
assert.deepEqual(layoutInspirations([a])[0],{type:'columns',left:[a],right:[]});
assert.deepEqual(layoutInspirations([a,b])[0],{type:'columns',left:[a],right:[b]});
const ordered=[a,b,c,wide];
const moved=reorderInspiration(ordered,'a','c',true);
assert.deepEqual(moved.map(x=>x.id),['b','c','a','w']);
assert.equal(moved[2],a);
assert.equal(reorderInspiration(ordered,'a','a'),ordered);
assert.equal(reorderInspiration(ordered,'missing','a'),ordered);
for(const input of [ordered,[{...a,tileSize:'1x2'},b,c,wide]]){
 const groups=layoutInspirations(input);
 assert.ok(groups[0].right.includes(c));
 assert.deepEqual(groups[1],{type:'wide',block:wide});
 assert.equal(new Set([...groups[0].left,...groups[0].right,groups[1].block].map(x=>x.id)).size,4);
}
for(const size of ['1x1','1x2','2x1','2x2']){
 const block=card(size,{tileSize:size});
 assert.equal(tileSizeOf(block),size);
 assert.equal(isWideTile(block),size.startsWith('2'));
 assert.equal(isTallTile(block),size.endsWith('x2'));
}
for(const boardWidth of [320,768,1100]){
 const unit=(boardWidth-INSPIRATION_GAP)/2;
 assert.equal(inspirationTileHeight(unit,'1x1'),unit);
 assert.equal(inspirationTileHeight(boardWidth,'2x1'),unit);
 assert.equal(inspirationTileHeight(unit,'1x2'),2*unit+INSPIRATION_GAP);
 assert.equal(inspirationTileHeight(boardWidth,'2x2'),2*unit+INSPIRATION_GAP);
}
// Verify both consumers use the actual shared artwork, not independent mock cards.
const picker=read('src/components/dream/PublicationSearchPicker.tsx');
const reference=read('src/components/dream/SemencePublicationCover.tsx');
const gallery=read('src/components/publication/PublicationGallery.tsx');
const editor=read('src/components/dream/SemenceInspirations.tsx');
assert.ok(picker.includes('<PublicationGallery')&&picker.includes('layout="masonry"')&&picker.includes('onSelect={onSelect}'));
assert.ok(!picker.includes('imageHeight={175}'));
assert.ok(gallery.includes('height={adaptiveTileHeight(item, columnWidth)}')&&gallery.includes('onOpen={onSelect ? () => onSelect(item) : undefined}'));
assert.ok(reference.includes('<PublicationTile item={item}')&&reference.includes('onOpen={null}'));
assert.ok(gallery.includes('<BibleVerseCard item={item}')&&gallery.includes('<CassetteArtwork')&&gallery.includes('<DreamPhaseCard item={item}')&&gallery.includes('<TalentArt'));
assert.ok(editor.includes("kind:'publication-ref',content:item.id"));
assert.ok(!reference.includes('fallbackImage'));
assert.ok(editor.includes('if(!await flush())'));
assert.ok(editor.includes('void uploadMedia(block,file)'));
const tile=read('src/components/dream/InspirationTile.tsx');
const studio=read('src/components/dream/SemenceStudio.tsx');
const detail=read('src/components/dream/SemenceInspirationDetail.tsx');
assert.ok(tile.includes('<SemenceMediaCover block={block}'));
assert.ok(studio.includes('stickyHeaderIndices={[2]}')&&studio.includes('addRequestToken={addRequestToken}'));
assert.ok(editor.includes('<SemencePhotoEditor')&&tile.includes('<InspirationPhoto')&&detail.includes('<InspirationPhoto'));
assert.ok(editor.indexOf("'Auteur ou source (facultatif)'")<editor.indexOf("'Écris ta citation ou ton poème…'"));
assert.ok(tile.includes('inspirationTileHeight(width,tileSizeOf(block))')&&tile.includes('INSPIRATION_FOOTER_HEIGHT'));
assert.ok(tile.includes('<SemenceLinkCard block={block} height={height}/>')&&tile.includes('fixedHeight={Math.max(1,height-captionHeight)}'));
assert.ok(read('src/components/dream/SemenceMediaCover.tsx').includes('resizeMode="contain"'));
assert.ok(!studio.includes('marginTop:18,paddingVertical:8'));
assert.ok(picker.includes('<DiscoveryFilters')&&!picker.includes("containerWidth>0&&discovery.state==='ready'"));
const discoveryHook=read('src/lib/api/hooks.ts').split('export function useDiscovery')[1].split('export function usePublication')[0];
assert.ok(discoveryHook.includes('snapshot.profileId===profileId')&&!discoveryHook.includes('setItems([])'));
assert.ok(discoveryHook.includes('request !== requestId.current')&&discoveryHook.includes('pageCursor?.key===key'));
assert.ok(read('src/components/dream/SemenceProfileCover.tsx').includes('<MemberAvatar uri={current.avatarUrl}')&&read('src/components/dream/SemenceProfileCover.tsx').includes('current.isSelf?<NetworkContactCode compact/>'));
assert.ok(tile.includes('<SemenceDocumentPreview block={block} shareId={shareId} compact/>'));
assert.ok(editor.includes('<InspirationSourceEditor')&&editor.includes('caption:file.name.slice(0,160)'));
const share=read('src/components/dream/SemenceShare.tsx');
const shareGrid=read('src/components/dream/SemenceShareGrid.tsx');
const exportChoices=read('src/components/dream/SemenceExportChoices.tsx');
assert.ok(shareGrid.includes('ws.desktop?3:ws.tablet?2:1')&&shareGrid.includes('accessibilityState={{checked}}'));
assert.ok(share.includes('<SemenceShareGrid blocks={blocks} selected={selected} onToggle={toggle}/>')&&share.includes('<SemenceShareGrid blocks={picked}/>'));
assert.ok(share.includes("setStage('export')")&&share.includes("stage==='export'?<SemenceExportChoices"));
assert.ok(share.includes("if(stage==='export'){setStage('select');setNotice('');}")&&share.includes("maxWidth:420"));
assert.ok(share.includes("disabled={!picked.length}"));

for(const format of ['PDF','Word (.doc)','HTML'])assert.ok(exportChoices.includes(format));
for(const removed of ['Comment la partager ?','Partager à l’extérieur','Prévisualisation et confirmation avant la publication.'])assert.ok(!share.includes(removed));
assert.ok(share.includes('publishSemenceSnapshot(dream,picked,visibility)')&&share.includes('if(!await flush())'));
const sharedPage=read('app/semence-share/[id].tsx');
assert.ok(sharedPage.includes('onBack={()=>goBack(fallback)}')&&!sharedPage.includes('router.back()'));
assert.ok(sharedPage.includes("pathname:'/my-dream/[id]',params:{id:sourceDreamId,view:'Rêve'}"));
assert.ok(sharedPage.includes("pathname:'/profile',params:{section:'publications'}"));
assert.ok(share.includes("origin:'aspiration',sourceDreamId:dream.id"));
assert.ok(read('src/components/dream/SemenceSharesFeed.tsx').includes("origin:mine?'own-profile':'member-profile'"));
console.log('PASS Semence: left-first layout, persistent lanes, all four sizes, reorder, canonical publication types and confirmed saving.');
