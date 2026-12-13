const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),ts=require('typescript');
function load(name){
 const source=fs.readFileSync(path.join(__dirname,'../src/domain',name+'.ts'),'utf8');
 const js=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 const m={exports:{}};new Function('module','exports','require',js)(m,m.exports,require);return m.exports;
}
const {musicLanguageOptions,searchMusicLanguages,uniqueMusicLanguage,musicLanguageDisplay}=load('musicLanguages');
const languages=musicLanguageOptions();
assert.equal(languages.length,184);
assert.ok(languages.every(label=>!/^[a-z]{2}$/i.test(label)));
assert.equal(musicLanguageDisplay('ve'),'venda');
assert.equal(musicLanguageDisplay('vo'),'volapük');
assert.equal(uniqueMusicLanguage(languages,'vietnam'),'vietnamien');
assert.equal(uniqueMusicLanguage(languages,'v'),undefined);
assert.equal(uniqueMusicLanguage(languages,'anglais'),'English');
assert.equal(uniqueMusicLanguage(languages,'français'),'Français');
assert.ok(searchMusicLanguages(languages,'jap').some(v=>v==='japonais'));
assert.ok(searchMusicLanguages(languages,'esp').includes('Español'));
assert.deepEqual(searchMusicLanguages(['Français','Anglais','Éwé','Japonais'],'e'),['Éwé','Français'].filter(v=>v==='Éwé'));
assert.deepEqual(searchMusicLanguages(['Kikongo','Kongo','Akan'],'ko'),['Kongo','Kikongo']);
const {mergeMusicRevision}=load('musicRevisionMerge');
const base={id:'a',title:'old',language:'French',files:[],updatedAt:'1'};
assert.deepEqual(mergeMusicRevision(base,{...base,title:'new'},{...base,language:'English',updatedAt:'2'}),{...base,title:'new',language:'English',updatedAt:'2'});
assert.equal(mergeMusicRevision(base,{...base,title:'local'},{...base,title:'remote'}),null);
assert.equal(mergeMusicRevision(base,{...base,files:[{id:'one'}]},{...base,files:[{id:'two'}]}),null);
assert.deepEqual(mergeMusicRevision({...base,verse:'a'},{...base},{...base,language:'English'}),{...base,language:'English'});
const {hasArrangedRecording}=load('musicPublishing');
const files=[{id:'recording',kind:'audio',localFileId:'r2:music-abc:12345678-1234-1234-1234-123456789abc',mimeType:'audio/wav'},{id:'score',kind:'score'}];
assert.equal(hasArrangedRecording([],files),false);
assert.equal(hasArrangedRecording([{tracks:[]}],files),false);
assert.equal(hasArrangedRecording([{tracks:[{sourceFileId:'score'}]}],files),false);
assert.equal(hasArrangedRecording([{tracks:[{sourceFileId:'recording'}]}],files),true);
assert.equal(hasArrangedRecording([{tracks:[{sourceFileId:'deleted'}]}],files),false);
console.log('PASS music language typeahead, safe revision merge, and publication gate');

