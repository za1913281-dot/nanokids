/* ============================================================
   نانو لملابس الأطفال — واجهة المتجر
   ============================================================ */
'use strict';

const CFG = Object.assign({
  supabaseUrl: '',
  supabaseKey: '',
  phone: '',
  facebook: '',
}, window.NANO_CONFIG || {});

const CART_KEY = 'nano_cart_v1';
const SIZES_HINT = 'المقاس حسب العمر';

const state = {
  catalog: null,
  loading: true,
  error: false,
  cart: loadCart(),
  q: '',
  cat: 'all',
  pdp: { size: null, qty: 1 },
};

/* ---------------- helpers ---------------- */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const egp = (n) => Number(n).toLocaleString('ar-EG') + ' جنيه';

function toast(msg, ms = 2400) {
  const box = $('#toast');
  if (!box) return;
  box.innerHTML = '<div class="t show">' + esc(msg) + '</div>';
  clearTimeout(toast._t);
  toast._t = setTimeout(() => {
    const t = $('.t', box);
    if (t) t.classList.remove('show');
  }, ms);
}

function loadCart() {
  try {
    const raw = localStorage.getItem(CART_KEY);
    const arr = raw ? JSON.parse(raw) : [];
    return Array.isArray(arr) ? arr : [];
  } catch (e) { return []; }
}
function saveCart() {
  try { localStorage.setItem(CART_KEY, JSON.stringify(state.cart)); } catch (e) {}
}
const cartCount = () => state.cart.reduce((n, l) => n + (l.qty || 1), 0);

function api(path, opts) {
  if (!CFG.supabaseUrl || !CFG.supabaseKey) return Promise.reject(new Error('nodb'));
  const base = CFG.supabaseUrl.replace(/\/$/, '');
  const o = Object.assign({
    headers: {
      apikey: CFG.supabaseKey,
      Authorization: 'Bearer ' + CFG.supabaseKey,
      'Content-Type': 'application/json',
    },
  }, opts || {});
  return fetch(base + path, o).then((r) => {
    if (!r.ok) return r.text().then((t) => { throw new Error('api ' + r.status + ' ' + t.slice(0, 160)); });
    return r.text().then((t) => (t ? JSON.parse(t) : null));
  });
}
const rpc = (fn, args) => api('/rest/v1/rpc/' + fn, { method: 'POST', body: JSON.stringify(args || {}) });

/* ---------------- catalog access ---------------- */
function products() { return (state.catalog && state.catalog.products) || []; }
function categories() { return (state.catalog && state.catalog.categories) || []; }
function settings() { return (state.catalog && state.catalog.settings) || {}; }
function productById(id) { return products().find((p) => p.id === id) || null; }
function catName(key) {
  const c = categories().find((x) => x.key === key);
  return c ? c.name : '';
}
function priceHTML(p) {
  if (p.price != null && p.price !== '') return '<span class="pr">' + esc(egp(p.price)) + '</span>';
  return '<span class="pr"><small>' + esc(p.price_note || 'السعر يتحدد على واتساب') + '</small></span>';
}
function sizesOf(p) { return Array.isArray(p.sizes) ? p.sizes : []; }

/* ---------------- icons ---------------- */
const I = {
  cart: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6 6h15l-1.5 9h-12z"/><path d="M6 6 5 3H2"/><circle cx="9" cy="20" r="1.4"/><circle cx="18" cy="20" r="1.4"/></svg>',
  search: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.2-3.2"/></svg>',
  back: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6l6 6-6 6"/></svg>',
  home: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10.5 12 3l9 7.5"/><path d="M5.5 9.5V20h13V9.5"/></svg>',
  pin: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 21s7-5.2 7-11a7 7 0 1 0-14 0c0 5.8 7 11 7 11z"/><circle cx="12" cy="10" r="2.6"/></svg>',
  tel: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 5c0-1 1-2 2-2h2l2 5-2 1c1 3 3 5 6 6l1-2 5 2v2c0 1-1 2-2 2C9 21 4 15 4 5z"/></svg>',
  clock: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.2 2"/></svg>',
  check: '<svg width="42" height="42" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="m4.5 12.5 5 5L20 6.5"/></svg>',
  spark: '<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2l2.2 6.2L20.5 10l-6.3 1.8L12 18l-2.2-6.2L3.5 10l6.3-1.8z"/></svg>',
};

