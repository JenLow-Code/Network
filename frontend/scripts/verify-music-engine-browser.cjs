// Actual Chromium Web Audio; storage is isolated in memory, never production.
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),ts=require('typescript');
const {chromium}=require('playwright');
const modules={};
for(const name of ['musicMidiAudio','musicMidiParser','musicSampleInstrument','musicVoice','musicNotation','musicTonality']){
 const source=fs.readFileSync(path.join(__dirname,'../src/domain',name+'.ts'),'utf8');
 modules[name]=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
}
(async()=>{
 const browser=await chromium.launch({headless:true});
 try{
  const page=await browser.newPage();
  const results=await page.evaluate(async modules=>{
   const assets=new Map(),cache={};
   let serial=0;
   function load(name){
    if(name==='musicLocalStorage')return {getDraftAttachment:async id=>assets.get(id),saveDraftAudio:async file=>{const id='test-'+(++serial);assets.set(id,file);return id;}};
    if(name==='musicWorkspace')return {newMusicId:()=> 'test-'+(++serial)};
    if(cache[name])return cache[name].exports;
    if(!modules[name])throw Error('Missing module '+name);
    const m={exports:{}};cache[name]=m;
    new Function('module','exports','require',modules[name])(m,m.exports,p=>load(p.replace(/^\.\//,'')));
    return m.exports;
   }
   const {renderMidiPreviewWav,renderMidiSource}=load('musicMidiAudio');
   const {exportMusicMidi}=load('musicNotation');
   const {transposeMusicEvents}=load('musicTonality');
   const check=(v,label)=>{if(!v)throw Error(label);};
   const note=(midi,startBeats,lengthBeats,instrument='piano')=>({id:'n'+(++serial),midi,startBeats,lengthBeats,instrument,velocity:85});
   const fixtures=[
    {name:'Jazz',tempo:132,events:[note(60,0,1),note(64,0,1),note(67,0,1),note(70,0,1),note(62,1,.5),note(65,1.5,.5),note(69,2,1),note(36,0,.25,'drum'),note(42,1.5,.25,'drum')]},
    {name:'Classical',tempo:72,events:[note(48,0,3),note(60,0,1),note(64,1,1),note(67,2,1),note(50,3,3),note(62,3,1),note(65,4,1),note(69,5,1)]},
    {name:'Pop',tempo:110,events:[note(48,0,2),note(60,0,.5),note(64,.5,.5),note(67,1,1),note(65,2,2),note(36,0,.25,'drum'),note(38,1,.25,'drum'),note(36,2,.25,'drum'),note(38,3,.25,'drum')]}
   ];
   async function inspect(file){
    const bytes=await file.arrayBuffer(),v=new DataView(bytes);
    check(String.fromCharCode(...new Uint8Array(bytes,0,4))==='RIFF','WAV RIFF');
    check(v.getUint16(22,true)===2&&v.getUint32(24,true)===44100&&v.getUint16(34,true)===16,'PCM stereo 44.1 kHz');
    const decoded=await new OfflineAudioContext(2,1,44100).decodeAudioData(bytes);
    const data=decoded.getChannelData(0);
    let peak=0,power=0,hash=2166136261;
    for(const x of data){peak=Math.max(peak,Math.abs(x));power+=x*x;hash=Math.imul(hash^Math.round(x*32767),16777619)>>>0;}
    const rms=Math.sqrt(power/data.length);
    check(rms>.001&&peak<=.951,'Non-silent, unclipped audio');
    return {duration:decoded.duration,peak,rms,hash};
   }
   const results=[];
   for(const f of fixtures){
    const source={id:f.name,title:f.name,musicEvents:f.events,tempoBpm:f.tempo,sectionIds:[]};
    const audio=await renderMidiPreviewWav(source),stats=await inspect(audio);
    const expected=Math.max(...f.events.map(n=>n.startBeats+n.lengthBeats))*60/f.tempo+.15;
    check(Math.abs(stats.duration-expected)<.002,'Tempo-dependent rendered duration '+f.name);
    const linked=await renderMidiSource(source,'test-workspace');
    check(linked.renderedFromMidiId===source.id&&linked.mimeType==='audio/wav'&&assets.has(linked.localFileId),'MIDI-to-audio source lineage');
    results.push({genre:f.name,bpm:f.tempo,...stats});
   }
   const base={id:'voice',title:'Voice',musicEvents:[note(69,0,2)],tempoBpm:120,sectionIds:[]};
   const voices=[];
   for(const tone of ['Piano doux','Orgue','Synthé','Cordes'])voices.push({tone,...await inspect(await renderMidiPreviewWav({...base,instrumentTone:tone}))});
   check(new Set(voices.map(v=>v.hash)).size===4,'Four distinct synth signals');
   const originalTone={...base,instrumentTone:'Orgue'};
   const originalWav=await renderMidiPreviewWav(originalTone);
   const shiftedWav=await renderMidiPreviewWav({...originalTone,musicEvents:transposeMusicEvents(base.musicEvents,2)});
   async function frequency(wav){
    const buffer=await new OfflineAudioContext(2,1,44100).decodeAudioData(await wav.arrayBuffer());
    const data=buffer.getChannelData(0),start=Math.floor(buffer.sampleRate*.15),end=Math.floor(buffer.sampleRate*.75);
    let crossings=0;for(let i=start+1;i<end;i++)if(data[i-1]<0&&data[i]>=0)crossings++;
    return {duration:buffer.duration,hz:crossings*buffer.sampleRate/(end-start)};
   }
   const a=await frequency(originalWav),b=await frequency(shiftedWav);
   check(Math.abs(a.duration-b.duration)<1/44100,'Transposition preserves WAV duration');
   check(Math.abs(b.hz/a.hz-Math.pow(2,2/12))<.015,'Actual audio frequency rises by two semitones');
   const slow=await inspect(await renderMidiPreviewWav({...base,tempoBpm:60}));
   check(Math.abs(slow.duration-2.15)<.002&&Math.abs(voices[0].duration-1.15)<.002,'60 versus 120 BPM');
   assets.set('sample',await renderMidiPreviewWav(base));
   const sampled=await inspect(await renderMidiPreviewWav({...base,instrumentTone:'Échantillon',instrumentSampleLocalId:'sample',instrumentSampleRootMidi:69}));
   const drums=await inspect(await renderMidiPreviewWav({...base,musicEvents:[note(49,0,.125,'drum')],drumSamples:{49:{localFileId:'sample',name:'test sample'}}}));
   check(drums.duration>1,'Custom drum tail preserved');
   let missing=false;try{await renderMidiPreviewWav({...base,instrumentTone:'Échantillon',instrumentSampleLocalId:'absent'});}catch{missing=true;}
   check(missing,'Missing sample rejected');
   assets.set('midi',new Blob([exportMusicMidi(base.musicEvents,120,4,4)]));
   const imported=await inspect(await renderMidiPreviewWav({id:'import',title:'MIDI',localFileId:'midi',originalFilename:'test.mid'}));
   check(Math.abs(imported.duration-1.15)<.002,'Imported MIDI playback');
   return {results,voices,slow,sampled,drums,imported};
  },modules);
  assert.equal(results.results.length,3);
  console.log(JSON.stringify(results,null,2));
  console.log('Chromium Web Audio: genre renders, four voices, tempo, custom samples, drum tails and MIDI import passed.');
 }finally{await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
