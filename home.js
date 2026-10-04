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
          body: JSON.stringify(pay --- TRUNCATED --- 5,847 chars