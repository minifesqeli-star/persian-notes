import {useState,type ReactNode} from "react";
import {avatarImagePath} from "../avatarKit";
export function ClayAvatar({path,name,fallback}:{path?:string;name:string;fallback?:ReactNode}){
  const src=avatarImagePath(path);
  const [failed,fail]=useState("");
  return src&&failed!==src?<img src={src} alt="" draggable={false} onError={()=>fail(src)} style={{width:"100%",height:"100%",objectFit:"cover",borderRadius:"inherit",display:"block"}}/>:(name.trim().slice(0,1)||fallback||null);
}
