(function () {
  const yearEl = document.getElementById('year');
  if (yearEl) yearEl.textContent = String(new Date().getFullYear());

  const root = document.documentElement;
  const saved = localStorage.getItem('tat-theme');
  if (saved === 'dark' || saved === 'light') root.setAttribute('data-theme', saved);
  else root.setAttribute('data-theme', 'dark');

  const themeBtn = document.getElementById('theme-toggle');
  if (themeBtn) {
    themeBtn.addEventListener('click', () => {
      const next = root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
      root.setAttribute('data-theme', next);
      localStorage.setItem('tat-theme', next);
    });
  }

  const nav = document.getElementById('site-nav');
  const toggle = document.getElementById('nav-toggle');
  if (nav && toggle) {
    toggle.addEventListener('click', () => {
      const open = nav.classList.toggle('open');
      toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
    nav.querySelectorAll('a').forEach((a) => {
      a.addEventListener('click', () => {
        nav.classList.remove('open');
        toggle.setAttribute('aria-expanded', 'false');
      });
    });
  }

  const banner = document.getElementById('cookie-banner');
  if (banner && !localStorage.getItem('tat-cookie-ok')) {
    banner.classList.add('show');
    const accept = document.getElementById('cookie-accept');
    const dismiss = document.getElementById('cookie-dismiss');
    if (accept) {
      accept.addEventListener('click', () => {
        localStorage.setItem('tat-cookie-ok', '1');
        banner.classList.remove('show');
      });
    --- TRUNCATED --- 6,081 chars