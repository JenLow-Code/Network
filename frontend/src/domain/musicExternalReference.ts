export type MusicProvider='YouTube'|'Spotify'|'SoundCloud';
export type MusicReference={provider:MusicProvider;url:string;embedUrl:string;height:number};
/** Accept only known provider URLs, never arbitrary iframe markup or redirects. */
export function musicExternalReference(raw:string):MusicReference|null{
 let u:URL;try{u=new URL(raw.trim());}catch{return null;}
 if(u.protocol!=='https:'||u.username||u.password||u.port)return null;
 const host=u.hostname.toLowerCase(),parts=u.pathname.split('/').filter(Boolean);
 if(['youtube.com','www.youtube.com','m.youtube.com','music.youtube.com','youtu.be'].includes(host)){
  const id=host==='youtu.be'&&parts.length===1?parts[0]:u.pathname==='/watch'?u.searchParams.get('v'):['shorts','embed','live'].includes(parts[0])&&parts.length===2?parts[1]:null;
  if(!id||!/^[-_a-zA-Z0-9]{11}$/.test(id))return null;
  return {provider:'YouTube',url:'https://www.youtube.com/watch?v='+id,embedUrl:'https://www.youtube-nocookie.com/embed/'+id,height:240};
 }
 if(host==='open.spotify.com'){
  const p=parts[0]==='embed'?parts.slice(1):parts;
  if(p.length!==2||p[0]!=='track'||!/^[a-zA-Z0-9]{22}$/.test(p[1]))return null;
  return {provider:'Spotify',url:'https://open.spotify.com/track/'+p[1],embedUrl:'https://open.spotify.com/embed/track/'+p[1],height:152};
 }
 if(['soundcloud.com','www.soundcloud.com'].includes(host)&&parts.length===2&&parts.every(p=>/^[a-zA-Z0-9_-]+$/.test(p))){
  const url='https://soundcloud.com/'+parts.join('/');
  return {provider:'SoundCloud',url,embedUrl:'https://w.soundcloud.com/player/?url='+encodeURIComponent(url),height:166};
 }
 return null;
}
