import type {WorkingMusicVersion} from './musicNext';
import type {MusicProjectFile} from './musicWorkspace';
import {declareMusicKey,estimateMusicKey,musicKeyLabel,transposeMusicEvents} from './musicTonality';
import type {MusicKey,MusicTonality} from './musicTonality';

export function versionCanTranspose(version:WorkingMusicVersion,files:MusicProjectFile[]){
  const sources=version.tracks.map(track=>files.find(f=>f.id===track.sourceFileId));
  return sources.length>0&&sources.every(f=>!!f?.musicEvents?.length)&&
    sources.some(f=>f?.musicEvents?.some(event=>event.instrument==='piano'));
}

export function declaredVersionTonality(version:WorkingMusicVersion):MusicTonality|undefined{
  if(version.tonality)return version.tonality;
  const label=version.key?.trim().toLowerCase();
  if(!label)return undefined;
  for(const mode of ['major','minor'] as const)for(let tonic=0;tonic<12;tonic++){
    const key:MusicKey={tonic,mode};
    if(musicKeyLabel(key).toLowerCase()===label)return declareMusicKey(undefined,key);
  }
  return undefined;
}

export function estimateVersionKey(version:WorkingMusicVersion,files:MusicProjectFile[]){
  if(!versionCanTranspose(version,files))return null;
  try{
    return estimateMusicKey(version.tracks.flatMap(track=>{
      const file=files.find(f=>f.id===track.sourceFileId)!;
      const secondsPerBeat=60/(file.tempoBpm||100);
      return transposeMusicEvents(file.musicEvents!,track.pitchShiftSemitones||0)
        .filter(event=>{
          const start=event.startBeats*secondsPerBeat,end=start+event.lengthBeats*secondsPerBeat;
          return end>(track.trimStartSeconds||0)&&start<(track.trimEndSeconds??Infinity);
        }).map(event=>({...event,startBeats:Math.max(0,event.startBeats*secondsPerBeat-(track.trimStartSeconds||0))+track.offsetSeconds,
          lengthBeats:event.lengthBeats*secondsPerBeat}));
    }));
  }catch{return null;}
}

/** Store an arrangement-only offset, never edit Capture files or PCM data.
 * Recorded sources cannot be shifted until a duration-preserving DSP path exists. */
export function changeVersionTonality(version:WorkingMusicVersion,files:MusicProjectFile[],next:MusicTonality):WorkingMusicVersion{
  const delta=next.semitones-(declaredVersionTonality(version)?.semitones||0);
  if(!delta)return {...version,key:musicKeyLabel(next.key),tonality:next};
  if(!versionCanTranspose(version,files))throw Error('La transposition audio à durée constante n’est pas encore disponible pour cette version.');
  if(Math.abs(next.semitones)>127)throw Error('La transposition dépasse la plage MIDI.');
  const tracks=version.tracks.map(track=>{
    const source=files.find(f=>f.id===track.sourceFileId)!;
    const shift=(track.pitchShiftSemitones||0)+delta;
    if(Math.abs(shift)>127)throw Error('La transposition dépasse la plage MIDI.');
    transposeMusicEvents(source.musicEvents!,shift);
    return {...track,pitchShiftSemitones:shift||undefined};
  });
  return {...version,key:musicKeyLabel(next.key),tonality:next,tracks};
}
