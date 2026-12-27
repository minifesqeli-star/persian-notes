/** Only provider-issued Zibal start links may be used without the SamPa API.
 * No general payment URL, user-supplied amount, credentials, or redirect. */
export function directZibalLink(raw: unknown): string | undefined {
  if(typeof raw!=="string"||!/^https:\/\/gateway\.zibal\.ir\/start\/[1-9][0-9]{0,18}(?![\s\S])/.test(raw))return;
  return raw;
}
export const PAYMENT_LINK_MS=5*60_000;
// The lifetime is fixed to the original request, never to a later inquiry.
export function paymentLinkExpiry(start:unknown):number|undefined{
 const ms=start instanceof Date?start.getTime():start;
 if(typeof ms!=="number"||!Number.isSafeInteger(ms)||ms<0||!Number.isSafeInteger(ms+PAYMENT_LINK_MS))return;
 return ms+PAYMENT_LINK_MS;
}
export function paymentLinkLive(expiresAt:unknown,now=Date.now()):expiresAt is number{
 return typeof expiresAt==="number"&&Number.isSafeInteger(expiresAt)&&expiresAt>now&&expiresAt<=now+PAYMENT_LINK_MS;
}
export function recoveryOrderLink(raw:unknown,orderId:unknown,expiresAt:unknown,now=Date.now()){
  const url=directZibalLink(raw);
  if(!url||typeof orderId!=="string"||!orderId.trim()||orderId.length>160||!paymentLinkLive(expiresAt,now))return;
  return {url,orderId,expiresAt};
}
