import { textFromDocx } from '@/lib/docxPreview';
import { saveMusicWorkspaceFile } from './musicLocalStorage';
import { fileAudioDuration } from './musicProjectSelectors';
import { newMusicId } from './musicWorkspace';
import {parseMusicXml} from './musicXmlImport';
import type { MusicProjectFile, MusicLyricSegment } from './musicWorkspace';

export function lyricStanzas(text:string):MusicLyricSegment[] {
  // Keep all user text, without guessing which stanza is a verse or bridge.
  return text.replace(/\r\n?/g,'\n').split(/\n\s*\n/g)
    .map(part=>part.trim()).filter(Boolean)
    .map(part=>({id:newMusicId(),text:part,sectionIds:[]}));
}
export function isWordDocument(file:File):boolean {
  return /\.docx$/i.test(file.name);
}
export async function importSongFile(file:File, originalLanguage:string,projectId?:string):Promise<MusicProjectFile> {
  const lower=file.name.toLowerCase();
  const audio=/\.(mp3|m4a|wav|webm|ogg|aac)$/i.test(lower);
  const midi=/\.(mid|midi)$/i.test(lower);
  const docx=/\.docx$/i.test(lower);
  const plain=/\.(txt|md)$/i.test(lower);
  const musicXml=/\.(musicxml|xml)$/i.test(lower);
  const scanned=/\.(pdf|png|jpg|jpeg|webp)$/i.test(lower);
  let text:string|undefined;
  let conversionWarning:string|undefined;
  let parsedScore:ReturnType<typeof parseMusicXml>|undefined;
  let musicXmlSource:string|undefined;
  if(musicXml){
    musicXmlSource=await file.text();
    parsedScore=parseMusicXml(musicXmlSource);
    conversionWarning=parsedScore.warnings.join(' ');
  }else if(docx){
    try{text=await textFromDocx(await file.arrayBuffer(),{preserveStanzas:true});}
    catch{conversionWarning='Document Word importé. L’extraction du texte n’est pas disponible pour ce fichier ; tu peux quand même le conserver et le classer.';}
  }else if(plain) text=await file.text();
  else if(scanned){
    // Keeping a scan is not the same as extracting its text or recognizing
    // musical notes. Never show a fake playable score before OCR/OMR succeeds.
    conversionWarning='Original conservé. Reconnaissance OCR/OMR nécessaire avant de créer des paroles ou une partition jouable.';
  }else if(/\.doc$/i.test(lower)){
    conversionWarning='Ancien format Word (.doc) conservé sans extraction. Convertis-le en .docx pour récupérer les paroles dans JenLow.';
  }
  const localFileId=await saveMusicWorkspaceFile(file,projectId);
  return {
    id:newMusicId(),title:file.name.replace(/\.[^.]+$/,''),
    kind:audio?'audio':midi?'track':musicXml?'score':'document',
    sectionIds:[],text,
    musicEvents:parsedScore?.events,
    musicXml:musicXmlSource,
    scoreParts:parsedScore?.scoreParts,
    scoreMeasureCount:parsedScore?.measureCount,
    tempoBpm:parsedScore?.bpm,
    timeSignatureNumerator:parsedScore?.numerator,
    timeSignatureDenominator:parsedScore?.denominator,
    scoreClef:parsedScore?.clef,
    originalFilename:file.name,mimeType:file.type||undefined,localFileId,conversionWarning,
    durationSeconds:audio?await fileAudioDuration(file):undefined,
    language:docx||plain?originalLanguage:undefined,
    createdAt:new Date().toISOString(),
  };
}
/** Classification does not change/delete imported original bytes. */
export function classifySongFile(file:MusicProjectFile,kind:MusicProjectFile['kind']):MusicProjectFile {
  return {...file,kind,
    lyricSegments:kind==='lyrics'&&!file.lyricSegments?.length&&file.text?.trim()
      ?lyricStanzas(file.text):file.lyricSegments,
  };
}
export function matchesMusicSection(file:MusicProjectFile,sectionId:string):boolean {
  return (file.lyricReferences||[]).some(ref=>ref.sectionId===sectionId)
    || (file.sectionIds||[]).includes(sectionId)
    || (file.lyricSegments||[]).some(s=>(s.sectionIds||[]).includes(sectionId))
    || (file.regions||[]).some(r=>r.sectionId===sectionId);
}
export function lyricsForMusicSection(file:MusicProjectFile,sectionId:string):string {
  const excerpts=(file.lyricReferences||[]).filter(ref=>ref.sectionId===sectionId);
  if(excerpts.length)return excerpts.map(ref=>ref.text).join('\n\n');
  if(file.lyricSegments?.length){
    return file.lyricSegments.filter(s=>s.sectionIds.includes(sectionId)).map(s=>s.text).join('\n\n');
  }
  return file.sectionContent?.[sectionId] || ((file.sectionIds||[]).includes(sectionId)?file.text||'':'');
}
