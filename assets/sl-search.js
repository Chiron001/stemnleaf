// Search panel extras on top of Dawn's predictive search (assets/predictive-search.js), see snippets/header-search.liquid.
// - Suggested and recent searches are links to the results page; here they fill the search box and search at once instead.
// - Recent searches: the last five searches made in this browser, kept in its localStorage only. They are never sent anywhere
//   and the panel has a button that clears them. If storage is blocked, the panel simply shows none.
// - The typed words are marked in result names ([data-sl-mark]).
// - "/" (when not typing in a field) or Ctrl+K / Cmd+K opens the search panel.
(() => {
  const KEY = 'sl-recent-searches';
  const MAX = 5;

  const read = () => {
    try {
      const list = JSON.parse(localStorage.getItem(KEY) || '[]');
      return Array.isArray(list) ? list.filter((x) => typeof x === 'string' && x.trim()).slice(0, MAX) : [];
    } catch {
      return [];
    }
  };
  const write = (list) => {
    try {
      if (list.length) localStorage.setItem(KEY, JSON.stringify(list));
      else localStorage.removeItem(KEY);
    } catch {
      /* storage blocked: nothing is kept */
    }
  };

  const resultsUrl = (term) => {
    const url = new URL((window.routes && window.routes.search_url) || '/search', location.origin);
    url.searchParams.set('q', term);
    url.searchParams.set('options[prefix]', 'last');
    return url.pathname + url.search;
  };

  const paintRecent = () => {
    const list = read();
    document.querySelectorAll('[data-sl-recent]').forEach((box) => {
      const holder = box.querySelector('[data-sl-recent-list]');
      holder.replaceChildren(
        ...list.map((term) => {
          const item = document.createElement('span');
          item.setAttribute('role', 'listitem');
          const link = document.createElement('a');
          link.className = 'sl-search__chip sl-search__chip--recent';
          link.href = resultsUrl(term);
          link.dataset.slTerm = term;
          link.textContent = term;
          item.append(link);
          return item;
        })
      );
      box.hidden = list.length === 0;
    });
  };

  const remember = (raw) => {
    const term = String(raw || '').trim().replace(/\s+/g, ' ').slice(0, 60);
    if (term.length < 2) return;
    write([term, ...read().filter((x) => x.toLowerCase() !== term.toLowerCase())].slice(0, MAX));
    paintRecent();
  };

  const inputOf = (el) => el.closest('predictive-search, search-form')?.querySelector('input[type="search"]');

  document.addEventListener('click', (event) => {
    const chip = event.target.closest('[data-sl-term]');
    if (chip) {
      const input = inputOf(chip);
      if (!input) return;
      event.preventDefault();
      input.value = chip.dataset.slTerm;
      input.dispatchEvent(new Event('input', { bubbles: true }));
      input.focus();
      return;
    }
    const forget = event.target.closest('[data-sl-recent-clear]');
    if (forget) {
      const input = inputOf(forget);
      write([]);
      paintRecent();
      input?.focus();
      return;
    }
    const hit = event.target.closest('[data-predictive-search] a[href]');
    if (hit) remember(inputOf(hit)?.value);
  });

  // Pressing Enter, the search button or "See all results" all submit the form.
  document.addEventListener(
    'submit',
    (event) => {
      const input = event.target.querySelector?.('input[type="search"][name="q"]');
      if (input) remember(input.value);
    },
    true
  );

  // Mark the typed words at the start of words in result names, once each new set of results is drawn.
  const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const markWords = (box, term) => {
    const words = term.trim().split(/\s+/).filter(Boolean).map(escapeRe);
    if (!words.length) return;
    let re;
    try {
      re = new RegExp(`(?<![\\p{L}\\p{N}])(${words.join('|')})`, 'giu');
    } catch {
      return; // an older browser without look-behind: no marks
    }
    box.querySelectorAll('[data-sl-mark]').forEach((el) => {
      if (el.querySelector('mark')) return;
      const parts = el.textContent.split(re);
      if (parts.length < 2) return;
      el.replaceChildren(
        ...parts.map((part, i) => {
          if (i % 2 === 0) return document.createTextNode(part);
          const mark = document.createElement('mark');
          mark.textContent = part;
          return mark;
        })
      );
    });
  };
  document.querySelectorAll('[data-predictive-search]').forEach((box) => {
    const input = inputOf(box);
    if (!input) return;
    new MutationObserver(() => markWords(box, input.value)).observe(box, { childList: true });
  });

  // "/" or Ctrl+K / Cmd+K opens the search panel.
  document.addEventListener('keydown', (event) => {
    if (event.defaultPrevented || event.altKey) return;
    const typing = event.target.closest?.('input, textarea, select, [contenteditable=""], [contenteditable="true"]');
    const slash = event.key === '/' && !typing && !event.ctrlKey && !event.metaKey;
    const k = (event.key === 'k' || event.key === 'K') && (event.ctrlKey || event.metaKey) && !event.shiftKey;
    if (!slash && !k) return;
    const toggle = [...document.querySelectorAll('details-modal.header__search > details:not([open]) > summary')].find(
      (el) => el.getClientRects().length > 0
    );
    if (!toggle) return;
    event.preventDefault();
    toggle.click();
  });

  paintRecent();
})();
