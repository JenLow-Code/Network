import type {MusicNotationEvent} from './musicNotation';
import type {MusicProjectFile} from './musicWorkspace';
import type {MusicTonality} from './musicTonality';
import {keyStaffSteps} from './musicTonality';

export type MusicTempoStatus='unset'|'estimated'|'confirmed';
export type MusicScoreInstrument='piano'|'violin'|'trumpet-bb';
export type MusicDrumSamples=Record<string,{localFileId:string;name:string}>;

export type MusicCompositionDraft={
  title:string;events:MusicNotationEvent[];bpm:number;tone:string;
  tempoStatus?:MusicTempoStatus;scoreInstrument?:MusicScoreInstrument;
  tonality?:MusicTonality;
  sampleLocalId?:string;sampleName?:string;
  sampleRootMidi?:number;sampleRootHz?:number;clef?:'treble'|'bass';
  drumSamples?:MusicDrumSamples;meterNumerator?:number;meterDenominator?:number;
  sampleEndMode?:'fade'|'repeat'|'slow';
  scoreParts?:MusicProjectFile['scoreParts'];
};

export const SCORE_INSTRUMENTS=[
  {id:'piano',label:'Piano',writtenSemitones:0},
  {id:'violin',label:'Violon',writtenSemitones:0},
  {id:'trumpet-bb',label:'Trompette en Si♭',writtenSemitones:2},
] as const;

export function compositionTempoStatus(file?:{
  tempoBpm?:number;scoreTempoStatus?:MusicTempoStatus;
}|null):MusicTempoStatus {
  return file?.scoreTempoStatus??(file?.tempoBpm?'confirmed':'unset');
}

export function validCompositionMeter(numerator:number,denominator:number){
  return Number.isInteger(numerator)&&numerator>=1&&numerator<=32&&
    [2,4,8,16].includes(denominator);
}

/** Infer a plausible pulse from distinct onsets, not from held-note lengths.
 * Close chord attacks are grouped; irregular or too short performances remain
 * unclassified. The pulse is an estimate, not a proof of the musical meter. */
export function estimatePerformanceTempo(onsetsMs:readonly number[]):number|null {
  const starts:number[]=[];
  for(const ms of [...onsetsMs].filter(Number.isFinite).sort((a,b)=>a-b)){
    if(!starts.length||ms-starts[starts.length-1]>=80)starts.push(ms);
  }
  if(starts.length<4)return null;
  const intervals=starts.slice(1).map((ms,i)=>ms-starts[i]);
  const ordered=[...intervals].sort((a,b)=>a-b);
  const mid=Math.floor(ordered.length/2);
  const pulse=ordered.length%2?ordered[mid]:(ordered[mid-1]+ordered[mid])/2;
  if(pulse<250||pulse>1500)return null;
  const close=(a:number,b:number)=>Math.abs(a-b)/b<=.16;
  const direct=intervals.filter(ms=>close(ms,pulse)).length;
  const compatible=intervals.filter(ms=>[.5,1,2].some(f=>close(ms,pulse*f))).length;
  if(direct/intervals.length<.5||compatible/intervals.length<.75)return null;
  return Math.round(60000/pulse);
}

/** Change the beat coordinate system without changing a recording's seconds. */
export function rebaseCompositionTempo(events:MusicNotationEvent[],from:number,to:number){
  if(from===to||from<=0||to<=0)return events;
  const ratio=to/from;
  return events.map(event=>({...event,startBeats:event.startBeats*ratio,
    lengthBeats:event.lengthBeats*ratio}));
}

/** Written pitch is a projection; saved and played MIDI stays in concert pitch. */
export function writtenMusicPitch(midi:number,instrument:MusicScoreInstrument='piano'){
  return midi+(SCORE_INSTRUMENTS.find(item=>item.id===instrument)?.writtenSemitones??0);
}
export function writtenMusicEvents(events:MusicNotationEvent[],
  instrument:MusicScoreInstrument='piano'){
  return events.map(event=>event.instrument==='piano'?
    {...event,midi:writtenMusicPitch(event.midi,instrument)}:event);
}

/** Diatonic staff distance from E4 (treble) or G2 (bass). */
export function musicStaffSteps(midi:number,clef:'treble'|'bass'){
  return keyStaffSteps(midi,clef);
}
