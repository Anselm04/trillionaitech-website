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
})();