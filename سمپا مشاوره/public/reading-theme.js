/* Shared with the React preference; no account or analytics access. */
(function () {
  "use strict";
  var key="consult.theme";
  var root=document.documentElement;
  try { root.classList.toggle("dark", localStorage.getItem(key)==="dark"); } catch (_) {}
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
    window.addEventListener("storage",function(event){
      if(event.key===key){root.classList.toggle("dark",event.newValue==="dark");sync();}
    });
    sync();
  }
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",setup,{once:true});
  else setup();
}());
