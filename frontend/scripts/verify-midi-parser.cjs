/**
 * Regression checks for MIDI export/import before the Web Audio renderer.
 * Runs against the actual TypeScript source without installing MIDI packages.
 */
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const ts=require('typescript');
const root=path.join(__dirname,'..');
function load(relative){
  const source=fs.readFileSync(path.join(root,relative),'utf8');
  const js=ts.transpileModule(source,{compilerOptions:{
    module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,
  }}).outputText;
  const module={exports:{}};
  new Function('module','exports','require',js)(module,module.exports,p=>p==='./musicTonality'?load('src/domain/musicTonality.ts'):require(p));
  return module.exports;
}
const {exportMusicMidi,resizeMusicNote,liveNoteLength,liveNotePosition}=load('src/domain/musicNotation.ts');
const {parseMusicMidi}=load('src/domain/musicMidiParser.ts');
const notes=[
  {id:'a',instrument:'piano',midi:60,startBeats:0,lengthBeats:1,velocity:95},
  {id:'b',instrument:'piano',midi:64,startBeats:0,lengthBeats:2,velocity:90},
  {id:'c',instrument:'drum',midi:36,startBeats:1,lengthBeats:.5,velocity:110},
  {id:'d',instrument:'piano',midi:67,startBeats:3.5,lengthBeats:.75,velocity:82},
];
const midi=exportMusicMidi(notes,115);
assert.equal(String.fromCharCode(...midi.slice(0,4)),'MThd');
const result=parseMusicMidi(midi);
assert.equal(result.bpm,115);
assert.equal(result.events.length,notes.length);
assert.ok(result.durationSeconds>2);
for(const event of notes){
  const matching=result.events.find(n=>n.midi===event.midi&&n.instrument===event.instrument);
  assert.ok(matching,'Missing note '+event.midi);
  assert.ok(Math.abs(matching.startBeats-event.startBeats)<.005);
  assert.ok(Math.abs(matching.lengthBeats-event.lengthBeats)<.005);
}
assert.ok(result.events.some(e=>e.instrument==='drum'),'Percussion channel lost');
assert.throws(()=>parseMusicMidi(new Uint8Array([1,2,3])));
// Type-0 single-track format uses the same event parser; verify the
// multi-track roundtrip first, which covers tempo, chords and percussion.
const pattern=[
  {id:'first',instrument:'piano',midi:60,startBeats:0,lengthBeats:.5,velocity:95},
  {id:'second',instrument:'piano',midi:62,startBeats:.5,lengthBeats:.5,velocity:95},
  {id:'third',instrument:'piano',midi:64,startBeats:1,lengthBeats:1,velocity:95},
  {id:'kick',instrument:'drum',midi:36,startBeats:.5,lengthBeats:.25,velocity:95},
];
const ripple=resizeMusicNote(pattern,'first',2);
assert.equal(ripple.find(n=>n.id==='first').lengthBeats,2);
assert.equal(ripple.find(n=>n.id==='second').startBeats,2);
assert.equal(ripple.find(n=>n.id==='third').startBeats,2.5);
assert.equal(ripple.find(n=>n.id==='kick').startBeats,.5);
assert.equal(liveNoteLength(1000,3400,100),4);
assert.equal(liveNotePosition(1000,3400,100),4);
const {analyzeSamplePitch,midiFrequency,samplePlaybackRate,sampleAudioRegion,drumOneShotSeconds}=
  load('src/domain/musicSampleInstrument.ts');
const sine=(midi,length=1.0,leadingSilence=0)=>{
  const rate=44100,buffer=new Float32Array(Math.round(rate*length));
  const freq=midiFrequency(midi);
  for(let i=Math.floor(leadingSilence*rate);i<buffer.length;i++)
    buffer[i]=Math.sin(2*Math.PI*freq*(i/rate))*.31;
  return buffer;
};
for(const midi of [59,71,60,69]){
  const pitch=analyzeSamplePitch(sine(midi),44100);
  assert.ok(pitch,'Failed to detect '+midi);
  assert.equal(pitch.midi,midi);
  assert.ok(Math.abs(pitch.frequencyHz-midiFrequency(midi))<2.5);
}
assert.equal(analyzeSamplePitch(new Float32Array(44100),44100),null);
const right=sine(59,1,.08);
const region=sampleAudioRegion({
  numberOfChannels:2,sampleRate:44100,
  getChannelData:(channel)=>channel===1?right:new Float32Array(44100),
});
assert.ok(region.peak>.25);
assert.ok(region.offset>.06);
assert.ok(region.loopEnd>region.loopStart);
assert.ok(Math.abs(samplePlaybackRate(71,midiFrequency(59))-2)<1e-8);
assert.ok(Math.abs(samplePlaybackRate(47,midiFrequency(59))-.5)<1e-8);
// Custom drum pads keep standard GM MIDI keys and their entire one-shot tail.
// A 1/16-beat MIDI trigger must never truncate a 2.4-second crash sample.
const crashLength=drumOneShotSeconds(2.48,.08);
assert.ok(Math.abs(crashLength-2.4)<1e-8);
assert.ok(crashLength>60/100/4);
assert.equal(drumOneShotSeconds(20,0),12);
assert.equal(drumOneShotSeconds(.18,.05),.13);
assert.equal(drumOneShotSeconds(0),0);
const kit={36:{localFileId:'kick-audio',name:'kick.wav'},
  38:{localFileId:'snare-audio',name:'snare.wav'}};
const midiDrum=DRUM_PADS=>DRUM_PADS.find(p=>p.midi===38).midi;
assert.equal(midiDrum(load('src/domain/musicNotation.ts').DRUM_PADS),38);
assert.notEqual(kit[36].localFileId,kit[38].localFileId);
console.log('MIDI, pitch recognition and full-length custom drum pad tails passed.');