/* ---------------- header / footer ---------------- */
function header() {
  const n = cartCount();
  return `<header class="hdr"><div class="wrap"><div class="bar">
    <a class="brand" href="#/">
      <span class="mark">N</span>
      <span>
        <span class="nm">نانو</span>
        <span class="sb">ملابس أطفال · دمنهور</span>
      </span>
    </a>
    <a class="icon-btn" href="#/shop" aria-label="التشكيلة">${I.search}</a>
    <a class="icon-btn" href="#/cart" aria-label="السلة">${I.cart}${n ? '<span class="badge">' + n + '</span>' : ''}</a>
  </div></div></header>`;
}

function footer() {
  const s = settings();
  return `<footer class="ftr">
    <div class="wrap">
      <h3>نانو لملابس الأطفال</h3>
      <p>${esc(s.tagline || 'ملابس أطفال شتوية — أطقم، سالوبيتات ودفايات. دمنهور، البحيرة.')}</p>
      ${s.address ? `<div class="row">${I.pin}<span>${esc(s.address)}</span></div>` : ''}
      ${s.hours ? `<div class="row">${I.clock}<span>${esc(s.hours)}</span></div>` : ''}
      ${s.phone ? `<div class="row">${I.tel}<span dir="ltr">${esc(s.phone)}</span></div>` : ''}
      ${s.facebook ? `<div class="row">${I.spark}<a href="${esc(s.facebook)}" target="_blank" rel="noopener">صفحتنا على فيسبوك</a></div>` : ''}
      <div class="cp">جميع الحقوق محفوظة — نانو لملابس الأطفال</div>
    </div>
  </footer>`;
}

/* ---------------- views ---------------- */
function cardHTML(p, i) {
  const sz = sizesOf(p);
  const szTxt = sz.length ? (sz.length > 4 ? 'مقاسات ' + sz[0] + ' — ' + sz[sz.length - 1] : 'مقاسات ' + sz.join(' · ')) : SIZES_HINT;
  return `<a class="card" href="#/p/${encodeURIComponent(p.id)}" style="animation-delay:${Math.min(i * 35, 260)}ms">
    <div class="ph">
      <img src="${esc(p.image)}" alt="${esc(p.name)}" loading="lazy" width="472" height="590">
      ${p.price != null && p.price !== '' ? '<span class="tag price">' + esc(egp(p.price)) + '</span>' : '<span class="tag">جديد</span>'}
    </div>
    <div class="bd">
      <h3>${esc(p.name)}</h3>
      <div class="sz">${esc(szTxt)}</div>
      ${priceHTML(p)}
    </div>
  </a>`;
}

