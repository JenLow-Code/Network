/** The legacy field name localFileId is retained for compatibility, but new
 * IDs refer exclusively to authorized R2 objects. No device persistence. */
import {apiBinary} from '@/lib/api/client';
import {LEGACY_AUDIO_BYTES,musicAudioMime,transferMusicFile} from './musicTransfers';
const pattern=/^r2:(music-[a-z0-9-]{1,80}):([a-f0-9-]{36})$/;
export const musicAssetProject=(id?:string)=>id?pattern.exec(id)?.[1]:undefined;
const mime:Record<string,string>={wav:'audio/wav',mp3:'audio/mpeg',m4a:'audio/mp4',ogg:'audio/ogg',webm:'audio/webm',aac:'audio/aac',mid:'audio/midi',midi:'audio/midi',pdf:'application/pdf',docx:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',doc:'application/msword',txt:'text/plain',md:'text/plain',xml:'application/xml',musicxml:'application/xml',png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',webp:'image/webp'};
export async function readMusicWorkspace(_key:string):Promise<string|null>{return null;}
export async function writeMusicWorkspace(_key:string,_value:string):Promise<void>{throw Error('Utilise le stockage de projet authentifié.');}
export async function saveMusicWorkspaceFile(file:File,projectId?:string):Promise<string>{
 if(!projectId||!/^music-[a-z0-9-]{1,80}$/.test(projectId))throw Error('Choisis un morceau avant d’enregistrer ce fichier.');
 if(!file.size)throw Error('Fichier vide.');
 const audioType=musicAudioMime(file);
 const type=audioType||mime[file.name.split('.').pop()?.toLowerCase()||'']||file.type.split(';')[0];
 if(!audioType&&file.size>LEGACY_AUDIO_BYTES)throw Error('Document supérieur à 16 Mio.');
 const data=file.size>LEGACY_AUDIO_BYTES?await transferMusicFile(file,type,'workspace',projectId):
  await (await apiBinary('/api/music-workspaces/'+projectId+'/assets',{method:'POST',body:file,contentType:type})).json() as {id?:string};
 if(!data.id||musicAssetProject(data.id)!==projectId)throw Error('Sauvegarde du fichier non confirmée.');
 return data.id;
}
export const saveDraftAudio=saveMusicWorkspaceFile;
export const saveDraftAttachment=saveMusicWorkspaceFile;
export async function getDraftAudio(id:string):Promise<Blob|null>{
 const match=pattern.exec(id);if(!match)return null;
 const res=await apiBinary('/api/music-workspaces/'+match[1]+'/assets/'+match[2]);
 return res.blob();
}
export const getDraftAttachment=getDraftAudio;
// Physical cleanup is server-side, after the last reference is removed by a
// confirmed revision update. Never delete bytes ahead of the metadata.
export async function deleteLocalMusicFile(_id:string):Promise<void>{}
export const deleteUnassignedMusicTake=deleteLocalMusicFile;
