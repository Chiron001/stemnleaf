// Promo codes, in the cart drawer and on the cart page. Quantity changes are in cart.js and the Add buttons use product-form.js.
(() => {
  const root = document.querySelector('cart-drawer') || document.getElementById('main-cart-footer');
  if (!root || root.dataset.slCart) return;
  root.dataset.slCart = 'on';
  const onPage = root.id === 'main-cart-footer';

  const box = () => root.querySelector('[data-sl-promo]');
  const same = (a) => (b) => a.toLowerCase() === b.toLowerCase();
  const shown = () => [...root.querySelectorAll('[data-sl-code]')].map((button) => button.dataset.slCode);
  let busy = false;

  // Shopify lists every code the cart holds in `discount_codes`. A delivery code is in that list but not on the page.
  const inUse = async () => {
    const cart = await fetch(`${routes.cart_url}.js`).then((response) => response.json());
    const held = (cart.discount_codes || []).filter((x) => x.applicable).map((x) => x.code);
    return [...held, ...shown().filter((code) => !held.some(same(code)))];
  };

  const save = async (codes) => {
    const body = JSON.stringify({ discount: codes.join(','), sections: ['cart-drawer'], sections_url: window.location.pathname });
    const response = await fetch(routes.cart_update_url, { ...fetchConfig(), body });
    const cart = await response.json();
    if (!response.ok || !cart.sections) throw new Error(cart.description || cart.message || 'Cart not saved');
    return cart;
  };

  const paint = (cart) => {
    if (onPage) return window.location.reload();
    const page = new DOMParser().parseFromString(cart.sections['cart-drawer'], 'text/html');
    const inner = root.querySelector('.drawer__inner');
    const bag = () => inner.querySelector(':scope > .sl-bag');
    const top = bag().scrollTop;
    inner.innerHTML = page.querySelector('.drawer__inner').innerHTML;
    trapFocus(inner, box().querySelector('summary'));
    bag().scrollTop = top;
    show();
    publish(PUB_SUB_EVENTS.cartUpdate, { source: 'cart-items', cartData: cart });
  };

  // Keeps the promo box in view, above the total.
  const show = () => box().scrollIntoView({ block: 'nearest' });
  root.addEventListener('toggle', (event) => event.target.closest('[data-sl-promo]') && event.target.open && show(), true);

  // The status line is new after a repaint, so it needs a moment before a screen reader hears a change in it.
  const say = (text) => setTimeout(() => {
    const status = root.querySelector('.drawer__inner > .sl-bag [data-sl-status]');
    if (status) status.textContent = text;
  }, 150);
  const note = (text, bad) => {
    const line = box().querySelector('.sl-promo__note');
    line.textContent = text;
    line.classList.toggle('sl-error', Boolean(bad));
    show();
    box().querySelector('.sl-input').setAttribute('aria-invalid', String(Boolean(bad)));
  };

  const run = async (task) => {
    if (busy) return;
    busy = true;
    box().setAttribute('aria-busy', 'true');
    try {
      await task();
    } catch (error) {
      console.error(error);
      box().querySelector('details').open = true;
      note(box().dataset.error, true);
    } finally {
      busy = false;
      box()?.removeAttribute('aria-busy');
    }
  };

  root.addEventListener('submit', (event) => {
    if (!event.target.matches('.sl-promo__form')) return;
    event.preventDefault();
    const input = event.target.elements.code;
    const code = input.value.trim();
    if (!code) return input.focus();
    run(async () => {
      const before = await inUse();
      const cart = await save([...before.filter((x) => !same(code)(x)), code]);
      const page = new DOMParser().parseFromString(cart.sections['cart-drawer'], 'text/html');
      const works = [...page.querySelectorAll('[data-sl-code]')].some((x) => same(code)(x.dataset.slCode));
      const held = (cart.discount_codes || []).some((x) => x.applicable && same(code)(x.code));
      if (works) {
        paint(cart);
        say(box().dataset.on.replace('[code]', code.toUpperCase()));
      } else if (held) {
        input.value = '';
        note(box().dataset.later);
      } else {
        note(box().dataset.bad, true);
        input.select();
      }
    });
  });

  root.addEventListener('click', (event) => {
    const button = event.target.closest('[data-sl-code]');
    if (!button) return;
    const code = button.dataset.slCode;
    run(async () => {
      paint(await save((await inUse()).filter((x) => !same(code)(x))));
      say(box().dataset.off.replace('[code]', code));
    });
  });
})();