function viewHome() {
  const s = settings();
  const all = products();
  const newest = all.slice(0, 8);
  const hero = all.find((p) => p.hero) || all[0] || null;
  return `${header()}
  <main class="wrap">
    <section class="hero">
      <div class="hero-card">
        <div class="hero-in">
          <div class="hero-txt">
            <span class="eyebrow">${I.spark} شتاء ٢٠٢٧</span>
            <h1>${esc(s.hero_title || 'دفا وشياكة لأطفالك')}</h1>
            <p>${esc(s.hero_sub || 'أطقم وسالوبيتات ودفايات شتوية بخامات مستوردة. اختاري المقاس وسيبي طلبك، والمحل هيكلمك لتأكيد التفاصيل.')}</p>
            <a class="btn btn-sun" href="#/shop">شوف التشكيلة ${I.back}</a>
          </div>
          ${hero ? `<div class="hero-img"><img src="${esc(hero.image)}" alt="${esc(hero.name)}" width="472" height="590"></div>` : ''}
        </div>
      </div>
    </section>

    <div class="trust">
      <div><div class="ic">🚚</div><b>توصيل دمنهور</b><span>${esc(s.delivery || 'داخل دمنهور')}</span></div>
      <div><div class="ic">🧵</div><b>خامات مستوردة</b><span>قطن وملتون مبطن</span></div>
      <div><div class="ic">💬</div><b>تأكيد بالمكالمة</b><span>قبل تنفيذ الطلب</span></div>
    </div>

    <section class="sec">
      <div class="sec-hd"><h2>اتفرجي على الأقسام</h2><a class="more" href="#/shop">الكل</a></div>
      <div class="chips">
        <a class="chip on" href="#/shop">كل التشكيلة</a>
        ${categories().map((c) => `<a class="chip" href="#/shop/${encodeURIComponent(c.key)}"><span class="dot"></span>${esc(c.name)}</a>`).join('')}
      </div>
    </section>

    <section class="sec">
      <div class="sec-hd"><h2>وصل حديثًا</h2><a class="more" href="#/shop">شوف الكل ${I.back}</a></div>
      <div class="sec-sub">أحدث الموديلات اللي نزلت عندنا في المحل</div>
      <div class="grid">${newest.map(cardHTML).join('')}</div>
    </section>

    <section class="sec">
      <div class="note-box">
        <b>إزاي تطلبي؟</b>
        اختاري الموديل والمقاس، ضيفيه للسلة، وسيبي اسمك ورقمك. المحل هيكلمك على نفس الرقم لتأكيد المقاس والسعر، وبعدها يتبعتلك الطلب.
      </div>
    </section>
  </main>
  ${footer()}`;
}

function viewShop(catKey) {
  state.cat = catKey || 'all';
  const all = products();
  const q = state.q.trim().toLowerCase();
  let list = all;
  if (state.cat !== 'all') list = list.filter((p) => p.cat === state.cat);
  if (q) list = list.filter((p) => (p.name + ' ' + (p.descr || '') + ' ' + catName(p.cat)).toLowerCase().includes(q));
  const cats = [{ key: 'all', name: 'الكل' }].concat(categories());
  return `${header()}
  <main class="wrap">
    <section class="sec" style="padding-top:14px">
      <div class="sec-hd"><h2>${state.cat === 'all' ? 'التشكيلة كاملة' : esc(catName(state.cat))}</h2><a class="more" href="#/">الرئيسية</a></div>
      <div class="search">
        ${I.search}
        <input id="q" type="search" placeholder="دوّري على موديل أو قسم…" value="${esc(state.q)}" autocomplete="off">
      </div>
      <div class="chips">
        ${cats.map((c) => `<a class="chip ${state.cat === c.key ? 'on' : ''}" href="${c.key === 'all' ? '#/shop' : '#/shop/' + encodeURIComponent(c.key)}">${esc(c.name)}</a>`).join('')}
      </div>
      <div class="result-line">${list.length} موديل${q ? ' — نتائج البحث' : ''}</div>
      ${list.length ? `<div class="grid">${list.map(cardHTML).join('')}</div>` : `<div class="empty"><div class="big">🔍</div><p>مفيش حاجة بالاسم ده. جرّبي كلمة تانية.</p><a class="btn btn-ghost" href="#/shop">كل التشكيلة</a></div>`}
    </section>
  </main>
  ${footer()}`;
}

