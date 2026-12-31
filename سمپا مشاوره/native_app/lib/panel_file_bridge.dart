import 'live_api.dart';

/// Track the original locally generated Blob instead of retrieving its
/// object URL over fetch(). The deployed CSP intentionally blocks blob fetches.
/// The Blob stays in the closure and is copied only on an explicit download.
String panelFileBridgeScript(String nonce)=>'''(() => {
  const trusted=()=>location.origin === "$sampaOrigin" && !!sessionStorage.getItem("$sessionKey");
  if(!trusted() || window.__sampaNativeFileBridge) return;
  const maxBytes=25*1024*1024;
  const objectUrls=new Map();
  const create=URL.createObjectURL;
  const revoke=URL.revokeObjectURL;
  const anchorClick=HTMLAnchorElement.prototype.click;
  const ownedUrl=href=>typeof href==="string" && href.startsWith("blob:$sampaOrigin/");
  const post=payload=>{
    if(trusted()) SampaSaveFile.postMessage(JSON.stringify({...payload,nonce:"$nonce"}));
  };
  const error=code=>{try{post({error:code});}catch(_){}};

  URL.createObjectURL=function(value){
    const href=create.call(this,value);
    if(value instanceof Blob && ownedUrl(href)){
      // Match the native size limit, retaining only an oversized marker.
      // Bound the extra references even if a page neglects to revoke URLs.
      if(objectUrls.size>=256) objectUrls.delete(objectUrls.keys().next().value);
      objectUrls.set(href,value.size>maxBytes?"tooLarge":value);
    }
    return href;
  };
  URL.revokeObjectURL=function(href){
    const result=revoke.call(this,href);
    objectUrls.delete(String(href));
    return result;
  };

  const downloadable=a=>a && !!a.download && ownedUrl(a.href);
  const transfer=a=>{
    if(!trusted()) return;
    const blob=objectUrls.get(a.href);
    const name=a.download;
    if(blob==="tooLarge"){error("size");return;}
    if(!(blob instanceof Blob)){error("unavailable");return;}
    if(blob.size<=0 || blob.size>maxBytes){error("size");return;}
    // Retain the Blob in this closure so immediate revokeObjectURL() after
    // anchor.click() does not interrupt the read.
    try{
      const reader=new FileReader();
      reader.onload=()=>{
        try{
          const result=reader.result;
          if(typeof result!=="string" || !result.includes(",")){
            error("read");return;
          }
          post({name:name,type:blob.type,data:result.slice(result.indexOf(",")+1)});
        }catch(_){error("read");}
      };
      reader.onerror=()=>error("read");
      reader.onabort=()=>error("read");
      reader.readAsDataURL(blob);
    }catch(_){error("read");}
  };
  HTMLAnchorElement.prototype.click=function(){
    if(downloadable(this)){transfer(this);return;}
    return anchorClick.call(this);
  };
  // Actual taps on connected download anchors do not call the JS prototype.
  document.addEventListener("click",event=>{
    const a=event.target?.closest?.("a[download]");
    if(downloadable(a)){
      event.preventDefault();
      transfer(a);
    }
  },true);
  window.__sampaNativeFileBridge=true;
})()''';
