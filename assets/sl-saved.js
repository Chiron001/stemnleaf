/* Save for later. Kept in this browser, and copied to the account when the account backend is live. */
(() => {
  if (window.SLSaved) return;
  const KEY = 'sl-saved';
  const read = () => { try { return JSON.parse(localStorage.getItem(KEY)) || []; } catch { return []; } };
  const write = (list) => { try { localStorage.setItem(KEY, JSON.stringify(list.slice(0, 50))); } catch { /* storage blocked */ } };
  const paint = (b) => {
    const on = read().some((p) => p.handle === b.dataset.slSave);
    b.setAttribute('aria-pressed', String(on));
    b.textContent = on ? b.dataset.on : b.dataset.off;
  };
  window.SLSaved = { read, write };
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-sl-save]');
    if (!b) return;
    const list = read();
    const has = list.some((p) => p.handle === b.dataset.slSave);
    write(has ? list.filter((p) => p.handle !== b.dataset.slSave) : [...list, { handle: b.dataset.slSave, title: b.dataset.title }]);
    document.querySelectorAll('[data-sl-save]').forEach(paint);
  });
  document.querySelectorAll('[data-sl-save]').forEach(paint);
})();
