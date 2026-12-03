import type {MusicProjectFile} from './musicWorkspace';
export function isPublishableMusicRecording(f:MusicProjectFile):boolean {
 return (f.kind==='audio'||f.kind==='track')&&/^r2:music-[a-z0-9-]+:[a-f0-9-]{36}$/.test(f.localFileId||'')&&(!f.mimeType||/^audio\/(wav|mpeg|mp4|ogg|webm|aac)$/.test(f.mimeType));
}

/** Publication requires an actual recording used in a real working version. */
export function hasArrangedRecording(versions: {tracks:{sourceFileId:string}[]}[],files:MusicProjectFile[]):boolean{
 const recordingIds=new Set(files.filter(isPublishableMusicRecording).map(f=>f.id));
 return versions.some(v=>v.tracks.some(t=>recordingIds.has(t.sourceFileId)));
}
