/* Shared with the React preference; no account or analytics access. */
(function () {
  "use strict";
  var key="consult.theme";
  var root=document.documentElement;
  var system=window.matchMedia("(prefers-color-scheme: dark)");
  function systemDark() {
    try {var native=sessionStorage.getItem("sampa.native.system-dark");if(native==="true"||native==="false")return native==="true";}catch(_){}
    return system.matches;
  }
  function apply() {
    try {
      var pref=localStorage.getItem(key);
      root.classList.toggle("dark",pref==="dark"||(pref==="system"&&systemDark()));
    } catch (_) {}
  }
  apply();
  function setup() {
    var button=document.querySelector("[data-reading-theme]");
    if (!button) return;
    function sync() {
      var dark=root.classList.contains("dark");
      button.hidden=false;
      button.setAttribute("aria-pressed", String(dark));
      var label=dark?"تغییر به حالت روشن":"تغییر به حالت تیره";
      button.setAttribute("aria-label",label);
      button.title=label;
    }
    button.addEventListener("click",function(){
      var dark=!root.classList.contains("dark");
      root.classList.toggle("dark",dark);
      try { localStorage.setItem(key,dark?"dark":"light"); } catch (_) {}
      sync();
    });
    function refresh(){apply();sync();}
    window.addEventListener("storage",function(event){if(event.key===key||event.key===null)refresh();});
    system.addEventListener("change",refresh);
    window.addEventListener("sampa-preference-change",refresh);
    window.addEventListener("sampa-native-system-theme",refresh);
    sync();
  }
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",setup,{once:true});
  else setup();
}());
