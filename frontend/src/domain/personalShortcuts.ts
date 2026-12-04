export const personalFeatures=[
 {id:'settings',title:'Paramètres',subtitle:'Personnaliser mon expérience',icon:'settings-outline',color:'#777777'},
 {id:'bible',title:'Ma Bible',subtitle:'Lire, étudier et méditer',icon:'book-outline',color:'#B88962'},
 {id:'prayers',title:'Mes prières',subtitle:'Mon cheminement spirituel',icon:'heart-outline',color:'#3984B2'},
 {id:'notifications',title:'Notifications',subtitle:'Suivre mes activités',icon:'notifications-outline',color:'#CB245C'},
 {id:'fire',title:'Ma Fire List',subtitle:'Retrouver mes inspirations',icon:'flame-outline',color:'#D45730'},
 {id:'messages',title:'Messages',subtitle:'Mes conversations et contacts',icon:'chatbubbles-outline',color:'#27865C'},
] as const;
export type ShortcutId=typeof personalFeatures[number]['id'];
export type ShortcutPair=[ShortcutId,ShortcutId];
export const defaultShortcuts:ShortcutPair=['fire','messages'];
export function isShortcutPair(value:unknown):value is ShortcutPair{
 return Array.isArray(value)&&value.length===2&&value[0]!==value[1]&&value.every(id=>personalFeatures.some(f=>f.id===id));
}
export function otherFeatures(pair:ShortcutPair){
 return personalFeatures.filter(f=>!pair.includes(f.id));
}
export function selectShortcut(pair:ShortcutPair,slot:0|1,id:ShortcutId):ShortcutPair{
 const next:ShortcutPair=[...pair];
 if(next[slot]===id)return next;
 if(next[1-slot]===id)next[1-slot]=next[slot];
 next[slot]=id;
 return next;
}
export const notificationCategories=[
 {id:'contacts',label:'Demandes de contact'},
 {id:'talents',label:'Invitations de talents'},
 {id:'agenda',label:'Agenda'},
 {id:'collaboration',label:'Collaborations'},
 {id:'aspirations',label:'Aspirations'},
 {id:'system',label:'Informations système'},
] as const;
export type NotificationCategory=typeof notificationCategories[number]['id'];

/** The first stored shortcut is the sole mobile pin. Retain the second for compatibility. */
export const mobileShortcut=(pair:ShortcutPair):ShortcutId=>pair[0];

/** Mobile overflow lists exactly the five destinations not already pinned. */
export const mobileOverflowFeatures=(pair:ShortcutPair)=>personalFeatures.filter(f=>f.id!==mobileShortcut(pair));
