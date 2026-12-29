import {useState,type ReactNode} from "react";
import {avatarImagePath} from "../avatarKit";
const mascot="/mascot.webp";
export function ClayAvatar({path,name,fallback}:{path?:string;name:string;fallback?:ReactNode}){
  const preferred=avatarImagePath(path);
  const [failed,fail]=useState(""),[mascotFailed,failMascot]=useState(false);
  const src=preferred&&failed!==preferred?preferred:mascotFailed?undefined:mascot;
  return src?<img src={src} alt="" draggable={false} onError={()=>src===mascot?failMascot(true):fail(src)} style={{width:"100%",height:"100%",objectFit:"cover",objectPosition:src===mascot?"60% center":undefined,borderRadius:"inherit",display:"block"}}/>:(name.trim().slice(0,1)||fallback||null);
}