function viewProduct(id) {
  const p = productById(id);
  if (!p) return `${header()}<main class="wrap"><div class="empty"><div class="big">🤍</div><p>الموديل ده مش موجود.</p><a class="btn btn-ghost" href="#/shop">رجوع للتشكيلة</a></div></main>${footer()}`;
  const sz = sizesOf(p);
  const sel = state.pdp.size && sz.includes(state.pdp.size) ? state.pdp.size : (sz.length ? sz[0] : SIZES_HINT);
  state.pdp.size = sel;
  const priceTxt = p.price != null && p.price !== '' ? esc(egp(p.price)) : esc(p.price_note || 'السعر يتحدد على واتساب');
  return `${header()}
  <main class="wrap pdp">
    <div class="gallery">
      <a class="back" href="#/shop" aria-label="رجوع">${I.back}</a>
      <img src="${esc(p.image)}" alt="${esc(p.name)}" width="472" height="590">
    </div>
    <div class="pdp-body">
      <div class="sz muted" style="font-size:11.5px">${esc(catName(p.cat))}</div>
      <h1>${esc(p.name)}</h1>
      <div class="price-row"><span class="now">${priceTxt}</span></div>
      ${p.descr ? `<div class="desc">${esc(p.descr)}</div>` : ''}
      <div class="opt-hd"><b>المقاس</b><span>${sz.length ? 'اختاري مقاس الطفل' : 'قوليلنا سن الطفل في الملاحظات'}</span></div>
      <div class="sizes">
        ${(sz.length ? sz : [SIZES_HINT]).map((s) => `<button class="size ${s === sel ? 'on' : ''}" data-size="${esc(s)}">${esc(s)}</button>`).join('')}
      </div>
      <div class="opt-hd"><b>الكمية</b><span></span></div>
      <div class="qty"><button data-q="-1" aria-label="أقل">−</button><span id="qtyN">${state.pdp.qty}</span><button data-q="1" aria-label="أكتر">+</button></div>
      <div class="note-box">
        <b>قبل ما تطلبي</b>
        التوصيل ${esc(settings().delivery || 'داخل دمنهور')}. المحل هيكلمك على رقمك لتأكيد المقاس والسعر قبل تنفيذ الطلب.
      </div>
    </div>
  </main>
  <div class="pdp-bar"><div class="in">
    <div class="tot">الإجمالي<b>${p.price != null && p.price !== '' ? esc(egp(p.price * state.pdp.qty)) : 'يتأكد مع المحل'}</b></div>
    <button class="btn btn-coral btn-block" id="addToCart">أضيفي للسلة ${I.cart}</button>
  </div></div>
  ${footer()}`;
}

function cartLines() {
  return state.cart.map((l) => {
    const p = productById(l.id);
    return { l, p };
  }).filter((x) => x.p);
}

function viewCart() {
  const lines = cartLines();
  if (!lines.length) {
    return `${header()}<main class="wrap"><div class="empty" style="padding-top:70px"><div class="big">🛍️</div><p>السلة فاضية لسه.</p><a class="btn btn-teal" href="#/shop">ابدأي من التشكيلة</a></div></main>${footer()}`;
  }
  let total = 0;
  let hasAsk = false;
  const items = lines.map(({ l, p }, i) => {
    if (p.price != null && p.price !== '') total += p.price * (l.qty || 1); else hasAsk = true;
    return `<div class="cart-item">
      <img src="${esc(p.image)}" alt="${esc(p.name)}">
      <div class="info">
        <h4>${esc(p.name)}</h4>
        <div class="meta">${l.size ? 'مقاس ' + esc(l.size) : SIZES_HINT} · ${p.price != null && p.price !== '' ? esc(egp(p.price)) : esc(p.price_note || 'السعر يتحدد على واتساب')}</div>
        <div class="row">
          <div class="qty" style="transform:scale(.88);transform-origin:right center">
            <button data-cq="-1" data-i="${i}">−</button><span>${l.qty || 1}</span><button data-cq="1" data-i="${i}">+</button>
          </div>
          <button class="rm" data-rm="${i}">حذف</button>
        </div>
      </div>
    </div>`;
  }).join('');
  return `${header()}
  <main class="wrap">
    <section class="sec" style="padding-top:14px">
      <div class="sec-hd"><h2>سلة الطلب</h2><a class="more" href="#/shop">+ ضيفي تاني</a></div>
      ${items}
      <div class="summary">
        <div class="ln"><span>عدد القطع</span><span>${cartCount()}</span></div>
        <div class="ln total"><span>الإجمالي</span><span>${hasAsk ? 'يتأكد مع المحل' : esc(egp(total))}</span></div>
      </div>
      <div style="margin-top:14px"><a class="btn btn-coral btn-block" href="#/checkout">إتمام الطلب</a></div>
      <div class="muted" style="font-size:11.5px;text-align:center;margin-top:10px">الدفع عند الاستلام والتوصيل — ${esc(settings().delivery || 'داخل دمنهور')}</div>
    </section>
  </main>
  ${footer()}`;
}

