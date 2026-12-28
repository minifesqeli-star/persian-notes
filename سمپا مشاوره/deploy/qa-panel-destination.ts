/** Resolve real destinations after the approved phone settings hub replaces
 * the legacy More popover. Decide from visible controls, not width guesses. */
export function qaPanelButton(page:any,scope:any,label:string,_compact:boolean){
 const route=label==="برنامه‌ساز"?"برنامه":label==="پروندهٔ دانش‌آموز"?"خانه":label;
 const nav=page.locator(".mobile-tabs:visible");
 return scope.getByRole("button",{name:label,exact:true})
   .or(nav.locator("[data-route="+JSON.stringify(route)+"]"))
   .or(nav.getByRole("button",{name:route,exact:true}))
   .or(page.locator("#settings-content [data-route="+JSON.stringify(route)+"]"))
   .filter({visible:true}).first();
}
