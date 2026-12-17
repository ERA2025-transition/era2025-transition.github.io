/* Travel Adventures by Eunice: cookie consent.
   Google Analytics 4 is only loaded after the visitor accepts.
   The choice is kept in localStorage ("tae_consent") for 12 months. */
(function () {
  var GA_ID = 'G-TNDM0135S3';
  var KEY = 'tae_consent';
  var MAX_AGE = 365 * 24 * 60 * 60 * 1000;

  window.dataLayer = window.dataLayer || [];
  function gtag() { window.dataLayer.push(arguments); }
  if (typeof window.gtag !== 'function') window.gtag = gtag;

  gtag('consent', 'default', {
    analytics_storage: 'denied',
    ad_storage: 'denied',
    ad_user_data: 'denied',
    ad_personalization: 'denied'
  });

  function read() {
    try {
      var s = JSON.parse(localStorage.getItem(KEY) || 'null');
      if (s && (s.v === 'granted' || s.v === 'denied') && Date.now() - s.t < MAX_AGE) return s.v;
    } catch (e) {}
    return null;
  }
  function save(v) {
    try { localStorage.setItem(KEY, JSON.stringify({ v: v, t: Date.now() })); } catch (e) {}
  }

  var loaded = false;
  function loadGA() {
    if (loaded) return;
    loaded = true;
    var s = document.createElement('script');
    s.async = true;
    s.src = 'https://www.googletagmanager.com/gtag/js?id=' + GA_ID;
    document.head.appendChild(s);
  }
  function clearGA() {
    var host = location.hostname;
    var domains = ['', host, '.' + host, '.' + host.replace(/^www\./, '')];
    document.cookie.split(';').forEach(function (c) {
      var name = c.split('=')[0].trim();
      if (name === '_ga' || name.indexOf('_ga_') === 0) {
        domains.forEach(function (d) {
          document.cookie = name + '=; Max-Age=0; path=/' + (d ? '; domain=' + d : '');
        });
      }
    });
  }

  function apply(v) {
    if (v === 'granted') {
      gtag('consent', 'update', { analytics_storage: 'granted' });
      loadGA();
    } else {
      gtag('consent', 'update', { analytics_storage: 'denied' });
      clearGA();
    }
  }

  var choice = read();
  if (choice === 'granted') apply('granted');

  var CSS =
    '#tae-cc{position:fixed;left:16px;right:16px;bottom:16px;z-index:2147483000;max-width:760px;margin:0 auto;' +
    'background:#001626;color:#F4EEE6;border:1px solid #A96D30;border-radius:14px;box-shadow:0 12px 40px rgba(0,22,38,.35);' +
    'padding:20px 22px;font-family:Montserrat,Arial,sans-serif;display:flex;flex-wrap:wrap;gap:16px 22px;align-items:center}' +
    '#tae-cc p{margin:0;flex:1 1 320px;font-size:14px;line-height:1.6;color:#E2D6C9}' +
    '#tae-cc strong{display:block;font-family:"Crimson Text",Georgia,serif;font-size:19px;font-weight:600;color:#F4EEE6;margin-bottom:2px}' +
    '#tae-cc a{color:#D4A26A;text-decoration:underline}' +
    '#tae-cc .b{display:flex;gap:10px;flex:0 0 auto}' +
    '#tae-cc button{font:600 13px Montserrat,Arial,sans-serif;letter-spacing:.06em;min-width:118px;padding:12px 18px;border-radius:999px;' +
    'cursor:pointer;border:1px solid #A96D30;background:#A96D30;color:#FFFFFF}' +
    '#tae-cc button:hover{background:#C8894A;border-color:#C8894A}' +
    '#tae-cc button:focus-visible{outline:2px solid #F4EEE6;outline-offset:2px}' +
    '@media(max-width:520px){#tae-cc{left:10px;right:10px;bottom:10px;padding:18px}#tae-cc .b{width:100%}#tae-cc button{flex:1}}';

  function close(el) { if (el && el.parentNode) el.parentNode.removeChild(el); }

  function show() {
    if (document.getElementById('tae-cc')) return;
    if (!document.getElementById('tae-cc-css')) {
      var st = document.createElement('style');
      st.id = 'tae-cc-css';
      st.textContent = CSS;
      document.head.appendChild(st);
    }
    var box = document.createElement('div');
    box.id = 'tae-cc';
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-label', 'Cookie choices');
    box.innerHTML =
      '<p><strong>Your choice on cookies</strong>We\'d like to use analytics cookies to see which pages are useful. ' +
      'They are only set if you accept, and the site works the same either way. ' +
      '<a href="/cookie-policy/">Cookie Policy</a></p>' +
      '<div class="b"><button type="button" data-c="denied">Reject</button>' +
      '<button type="button" data-c="granted">Accept</button></div>';
    box.addEventListener('click', function (e) {
      var v = e.target && e.target.getAttribute('data-c');
      if (!v) return;
      save(v);
      apply(v);
      close(box);
    });
    document.body.appendChild(box);
  }

  function wire() {
    document.addEventListener('click', function (e) {
      var a = e.target && e.target.closest && e.target.closest('[data-cookie-settings]');
      if (!a) return;
      e.preventDefault();
      show();
    });
    if (!read()) show();
  }

  window.taeCookieSettings = show;
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', wire);
  else wire();
})();
