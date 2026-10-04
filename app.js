(function(){
  "use strict";
  const root=document.documentElement;
  const nav=document.getElementById("site-nav");
  const toggle=document.querySelector(".nav-toggle");
  const theme=document.getElementById("theme-toggle");

  function setNav(open){
    if(!nav||!toggle)return;
    nav.classList.toggle("is-open",open);
    toggle.setAttribute("aria-expanded",open?"true":"false");
    toggle.setAttribute("aria-label",open?"Close menu":"Open menu");
  }
  if(toggle)toggle.addEventListener("click",()=>setNav(toggle.getAttribute("aria-expanded")!=="true"));
  if(nav)nav.addEventListener("click",e=>{if(e.target.closest("a"))setNav(false)});
  window.addEventListener("resize",()=>{if(window.innerWidth>900)setNav(false)});

  function currentTheme(){return root.getAttribute("data-theme")==="day"?"day":"night"}
  function applyTheme(value){
    root.setAttribute("data-theme",value);
    root.style.colorScheme=value==="day"?"light":"dark";
    try{localStorage.setItem("tat-theme",value)}catch(_){}
    if(theme)theme.setAttribute("aria-label",value==="day"?"Switch to night theme":"Switch to day theme");
  }
  if(theme)theme.addEventListener("click",()=>applyTheme(currentTheme()==="day"?"night":"day"));
  applyTheme(currentTheme());

  document.querySelectorAll('a[href^="#"]').forEach(link=>{
    link.addEventListener("click",event=>{
      const id=link.getAttribute("href");
      if(!id||id==="#")return;
      const target=document.querySelector(id);
      if(!target)return;
      event.preventDefault();
      target.scrollIntoView({behavior:"smooth",block:"start"});
      try{history.replaceState(null,"",id)}catch(_){}
    });
  });
})();