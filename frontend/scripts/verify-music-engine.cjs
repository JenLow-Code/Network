// Original test-only musical phrases; no production seed or copyrighted transcription.
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),ts=require('typescript');
function load(relative){
 const source=fs.readFileSync(path.join(__dirname,'..',relative),'utf8');
 const js=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 const mod={exports:{}};new Function('module','exports','require',js)(mod,mod.exports,p=>p==='./musicTonality'?load('src/domain/musicTonality.ts'):require(p));return mod.exports;
}
const {exportMusicMidi,exportMusicScorePdf,liveNotePosition,liveNoteLength,resizeMusicNote,PIANO_NOTES}=load('src/domain/musicNotation.ts');
const {parseMusicMidi}=load('src/domain/musicMidiParser.ts');
const {musicExternalReference}=load('src/domain/musicExternalReference.ts');
const cases=[
 {name:'Jazz',bpm:132,meter:'4/4',notes:[[60,0,1],[64,0,1],[67,0,1],[70,0,1],[62,1,.5],[65,1.5,.5],[69,2,1],[36,0,.25],[42,1.5,.25]]},
 {name:'Classical',bpm:72,meter:'3/4',notes:[[48,0,3],[60,0,1],[64,1,1],[67,2,1],[50,3,3],[62,3,1],[65,4,1],[69,5,1]]},
 {name:'Pop',bpm:110,meter:'4/4',notes:[[48,0,2],[60,0,.5],[64,.5,.5],[67,1,1],[65,2,2],[36,0,.25],[38,1,.25],[36,2,.25],[38,3,.25]]}
];
for(const c of cases){
 const events=c.notes.map(([midi,startBeats,lengthBeats],i)=>({id:c.name+i,instrument:midi<48?'drum':'piano',midi,startBeats,lengthBeats,velocity:85}));
 const [numerator,denominator]=c.meter.split('/').map(Number);
 const bytes=exportMusicMidi(events,c.bpm,numerator,denominator);
 assert.ok(Buffer.from(bytes).includes(Buffer.from([0xff,0x58,0x04,numerator,Math.log2(denominator)])));
 const parsed=parseMusicMidi(bytes);
 assert.equal(parsed.bpm,c.bpm);
 assert.equal(parsed.events.length,events.length);
 for(const e of events)assert.ok(parsed.events.some(p=>p.midi===e.midi&&p.instrument===e.instrument&&Math.abs(p.startBeats-e.startBeats)<.006&&Math.abs(p.lengthBeats-e.lengthBeats)<.006));
 const beat=60000/c.bpm;
 assert.ok(Math.abs(liveNotePosition(0,beat*2,c.bpm)-2)<.01);
 assert.ok(Math.abs(liveNoteLength(0,beat*2,c.bpm)-2)<.01);
 assert.equal(resizeMusicNote(events,events[0].id,2).find(n=>n.id===events[0].id).lengthBeats,2);
 const pdf=exportMusicScorePdf(events,c.bpm,c.name,'treble',numerator,denominator);
 assert.ok(pdf instanceof Uint8Array);assert.ok(Buffer.from(pdf).subarray(0,5).toString()==='%PDF-');
 assert.ok(Buffer.from(pdf).includes(Buffer.from(c.meter)));
 console.log(c.name+': '+events.length+' notes, '+c.bpm+' BPM, MIDI round-trip, beat timing, note editing, score export');
}
assert.ok(PIANO_NOTES.length>12);
const ref=musicExternalReference('https://www.youtube.com/watch?v=y6Flzx030PU&list=RDy6Flzx030PU');
assert.equal(ref.url,'https://www.youtube.com/watch?v=y6Flzx030PU');
assert.equal(ref.embedUrl,'https://www.youtube-nocookie.com/embed/y6Flzx030PU');
assert.equal(musicExternalReference('https://youtu.be/y6Flzx030PU').url,ref.url);
assert.equal(musicExternalReference('https://open.spotify.com/track/4yQw7FR9IcvL6RHtegbJBh?si=abc').height,152);
assert.equal(musicExternalReference('https://soundcloud.com/artist/track').provider,'SoundCloud');
for(const bad of ['javascript:alert(1)','http://youtu.be/y6Flzx030PU','https://youtube.com.evil.example/watch?v=y6Flzx030PU','https://evil.example@youtube.com/watch?v=y6Flzx030PU','https://open.spotify.com/playlist/4yQw7FR9IcvL6RHtegbJBh'])assert.equal(musicExternalReference(bad),null);
console.log('Reference URL normalization, provider allowlist and rejection of unsafe URLs passed.');

