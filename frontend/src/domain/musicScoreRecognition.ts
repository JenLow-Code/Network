import {api,ApiRequestError} from '@/lib/api/client';
import type {MusicProjectFile} from './musicWorkspace';
import type {MusicNotationEvent} from './musicNotation';

export type ScanRotation=0|90|180|270;
const types:Record<string,string>={png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',webp:'image/webp',pdf:'application/pdf'};
export function scoreDocumentType(name:string,mime?:string){
  const known=Object.values(types);
  return mime&&known.includes(mime)?mime:types[name.split('.').pop()?.toLowerCase()||''];
}
const scanPath=(id:string)=>'/api/music-workspaces/'+id+'/scan';
export async function scoreRecognitionAvailable(id:string){
  return (await api<{available:boolean}>(scanPath(id))).available===true;
}
function dataUrl(blob:Blob,type:string):Promise<string>{
  return new Promise((resolve,reject)=>{
    const reader=new FileReader();
    reader.onload=()=>typeof reader.result==='string'?resolve(reader.result):reject(Error('Document illisible.'));
    reader.onerror=()=>reject(Error('Document illisible.'));
    reader.readAsDataURL(new Blob([blob],{type}));
  });
}

type ScorePart=NonNullable<MusicProjectFile['scoreParts']>[number];
type CoreNote=Omit<MusicNotationEvent,'instrument'|'draft'>&{instrument:string};
type Recognition={engine:'audiveris';status:'needs_review';title:string;musicXml:string;
  notes:CoreNote[];parts:ScorePart[];bpm:number|null;numerator:number;denominator:number;measureCount:number;warnings:string[]};
export type RecognizedScore=Pick<MusicProjectFile,'kind'|'musicEvents'|'musicXml'|'scoreParts'|'scoreMeasureCount'|'tempoBpm'|'scoreTempoStatus'|'timeSignatureNumerator'|'timeSignatureDenominator'|'scoreClef'|'conversionWarning'>;
const invalid=()=>new Error('La partition reconnue est incomplète ou invalide.');
/** Core owns recognition and musical timing. This adapter does not infer a
 * second transcription or reparse MusicXML into potentially different notes. */
export function recognizedScore(value:Recognition):RecognizedScore{
  if(value?.engine!=='audiveris'||value.status!=='needs_review'||!Array.isArray(value.parts)||
      !value.parts.length||!Array.isArray(value.notes)||!value.notes.length||
      typeof value.musicXml!=='string'||!value.musicXml.trim()||/<!DOCTYPE|<!ENTITY/i.test(value.musicXml)||
      !Number.isInteger(value.numerator)||value.numerator<1||value.numerator>32||
      ![2,4,8,16].includes(value.denominator)||!Number.isInteger(value.measureCount)||value.measureCount<1)
    throw invalid();
  const partIds=new Set(value.parts.map(p=>p.id));
  if(partIds.size!==value.parts.length||value.parts.some(p=>!p.id||
      !['treble','bass'].includes(p.clef)||typeof p.name!=='string'||typeof p.originalPart!=='string'||
      !Number.isInteger(p.staff)||p.staff<1||typeof p.voice!=='string'||!Number.isInteger(p.noteCount)||p.noteCount<1))
    throw invalid();
  const ids=new Set<string>();
  const events=value.notes.map(note=>{
    if(!note.id||ids.has(note.id)||!note.scorePartId||!partIds.has(note.scorePartId)||
       !Number.isInteger(note.midi)||note.midi<0||note.midi>127||
       !Number.isFinite(note.startBeats)||note.startBeats<0||!Number.isFinite(note.lengthBeats)||note.lengthBeats<=0||
       !Number.isInteger(note.velocity)||note.velocity<1||note.velocity>127||
       !Number.isInteger(note.scoreMeasure)||note.scoreMeasure!<1||
       !Number.isInteger(note.scoreStaff)||note.scoreStaff!<1||
       typeof note.scoreVoice!=='string'||!['treble','bass'].includes(note.scoreClef||''))
      throw invalid();
    const part=value.parts.find(p=>p.id===note.scorePartId)!;
    if(part.staff!==note.scoreStaff||part.voice!==note.scoreVoice||part.clef!==note.scoreClef)
      throw invalid();
    ids.add(note.id);
    // Composer uses its existing piano keyboard to edit pitched events,
    // including the concert pitches from other source instruments.
    return {...note,instrument:'piano' as const,draft:false};
  });
  if(value.parts.some(p=>events.filter(n=>n.scorePartId===p.id).length!==p.noteCount))
    throw invalid();
  if(value.bpm!==null&&(!Number.isFinite(value.bpm)||value.bpm<20||value.bpm>300))throw invalid();
  const bpm=value.bpm??100;
  return {kind:'score',musicEvents:events,musicXml:value.musicXml,scoreParts:value.parts,
    scoreMeasureCount:value.measureCount,tempoBpm:bpm,scoreTempoStatus:value.bpm===null?'unset':'confirmed',
    timeSignatureNumerator:value.numerator,timeSignatureDenominator:value.denominator,
    scoreClef:value.parts.every(p=>p.clef==='bass')?'bass':'treble',
    conversionWarning:Array.isArray(value.warnings)?value.warnings.filter(w=>typeof w==='string').join(' '):undefined};
}

export async function recognizeScoreDocument(projectId:string,blob:Blob,type:string,rotation:ScanRotation){
  if(blob.size>4_000_000)throw Error('Document supérieur à la limite du moteur (4 Mo).');
  const image=await dataUrl(blob,type);
  try{
    const result=await api<Recognition>(scanPath(projectId),{method:'POST',body:{image,rotation,consent:true}});
    return recognizedScore(result);
  }catch(e){
    if(e instanceof ApiRequestError){
      if(e.code==='music_omr_unavailable')throw Error('Moteur de reconnaissance indisponible.');
      if(e.code==='music_omr_busy')throw Error('Une reconnaissance est déjà en cours. Réessaie.');
      if(e.code==='music_omr_timeout')throw Error('Reconnaissance trop longue.');
      if(e.code==='music_scan_rejected')throw Error('Le moteur n’a pas pu reconnaître cette partition intégralement.');
    }
    throw e;
  }
}
