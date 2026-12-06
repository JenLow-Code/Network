import type {MusicNotationEvent} from './musicNotation';

export type MusicKey={tonic:number;mode:'major'|'minor'};
export type MusicTonality={key:MusicKey;originalKey:MusicKey;semitones:number};
const mod=(n:number,m=12)=>((n%m)+m)%m;
const letters=['Do','Ré','Mi','Fa','Sol','La','Si'];
const natural=[0,2,4,5,7,9,11];
// Conventional enharmonic choices, at most six accidentals.
const majorFifths=[0,-5,2,-3,4,-1,6,1,-4,3,-2,5];
const minorFifths=[-3,4,-1,6,1,-4,3,-2,5,0,-5,2];
const sharpOrder=[3,0,4,1,5,2,6],flatOrder=[6,2,5,1,4,0,3];
export const validMusicKey=(key:MusicKey|undefined):key is MusicKey=>
  !!key&&Number.isInteger(key.tonic)&&key.tonic>=0&&key.tonic<12&&
  (key.mode==='major'||key.mode==='minor');
export function keyFifths(key?:MusicKey){
  return validMusicKey(key)?(key.mode==='major'?majorFifths:minorFifths)[key.tonic]:0;
}
function keyAlterations(key?:MusicKey){
  const fifths=keyFifths(key),values=Array<number>(7).fill(0);
  (fifths>=0?sharpOrder:flatOrder).slice(0,Math.abs(fifths)).forEach(letter=>{values[letter]=Math.sign(fifths);});
  return values;
}
export function shiftMusicKey(key:MusicKey|undefined,semitones:number):MusicKey|undefined{
  return validMusicKey(key)?{...key,tonic:mod(key.tonic+semitones)}:undefined;
}
/** Select the spelling in the key when possible, otherwise the closest
 * conventional chromatic spelling. Diatonic steps include the octave. */
export function spellMusicPitch(midi:number,key?:MusicKey){
  const alterations=keyAlterations(key);
  const candidates=natural.flatMap((pitch,letter)=>[-1,0,1].flatMap(accidental=>{
    const octave=(midi-pitch-accidental)/12;
    if(!Number.isInteger(octave))return [];
    const inKey=alterations[letter]===accidental;
    const cost=inKey?0:Math.abs(accidental-alterations[letter])*4+Math.abs(accidental)+
      (accidental&&Math.sign(accidental)!==(keyFifths(key)<0?-1:1)?1:0);
    return [{letter,accidental,step:octave*7+letter,cost}];
  })).sort((a,b)=>a.cost-b.cost);
  return candidates[0];
}
const glyph=(n:number)=>n===1?'♯':n===-1?'♭':'♮';
export function musicKeyLabel(key?:MusicKey){
  if(!validMusicKey(key))return '—';
  const p=spellMusicPitch(60+key.tonic,key);
  return letters[p.letter]+(p.accidental?glyph(p.accidental):'')+' '+(key.mode==='major'?'majeur':'mineur');
}
export function keyTonicLabel(tonic:number,mode:MusicKey['mode']){
  return musicKeyLabel({tonic,mode}).split(' ')[0];
}
export function keyStaffMarks(key:MusicKey|undefined,clef:'treble'|'bass'){
  const fifths=keyFifths(key);
  const positions=fifths>=0?(clef==='treble'?[77,72,79,74,69,76,71]:[53,48,55,50,45,52,47]):
    (clef==='treble'?[71,76,69,74,67,72,65]:[47,52,45,50,43,48,41]);
  // Use natural pitch positions even for signature notes such as F sharp.
  const base=spellMusicPitch(clef==='treble'?64:43).step;
  return positions.slice(0,Math.abs(fifths)).map(midi=>({step:spellMusicPitch(midi).step-base,mark:glyph(Math.sign(fifths))}));
}
export function keyStaffSteps(midi:number,clef:'treble'|'bass',key?:MusicKey){
  return spellMusicPitch(midi,key).step-spellMusicPitch(clef==='treble'?64:43).step;
}
/** Accidental state is per diatonic pitch and bar, including cancellation
 * of a preceding alteration. The key signature supplies the default. */