const {estimatePerformanceTempo,rebaseCompositionTempo,writtenMusicEvents,musicStaffSteps,compositionTempoStatus,validCompositionMeter}=load('src/domain/musicComposition.ts');
assert.equal(estimatePerformanceTempo([0,24,500,520,1000,1500,2000]),120);
assert.equal(estimatePerformanceTempo([0,667,1334,2000,2667]),90);
assert.ok(Math.abs(estimatePerformanceTempo([0,495,1005,1490,2003])-120)<=1);
assert.equal(estimatePerformanceTempo([0,500,1000]),null);
assert.equal(estimatePerformanceTempo([0,110,830,2590,2695]),null);
const free=[{id:'p',instrument:'piano',midi:60,startBeats:2,lengthBeats:.5,velocity:95},{id:'d',instrument:'drum',midi:36,startBeats:4,lengthBeats:.25,velocity:95}];
const rebased=rebaseCompositionTempo(free,100,120);
for(let i=0;i<free.length;i++){
 assert.ok(Math.abs(free[i].startBeats*60/100-rebased[i].startBeats*60/120)<1e-9);
 assert.ok(Math.abs(free[i].lengthBeats*60/100-rebased[i].lengthBeats*60/120)<1e-9);
}
assert.equal(writtenMusicEvents(free,'violin')[0].midi,60);
assert.equal(writtenMusicEvents(free,'trumpet-bb')[0].midi,62);
assert.equal(writtenMusicEvents(free,'trumpet-bb')[1].midi,36);
assert.equal(free[0].midi,60);
assert.equal(musicStaffSteps(64,'treble'),0);
assert.equal(musicStaffSteps(43,'bass'),0);
assert.equal(compositionTempoStatus({tempoBpm:100,scoreTempoStatus:'unset'}),'unset');
assert.equal(compositionTempoStatus({tempoBpm:120}),'confirmed');
assert.equal(validCompositionMeter(3,8),true);
assert.equal(validCompositionMeter(0,4),false);
console.log('Free performance tempo estimation, time-preserving rebasing, written pitch and meter passed.');

const {declareMusicKey,transposeMusicKey,restoreMusicKey,transposeMusicEvents,estimateMusicKey,keyFifths,keyStaffSteps,scoreAccidentals,musicKeyLabel}=load('src/domain/musicTonality.ts');
const C={tonic:0,mode:'major'},D={tonic:2,mode:'major'},F={tonic:5,mode:'major'};
const original=declareMusicKey(undefined,C), transposed=transposeMusicKey(original,D);
assert.equal(transposed.semitones,2);
const chord=[{id:'a',instrument:'piano',midi:60,startBeats:0,lengthBeats:1,velocity:85},{id:'b',instrument:'piano',midi:64,startBeats:0,lengthBeats:1,velocity:85},{id:'c',instrument:'piano',midi:67,startBeats:0,lengthBeats:1,velocity:85},{id:'d',instrument:'drum',midi:36,startBeats:0,lengthBeats:1,velocity:85}];
const shifted=transposeMusicEvents(chord,transposed.semitones);
assert.deepEqual(shifted.map(e=>e.midi),[62,66,69,36]);
assert.deepEqual(transposeMusicEvents(shifted,restoreMusicKey(transposed).semitones-transposed.semitones),chord);
assert.deepEqual(shifted.map(({midi,...e})=>e),chord.map(({midi,...e})=>e));
assert.throws(()=>transposeMusicEvents([{...chord[0],midi:127}],2));
assert.throws(()=>transposeMusicKey(original,{tonic:0,mode:'minor'}));
assert.equal(keyFifths(D),2);assert.equal(keyFifths(F),-1);
assert.equal(musicKeyLabel(F),'Fa majeur');
assert.equal(keyStaffSteps(70,'treble',F),keyStaffSteps(71,'treble',F));
const chromatic=[{...chord[0],id:'f',midi:65},{...chord[0],id:'fs',midi:66,startBeats:1}];
assert.equal(scoreAccidentals(chromatic,D,4).get('f'),'♮');
assert.equal(scoreAccidentals(chromatic,D,4).get('fs'),'♯');
assert.ok(Buffer.from(exportMusicMidi(shifted,100,4,4,D)).includes(Buffer.from([255,89,2,2,0])));
assert.ok(Buffer.from(exportMusicScorePdf(shifted,100,'test','treble',4,4,D)).includes(Buffer.from('Re majeur')));
assert.equal(estimateMusicKey(chord),null);
const phrase=[60,64,67,65,62,64,67,60,60,64,67,60].map((midi,i)=>({...chord[0],id:'key'+i,midi,startBeats:i,lengthBeats:i===11?3:1}));
assert.deepEqual(estimateMusicKey(phrase),C);
console.log('Tonality: reversible whole-score transposition, key signatures, accidentals and key estimation verified.');

const {changeVersionTonality,versionCanTranspose}=load('src/domain/musicVersionTonality.ts');
const sources=[{id:'score',kind:'score',musicEvents:chord,tempoBpm:100}];
const version={id:'v',title:'Version',tracks:[{id:'t',sourceFileId:'score',offsetSeconds:3,trimStartSeconds:.25}],tonality:original};
assert.equal(versionCanTranspose(version,sources),true);
const moved=changeVersionTonality(version,sources,transposed);
assert.equal(moved.tracks[0].pitchShiftSemitones,2);
assert.equal(moved.tracks[0].offsetSeconds,3);assert.equal(moved.tracks[0].trimStartSeconds,.25);
assert.equal(sources[0].musicEvents[0].midi,60);
assert.equal(changeVersionTonality(moved,sources,restoreMusicKey(transposed)).tracks[0].pitchShiftSemitones,undefined);
assert.throws(()=>changeVersionTonality({...version,tracks:[...version.tracks,{sourceFileId:'audio'}]},[...sources,{id:'audio',kind:'audio'}],transposed));
console.log('Arrangement transposition: source and timing preserved; raw audio rejected without DSP.');
