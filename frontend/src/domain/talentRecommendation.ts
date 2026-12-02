/** Keep the existing server notification contract: a canonical talent link on the final line. */
const prefix='https://network.jenlow.net/person/';
const pattern=/(?:^|\n)https:\/\/network\.jenlow\.net\/person\/(talent-[a-f0-9-]{36})$/;
export function parseTalentRecommendation(body:string|null|undefined){
 const text=(body||'').trim();
 const match=pattern.exec(text);
 return match?{id:match[1],note:text.slice(0,match.index).trim()}:null;
}
export function composeTalentRecommendation(note:string,id:string){
 const text=note.trim();
 return (text?text+'\n':'')+prefix+id;
}
export function talentRecommendationNoteLimit(id:string){
 return 4000-prefix.length-id.length-1;
}
