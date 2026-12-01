import {api} from './client';
/** The server creates or reuses exactly one consent-checked direct conversation. */
export async function openDirectConversation(handle:string){
 const result=await api<{conversationId:string}>('/api/conversations',{auth:'required',method:'POST',body:{handle}});
 if(!result||!(/^[a-f0-9-]{36}$/i.test(result.conversationId)))throw Error('missing_conversation');
 return result.conversationId;
}
