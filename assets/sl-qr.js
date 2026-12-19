/* Draws QR codes into [data-sl-qr] elements. The QR library loads only when one is near the screen. */
(() => {
  if (window.SLQR) return;
  let lib;
  const load = (src) => (lib ||= new Promise((ok, no) => {
    if (window.QRCode) return ok();
    const s = document.createElement('script');
    s.src = src; s.onload = ok; s.onerror = no; document.head.append(s);
  }));
  const draw = (el) => load(el.dataset.slQrLib).then(() => {
    if (el.childElementCount) return;
    new window.QRCode(el, { text: el.dataset.slQr, width: 240, height: 240 });
    el.removeAttribute('title');
  }).catch(() => { el.hidden = true; });
  const io = new IntersectionObserver((list) => list.forEach((e) => {
    if (e.isIntersecting) { io.unobserve(e.target); draw(e.target); }
  }), { rootMargin: '200px' });
  window.SLQR = { scan: (root = document) => root.querySelectorAll('[data-sl-qr]').forEach((el) => io.observe(el)) };
  window.SLQR.scan();
})();
