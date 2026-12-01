import AsyncStorage from '@react-native-async-storage/async-storage';
export const HEADER_SHORTCUTS=[
 {id:'fire',label:'Ma Fire List',icon:'flame-outline'},
 {id:'chat',label:'Messages',icon:'chatbubble-outline'},
 {id:'music',label:'Ma musique',icon:'musical-note-outline'},
 {id:'bible',label:'Ma Bible',icon:'book-outline'},
 {id:'prayers',label:'Mes prières',icon:'heart-outline'},
 {id:'settings',label:'Paramètres',icon:'settings-outline'},
] as const;
export type HeaderShortcut=typeof HEADER_SHORTCUTS[number]['id'];
export type HeaderSlots=[HeaderShortcut,HeaderShortcut];
export const DEFAULT_HEADER_SLOTS:HeaderSlots=['fire','chat'];
export function parseHeaderSlots(value:string|null):HeaderSlots{
 try{const parsed=JSON.parse(value||'null');if(Array.isArray(parsed)&&parsed.length===2&&parsed[0]!==parsed[1]&&parsed.every(id=>HEADER_SHORTCUTS.some(option=>option.id===id)))return parsed as HeaderSlots;}catch{}
 return [...DEFAULT_HEADER_SLOTS];
}

const storageKey=(accountId:string)=>'jenlow.network.header-shortcuts.v1.'+accountId;
export async function readHeaderSlots(accountId:string):Promise<HeaderSlots>{return parseHeaderSlots(await AsyncStorage.getItem(storageKey(accountId)));}
export async function writeHeaderSlots(accountId:string,slots:HeaderSlots){await AsyncStorage.setItem(storageKey(accountId),JSON.stringify(slots));}
