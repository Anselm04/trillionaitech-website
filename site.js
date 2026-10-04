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
    }
    if (dismiss) {
      dismiss.addEventListener('click', () => {
        localStorage.setItem('tat-cookie-ok', '0');
        banner.classList.remove('show');
      });
    }
  }

  document.querySelectorAll('.copy-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const val = btn.getAttribute('data-copy') || '';
      try {
        await navigator.clipboard.writeText(val);
        const prev = btn.textContent;
        btn.classList.add('copied');
        btn.textContent = (window.TAT_I18N && window.TAT_I18N.t('contact.copied')) || 'Copied';
        setTimeout(() => {
          btn.classList.remove('copied');
          btn.textContent = prev;
        }, 1600);
      } catch (_) {
        const ta = document.createElement('textarea');
        ta.value = val;
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
        btn.classList.add('copied');
        setTimeout(() => btn.classList.remove('copied'), 1600);
      }
    });
  });

  window.TAT = window.TAT || {};
  window.TAT.FAMILIES = ['Apps', 'Games', 'AI Agents', 'Tools', 'Software', 'Websites'];

  window.TAT.normalizeCategory = function (cat) {
    const c = String(cat || '').trim();
    if (!c) return 'Apps';
    const lower = c.toLowerCase();
    if (lower === 'agents' || lower === 'ai agent' || lower === 'ai-agents') return 'AI Agents';
    if (lower === 'website' || lower === 'web' || lower === 'sites') return 'Websites';
    const hit = window.TAT.FAMILIES.find((f) => f.toLowerCase() === lower);
    return hit || c;
  };

  window.TAT.escapeHtml = function (str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  };

  window.TAT.productCardHtml = function (p, opts) {
    opts = opts || {};
    const esc = window.TAT.escapeHtml;
    const href = '/product/' + encodeURIComponent(p.slug || p.id);
    const img = p.imageUrl
      ? '<img src="' + esc(p.imageUrl) + '" alt="">'
      : '<div class="placeholder">✦</div>';
    const featured = p.featured ? '<span class="badge-featured">Featured</span>' : '';
    const price = p.priceLabel ? '<span class="price-label">' + esc(p.priceLabel) + '</span>' : '';
    const catLabel = window.TAT.normalizeCategory(p.category);
    const cat = catLabel ? '<span class="cat-tag">' + esc(catLabel) + '</span>' : '';
    const openBtn = p.productUrl
      ? '<a class="btn btn-open btn-sm" href="' + esc(p.productUrl) + '" target="_blank" rel="noopener" onclick="event.stopPropagation()">Open</a>'
      : '';
    const tiers = Array.isArray(p.tiers) ? p.tiers.filter(function (t) { return t && t.subscribeUrl; }) : [];
    let subBtns = '';
    if (tiers.length) {
      subBtns = tiers.map(function (t) {
        var label = t.name || 'Subscribe';
        if (t.priceLabel) label += ' · ' + t.priceLabel;
        return '<a class="btn btn-subscribe btn-sm" href="' + esc(t.subscribeUrl) + '" target="_blank" rel="noopener" onclick="event.stopPropagation()">' + esc(label) + '</a>';
      }).join('');
    } else if (p.subscribeUrl) {
      subBtns = '<a class="btn btn-subscribe btn-sm" href="' + esc(p.subscribeUrl) + '" target="_blank" rel="noopener" onclick="event.stopPropagation()">Subscribe</a>';
    }
    const detailBtn = opts.hideDetail
      ? ''
      : '<a class="btn btn-ghost btn-sm" href="' + href + '">Details</a>';
    return (
      '<article class="product-card" data-href="' + href + '">' +
        '<a class="product-media" href="' + href + '" aria-label="' + esc(p.title) + '">' + img + featured + '</a>' +
        '<div class="product-body">' +
          '<div class="product-meta">' + cat + '</div>' +
          '<h3><a href="' + href + '" style="color:inherit;text-decoration:none">' + esc(p.title) + '</a></h3>' +
          '<p>' + esc(p.description || '') + '</p>' +
          price +
          '<div class="product-actions">' + detailBtn + openBtn + subBtns + '</div>' +
        '</div>' +
      '</article>'
    );
  };

  window.TAT.renderInto = function (el, products, emptyEl) {
    if (!el) return;
    el.innerHTML = '';
    if (!products.length) {
      if (emptyEl) emptyEl.hidden = false;
      return;
    }
    if (emptyEl) emptyEl.hidden = true;
    el.innerHTML = products.map((p) => window.TAT.productCardHtml(p)).join('');
  };
})();
