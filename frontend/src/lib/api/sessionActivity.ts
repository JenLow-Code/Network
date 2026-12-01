/** JWT claims are read ONLY to namespace local convenience timestamps.
 * Neither these claims nor local storage authorize any access: Supabase
 * validates the exact bearer, then JenLow Security validates the session.
 */
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
export const ACTIVITY_PREFIX='jenlow.network.activity.v2.';
export function sessionActivityKey(token:string,uid:string):string|null{
  try{
    const parts=token.split('.');
    if(parts.length!==3||!UUID.test(uid))return null;
    const payload=parts[1].replace(/-/g,'+').replace(/_/g,'/');
    if(!payload||payload.length>16384||!/^[A-Za-z0-9+/]+$/.test(payload))return null;
    let bits=0,buffer=0,decoded='';
    for(const ch of payload){
      buffer=(buffer<<6)|alphabet.indexOf(ch);bits+=6;
      if(bits>=8){bits-=8;decoded+=String.fromCharCode((buffer>>bits)&255);}
    }
    const claims=JSON.parse(decoded);
    return claims.sub===uid&&typeof claims.session_id==='string'&&UUID.test(claims.session_id)
      ?ACTIVITY_PREFIX+uid+'.'+claims.session_id:null;
  }catch{return null;}
}
/** Only call after server verification. Invalid, stale or future local values
 * cannot overrule the authoritative session or be sent as server activity.
 */
export function localActivityBaseline(raw:string|null,now:number,timeout:number):number{
  const value=raw===null?NaN:Number(raw);
  return Number.isFinite(value)&&value>0&&value<=now&&now-value<timeout?value:now;
}
