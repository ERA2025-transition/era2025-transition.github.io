/* Winter 2027 collection: sales switch, analytics events, Take a Look Inside lightbox.
   Analytics only reach Google once the visitor accepts cookies (see consent.js). */
(function () {
  function ga(name, params) {
    if (typeof gtag === 'function') gtag('event', name, params || {});
  }

  var PRODUCTS = {
    'winter-guide': { item_id: 'winter-guide', item_name: 'A Season of Wonder', price: 7.99 },
    'winter-planner': { item_id: 'winter-planner', item_name: 'The Winter Escape Planner', price: 3.99 },
    'winter-bundle': { item_id: 'winter-bundle', item_name: 'The Winter Collection Bundle', price: 9.99 }
  };
  function itemFor(slug) {
    var p = PRODUCTS[slug];
    return p ? { item_id: p.item_id, item_name: p.item_name, price: p.price, quantity: 1, item_list_name: 'Winter 2027 Collection' } : null;
  }

  /* Sales switch. Buy buttons stay disabled until #boutique carries data-sales="open".
     Only change that attribute after commercial release approval. */
  var shop = document.getElementById('boutique');
  var open = shop && shop.getAttribute('data-sales') === 'open';
  document.querySelectorAll('[data-buy]').forEach(function (btn) {
    var slug = btn.getAttribute('data-buy');
    if (open) {
      var a = document.createElement('a');
      a.className = btn.className;
      a.textContent = btn.getAttribute('data-label') || btn.textContent;
      a.href = '/api/buy?p=' + encodeURIComponent(slug) + '&utm_source=site&utm_content=boutique_' + slug;
      a.addEventListener('click', function () {
        var it = itemFor(slug);
        ga('begin_checkout', { currency: 'EUR', value: it ? it.price : 0, items: it ? [it] : [] });
      });
      btn.replaceWith(a);
    }
  });
  document.querySelectorAll('[data-launch-note]').forEach(function (n) { if (open) n.hidden = true; });

  /* Product card and CTA interactions */
  document.querySelectorAll('[data-ga]').forEach(function (el) {
    el.addEventListener('click', function () {
      var name = el.getAttribute('data-ga');
      var slug = el.getAttribute('data-item');
      var params = { method: el.getAttribute('data-ga-label') || '' };
      if (slug && itemFor(slug)) { params.items = [itemFor(slug)]; params.item_list_name = 'Winter 2027 Collection'; }
      ga(name, params);
    });
  });

  /* Product cards seen on screen: one view_item_list per page view */
  if (shop && 'IntersectionObserver' in window) {
    var seen = false;
    new IntersectionObserver(function (es, ob) {
      if (seen || !es.some(function (e) { return e.isIntersecting; })) return;
      seen = true; ob.disconnect();
      ga('view_item_list', { item_list_name: 'Winter 2027 Collection', items: Object.keys(PRODUCTS).map(itemFor) });
    }, { threshold: 0.2 }).observe(document.querySelector('.w27-products') || shop);
  }

  /* Lightbox */
  var lb = document.getElementById('w27-lb');
  if (!lb || typeof lb.showModal !== 'function') return;
  var img = lb.querySelector('img'), cap = lb.querySelector('figcaption'), count = lb.querySelector('.w27-lb-count');
  var slides = [], i = 0, opener = null;
  function show(k) {
    i = (k + slides.length) % slides.length;
    img.src = slides[i].src; img.alt = slides[i].alt; cap.textContent = slides[i].caption;
    count.textContent = (i + 1) + ' of ' + slides.length;
  }
  document.querySelectorAll('[data-gallery]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      try { slides = JSON.parse(btn.getAttribute('data-gallery')); } catch (e) { return; }
      opener = btn; show(0); lb.showModal();
      lb.querySelector('[data-lb-close]').focus();
      ga('view_promotion', { promotion_id: btn.getAttribute('data-preview'), promotion_name: 'Take a Look Inside' });
      var slug = btn.getAttribute('data-item');
      if (slug && itemFor(slug)) ga('view_item', { currency: 'EUR', value: itemFor(slug).price, items: [itemFor(slug)] });
    });
  });
  lb.querySelector('[data-lb-prev]').addEventListener('click', function () { show(i - 1); });
  lb.querySelector('[data-lb-next]').addEventListener('click', function () { show(i + 1); });
  lb.querySelector('[data-lb-close]').addEventListener('click', function () { lb.close(); });
  lb.addEventListener('keydown', function (e) {
    if (e.key === 'ArrowLeft') show(i - 1);
    if (e.key === 'ArrowRight') show(i + 1);
  });
  lb.addEventListener('click', function (e) { if (e.target === lb) lb.close(); });
  lb.addEventListener('close', function () { if (opener) opener.focus(); });
})();