export function scoreAccidentals(events:MusicNotationEvent[],key?:MusicKey,meterBeats=0){
  const out=new Map<string,string>(),active=new Map<number,number>(),defaults=keyAlterations(key);
  let bar=-1;
  for(const event of events.filter(e=>e.instrument==='piano').slice().sort((a,b)=>a.startBeats-b.startBeats||a.midi-b.midi)){
    const nextBar=meterBeats>0?Math.floor((event.startBeats+1e-8)/meterBeats):0;
    if(nextBar!==bar){bar=nextBar;active.clear();}
    const p=spellMusicPitch(event.midi,key);
    const previous=active.get(p.step)??defaults[p.letter];
    if(previous!==p.accidental)out.set(event.id,glyph(p.accidental));
    active.set(p.step,p.accidental);
  }
  return out;
}
/** Tonality is inferred only from a reasonably informative note sequence.
 * Profile correlation plus final-note evidence disambiguates some relative keys;
 * ambiguous melodies remain unclassified. */
export function estimateMusicKey(events:readonly MusicNotationEvent[]):MusicKey|null{
  const notes=events.filter(e=>e.instrument==='piano'&&Number.isFinite(e.midi)&&e.lengthBeats>0);
  const histogram=Array<number>(12).fill(0);
  notes.forEach(e=>{histogram[mod(e.midi)]+=Math.min(4,e.lengthBeats);});
  if(notes.length<8||histogram.filter(Boolean).length<5)return null;
  const profiles={major:[6.35,2.23,3.48,2.33,4.38,4.09,2.52,5.19,2.39,3.66,2.29,2.88],
    minor:[6.33,2.68,3.52,5.38,2.60,3.53,2.54,4.75,3.98,2.69,3.34,3.17]} as const;
  const avg=histogram.reduce((a,b)=>a+b,0)/12;
  const centered=histogram.map(x=>x-avg);
  const power=Math.sqrt(centered.reduce((a,b)=>a+b*b,0));
  if(!power)return null;
  const last=notes.reduce((a,b)=>b.startBeats+b.lengthBeats>a.startBeats+a.lengthBeats?b:a);
  const ranked=(['major','minor'] as const).flatMap(mode=>Array.from({length:12},(_,tonic)=>{
    const profile=profiles[mode],mean=profile.reduce((a,b)=>a+b,0)/12;
    const vector=histogram.map((_,i)=>profile[mod(i-tonic)]-mean);
    const correlation=vector.reduce((sum,v,i)=>sum+v*centered[i],0)/(power*Math.sqrt(vector.reduce((a,b)=>a+b*b,0)));
    return {key:{mode,tonic},score:correlation+(mod(last.midi)===tonic?.10:0)};
  })).sort((a,b)=>b.score-a.score);
  return ranked[0].score>=.62&&ranked[0].score-ranked[1].score>=.075?ranked[0].key:null;
}
export function declareMusicKey(current:MusicTonality|undefined,key:MusicKey):MusicTonality{
  if(!validMusicKey(key))throw Error('Tonalité invalide.');
  const semitones=current?.semitones??0;
  return {key,originalKey:shiftMusicKey(key,-semitones)!,semitones};
}
export function transposeMusicKey(current:MusicTonality,target:MusicKey):MusicTonality{
  if(!validMusicKey(target)||target.mode!==current.key.mode)throw Error('Changer de mode nécessite une réharmonisation.');
  let delta=mod(target.tonic-current.key.tonic);
  if(delta>6)delta-=12;
  return {...current,key:target,semitones:current.semitones+delta};
}
export function restoreMusicKey(current:MusicTonality):MusicTonality{
  return {key:current.originalKey,originalKey:current.originalKey,semitones:0};
}
export function transposeMusicEvents(events:MusicNotationEvent[],semitones:number){
  if(!Number.isInteger(semitones))throw Error('Transposition invalide.');
  if(!semitones)return events;
  if(events.some(e=>e.instrument==='piano'&&(e.midi+semitones<0||e.midi+semitones>127)))
    throw Error('La transposition dépasse la plage MIDI.');
  return events.map(e=>e.instrument==='piano'?{...e,midi:e.midi+semitones}:e);
}
