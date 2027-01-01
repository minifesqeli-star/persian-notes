import type {ButtonHTMLAttributes} from "react";

// One Tab stop per list. Preserve native table headers and button activation.
export function DesktopRowButton(props:ButtonHTMLAttributes<HTMLButtonElement>){
  return <button type="button" {...props} tabIndex={props["aria-pressed"]?0:-1}
    onKeyDown={e=>{
      if(e.altKey||e.ctrlKey||e.metaKey||e.shiftKey)return;
      const button=e.currentTarget;
      const rows=button.closest("tbody")?.querySelectorAll<HTMLButtonElement>("th button[aria-pressed]");
      if(!rows)return;
      const index=Array.from(rows).indexOf(button);
      let target:number;
      switch(e.key){
        case "ArrowUp": target=index-1;break;
        case "ArrowDown": target=index+1;break;
        case "Home": target=0;break;
        case "End": target=rows.length-1;break;
        default: return;
      }
      e.preventDefault();
      if(target!==index&&rows[target]){
        rows[target].focus();
        rows[target].click();
      }
    }}/>;
}
