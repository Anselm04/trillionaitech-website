(function () {
  const loginPanel = document.getElementById('login-panel');
  const adminPanel = document.getElementById('admin-panel');
  const logoutBtn = document.getElementById('logout-btn');
  const listEl = document.getElementById('admin-list');
  const form = document.getElementById('product-form');
  const formTitle = document.getElementById('form-title');
  const saveBtn = document.getElementById('save-btn');
  const cancelEdit = document.getElementById('cancel-edit');
  const removeProductBtn = document.getElementById('remove-product-btn');

  const removeProductTopBtn = document.getElementById('remove-product-top-btn');
  const jumpAddProductBtn = document.getElementById('jump-add-product-btn');
  if (jumpAddProductBtn) {
    jumpAddProductBtn.addEventListener('click', () => {
      const card = document.getElementById('product-form');
      if (card) card.scrollIntoView({ behavior: 'smooth', block: 'start' });
      const title = document.getElementById('title');
      if (title) title.focus();
    });
  }
  if (removeProductTopBtn && removeProductBtn) {
    removeProductTopBtn.addEventListener('click', () => removeProductBtn.click());
  }

  const formMsg = document.getElementById('form-msg');
  const loginError = document.getElementById('login-error');
  const loginMsg = document.getElementById('login-msg');
  const verifyConfigError = document.getElementById('verify-config-error');
  const stepEmail = document.getElementById('step-email');
  const stepSms = document.getElementById('step-sms');
  const emailStartForm = document.getElementById('email-start-form');
  const emailCheckForm = document --- TRUNCATED --- 37,031 chars