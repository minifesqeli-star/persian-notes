/* A missing or invalid approved portrait uses the name initial. */
(function(){
  var img=document.querySelector(".pc-photo");
  if(!img)return;
  function fallback(){img.hidden=true;}
  img.addEventListener("error",fallback,{once:true});
  if(img.complete&&img.naturalWidth===0)fallback();
}());
