(function () {
  function setStatus(el, ok, msg) {
    if (!el) return;
    el.hidden = false;
    el.className = 'form-status ' + (ok ? 'ok' : 'err');
    el.textContent = msg;
  }

  const nlForm = document.getElementById('newsletter-form');
  if (nlForm) {
    nlForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const status = document.getElementById('newsletter-status');
      const email = document.getElementById('newsletter-email').value;
      try {
        const r = await fetch('/api/newsletter', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email }),
        });
        const j = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(j.error || 'Failed');
        setStatus(status, true, j.message || 'Thanks — you are on the list.');
        nlForm.reset();
      } catch (err) {
        setStatus(status, false, err.message || 'Could not subscribe');
      }
    });
  }

  const cForm = document.getElementById('contact-form');
  if (cForm) {
    cForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const status = document.getElementById('contact-status');
      const payload = {
        name: document.getElementById('contact-name').value,
        email: document.getElementById('contact-email').value,
        message: document.getElementById('contact-message').value,
      };
      try {
        const r = await fetch('/api/contact', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        const j = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(j.error || 'Failed');
        setStatus(status, true, 'Message sent — we will get back to you.');
        cForm.reset();
      } catch (err) {
        setStatus(status, false, err.message || 'Could not send message');
      }
    });
  }

  let allProducts = [];
  let activeCat = '';

  function matchFamily(productCat, family) {
    const n = window.TAT.normalizeCategory(productCat);
    return n.toLowerCase() === String(family).toLowerCase();
  }

  function updateFamilyCounts(products) {
    window.TAT.FAMILIES.forEach((fam) => {
      const n = products.filter((p) => matchFamily(p.category, fam)).length;
      document.querySelectorAll('[data-count="' + fam + '"]').forEach((el) => {
        el.textContent = String(n);
      });
    });
  }

  function renderLibrary() {
    const grid = document.getElementById('library-grid');
    const empty = document.getElementById('library-empty');
    const countEl = document.getElementById('library-count');
    if (!grid) return;

    const q = (document.getElementById('lib-q') && document.getElementById('lib-q').value || '').trim().toLowerCase();
    const sort = (document.getElementById('lib-sort') && document.getElementById('lib-sort').value) || 'newest';

    let list = allProducts.slice();
    if (activeCat) {
      list = list.filter((p) => matchFamily(p.category, activeCat));
    }
    if (q) {
      list = list.filter((p) => {
        const hay = [p.title, p.description, p.category, ...(p.tags || [])].join(' ').toLowerCase();
        return hay.includes(q);
      });
    }
    list.sort((a, b) => {
      if (sort === 'name') return a.title.localeCompare(b.title);
      if (sort === 'name-desc') return b.title.localeCompare(a.title);
      if (sort === 'oldest') return String(a.createdAt).localeCompare(String(b.createdAt));
      return String(b.createdAt || '').localeCompare(String(a.createdAt || ''));
    });

    if (!list.length) {
      grid.innerHTML = '';
      if (empty) empty.hidden = false;
    } else {
      if (empty) empty.hidden = true;
      grid.innerHTML = list.map((p) => window.TAT.productCardHtml(p)).join('');
    }
    if (countEl) {
      countEl.textContent = list.length + ' product' + (list.length === 1 ? '' : 's') + ' shown';
    }
  }

  function setActiveFilter(cat) {
    activeCat = cat || '';
    document.querySelectorAll('#lib-filters .cat-chip').forEach((b) => {
      b.classList.toggle('active', (b.getAttribute('data-cat') || '') === activeCat);
    });
    renderLibrary();
  }

  const filters = document.getElementById('lib-filters');
  if (filters) {
    filters.addEventListener('click', (e) => {
      const btn = e.target.closest('.cat-chip');
      if (!btn) return;
      setActiveFilter(btn.getAttribute('data-cat') || '');
    });
  }

  document.querySelectorAll('[data-filter]').forEach((el) => {
    el.addEventListener('click', (e) => {
      const fam = el.getAttribute('data-filter');
      if (!fam) return;
      // allow hash navigation then filter
      setTimeout(() => setActiveFilter(fam), 0);
    });
  });
  document.querySelectorAll('[data-filter-link]').forEach((el) => {
    el.addEventListener('click', () => {
      setActiveFilter(el.getAttribute('data-filter-link') || '');
    });
  });

  const libForm = document.getElementById('library-form');
  if (libForm) {
    libForm.addEventListener('submit', (e) => e.preventDefault());
    const q = document.getElementById('lib-q');
    const sort = document.getElementById('lib-sort');
    if (q) q.addEventListener('input', () => renderLibrary());
    if (sort) sort.addEventListener('change', () => renderLibrary());
  }

  fetch('/api/products')
    .then((r) => r.json())
    .then((all) => {
      allProducts = Array.isArray(all) ? all : [];
      updateFamilyCounts(allProducts);
      renderLibrary();
    })
    .catch(() => {
      const grid = document.getElementById('library-grid');
      if (grid) grid.innerHTML = '<p class="products-loading">Could not load products right now.</p>';
      const empty = document.getElementById('library-empty');
      if (empty) empty.hidden = false;
    });
})();