function viewCheckout() {
  const lines = cartLines();
  if (!lines.length) { location.hash = '#/cart'; return ''; }
  let total = 0;
  let hasAsk = false;
  lines.forEach(({ l, p }) => { if (p.price != null && p.price !== '') total += p.price * (l.qty || 1); else hasAsk = true; });
  const s = settings();
  return `${header()}
  <main class="wrap">
    <section class="sec" style="padding-top:14px">
      <div class="sec-hd"><h2>بيانات الطلب</h2><a class="more" href="#/cart">رجوع للسلة</a></div>
      <form id="orderForm" novalidate>
        <div class="field">
          <label for="f-name">الاسم</label>
          <input id="f-name" name="name" type="text" autocomplete="name" placeholder="اسمك الكامل">
          <div class="e" data-err="name">اكتبي الاسم (٣ حروف على الأقل)</div>
        </div>
        <div class="field">
          <label for="f-phone">رقم الموبايل</label>
          <input id="f-phone" name="phone" type="tel" inputmode="numeric" autocomplete="tel" placeholder="01xxxxxxxxx" dir="ltr">
          <div class="e" data-err="phone">رقم مصري من ١١ رقم يبدأ بـ 010 أو 011 أو 012 أو 015</div>
        </div>
        <div class="two">
          <div class="field">
            <label for="f-area">المنطقة</label>
            <select id="f-area" name="area">
              <option value="دمنهور">دمنهور</option>
              <option value="خارج دمنهور">خارج دمنهور</option>
            </select>
          </div>
          <div class="field">
            <label for="f-street">العنوان</label>
            <input id="f-street" name="address" type="text" placeholder="الشارع والعلامة">
          </div>
        </div>
        <div class="field">
          <label for="f-note">ملاحظات (اختياري)</label>
          <textarea id="f-note" name="note" placeholder="سن الطفل، اللون المفضل، أو أي حاجة تحبي تقوليها للمحل"></textarea>
        </div>
        <div class="summary">
          ${lines.map(({ l, p }) => `<div class="ln"><span>${esc(p.name)}${l.size ? ' — ' + esc(l.size) : ''} × ${l.qty || 1}</span><span>${p.price != null && p.price !== '' ? esc(egp(p.price * (l.qty || 1))) : '—'}</span></div>`).join('')}
          <div class="ln total"><span>الإجمالي</span><span>${hasAsk ? 'يتأكد مع المحل' : esc(egp(total))}</span></div>
        </div>
        <div style="margin-top:14px">
          <button class="btn btn-coral btn-block" id="submitBtn" type="submit">أكدي الطلب</button>
        </div>
        <div class="muted" style="font-size:11.5px;text-align:center;margin-top:10px">${esc(s.delivery_note || 'هنكلمك على رقمك لتأكيد المقاس والسعر.')}</div>
      </form>
    </section>
  </main>
  ${footer()}`;
}

