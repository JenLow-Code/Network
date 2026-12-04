/**
 * Share one verification promise for one exact bearer. A newer candidate or
 * explicit logout invalidates older work. This coordinates requests only:
 * the verifier must still check the provider and the Network security Worker.
 */
export function createSessionVerification(){
  let generation=0;
  let flight:{key:string;promise:Promise<boolean>}|null=null;
  return {
    revision:()=>generation,
    invalidate:()=>{generation++;flight=null;},
    run(key:string,verify:(isCurrent:()=>boolean)=>Promise<boolean>):Promise<boolean>{
      if(flight?.key===key)return flight.promise;
      const ticket=++generation;
      const isCurrent=()=>ticket===generation;
      // Defer execution until flight is published, including synchronous callers.
      const promise=Promise.resolve().then(()=>isCurrent()?verify(isCurrent):false)
        .then(accepted=>isCurrent()&&accepted)
        .finally(()=>{if(isCurrent())flight=null;});
      flight={key,promise};
      return promise;
    },
  };
}

/** Run auth work after Supabase's event callback has released its auth lock.
 * A newer event or unmount cancels the queued work; this is a one-shot handoff,
 * not a refresh timer. See Supabase onAuthStateChange deadlock guidance.
 */
export function createAuthEventHandoff(){
  let pending:ReturnType<typeof setTimeout>|null=null;
  const cancel=()=>{if(pending!==null){clearTimeout(pending);pending=null;}};
  return {
    cancel,
    schedule(work:()=>void){
      cancel();
      pending=setTimeout(()=>{pending=null;work();},0);
    },
  };
}