const {importedMusicTitle,canCreateMusic,validateFinishedMusicFile}=load('musicPublishing');
assert.equal(importedMusicTitle('','akkordfolge_final_korrekt.wav'),'akkordfolge_final_korrekt');
assert.equal(importedMusicTitle('My approved title','other.mp3'),'My approved title');
assert.equal(importedMusicTitle('  ','song.final.wav'),'song.final');
assert.equal(importedMusicTitle('','a'.repeat(160)+'.wav').length,120);
const imported={ready:true,busy:false,title:importedMusicTitle('','finished.wav'),language:'Português',mode:'upload',hasAudio:true};
assert.equal(canCreateMusic(imported),true);
assert.equal(canCreateMusic({...imported,hasAudio:false}),false);
assert.equal(canCreateMusic({...imported,busy:true}),false);
assert.equal(canCreateMusic({...imported,storageError:'unavailable'}),false);
assert.equal(validateFinishedMusicFile({name:'finished.wav',size:128}),null);
assert.ok(validateFinishedMusicFile({name:'bad.pdf',size:128}));
assert.equal(validateFinishedMusicFile({name:'finished.wav',size:172800000}),null);
assert.ok(validateFinishedMusicFile({name:'empty.wav',size:0}));
const read=rel=>fs.readFileSync(path.join(__dirname,'..',rel),'utf8');
const direct=read('src/components/music/FinishedMusicUpload.tsx');
assert.ok(read('app/music/new.tsx').includes("params.publish==='1'?<FinishedMusicUpload/>"));
assert.ok(direct.includes('<MusicAudioImportField')&&direct.includes('<MusicBibleReference'));
assert.ok(!/MusicLanguageField|MusicTitleInput|selectCover|useMusicWorkspaces|TextInput/.test(direct));
const {canPublishFinishedMusic}=load('musicPublishing');
const basePublication={title:'Finished song',creator:'Artist',source:'',hasAudio:true,busy:false};
assert.equal(canPublishFinishedMusic(basePublication),true);
assert.equal(canPublishFinishedMusic({...basePublication,hasAudio:false}),false);
assert.equal(canPublishFinishedMusic({...basePublication,hasAudio:false,source:'https://soundcloud.com/artist/song'}),true);
assert.equal(canPublishFinishedMusic({...basePublication,source:'http://example.test'}),false);
assert.equal(canPublishFinishedMusic({...basePublication,title:''}),false);
assert.equal(canPublishFinishedMusic({...basePublication,creator:''}),false);
assert.equal(canPublishFinishedMusic({...basePublication,busy:true}),false);
assert.ok(direct.indexOf('label="Titre de la musique"')<direct.indexOf('label="Créateur / titulaire des droits"'));
assert.ok(direct.indexOf('label="Lien vers la source officielle"')<direct.indexOf('<MusicBibleReference'));
assert.ok(direct.indexOf('<MusicBibleReference')<direct.indexOf('<MusicAudioImportField'));
assert.ok(direct.includes("form.append('creator',metadata.creator)")&&direct.includes("form.append('source',metadata.source)"));
assert.ok(!read('app/music-hub.tsx').includes('Partager un lien musical'));
assert.ok(read('app/publish/music.tsx').includes(':<FinishedMusicUpload/>'));
assert.ok(direct.includes("apiBinary('/api/music/posts'")&&direct.includes("form.append('rightsConfirmed','true')"));
console.log('PASS finished recording and official link share metadata, optional verse and one publication form');

const {musicScoreLayout,musicScoreFollowOffset,SCORE_ACCIDENTAL_OFFSET}=load('musicScoreLayout');
for(const beatWidth of [49,56]){
  for(const meter of [3,4,2.5]){
    const geometry=musicScoreLayout(91,beatWidth,meter);
    const boundary=geometry.xAtBeat(meter);
    assert.ok(boundary-SCORE_ACCIDENTAL_OFFSET-geometry.barlineX(meter)>=12,
      'Accidental at the start of a measure has space after its barline');
    assert.ok(geometry.barlineX(meter)-geometry.xAtBeat(meter-.25)>=18,
      'Previous sixteenth note remains before barline');
    for(const beat of [0,.25,meter-.25,meter,meter+.25,2*meter,2*meter+.5]){
      assert.ok(Math.abs(geometry.beatAtX(geometry.xAtBeat(beat))-beat)<1e-8,
        'Drag positions and note positions share one coordinate system');
    }
    assert.equal(geometry.beatAtX(boundary-10),meter,'Engraving gap adds no beats');
    assert.ok(geometry.width(meter,1000)>=1000,'Staff fills the viewport');
    assert.ok(geometry.width(8*meter,300)>300,'Long score extends past viewport');
  }
}
for(const viewport of [320,390,880]){
  const geometry=musicScoreLayout(91,49,4);
  const width=geometry.width(48,viewport);
  let scroll=0;
  for(let beat=0;beat<48;beat++){
    const target=geometry.xAtBeat(beat);
    const next=musicScoreFollowOffset(target,scroll,viewport,width);
    assert.ok(next>=scroll,'Sequential entry never scrolls backward');
    assert.ok(target>=next&&target<=next+viewport,'Every new note remains visible');
    assert.ok(next<=width-viewport,'Scroll never exceeds the content bounds');
    scroll=next;
  }
  assert.equal(musicScoreFollowOffset(120,0,viewport,width),0,'Visible notes do not move the viewport');
  assert.equal(musicScoreFollowOffset(91,scroll,viewport,width),55,'Playback can return to the beginning');
}
assert.equal(musicScoreFollowOffset(100,20,400,400),0,'No scrolling when the score fits');
console.log('PASS score barline clearance, note/drag geometry and desktop/mobile viewport following');

