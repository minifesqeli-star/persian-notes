/** Only provider-issued Zibal start links may be used without the SamPa API.
 * No general payment URL, user-supplied amount, credentials, or redirect. */
export function directZibalLink(raw: unknown): string | undefined {
  if(typeof raw!=="string"||!/^https:\/\/gateway\.zibal\.ir\/start\/[1-9][0-9]{0,18}(?![\s\S])/.test(raw))return;
  return raw;
}
export function recoveryOrderLink(raw:unknown,orderId:unknown){
  const url=directZibalLink(raw);
  if(!url||typeof orderId!=="string"||!orderId.trim()||orderId.length>160)return;
  return {url,orderId};
}
