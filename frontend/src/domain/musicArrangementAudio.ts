import type {WorkingMusicTrack,WorkingMusicVersion} from './musicNext';
import type {MusicProjectFile} from './musicWorkspace';
import {getDraftAttachment} from './musicLocalStorage';
import {apiBinary} from '@/lib/api/client';
import {isMidiSource,renderMidiPreviewWav} from './musicMidiAudio';
import {encodePcmWav} from './musicEditing';
import {transposeMusicEvents} from './musicTonality';

export const finiteSeconds=(value:number|undefined|null,fallback=0)=>typeof value==='number'&&Number.isFinite(value)?Math.max(0,value):fallback;
export const publicationSource=(id:string)=>'publication:'+id;
export const isPublicationSource=(id?:string)=>/^publication:music-[a-f0-9-]{36}$/.test(id||'');
export function arrangementClip(track:WorkingMusicTrack,duration:number){
 const length=finiteSeconds(duration),start=Math.min(length,finiteSeconds(track.trimStartSeconds));
 const end=Math.max(start,Math.min(length,finiteSeconds(track.trimEndSeconds,length)));
 const offset=finiteSeconds(track.offsetSeconds);
 return {start,end,offset,length:Math.max(0,end-start),finish:offset+Math.max(0,end-start)};
}
export async function getArrangementAudio(id:string){
 if(isPublicationSource(id))return (await apiBinary('/api/publications/'+id.slice('publication:'.length)+'/audio')).blob();
 return getDraftAttachment(id);
}
export async function loadArrangementTrack(ctx:BaseAudioContext,track:WorkingMusicTrack,files:MusicProjectFile[]){
 const file=files.find(f=>f.id===track.sourceFileId);
 if(!file)throw Error('Source introuvable : '+track.title);
 const shift=track.pitchShiftSemitones||0;
 if(shift&&!file.musicEvents?.length)throw Error('La transposition audio à durée constante n’est pas disponible : '+track.title);
 const source=shift?{...file,musicEvents:transposeMusicEvents(file.musicEvents!,shift)}:file;
 const blob=isMidiSource(source)?await renderMidiPreviewWav(source):source.localFileId?await getArrangementAudio(source.localFileId):null;
 if(!blob)throw Error('Audio indisponible : '+track.title);
 const buffer=await ctx.decodeAudioData(await blob.arrayBuffer());
 return {track,buffer};
}
/** Render once; the exact resulting bytes are listened to and submitted. No source is overwritten. */
export async function renderReviewedMix(version:WorkingMusicVersion,files:MusicProjectFile[]):Promise<Blob>{
 if(typeof OfflineAudioContext==='undefined')throw Error('Le mixage est disponible sur un navigateur Web Audio compatible.');
 const rate=44100,channels=2;
 const decoder=new OfflineAudioContext(channels,1,rate);
 const loaded=await Promise.all(version.tracks.map(t=>loadArrangementTrack(decoder,t,files)));
 const clips=loaded.map(({track,buffer})=>({track,buffer,clip:arrangementClip(track,buffer.duration)}));
 const duration=Math.max(0,...clips.map(x=>x.clip.finish)),frames=Math.ceil(duration*rate);
 if(!frames||44+frames*channels*2>0xffffffff)throw Error('Le mix dépasse la capacité du format WAV RIFF.');
 const context=new OfflineAudioContext(channels,frames,rate);
 const mix=context.createGain();mix.gain.value=1/Math.max(1,clips.length);mix.connect(context.destination);
 for(const {track,buffer,clip} of clips){
  // Solo is a monitoring control, not a publication edit.
  if(track.muted||clip.length<=.0001)continue;
  const source=context.createBufferSource();source.buffer=buffer;source.connect(mix);
  source.start(clip.offset,clip.start,clip.length);
 }
 const rendered=await context.startRendering();
 return new Blob([encodePcmWav(Array.from({length:channels},(_,i)=>rendered.getChannelData(i)),rate)],{type:'audio/wav'});
}
