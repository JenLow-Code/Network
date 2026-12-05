import type {MusicProjectFile} from './musicWorkspace';
export function isPublishableMusicRecording(f:MusicProjectFile):boolean {
 return (f.kind==='audio'||f.kind==='track')&&/^r2:music-[a-z0-9-]+:[a-f0-9-]{36}$/.test(f.localFileId||'')&&(!f.mimeType||/^audio\/(wav|mpeg|mp4|ogg|webm|aac)$/.test(f.mimeType));
}

/** Publication requires an actual recording used in a real working version. */
export function hasArrangedRecording(versions: {tracks:{sourceFileId:string}[]}[],files:MusicProjectFile[]):boolean{
 const recordingIds=new Set(files.filter(isPublishableMusicRecording).map(f=>f.id));
 return versions.some(v=>v.tracks.some(t=>recordingIds.has(t.sourceFileId)));
}

/** The recording filename is a fallback, never an overwrite of the user's title. */
export function importedMusicTitle(currentTitle:string,filename:string):string{
 return currentTitle.trim()?currentTitle:filename.replace(/\.[^.]+$/,'').trim().slice(0,120);
}
export function canCreateMusic(input:{ready:boolean;busy:boolean;storageError?:string|null;title:string;language:string;mode:'blank'|'upload'|'record'|'link';hasAudio:boolean}):boolean{
 return input.ready&&!input.busy&&!input.storageError&&!!input.title.trim()&&!!input.language.trim()&&(input.mode!=='upload'||input.hasAudio);
}
export function validateFinishedMusicFile(file:{name:string;size:number}):string|null{
 if(!file.size||file.size>16*1024*1024)return 'Choisis un fichier audio de 16 Mio maximum.';
 if(!/\.(mp3|wav|m4a|aac|ogg|webm)$/i.test(file.name))return 'Format audio non pris en charge.';
 if(!importedMusicTitle('',file.name))return 'Le fichier audio doit avoir un nom.';
 return null;
}

/** A file or an official HTTPS link is sufficient; both may be supplied. */
export function canPublishFinishedMusic(input:{title:string;creator:string;source:string;hasAudio:boolean;busy:boolean}){
 const title=input.title.trim(),creator=input.creator.trim(),source=input.source.trim();
 if(input.busy||!title||!creator||title.length>200||creator.length>200)return false;
 if(!source)return input.hasAudio;
 if(source.length>2048)return false;
 try{const u=new URL(source);return u.protocol==='https:'&&!!u.hostname.includes('.')&&!u.username&&!u.password;}catch{return false;}
}
