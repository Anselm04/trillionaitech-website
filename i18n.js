(function () {
  const RTL = new Set(['ar', 'he', 'fa', 'ur', 'yi', 'ps', 'sd', 'ckb', 'dv', 'ku']);
  const LANGS = [
    ['en','English'],['es','Español'],['fr','Français'],['de','Deutsch'],['pt','Português'],
    ['zh','中文'],['ja','日本語'],['ko','한국어'],['ar','العربية'],['he','עברית'],
    ['hi','हिन्दी'],['ru','Русский'],['it','Italiano'],['nl','Nederlands'],['pl','Polski'],
    ['tr','Türkçe'],['id','Bahasa Indonesia'],['vi','Tiếng Việt'],['th','ไทย'],['uk','Українська'],
    ['sv','Svenska'],['da','Dansk'],['fi','Suomi'],['no','Norsk'],['cs','Čeština'],
    ['ro','Română'],['hu','Magyar'],['el','Ελληνικά'],['bg','Български'],['hr','Hrvatski'],
    ['sk','Slovenčina'],['sl','Slovenščina'],['sr','Српски'],['lt','Lietuvių'],['lv','Latviešu'],
    ['et','Eesti'],['ms','Bahasa Melayu'],['tl','Filipino'],['bn','বাংলা'],['ta','தமிழ்'],
    ['te','తెలుగు'],['mr','मराठी'],['gu','ગુજરાતી'],['kn','ಕನ್ನಡ'],['ml','മലയാളം'],
    ['pa','ਪੰਜਾਬੀ'],['ur','اردو'],['fa','فارسی'],['sw','Kiswahili'],['af','Afrikaans'],
    ['am','አማርኛ'],['az','Azərbaycan'],['be','Беларуская'],['bs','Bosanski'],['ca','Català'],
    ['cy','Cymraeg'],['eu','Euskara'],['gl','Galego'],['ka','ქართული'],['hy','Հայերեն'],
    ['is','Íslenska'],['ga','Gaeilge'],['kk','Қазақ'],['km','ខ្មែរ'],['lo','ລາວ'],
    ['mk','Македонски'],['mn','Монгол'],['my','မြန်မာ'],['ne','नेपाली'],['si','සිංහල'],
    ['sq','Shqip'],['uz','Oʻzbek'],['zu','isiZulu'],['xh','isiXhosa'],['yo','Yorùbá'],
    ['ig','Igbo'],['ha','Hausa'],['rw','Kinyarwanda'],['so','Soomaali'],['sn','chiShona'],
    ['st','Sesotho'],['tn','Setswana'],['lg','Luganda'],['ny','Chichewa'],['mg','Malagasy'],
    ['eo','Esperanto'],['la','Latina'],['gd','Gàidhlig'],['mt','Malti'],['lb','Lëtzebuergesch'],
    ['fy','Frysk'],['yi','ייִדיש'],['ku','Kurdî'],['ps','پښتو'],['sd','سنڌي'],
    ['ckb','کوردیی ناوەندی'],['or','ଓଡ଼ିଆ'],['as','অসমীয়া'],['sa','संस्कृतम्'],['bo','བོད་སྐད་'],
    ['dv','ދިވެހި'],['ti','ትግርኛ'],['om','Oromoo'],['qu','Runa Simi'],['ay','Aymar aru'],
    ['gn',"Avañe'ẽ"],['ht','Kreyòl ayisyen'],['jw','Basa Jawa'],['su','Basa Sunda'],['ceb','Cebuano'],
    ['haw','ʻŌlelo Hawaiʻi'],['mi','Te Reo Māori'],['sm','Gagana Samoa'],['to','Lea faka-Tonga'],['fj','Na Vosa Vakaviti']
  ];

  const CACHE = Object.create(null);
  let EN = null;
  let current = 'en';

  function t(key) {
    const bag = CACHE[current] || EN || {};
    return bag[key] || (EN && EN[key]) || key;
  }

  function applyStrings() {
    document.documentElement.lang = current;
    document.documentElement.dir = RTL.has(current) ? 'rtl' : 'ltr';
    document.querySelectorAll('[data-i18n]').forEach((el) => {
      const key = el.getAttribute('data-i18n');
      const val = t(key);
      if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') return;
      if (key === 'cookie.text') {
        const privacy = t('footer.privacy');
        el.innerHTML = val.replace(/Privacy|privacy page|Privacy page/i, '<a href="/privacy">' + privacy + '</a>');
      } else {
        el.textContent = val;
      }
    });
    document.querySelectorAll('[data-i18n-placeholder]').forEach((el) => {
      el.setAttribute('placeholder', t(el.getAttribute('data-i18n-placeholder')));
    });
    const code = document.getElementById('lang-code');
    if (code) code.textContent = current.toUpperCase();
    try { localStorage.setItem('tat-lang', current); } catch (_) {}
    document.querySelectorAll('#lang-menu button[data-lang]').forEach((b) => {
      b.classList.toggle('active', b.dataset.lang === current);
    });
    window.TAT_LANG = current;
    document.dispatchEvent(new CustomEvent('tat:lang', { detail: { lang: current } }));
  }

  async function loadLocale(code) {
    if (CACHE[code]) return CACHE[code];
    try {
      const res = await fetch('/locales/' + encodeURIComponent(code) + '.json', { cache: 'force-cache' });
      if (!res.ok) throw new Error('missing');
      const data = await res.json();
      CACHE[code] = data;
      return data;
    } catch (_) {
      return EN;
    }
  }

  async function applyI18n(lang) {
    const code = lang || 'en';
    if (!EN) {
      EN = await loadLocale('en');
      CACHE.en = EN;
    }
    current = code;
    window.TAT_LANG = current;
    await loadLocale(code);
    applyStrings();
  }

  function buildLangMenu() {
    const menu = document.getElementById('lang-menu');
    const toggle = document.getElementById('lang-toggle');
    if (!menu || !toggle) return;
    menu.hidden = false;
    menu.innerHTML =
      '<input type="search" id="lang-filter" placeholder="Search language…" aria-label="Filter languages">' +
      LANGS.map(([code, name]) =>
        '<button type="button" role="option" data-lang="' + code + '"><span class="lang-name">' + name + '</span><span class="lang-code">' + code.toUpperCase() + '</span></button>'
      ).join('');
    const filter = menu.querySelector('#lang-filter');
    filter.addEventListener('input', () => {
      const q = filter.value.trim().toLowerCase();
      menu.querySelectorAll('button[data-lang]').forEach((b) => {
        const hay = (b.textContent || '').toLowerCase();
        b.style.display = !q || hay.includes(q) ? '' : 'none';
      });
    });
    menu.querySelectorAll('button[data-lang]').forEach((b) => {
      b.addEventListener('click', () => {
        applyI18n(b.dataset.lang);
        menu.classList.remove('open');
        toggle.setAttribute('aria-expanded', 'false');
      });
    });
    toggle.addEventListener('click', (e) => {
      e.stopPropagation();
      const open = menu.classList.toggle('open');
      toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
    document.addEventListener('click', (e) => {
      if (!menu.contains(e.target) && e.target !== toggle) {
        menu.classList.remove('open');
        toggle.setAttribute('aria-expanded', 'false');
      }
    });
  }

  window.TAT_I18N = { LANGS, t, applyI18n, buildLangMenu, RTL };
  document.addEventListener('DOMContentLoaded', () => {
    buildLangMenu();
    let saved = 'en';
    try { saved = localStorage.getItem('tat-lang') || 'en'; } catch (_) {}
    const known = new Set(LANGS.map(([c]) => c));
    applyI18n(known.has(saved) ? saved : 'en');
  });
})();
