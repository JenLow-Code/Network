import {api} from '@/lib/api/client';
import type {PrivateMusicRole} from './musicWorkspace';
export const musicInvitationPath='/api/music-workspaces/invitations';
export type MusicInvitation={id:string;workspaceId:string;title:string|null;role:PrivateMusicRole;status:'pending'|'accepted'|'declined'|'revoked';incoming:boolean;canOpen:boolean};
export const musicRoleLabels:Record<PrivateMusicRole,string>={owner:'Propriétaire','co-owner':'Co-propriétaire',active:'Participant actif',passive:'Participant passif'};
/** Only a server-issued message ID can render as an invitation, not a pasted link. */
export function musicInvitationMessage(body:string|null|undefined,messageId:string){
 const match=/(?:^|\n)https:\/\/network\.jenlow\.net\/music-invitation\/([a-f0-9-]{36})$/.exec((body||'').trim());
 return match&&match[1]===messageId?{id:match[1],note:(body||'').trim().slice(0,match.index).trim()}:null;
}
export function readMusicInvitation(id:string){return api<MusicInvitation>(musicInvitationPath+'/'+encodeURIComponent(id),{auth:'required'});}
export async function respondMusicInvitation(id:string,decision:'accept'|'decline'){
 const r=await api<{status:string}>(musicInvitationPath+'/'+encodeURIComponent(id),{auth:'required',method:'PATCH',body:{decision}});
 if(r.status!==(decision==='accept'?'accepted':'declined'))throw Error('music_invitation_not_confirmed');
}
