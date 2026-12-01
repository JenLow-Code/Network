/** Only fixed user-facing messages may cross the callback-to-login boundary. */
export type OAuthNotice='expired'|'cancelled'|'verification'|'unavailable'|'failed';
export function classifyOAuthNotice(value:unknown):OAuthNotice{
  const input=typeof value==='string'?value.toLowerCase():'';
  if(/state.*(expired|not found|missing|invalid)|flow_state|bad_oauth_state|code.*(expired|verifier)|pkce.*verifier/.test(input))return 'expired';
  if(/access_denied|cancelled|canceled|user_cancel/.test(input))return 'cancelled';
  if(/jenlow_api_unavailable|session_missing_after_oauth|identity_not_verified/.test(input))return 'verification';
  if(/not_configured|network|unavailable|timeout/.test(input))return 'unavailable';
  return 'failed';
}
const messages:Record<OAuthNotice,string>={
  expired:'La connexion a expiré. Réessaie avec Google.',
  cancelled:'La connexion a été annulée.',
  verification:'La connexion n’a pas pu être vérifiée. Réessaie.',
  unavailable:'Connexion momentanément indisponible. Réessaie.',
  failed:'La connexion a échoué. Réessaie.',
};
export function oauthNoticeMessage(value:unknown):string{
  return typeof value==='string'&&Object.prototype.hasOwnProperty.call(messages,value)?messages[value as OAuthNotice]:'';
}
