const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
export type PushDestination={kind:'notification'}|{kind:'message';conversationId:string};

/** Native notifications supply a hint only; destination APIs still enforce authorization. */
export function pushDestination(payload:unknown,profileId:string):PushDestination|null{
 if(!payload||typeof payload!=='object'||Array.isArray(payload))return null;
 const data=payload as Record<string,unknown>;
 if(!profileId||data.recipientId!==profileId)return null;
 if(data.kind==='notification')return {kind:'notification'};
 if(data.kind==='message'&&typeof data.conversationId==='string'&&uuid.test(data.conversationId))
  return {kind:'message',conversationId:data.conversationId};
 return null;
}
