(function () {
  "use strict";
  try {
    var supported = ["en", "es", "fr", "de", "pt", "zh", "ja", "ko", "ar", "hi"];
    var theme = localStorage.getItem("tat-theme");
    if (theme !== "day" && theme !== "night") {
      theme = (window.matchMedia && window.matchMedia("(prefers-color-scheme: light)").matches)
        ? "day"
        : "night";
    }
    document.documentElement.setAttribute("data-theme", theme);
    document.documentElement.style.colorScheme = theme === "day" ? "light" : "dark";
    var lang = localStorage.getItem("tat-lang");
    if (!lang) {
      var nav = (navigator.language || "en").toLowerCase();
      lang = nav.split("-")[0];
    }
    if (supported.indexOf(lang) === -1) lang = "en";
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";
  } catch (e) {}
})();
