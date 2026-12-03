/** Network-owned lifecycle rules for the existing persisted aspiration document.
 * The API authenticates ownership and checks the revision before calling this module.
 */
type Document=Record<string,unknown>;
type Issue={status:number;code:string};
const invalid=(code:string,status=400):Issue=>({status,code});
const day=(date:Date)=>date.toISOString().slice(0,10);
export const validDay=(v:unknown):v is string=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v+'T00:00:00Z'))&&new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v;
const equal=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b);
const object=(value:unknown):value is Document=>!!value&&typeof value==='object'&&!Array.isArray(value);
const activePause=(d:Document,today:string)=>d.paused===true&&validDay(d.pauseUntil)&&d.pauseUntil>=today;
const pausePhases=new Set(['Initiation','Croissance']);
const logs=(d:Document)=>Array.isArray(d.milestones)?d.milestones:[];
const canEdit=(log:Document,now:Date)=>{
 if(typeof log.createdAt!=='string')return log.date===day(now);
 const elapsed=now.getTime()-Date.parse(log.createdAt);
 return Number.isFinite(elapsed)&&elapsed>=0&&elapsed<86_400_000;
};

function validateMilestones(previous:Document,next:Document,now:Date):Issue|null{
 const before=logs(previous),after=logs(next);
 if(equal(before,after))return null;
 if(previous.phase!=='Croissance'||next.phase!=='Croissance'||activePause(previous,day(now)))
  return invalid('invalid_aspiration_phase',409);
 if(!Array.isArray(next.milestones)||after.length>1000)return invalid('invalid_growth_log');
 const old=new Map<string,Document>();
 for(const log of before)if(object(log)&&typeof log.id==='string')old.set(log.id,log);
 const ids=new Set<string>(),dates=new Set(before.filter(object).map(x=>x.date));
 for(const log of after){
  if(!object(log)||typeof log.id!=='string'||!log.id||log.id.length>120||ids.has(log.id))return invalid('invalid_growth_log');
  ids.add(log.id);
  const existing=old.get(log.id);
  if(existing&&equal(existing,log))continue;
  if(typeof log.title!=='string'||!log.title.trim()||log.title.length>12000||!validDay(log.date)||typeof log.shareRequested!=='boolean')return invalid('invalid_growth_log');
  if(existing){
   if(log.date!==existing.date||log.createdAt!==existing.createdAt)return invalid('invalid_growth_log');
   const retry=log.title===existing.title&&log.shareRequested===existing.shareRequested&&['pending','failed'].includes(String(existing.publicationState));
   if(!retry&&!canEdit(existing,now))return invalid('growth_log_locked',409);
  }else{
   // The device chooses its calendar day; the server owns the 24-hour timestamp.
   const delta=Date.parse(log.date+'T00:00:00Z')-Date.parse(day(now)+'T00:00:00Z');
   if(Math.abs(delta)>86_400_000||dates.has(log.date))return invalid('invalid_growth_log');
   dates.add(log.date);log.createdAt=now.toISOString();
  }
  log.title=log.title.trim();
  if(log.shareRequested)log.publicationState='published';else delete log.publicationState;
  if(existing?.serverEntryId)log.serverEntryId=existing.serverEntryId;else delete log.serverEntryId;
 }
 if([...old.keys()].some(id=>!ids.has(id)))return invalid('growth_log_locked',409);
 return null;
}

export function validateAspirationLifecycle(previous:Document,next:Document,now=new Date()):Issue|null{
 const today=day(now),frozen=activePause(previous,today);
 const before=Number(previous.pauseCount??0),after=Number(next.pauseCount??0);
 if(!Number.isInteger(after)||after<0||after>3||after<before||after>before+1||
   (next.pauseCount!==undefined&&typeof next.pauseCount!=='number'))return invalid('pause_limit',409);
 if(next.paused!==undefined&&typeof next.paused!=='boolean')return invalid('invalid_pause');
 if(frozen&&next.phase!==previous.phase)return invalid('aspiration_frozen',409);
 if(after===before+1){
  if(frozen||previous.phase!==next.phase||!pausePhases.has(String(next.phase))||
    next.paused!==true||!validDay(next.pauseUntil)||next.pauseUntil<=today)return invalid('invalid_pause');
 }else if(next.paused===true&&(!previous.paused||next.pauseUntil!==previous.pauseUntil)){
  return invalid('invalid_pause');
 }
 if(frozen){
  for(const field of ['resources','needs','habits','milestones','blocks','documents']){
   if(!equal(previous[field],next[field]))return invalid('aspiration_frozen',409);
  }
 }
 // Public phases remain public on every write, not just at phase entry.
 if((next.phase==='Initiation'||next.phase==='Croissance')&&next.visibility!=='public')
  return invalid('invalid_visibility');
 if(previous.phase==='Initiation'&&next.phase==='Croissance'){
  // A transition must not silently delete, replace or confirm a need.
  if(!equal(previous.resources,next.resources)||!equal(previous.needs,next.needs)||
     !equal(previous.resolvedNeeds,next.resolvedNeeds))return invalid('unresolved_resources',409);
  const resources=previous.resources;
  if(resources!==undefined&&!Array.isArray(resources))return invalid('unresolved_resources',409);
  if(Array.isArray(resources)&&resources.some(r=>!object(r)||
    !['person','practical','financial'].includes(String(r.category))||
    r.confirmed!==true||(r.category==='person'&&(r.serverNeedId!==r.id||typeof r.personId!=='string'))))return invalid('unresolved_resources',409);
  // Human confirmations have already been normalized from server consent.
  // Legacy needs are conservatively checked.
  if(!Array.isArray(resources)&&Array.isArray(previous.needs)&&previous.needs.some(
    need=>!Array.isArray(previous.resolvedNeeds)||!previous.resolvedNeeds.includes(need)))
    return invalid('unresolved_resources',409);
  if(!validDay(next.goalDate)||next.goalDate<=today)return invalid('invalid_goal_date');
 }
 if(next.phase!==previous.phase){
  next.paused=false;delete next.pauseUntil;
 }
 if(previous.phase!=='Rêve'&&next.summary!==previous.summary)return invalid('invalid_aspiration',409);
 if(next.paused!==true)delete next.pauseUntil;
 return validateMilestones(previous,next,now);
}

/** Only an explicitly opted-in, confirmed leaf belongs to the public projection. */
export function publicGrowthPreview(d:Document):{text:string;date:string}|null{
 if(d.phase!=='Croissance')return null;
 const latest=logs(d).filter(object).filter(x=>x.shareRequested===true&&x.publicationState==='published'&&typeof x.title==='string'&&validDay(x.date))
  .sort((a,b)=>String(b.date).localeCompare(String(a.date))||String(b.createdAt??'').localeCompare(String(a.createdAt??'')))[0];
 return latest?{text:String(latest.title),date:String(latest.date)}:null;
}
