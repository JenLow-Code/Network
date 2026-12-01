/** Compact ISO language/region labels. Never infer a country from a language alone. */
const normalize=(s:string)=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase();
const languages:Record<string,string>={francais:'FR',french:'FR',franzosisch:'FR',frances:'FR',portugais:'PT',portugues:'PT',portuguese:'PT',anglais:'EN',english:'EN',englisch:'EN',ingles:'EN',allemand:'DE',german:'DE',deutsch:'DE',alemao:'DE',espagnol:'ES',spanish:'ES',espanol:'ES',espanhol:'ES',italien:'IT',italian:'IT',italiano:'IT',neerlandais:'NL',dutch:'NL',arabe:'AR',arabic:'AR',russe:'RU',russian:'RU',chinois:'ZH',chinese:'ZH',japonais:'JA',japanese:'JA',coreen:'KO',korean:'KO',polonais:'PL',polish:'PL',turc:'TR',turkish:'TR',hebreu:'HE',hebrew:'HE',grec:'EL',greek:'EL',suedois:'SV',swedish:'SV',roumain:'RO',romanian:'RO',ukrainien:'UK',ukrainian:'UK',hindi:'HI',suisseallemand:'GSW','suisse-allemand':'GSW'};
const regions:Record<string,string>={france:'FR',bresil:'BR',brasil:'BR',brazil:'BR',bresilien:'BR',bresilienne:'BR',brasileiro:'BR',brasileira:'BR',portugal:'PT',europeen:'PT',europeenne:'PT',allemagne:'DE',germany:'DE',deutschland:'DE',suisse:'CH',switzerland:'CH',schweiz:'CH',canada:'CA',quebec:'CA','etats-unis':'US',usa:'US','united states':'US',royaumeuni:'GB','royaume-uni':'GB',britannique:'GB','united kingdom':'GB',belgique:'BE',espagne:'ES',spain:'ES',italie:'IT',angola:'AO',mozambique:'MZ'};
export function languageLabel(value:string):string{
 const original=value.trim();
 const s=normalize(original);
 const tag=/^([a-z]{2,3})(?:[-_]([a-z]{2}))?$/i.exec(s);
 if(tag)return tag[1].toUpperCase()+(tag[2]?' ('+tag[2][0].toUpperCase()+tag[2][1]+')':'');
 const parts=/^(.+?)\s*\(([^)]+)\)$/.exec(s);
 let lang=parts?parts[1].trim():s,region=parts?.[2].trim();
 if(!parts){const match=Object.keys(languages).sort((a,b)=>b.length-a.length).find(k=>s.startsWith(k+' '));if(match){lang=match;region=s.slice(match.length+1);}}
 const code=languages[lang]??(/^[a-z]{2,3}$/.test(lang)?lang.toUpperCase():undefined);
 if(!code)return original;
 if(!region)return code;
 const country=regions[region]??(/^[a-z]{2}$/.test(region)?region.toUpperCase():undefined);
 return country?code+' ('+country[0]+country.slice(1).toLowerCase()+')':original;
}
