import {InputError,readJson,type ProfileDatabase} from './profile';
const fail=(status:number,code:string):never=>{throw new InputError(status,code);};
type AlbumRow={id:string;title:string;createdAt:string};
type SongRow={albumId:string;workspaceId:string};
export async function albumTitleForWorkspace(db:ProfileDatabase,workspaceId:string){
 const row=await db.prepare("SELECT a.title FROM net_music_album_songs s JOIN net_music_albums a ON a.id=s.album_id WHERE s.workspace_id=?").bind(workspaceId).first<{title:string}>();
 return row?.title||null;
}
/** Called only after the workspace gateway has verified the active Network identity. */
export async function handleMusicAlbums(request:Request,db:ProfileDatabase,viewer:string,segments:string[]){
 const method=request.method;
 if(segments.length===4&&method==='GET'){
  const albums=await db.prepare("SELECT id,title,created_at AS createdAt FROM net_music_albums WHERE owner_profile_id=? ORDER BY created_at,id").bind(viewer).all<AlbumRow>();
  const songs=await db.prepare("SELECT s.album_id AS albumId,s.workspace_id AS workspaceId FROM net_music_album_songs s JOIN net_music_albums a ON a.id=s.album_id JOIN net_music_workspaces w ON w.id=s.workspace_id AND w.owner_profile_id=a.owner_profile_id WHERE a.owner_profile_id=? ORDER BY s.added_at,s.workspace_id").bind(viewer).all<SongRow>();
  return Response.json({items:albums.results.map(a=>({...a,songIds:songs.results.filter(s=>s.albumId===a.id).map(s=>s.workspaceId)}))});
 }
 if(segments.length===4&&method==='POST'){
  const input=await readJson(request,1024) as {title?:unknown}|null;
  if(!input||typeof input.title!=='string'||!input.title.trim()||input.title.trim().length>120)return fail(400,'invalid_music_album');
  const id=crypto.randomUUID(),title=input.title.trim();
  const result=await db.prepare("INSERT INTO net_music_albums(id,owner_profile_id,title) SELECT ?,?,? WHERE (SELECT COUNT(*) FROM net_music_albums WHERE owner_profile_id=?)<100").bind(id,viewer,title,viewer).run();
  if(!result.success||result.meta?.changes!==1)return fail(409,'music_album_limit');
  return Response.json({id,title,songIds:[]},{status:201});
 }
 if(segments.length===5&&method==='PATCH'){
  const id=segments[4];
  const album=await db.prepare("SELECT id FROM net_music_albums WHERE id=? AND owner_profile_id=?").bind(id,viewer).first<{id:string}>();
  if(!album)return fail(404,'music_album_not_found');
  const input=await readJson(request,1024) as {workspaceId?:unknown;included?:unknown}|null;
  if(!input||typeof input.workspaceId!=='string'||typeof input.included!=='boolean')return fail(400,'invalid_music_album_song');
  const song=await db.prepare("SELECT id FROM net_music_workspaces WHERE id=? AND owner_profile_id=?").bind(input.workspaceId,viewer).first<{id:string}>();
  if(!song)return fail(404,'music_workspace_not_found');
  if(input.included){
   const result=await db.prepare("INSERT INTO net_music_album_songs(workspace_id,album_id) SELECT w.id,a.id FROM net_music_workspaces w JOIN net_music_albums a ON a.owner_profile_id=w.owner_profile_id WHERE w.id=? AND a.id=? AND w.owner_profile_id=? ON CONFLICT(workspace_id) DO NOTHING").bind(song.id,id,viewer).run();
   if(!result.success)return fail(503,'music_album_unavailable');
   const assigned=await db.prepare("SELECT album_id FROM net_music_album_songs WHERE workspace_id=?").bind(song.id).first<{album_id:string}>();
   if(assigned?.album_id!==id)return fail(409,'music_song_already_in_album');
  }else{
   const result=await db.prepare("DELETE FROM net_music_album_songs WHERE workspace_id=? AND album_id=? AND EXISTS(SELECT 1 FROM net_music_albums WHERE id=? AND owner_profile_id=?)").bind(song.id,id,id,viewer).run();
   if(!result.success)return fail(503,'music_album_unavailable');
  }
  return Response.json({ok:true});
 }
 return fail(405,'method_not_allowed');
}