function loadWithDependencies(name,dependencies){
  const source=read('src/domain/'+name+'.ts');
  const js=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
  const module={exports:{}};
  new Function('module','exports','require',js)(module,module.exports,key=>{
    if(Object.hasOwn(dependencies,key))return dependencies[key];
    throw Error('Unexpected dependency '+key);
  });
  return module.exports;
}
const {recognizedScore}=loadWithDependencies('musicScoreRecognition',{'@/lib/api/client':{}});
const scoreParts=[
  {id:'upper',name:'Right',originalPart:'Piano',staff:1,voice:'1',clef:'treble',noteCount:2},
  {id:'lower',name:'Left',originalPart:'Piano',staff:2,voice:'2',clef:'bass',noteCount:2},
];
const scoreNote=(id,midi,start,part)=>({id,instrument:'piano',midi,startBeats:start,lengthBeats:1,velocity:90,
  scorePartId:part.id,scoreStaff:part.staff,scoreVoice:part.voice,scoreClef:part.clef,scoreMeasure:1});
const coreResult={engine:'audiveris',status:'needs_review',title:'Contract fixture',musicXml:'<score-partwise/>',
  parts:scoreParts,notes:[scoreNote('a',67,0,scoreParts[0]),scoreNote('b',69,1,scoreParts[0]),
    scoreNote('c',43,0,scoreParts[1]),scoreNote('d',50,1,scoreParts[1])],
  bpm:null,numerator:3,denominator:4,measureCount:1,warnings:['Verify the score']};
const scan=recognizedScore(coreResult);
assert.equal(scan.kind,'score');
assert.equal(scan.scoreTempoStatus,'unset');
assert.equal(scan.tempoBpm,100);
assert.equal(scan.musicXml,coreResult.musicXml);
assert.deepEqual(scan.scoreParts,scoreParts);
assert.deepEqual(scan.musicEvents.map(n=>[n.midi,n.startBeats,n.scorePartId]),[[67,0,'upper'],[69,1,'upper'],[43,0,'lower'],[50,1,'lower']]);
assert.equal(scan.id,undefined,'Conversion must not replace the original resource identity');
assert.equal(scan.localFileId,undefined,'Conversion must not overwrite original R2 bytes');
assert.throws(()=>recognizedScore({...coreResult,notes:coreResult.notes.slice(0,3)}));
assert.throws(()=>recognizedScore({...coreResult,notes:[{...coreResult.notes[0],midi:999},...coreResult.notes.slice(1)]}));
const notation=loadWithDependencies('musicNotation',{'./musicTonality':load('musicTonality')});
const resized=notation.resizeMusicNote(scan.musicEvents,'a',2);
assert.equal(resized.find(n=>n.id==='b').startBeats,2);
assert.deepEqual(resized.filter(n=>n.scorePartId==='lower'),scan.musicEvents.filter(n=>n.scorePartId==='lower'));
console.log('PASS private Core score mapping, original identity and independent voice editing');
