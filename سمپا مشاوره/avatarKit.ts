export type AvatarPreference="none"|"girl"|"boy";
export type AvatarInfo={enabled:boolean;preference:AvatarPreference;path?:string};
export function avatarPreference(value:unknown):AvatarPreference {
  return value==="girl"||value==="boy"?value:"none";
}
// A deterministic, evenly distributed hash: stable for an account across sessions.
export function clayAvatarPath(uid:unknown,preference:unknown):string|undefined {
  const style=avatarPreference(preference);
  if(style==="none"||typeof uid!=="string"||!/^[a-f0-9]{24}$/i.test(uid))return;
  let h=2166136261;
  const id=uid.toLowerCase();
  for(let i=0;i<id.length;i++)h=Math.imul(h^id.charCodeAt(i),16777619);
  return "/avatars/clay-"+style+"-0"+((h>>>0)%5+1)+".webp";
}
export const clayAssetNames=Object.freeze(["girl","boy"].flatMap(style=>Array.from({length:5},(_,i)=>"clay-"+style+"-0"+(i+1)+".webp")));
export function avatarImagePath(value:unknown):string|undefined {
  return typeof value==="string"&&/^\/(?:avatars\/clay-(?:girl|boy)-0[1-5]\.webp|coaches\/[a-zA-Z0-9_-]{1,80}\.(?:webp|png|jpg|jpeg))$/.test(value)?value:undefined;
}
