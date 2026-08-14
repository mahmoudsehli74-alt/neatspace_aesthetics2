/**
 * NeatSpace Aesthetics — storefront engine
 * Dynamic catalog, deep-link spotlight, search & category filters.
 */
(function () {
  'use strict';

  const CATEGORIES = [
    'All',
    'Ambient Lighting',
    'Wall Art & Accents',
    'Table & Shelf Decor',
    'Cozy Textiles',
  ];

  const PLACEHOLDER_SRC =
    'data:image/svg+xml,' +
    encodeURIComponent(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 1000">' +
        '<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">' +
        '<stop offset="0%" stop-color="#f5f5f4"/>' +
        '<stop offset="100%" stop-color="#e7e5e4"/>' +
        '</linearGradient></defs>' +
        '<rect width="800" height="1000" fill="url(#g)"/>' +
        '<g fill="none" stroke="#a8a29e" stroke-width="2" opacity="0.7">' +
        '<rect x="310" y="430" width="180" height="140" rx="12"/>' +
        '<circle cx="368" cy="478" r="18"/>' +
        '<path d="M330 550l42-36 28 24 30-40 40 52H330z"/>' +
        '</g>' +
        '<text x="400" y="610" text-anchor="middle" fill="#78716c" font-family="Georgia,serif" font-size="22">NeatSpace</text>' +
        '</svg>'
    );

  window.__NS_PLACEHOLDER = PLACEHOLDER_SRC;

  const state = {
    products: [],
    category: 'All',
    query: '',
    spotlightId: null,
    lastFocus: null,
  };

  const els = {};

  const cacheEls = () => {
    els.grid = document.getElementById('grid');
    els.empty = document.getElementById('empty');
    els.pills = document.getElementById('filter-pills');
    els.nav = document.getElementById('nav-tabs');
    els.search = document.getElementById('search');
    els.meta = document.getElementById('result-meta');
    els.spotlight = document.getElementById('spotlight');
    els.spotlightBody = document.getElementById('spotlight-body');
    els.spotlightClose = document.getElementById('spotlight-close');
    els.spotlightBackdrop = document.getElementById('spotlight-backdrop');
    els.year = document.getElementById('year');
  };

  const escapeHtml = (value) =>
    String(value == null ? '' : value)
      .split('&').join('&amp;')
      .split('<').join('&lt;')
      .split('>').join('&gt;')
      .split('"').join('&quot;')
      .split("'").join('&#39;');

  const stars = (rating) => {
    const n = Math.max(0, Math.min(5, Math.round(Number(rating) || 0)));
    return '★★★★★'.slice(0, n) + '☆☆☆☆☆'.slice(0, 5 - n);
  };

  const applyImgFallback = (img) => {
    if (!img || img.dataset.fallbackApplied === '1') return;
    img.dataset.fallbackApplied = '1';
    img.src = PLACEHOLDER_SRC;
    img.removeAttribute('data-fallback');
  };

  const attachImageFallback = (root) => {
    if (!root) return;
    root.querySelectorAll('img[data-fallback]').forEach((img) => {
      img.addEventListener('error', () => applyImgFallback(img));
      if (img.complete && img.naturalWidth === 0) applyImgFallback(img);
    });
  };

  const normalizeProduct = (p) => {
    if (!p || typeof p !== 'object') return null;
    const id = String(p.id || '').trim();
    if (!id) return null;
    return {
      id: id,
      title: p.title || 'Untitled piece',
      niche: p.niche || 'NeatSpace Aesthetics',
      category: p.category || 'All',
      price: p.price || '',
      rating: p.rating == null ? '0' : String(p.rating),
      reviews_count: Number(p.reviews_count) || 0,
      image: p.image || PLACEHOLDER_SRC,
      affiliate_url: p.affiliate_url || '#',
      description: p.description || '',
      is_featured: Boolean(p.is_featured),
    };
  };

  const getVisible = () => {
    const q = state.query.trim().toLowerCase();
    return state.products.filter((p) => {
      const inCat = state.category === 'All' || p.category === state.category;
      if (!inCat) return false;
      if (!q) return true;
      const hay = (p.title + ' ' + p.category + ' ' + p.description + ' ' + p.niche).toLowerCase();
      return hay.indexOf(q) !== -1;
    });
  };

  const setUrlId = (id, options) => {
    const replace = options && options.replace;
    try {
      const url = new URL(window.location.href);
      const current = url.searchParams.get('id');
      const next = id || null;
      if (current === next && !replace) return;
      if (next) url.searchParams.set('id', next);
      else url.searchParams.delete('id');
      const method = replace ? 'replaceState' : 'pushState';
      history[method]({ id: next }, '', url);
    } catch (err) {
      console.warn('History update skipped', err);
    }
  };

  const renderPills = () => {
    const make = (target) => {
      if (!target) return;
      target.innerHTML = CATEGORIES.map((cat) => {
        const active = cat === state.category;
        return (
          '<button type="button" role="tab" aria-selected="' +
          active +
          '" data-category="' +
          escapeHtml(cat) +
          '" class="shrink-0 px-4 h-10 rounded-full text-sm transition-all border ' +
          (active
            ? 'pill-active border-stone-800'
            : 'bg-white border-stone-200 text-stone-600 hover:border-stone-400 hover:text-stone-800') +
          '">' +
          escapeHtml(cat) +
          '</button>'
        );
      }).join('');
    };
    make(els.pills);
    make(els.nav);
  };

  const skeletonCard = () =>
    '<article class="rounded-3xl overflow-hidden bg-white border border-stone-100">' +
    '<div class="shimmer aspect-[4/5]"></div>' +
    '<div class="p-4 space-y-3">' +
    '<div class="shimmer h-3 w-24 rounded-full"></div>' +
    '<div class="shimmer h-5 w-4/5 rounded-full"></div>' +
    '<div class="shimmer h-4 w-1/3 rounded-full"></div>' +
    '<div class="shimmer h-10 w-full rounded-full"></div>' +
    '</div></article>';

  const showSkeletons = () => {
    if (els.empty) els.empty.classList.add('hidden');
    if (els.grid) {
      els.grid.classList.remove('hidden');
      els.grid.innerHTML = Array.from({ length: 8 }, skeletonCard).join('');
    }
    if (els.meta) els.meta.textContent = 'Gathering the edit…';
  };

  const cardTemplate = (p, index) => {
    const featured = p.is_featured
      ? '<span class="absolute top-3 left-3 z-[1] px-2.5 py-1 rounded-full bg-rose-600 text-white text-[10px] tracking-[0.16em] uppercase">Featured</span>'
      : '';

    return (
      '<article class="product-card group rise bg-white rounded-3xl overflow-hidden border border-stone-100 shadow-sm hover:shadow-lift hover:-translate-y-1 transition-all duration-500" style="animation-delay:' +
      index * 50 +
      'ms">' +
      '<button type="button" data-open="' +
      escapeHtml(p.id) +
      '" class="block w-full text-left">' +
      '<div class="card-media relative aspect-[4/5] overflow-hidden bg-stone-100">' +
      featured +
      '<img src="' +
      escapeHtml(p.image) +
      '" alt="' +
      escapeHtml(p.title) +
      '" data-fallback loading="lazy" referrerpolicy="no-referrer" onerror="this.onerror=null;this.src=window.__NS_PLACEHOLDER;" class="h-full w-full object-cover" />' +
      '<span class="absolute bottom-3 left-3 px-2.5 py-1 rounded-full bg-stone-50/90 backdrop-blur text-[11px] text-stone-600 border border-white/70">' +
      escapeHtml(p.category) +
      '</span></div>' +
      '<div class="p-4 pb-0">' +
      '<p class="star text-rose-600 text-xs" aria-label="' +
      escapeHtml(p.rating) +
      ' out of 5">' +
      stars(p.rating) +
      '<span class="ml-1 text-stone-400 font-sans">' +
      escapeHtml(p.rating) +
      ' · ' +
      p.reviews_count.toLocaleString() +
      ' reviews</span></p>' +
      '<h3 class="mt-1.5 font-display text-[1.35rem] leading-snug text-stone-800">' +
      escapeHtml(p.title) +
      '</h3>' +
      '<p class="mt-2 text-rose-600 font-medium">' +
      escapeHtml(p.price) +
      '</p></div></button>' +
      '<div class="p-4 pt-3">' +
      '<button type="button" data-open="' +
      escapeHtml(p.id) +
      '" class="w-full h-11 rounded-full bg-stone-800 text-stone-50 text-sm font-medium hover:bg-rose-600 transition-colors">Get the Look →</button>' +
      '</div></article>'
    );
  };

  const renderEmpty = () => {
    if (els.grid) els.grid.classList.add('hidden');
    if (!els.empty) return;
    els.empty.classList.remove('hidden');
    els.empty.innerHTML =
      '<div class="text-center py-20 px-6 rounded-[2rem] border border-dashed border-stone-300 bg-white/60">' +
      '<p class="font-display text-3xl text-stone-800">Nothing in this corner yet</p>' +
      '<p class="mt-2 text-stone-500 max-w-md mx-auto">No pieces match “' +
      escapeHtml(state.query) +
      '”. Try another word, or reset the filters.</p>' +
      '<button type="button" id="reset-filters" class="mt-6 h-11 px-5 rounded-full bg-stone-800 text-white text-sm">View the full edit</button>' +
      '</div>';
    const reset = document.getElementById('reset-filters');
    if (reset) {
      reset.addEventListener('click', () => {
        state.query = '';
        state.category = 'All';
        if (els.search) els.search.value = '';
        render();
      });
    }
  };

  const renderGrid = () => {
    const items = getVisible();
    const total = state.products.length;
    const label =
      state.category === 'All' && !state.query.trim()
        ? total + ' curated piece' + (total === 1 ? '' : 's')
        : items.length + ' of ' + total + ' piece' + (total === 1 ? '' : 's');
    if (els.meta) els.meta.textContent = label;

    if (!items.length) {
      renderEmpty();
      return;
    }

    if (els.empty) {
      els.empty.classList.add('hidden');
      els.empty.innerHTML = '';
    }
    if (!els.grid) return;
    els.grid.classList.remove('hidden');
    els.grid.innerHTML = items.map(cardTemplate).join('');
    attachImageFallback(els.grid);
  };

  const render = () => {
    renderPills();
    renderGrid();
  };

  const setCategory = (category, options) => {
    const scroll = options && options.scroll;
    state.category = CATEGORIES.indexOf(category) !== -1 ? category : 'All';
    render();
    if (scroll) {
      const section = document.getElementById('collection');
      if (section && section.scrollIntoView) {
        section.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }
  };

  const spotlightMarkup = (p) =>
    '<div class="relative bg-stone-100 min-h-[280px] md:min-h-[560px]">' +
    '<img src="' +
    escapeHtml(p.image) +
    '" alt="' +
    escapeHtml(p.title) +
    '" data-fallback referrerpolicy="no-referrer" onerror="this.onerror=null;this.src=window.__NS_PLACEHOLDER;" class="absolute inset-0 h-full w-full object-cover" />' +
    '</div>' +
    '<div class="p-6 sm:p-10 flex flex-col">' +
    '<p class="text-[11px] tracking-[0.24em] uppercase text-rose-600">' +
    escapeHtml(p.category) +
    '</p>' +
    '<h2 id="spotlight-title" class="mt-2 font-display text-4xl sm:text-[2.6rem] leading-tight text-stone-800">' +
    escapeHtml(p.title) +
    '</h2>' +
    '<p class="mt-3 star text-rose-600 text-sm">' +
    stars(p.rating) +
    '<span class="text-stone-500 font-sans ml-1">' +
    escapeHtml(p.rating) +
    ' · ' +
    p.reviews_count.toLocaleString() +
    ' reviews</span></p>' +
    '<p class="mt-4 text-2xl font-medium text-rose-600">' +
    escapeHtml(p.price) +
    '</p>' +
    '<p class="mt-5 text-stone-600 leading-relaxed font-light">' +
    escapeHtml(p.description) +
    '</p>' +
    '<div class="mt-8 space-y-3">' +
    '<a href="' +
    escapeHtml(p.affiliate_url) +
    '" target="_blank" rel="nofollow sponsored noopener noreferrer" class="flex items-center justify-center h-12 rounded-full bg-rose-600 hover:bg-rose-700 text-white text-sm font-medium shadow-ambient transition-colors">Check Price &amp; Availability on AliExpress</a>' +
    '<button type="button" data-related="' +
    escapeHtml(p.category) +
    '" class="w-full h-12 rounded-full border border-stone-300 hover:border-stone-800 text-stone-700 text-sm font-medium transition-colors">Explore Related Decor</button>' +
    '</div>' +
    '<p class="mt-6 text-[11px] text-stone-400 leading-relaxed">Opens AliExpress in a new tab. We may earn a commission on qualifying purchases.</p>' +
    '</div>';

  const trapFocus = (event) => {
    if (!els.spotlight || els.spotlight.hidden || event.key !== 'Tab') return;
    const focusable = Array.prototype.slice
      .call(els.spotlight.querySelectorAll('a, button, input, [tabindex]:not([tabindex="-1"])'))
      .filter((el) => !el.hasAttribute('disabled'));
    if (!focusable.length) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  };

  const closeSpotlight = (options) => {
    const skipHistory = options && options.skipHistory;
    if (!els.spotlight || els.spotlight.hidden) return;
    els.spotlight.hidden = true;
    document.body.classList.remove('overflow-hidden');
    state.spotlightId = null;
    if (!skipHistory) setUrlId(null);
    if (state.lastFocus && typeof state.lastFocus.focus === 'function') {
      try {
        state.lastFocus.focus();
      } catch (_) { /* element may be gone */ }
    }
  };

  const openSpotlight = (id, options) => {
    const skipHistory = options && options.skipHistory;
    const product = state.products.filter((p) => p.id === id)[0];
    if (!product || !els.spotlight || !els.spotlightBody) return false;

    state.lastFocus = document.activeElement;
    state.spotlightId = id;
    els.spotlightBody.innerHTML = spotlightMarkup(product);
    attachImageFallback(els.spotlightBody);
    els.spotlight.hidden = false;
    document.body.classList.add('overflow-hidden');
    if (!skipHistory) setUrlId(id);
    if (els.spotlightClose) {
      setTimeout(function () {
        els.spotlightClose.focus();
      }, 0);
    }
    return true;
  };

  const handleDeepLink = (options) => {
    const replace = !options || options.replace !== false;
    let id = null;
    try {
      id = new URLSearchParams(window.location.search).get('id');
    } catch (_) {
      id = null;
    }
    if (id && openSpotlight(id, { skipHistory: true })) {
      if (replace) setUrlId(id, { replace: true });
      return;
    }
    closeSpotlight({ skipHistory: true });
  };

  const bindEvents = () => {
    if (els.pills) {
      els.pills.addEventListener('click', (e) => {
        const btn = e.target.closest ? e.target.closest('[data-category]') : null;
        if (btn) setCategory(btn.getAttribute('data-category'));
      });
    }

    if (els.nav) {
      els.nav.addEventListener('click', (e) => {
        const btn = e.target.closest ? e.target.closest('[data-category]') : null;
        if (btn) setCategory(btn.getAttribute('data-category'), { scroll: true });
      });
    }

    const heroFilters = document.querySelectorAll('.js-hero-filter');
    Array.prototype.forEach.call(heroFilters, (btn) => {
      btn.addEventListener('click', () =>
        setCategory(btn.getAttribute('data-filter'), { scroll: true })
      );
    });

    let searchTimer;
    if (els.search) {
      els.search.addEventListener('input', (e) => {
        clearTimeout(searchTimer);
        searchTimer = setTimeout(() => {
          state.query = e.target.value || '';
          renderGrid();
        }, 160);
      });
    }

    if (els.grid) {
      els.grid.addEventListener('click', (e) => {
        const btn = e.target.closest ? e.target.closest('[data-open]') : null;
        if (btn) openSpotlight(btn.getAttribute('data-open'));
      });
    }

    if (els.spotlightBody) {
      els.spotlightBody.addEventListener('click', (e) => {
        const related = e.target.closest ? e.target.closest('[data-related]') : null;
        if (!related) return;
        closeSpotlight();
        setCategory(related.getAttribute('data-related'), { scroll: true });
      });
    }

    if (els.spotlightClose) {
      els.spotlightClose.addEventListener('click', () => closeSpotlight());
    }
    if (els.spotlightBackdrop) {
      els.spotlightBackdrop.addEventListener('click', () => closeSpotlight());
    }

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') closeSpotlight();
      trapFocus(e);
    });

    window.addEventListener('popstate', () => handleDeepLink({ replace: false }));
  };

  const showFatal = (message) => {
    if (els.grid) els.grid.classList.add('hidden');
    if (els.empty) {
      els.empty.classList.remove('hidden');
      els.empty.innerHTML =
        '<div class="text-center py-20 px-6 rounded-[2rem] bg-white border border-stone-200">' +
        '<p class="font-display text-3xl">The edit is taking a breath</p>' +
        '<p class="mt-2 text-stone-500">' +
        escapeHtml(message) +
        '</p>' +
        '<button type="button" onclick="location.reload()" class="mt-6 h-11 px-5 rounded-full bg-stone-800 text-white text-sm">Try again</button>' +
        '</div>';
    }
    if (els.meta) els.meta.textContent = '';
  };

  const parseInlineCatalog = () => {
    const node = document.getElementById('catalog-data');
    if (!node) return null;
    try {
      const data = JSON.parse(node.textContent);
      return Array.isArray(data) ? data : null;
    } catch (_) {
      return null;
    }
  };

  const fetchCatalog = async () => {
    if (typeof fetch !== 'function' || window.location.protocol === 'file:') {
      return null;
    }
    const paths = ['./products.json', 'products.json'];
    for (let i = 0; i < paths.length; i++) {
      try {
        const res = await fetch(paths[i], { cache: 'no-cache' });
        if (!res.ok) continue;
        const data = await res.json();
        if (Array.isArray(data)) return data;
      } catch (_) {
        /* CORS / offline / missing file */
      }
    }
    return null;
  };

  const boot = async () => {
    cacheEls();
    if (els.year) els.year.textContent = String(new Date().getFullYear());
    renderPills();
    showSkeletons();
    bindEvents();

    try {
      let data = await fetchCatalog();
      if (!data) data = parseInlineCatalog();
      if (!data) throw new Error('Catalog unavailable');
      state.products = data.map(normalizeProduct).filter(Boolean);
      if (!state.products.length) throw new Error('Catalog is empty');
      render();
      handleDeepLink();
    } catch (err) {
      console.error(err);
      showFatal('We could not load the product catalog. Please refresh in a moment.');
    }
  };

  const start = () => {
    boot();
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start);
  } else {
    start();
  }
})();