function viewDone(code) {
  return `${header()}
  <main class="wrap">
    <section class="done">
      <div class="tick">${I.check}</div>
      <h1>وصلنا طلبك</h1>
      <p>طلبك اتسجل باسمك ورقمك. المحل هيكلمك على نفس الرقم لتأكيد المقاس والسعر، وبعدها يتبعتلك.</p>
      <div class="code-lbl">كود الطلب</div>
      <div class="code-box">${esc(code)}</div>
      <p class="muted" style="font-size:12px">احتفظي بالكود ده لو حبيتي تسألي عن الطلب.</p>
      <div style="margin-top:18px"><a class="btn btn-teal" href="#/shop">كمّلي التسوق</a></div>
    </section>
  </main>
  ${footer()}`;
}

/* ---------------- render ---------------- */
function render() {
  const app = $('#app');
  if (state.loading) {
    app.innerHTML = header() + '<main class="wrap"><div class="sec" style="padding-top:20px"><div class="skeleton" style="height:260px;border-radius:26px"></div><div class="grid" style="margin-top:18px">' +
      Array(4).fill('<div class="skeleton" style="height:250px;border-radius:22px"></div>').join('') + '</div></div></main>';
    return;
  }
  if (state.error) {
    app.innerHTML = header() + '<main class="wrap"><div class="empty" style="padding-top:60px"><div class="big">😕</div><p>مش عارفين نحمّل التشكيلة دلوقتي. جرّبي تحديث الصفحة.</p><button class="btn btn-ghost" onclick="location.reload()">تحديث</button></div></main>';
    return;
  }
  const h = location.hash.replace(/^#\/?/, '');
  const parts = h.split('/').filter(Boolean);
  let html = '';
  if (!parts.length) html = viewHome();
  else if (parts[0] === 'shop') html = viewShop(parts[1] ? decodeURIComponent(parts[1]) : 'all');
  else if (parts[0] === 'p') html = viewProduct(decodeURIComponent(parts[1] || ''));
  else if (parts[0] === 'cart') html = viewCart();
  else if (parts[0] === 'checkout') html = viewCheckout();
  else if (parts[0] === 'done') html = viewDone(decodeURIComponent(parts[1] || ''));
  else html = viewHome();
  app.innerHTML = html;
  bind();
  if (!parts.length || parts[0] === 'shop') window.scrollTo({ top: 0 });
  else window.scrollTo({ top: 0 });
}

/* ---------------- events ---------------- */
function bind() {
  const q = $('#q');
  if (q) {
    q.addEventListener('input', () => {
      state.q = q.value;
      const list = $('.grid');
      const all = products();
      const term = q.value.trim().toLowerCase();
      let f = all;
      if (state.cat !== 'all') f = f.filter((p) => p.cat === state.cat);
      if (term) f = f.filter((p) => (p.name + ' ' + (p.descr || '') + ' ' + catName(p.cat)).toLowerCase().includes(term));
      const rl = $('.result-line');
      if (rl) rl.textContent = f.length + ' موديل' + (term ? ' — نتائج البحث' : '');
      const sec = $('.grid');
      if (f.length) {
        if (sec) sec.innerHTML = f.map(cardHTML).join('');
      } else {
        const g = $('.grid');
        if (g) g.outerHTML = '<div class="empty"><div class="big">🔍</div><p>مفيش حاجة بالاسم ده. جرّبي كلمة تانية.</p></div>';
      }
    });
  }

  $$('[data-size]').forEach((b) => b.addEventListener('click', () => {
    state.pdp.size = b.dataset.size;
    $$('[data-size]').forEach((x) => x.classList.toggle('on', x === b));
  }));

  $$('[data-q]').forEach((b) => b.addEventListener('click', () => {
    const d = Number(b.dataset.q);
    state.pdp.qty = Math.max(1, Math.min(20, state.pdp.qty + d));
    const n = $('#qtyN');
    if (n) n.textContent = state.pdp.qty;
    const p = productById(location.hash.split('/')[2] ? decodeURIComponent(location.hash.split('/')[2]) : '');
    const tot = $('.pdp-bar .tot b');
    if (p && tot) tot.textContent = p.price != null && p.price !== '' ? egp(p.price * state.pdp.qty) : 'يتأكد مع المحل';
  }));

  const add = $('#addToCart');
  if (add) add.addEventListener('click', () => {
    const id = decodeURIComponent(location.hash.split('/')[2] || '');
    const p = productById(id);
    if (!p) return;
    const size = state.pdp.size || (sizesOf(p)[0] || SIZES_HINT);
    const qty = state.pdp.qty || 1;
    const ex = state.cart.find((l) => l.id === id && l.size === size);
    if (ex) ex.qty = Math.min(20, (ex.qty || 1) + qty);
    else state.cart.push({ id, size, qty });
    saveCart();
    state.pdp.qty = 1;
    toast('اتضاف للسلة ✓');
    render();
  });

  $$('[data-cq]').forEach((b) => b.addEventListener('click', () => {
    const i = Number(b.dataset.i);
    const d = Number(b.dataset.cq);
    const l = state.cart[i];
    if (!l) return;
    l.qty = Math.max(1, Math.min(20, (l.qty || 1) + d));
    saveCart();
    render();
  }));

  $$('[data-rm]').forEach((b) => b.addEventListener('click', () => {
    state.cart.splice(Number(b.dataset.rm), 1);
    saveCart();
    render();
    toast('اتحذف من السلة');
  }));

  const form = $('#orderForm');
  if (form) form.addEventListener('submit', submitOrder);
}

async function submitOrder(e) {
  e.preventDefault();
  const f = e.target;
  const name = f.name.value.trim();
  const phone = f.phone.value.replace(/[\s-]/g, '').trim();
  const area = f.area.value;
  const address = f.address.value.trim();
  const note = f.note.value.trim();
  let ok = true;
  const setErr = (k, on) => {
    const inp = f.querySelector('[name="' + k + '"]');
    const err = f.querySelector('[data-err="' + k + '"]');
    if (inp) inp.classList.toggle('err', on);
    if (err) err.classList.toggle('on', on);
    if (on) ok = false;
  };
  setErr('name', name.length < 3);
  setErr('phone', !/^01[0125][0-9]{8}$/.test(phone));
  if (!ok) { toast('راجعي البيانات المطلوبة'); return; }

  const btn = $('#submitBtn');
  btn.disabled = true;
  btn.textContent = 'بيتبعت…';
  const items = state.cart.map((l) => {
    const p = productById(l.id) || {};
    return { id: l.id, name: p.name || '', size: l.size || '', qty: l.qty || 1 };
  });
  try {
    const res = await rpc('nano_create_order', {
      p_name: name,
      p_phone: phone,
      p_area: area,
      p_address: address,
      p_note: note,
      p_items: items,
    });
    if (!res || !res.ok) throw new Error((res && res.error) || 'failed');
    state.cart = [];
    saveCart();
    location.hash = '#/done/' + encodeURIComponent(res.code);
  } catch (err) {
    btn.disabled = false;
    btn.textContent = 'أكدي الطلب';
    toast(err && /limit/.test(String(err.message)) ? 'في محاولات كتير من الرقم ده — جرّبي بعد شوية' : 'مش عارفين نسجل الطلب دلوقتي — جرّبي تاني');
  }
}

/* ---------------- boot ---------------- */
async function boot() {
  try {
    const data = await rpc('nano_catalog', {});
    state.catalog = data || { products: [], categories: [], settings: {} };
    state.loading = false;
  } catch (err) {
    state.error = true;
    state.loading = false;
  }
  render();
}

window.addEventListener('hashchange', () => { state.q = ''; render(); });
document.addEventListener('DOMContentLoaded', boot);
if (document.readyState !== 'loading') boot();
