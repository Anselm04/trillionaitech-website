(function () {
  const params = new URLSearchParams(location.search);
  const qInput = document.getElementById('q');
  const catSelect = document.getElementById('category');
  const sortSelect = document.getElementById('sort');
  const grid = document.getElementById('products-grid');
  const empty = document.getElementById('products-empty');
  const countEl = document.getElementById('result-count');
  let view = localStorage.getItem('tat-view') || 'grid';

  if (params.get('q') && qInput) qInput.value = params.get('q');
  if (params.get('category') && catSelect) catSelect.value = params.get('category');
  if (params.get('sort') && sortSelect) sortSelect.value = params.get('sort');

  function applyView() {
    if (!grid) return;
    grid.classList.toggle('list-view', view === 'list');
    document.querySelectorAll('[data-view]').forEach((btn) => {
      btn.classList.toggle('active', btn.getAttribute('data-view') === view);
    });
  }
  applyView();

  document.querySelectorAll('[data-view]').forEach((btn) => {
    btn.addEventListener('click', () => {
      view = btn.getAttribute('data-view');
      localStorage.setItem('tat-view', view);
      applyView();
    });
  });

  async function loadCategories() {
    try {
      const cats = await fetch('/api/categories').then((r) => r.json());
      if (!Array.isArray(cats) || !catSelect) return;
      const current = params.get('category') || catSelect.value || '';
      catSelect.innerHTML =
        '<option value="">All categories</option>' +
        cats.map((c) => '<option value="' + window.TAT.escapeHtml(c) + '">' + window.TAT.escapeHtml(c) + '</ --- TRUNCATED --- 3,094 chars