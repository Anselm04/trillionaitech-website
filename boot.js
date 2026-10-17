(function(){
  "use strict";
  try{
    var theme=localStorage.getItem("tat-theme");
    if(theme!=="day"&&theme!=="night"){
      theme=(window.matchMedia&&window.matchMedia("(prefers-color-scheme: light)").matches)?"day":"night";
    }
    document.documentElement.setAttribute("data-theme",theme);
    document.documentElement.style.colorScheme=theme==="day"?"light":"dark";
  }catch(_){}

  function installBrand(){
    var style=document.createElement("style");
    style.textContent=".brand{min-width:220px}.brand>img,.brand>span{display:none!important}.brand:before{content:'';display:block;width:230px;height:58px;background:url('assets/logo.svg?v=20261018-logo') left center/contain no-repeat}.footer-brand>img,.footer-brand>strong{display:none!important}.footer-brand:before{content:'';display:block;width:220px;height:54px;background:url('assets/logo.svg?v=20261018-logo') left center/contain no-repeat}@media(max-width:640px){.brand{min-width:176px}.brand:before{width:176px;height:46px}}";
    document.head.appendChild(style);

    var favicon=document.querySelector('link[rel="icon"]');
    if(favicon) favicon.setAttribute("href","assets/mark.svg?v=20261018-logo");
  }

  if(document.readyState==="loading"){
    document.addEventListener("DOMContentLoaded",installBrand,{once:true});
  }else{
    installBrand();
  }
})();