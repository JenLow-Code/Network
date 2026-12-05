import type {Ionicons} from '@expo/vector-icons';
import {QUOTE_POEM_LABEL,type DreamBlockKind} from '@/domain/dreamWorkspace';
type Option={kind:DreamBlockKind;label:string;icon:keyof typeof Ionicons.glyphMap};
export const options:Option[]=[
  {kind:'image',label:'Photo',icon:'image-outline'},
  {kind:'quote',label:QUOTE_POEM_LABEL,icon:'chatbubble-ellipses-outline'},
  {kind:'note',label:'Note',icon:'create-outline'},
  {kind:'bible-verse',label:'Verset biblique',icon:'book-outline'},
  {kind:'publication-ref',label:'Publication',icon:'albums-outline'},
  {kind:'profile-ref',label:'Profil',icon:'person-outline'},
  {kind:'document',label:'Document',icon:'document-attach-outline'},
  {kind:'link',label:'Lien',icon:'link-outline'},
  {kind:'video',label:'Vidéo / audio',icon:'play-circle-outline'},
];
export function typeLabel(kind:DreamBlockKind) {
  return options.find(item=>item.kind===kind)?.label||(
    kind==='poem'?QUOTE_POEM_LABEL:kind==='gallery'?'Photo':kind==='pdf'?'Document':kind==='audio'||kind==='music'?'Audio':'Inspiration');
}
export function typeIcon(kind:DreamBlockKind):keyof typeof Ionicons.glyphMap{
  if(kind==='pdf'||kind==='document')return 'document-text-outline';
  if(kind==='poem')return 'book-outline';
  if(kind==='note')return 'create-outline';
  if(kind==='publication-ref')return 'albums-outline';
  if(kind==='profile-ref')return 'person-outline';
  if(kind==='bible-verse')return 'book-outline';
  if(kind==='video')return 'videocam-outline';
  if(kind==='audio'||kind==='music')return 'musical-notes-outline';
  if(kind==='quote')return 'chatbubble-outline';
  if(kind==='link'||kind==='bookmark'||kind==='embed')return 'link-outline';
  if(kind==='image'||kind==='gallery')return 'image-outline';
  return 'sparkles-outline';
}
