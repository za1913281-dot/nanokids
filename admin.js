/* ============================================================
   نانو — لوحة الإدارة (ملف مستقل)
   ============================================================ */
'use strict';

const CFG = Object.assign({ supabaseUrl: '', supabaseKey: '' }, window.NANO_CONFIG || {});
const PASS_KEY = 'nano_admin_hash';

const A = { hash: sessionStorage.getItem(PASS_KEY) || '', tab: 'orders', orders: [], products: [], settings: {}, cats: [], poll: null, editing: null };

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const egp = (n) => Number(n || 0).toLocaleString('ar-EG') + ' جنيه';

function toast(msg, ms = 2200) {
  const box = $('#toast');
  box.innerHTML = '<span>' + esc(msg) + '</span>';
  clearTimeout(toast._t);
  toast._t = setTimeout(() => { box.innerHTML = ''; }, ms);
}

async function sha256(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
}

function api(path, opts) {
  const base = CFG.supabaseUrl.replace(/\/$/, '');
  const o = Object.assign({
    headers: { apikey: CFG.supabaseKey, Authorization: 'Bearer ' + CFG.supabaseKey, 'Content-Type': 'application/json' },
  }, opts || {});
  return fetch(base + path, o).then((r) => {
    if (!r.ok) return r.text().then((t) => { throw new Error('api ' + r.status + ' ' + t.slice(0, 160)); });
    return r.text().then((t) => (t ? JSON.parse(t) : null));
  });
}
const rpc = (fn, args) => api('/rest/v1/rpc/' + fn, { method: 'POST', body: JSON.stringify(args || {}) });

/* ---------------- lock ---------------- */
function lockHTML(msg) {
  return `<div class="lock">
    <h1>لوحة الإدارة</h1>
    <p>ادخل كود الإدارة</p>
    <input id="code" type="password" inputmode="text" autocomplete="current-password" placeholder="••••••">
    <div class="err" id="lockErr">${esc(msg || '')}</div>
    <button class="btn btn-primary btn-block" id="go">دخول</button>
  </div>`;
}

function bindLock() {
  const go = $('#go');
  if (!go) return;
  const submit = async () => {
    const code = ($('#code').value || '').trim();
    if (!code) return;
    go.disabled = true;
    go.textContent = 'بنتأكد…';
    try {
      const h = await sha256(code);
      const r = await rpc('nano_admin_check', { p_hash: h });
      if (r && r.ok) {
        A.hash = h;
        sessionStorage.setItem(PASS_KEY, h);
        await loadAll();
        render();
        startPoll();
        return;
      }
      $('#lockErr').textContent = (r && r.locked) ? 'محاولات كتير — استني ربع ساعة' : 'الكود غلط';
    } catch (e) {
      $('#lockErr').textContent = 'مشكلة في الاتصال';
    }
    go.disabled = false;
    go.textContent = 'دخول';
  };
  go.addEventListener('click', submit);
  $('#code').addEventListener('keydown', (e) => { if (e.key === 'Enter') submit(); });
}

/* ---------------- data ---------------- */
async function loadOrders() {
  const r = await rpc('nano_admin_orders', { p_hash: A.hash });
  if (r && r.ok) { A.orders = r.orders || []; return true; }
  return false;
}
async function loadCatalog() {
  const r = await rpc('nano_admin_catalog', { p_hash: A.hash });
  if (r && r.ok) {
    A.products = r.products || [];
    A.settings = r.settings || {};
    A.cats = r.categories || [];
    return true;
  }
  return false;
}
async function loadAll() {
  const ok = await loadOrders();
  if (!ok) { A.hash = ''; sessionStorage.removeItem(PASS_KEY); return; }
  await loadCatalog();
}

/* ---------------- views ---------------- */
const STATUS = {
  new: ['جديد', 'new'],
  confirmed: ['اتأكد', 'confirmed'],
  delivered: ['اتسلّم', 'delivered'],
  cancelled: ['ملغي', 'cancelled'],
};

function orderCard(o) {
  const st = STATUS[o.status] || STATUS.new;
  const lines = (o.items || []).map((l) => '• ' + esc(l.name) + (l.size ? ' — مقاس ' + esc(l.size) : '') + (l.qty > 1 ? ' × ' + l.qty : '')).join('<br>');
  const phone = String(o.phone || '').replace(/\D/g, '');
  const wa = phone ? 'https://wa.me/2' + phone : '';
  const msg = encodeURIComponent(
    'أهلاً ' + (o.customer_name || '') + ' 👋\nوصلنا طلبك من موقع نانو (كود ' + o.code + ').\n' +
    (o.items || []).map((l) => '- ' + l.name + (l.size ? ' / مقاس ' + l.size : '')).join('\n') +
    '\nنأكد معاك المقاس والسعر إن شاء الله.'
  );
  return `<div class="ord ${o.status === 'new' ? 'new' : ''}">
    <div class="hd"><span class="code" dir="ltr">${esc(o.code)}</span><span class="st ${st[1]}">${st[0]}</span></div>
    <div class="kv">
      <b>${esc(o.customer_name)}</b> · <span dir="ltr">${esc(o.phone)}</span><br>
      ${o.area ? esc(o.area) : ''}${o.address ? ' — ' + esc(o.address) : ''}${o.area || o.address ? '<br>' : ''}
      ${o.note ? 'ملاحظات: ' + esc(o.note) + '<br>' : ''}
      <span style="color:var(--muted);font-size:11px">${esc(String(o.created_at || '').replace('T', ' ').slice(0, 16))}</span>
    </div>
    <div class="items">${lines || '—'}</div>
    <div class="acts">
      ${phone ? `<a class="call" href="tel:${phone}">اتصل بالعميل</a>` : ''}
      ${wa ? `<a class="wa" href="${wa}?text=${msg}" target="_blank" rel="noopener">واتساب</a>` : ''}
      ${o.status !== 'confirmed' ? `<button class="small" data-st="confirmed" data-id="${esc(o.id)}">اتأكد</button>` : ''}
      ${o.status !== 'delivered' ? `<button class="small" data-st="delivered" data-id="${esc(o.id)}">اتسلّم</button>` : ''}
      ${o.status !== 'cancelled' ? `<button class="small" data-st="cancelled" data-id="${esc(o.id)}">ملغي</button>` : ''}
    </div>
  </div>`;
}

function viewOrders() {
  if (!A.orders.length) return '<div class="empty">مفيش طلبات لسه. أي طلب جديد من الموقع هيظهر هنا فورًا.</div>';
  const newN = A.orders.filter((o) => o.status === 'new').length;
  return `<div class="sum"><span>${A.orders.length} طلب</span><span>${newN} جديد</span></div>` + A.orders.map(orderCard).join('');
}

function viewProducts() {
  return `<div class="pf">
    <div class="sec-t">الموديلات (${A.products.length})</div>
    ${A.products.map((p) => `<div class="prow">
      <img class="thumb" src="${esc(p.image)}" alt="">
      <div class="nm">${esc(p.name)}<div class="sub">${esc(p.cat)} · ${p.price != null ? egp(p.price) : esc(p.price_note || 'سعر بالواتساب')}${p.active ? '' : ' · مخفي'}</div></div>
      <button data-edit="${esc(p.id)}">تعديل</button>
    </div>`).join('')}
    <div style="margin-top:12px"><button class="btn btn-ghost btn-block" id="newProd">+ إضافة موديل</button></div>
  </div>` + (A.editing !== null ? editForm(A.products.find((p) => p.id === A.editing) || null) : '');
}

function editForm(p) {
  return `<div class="pf" id="editBox">
    <div class="sec-t">${p ? 'تعديل: ' + esc(p.name) : 'موديل جديد'}</div>
    <input type="hidden" id="e-id" value="${esc(p ? p.id : '')}">
    <label>الاسم</label><input id="e-name" value="${esc(p ? p.name : '')}">
    <label>القسم</label>
    <select id="e-cat">${A.cats.map((c) => `<option value="${esc(c.key)}" ${p && p.cat === c.key ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select>
    <label>السعر بالجنيه (سيبه فاضي لو السعر بيتحدد مع العميل)</label><input id="e-price" type="number" inputmode="numeric" value="${p && p.price != null ? esc(p.price) : ''}">
    <label>نص السعر لما مفيش رقم</label><input id="e-pricenote" value="${esc(p ? (p.price_note || '') : 'السعر يتحدد على واتساب')}">
    <label>المقاسات (بفاصلة)</label><input id="e-sizes" value="${esc(p ? (p.sizes || []).join(', ') : '2, 4, 6, 8')}">
    <label>الوصف</label><textarea id="e-desc">${esc(p ? p.descr || '' : '')}</textarea>
    <label>رابط الصورة</label><input id="e-image" value="${esc(p ? p.image : 'assets/p/')}" dir="ltr">
    <div class="row2">
      <div><label>الترتيب</label><input id="e-sort" type="number" value="${esc(p ? p.sort : 100)}"></div>
      <div><label>ظاهر في المتجر؟</label><select id="e-active"><option value="1" ${!p || p.active ? 'selected' : ''}>ظاهر</option><option value="0" ${p && !p.active ? 'selected' : ''}>مخفي</option></select></div>
    </div>
    <div style="display:flex;gap:8px;margin-top:4px">
      <button class="btn btn-primary" id="e-save" style="flex:1">حفظ</button>
      <button class="btn btn-ghost" id="e-cancel" style="flex:1">إلغاء</button>
    </div>
  </div>`;
}

function viewSettings() {
  const s = A.settings;
  return `<div class="pf">
    <div class="sec-t">بيانات المحل</div>
    <label>اسم المحل</label><input id="s-name" value="${esc(s.name || '')}">
    <label>الوصف المختصر</label><input id="s-tagline" value="${esc(s.tagline || '')}">
    <label>التليفون</label><input id="s-phone" value="${esc(s.phone || '')}" dir="ltr">
    <label>العنوان</label><input id="s-address" value="${esc(s.address || '')}">
    <label>المواعيد</label><input id="s-hours" value="${esc(s.hours || '')}">
    <label>رابط فيسبوك</label><input id="s-facebook" value="${esc(s.facebook || '')}" dir="ltr">
    <label>التوصيل</label><input id="s-delivery" value="${esc(s.delivery || '')}">
    <label>عنوان الهيرو</label><input id="s-hero_title" value="${esc(s.hero_title || '')}">
    <label>وصف الهيرو</label><input id="s-hero_sub" value="${esc(s.hero_sub || '')}">
    <label>نبذة عن المحل</label><textarea id="s-about">${esc(s.about || '')}</textarea>
    <button class="btn btn-primary btn-block" id="s-save">حفظ الإعدادات</button>
  </div>
  <div class="pf">
    <div class="sec-t">تغيير كود الدخول</div>
    <div class="mini">اكتب الكود الحالي، ثم كود جديد من 6 إلى 32 حرفًا أو رقم، وأكّده. الكود الجديد مش بيتحفظ في أي مكان غير عندك — سجّله.</div>
    <label for="code-current">الكود الحالي</label><input id="code-current" type="password" autocomplete="current-password" minlength="6" maxlength="32">
    <label for="code-new">الكود الجديد</label><input id="code-new" type="password" autocomplete="new-password" minlength="6" maxlength="32">
    <label for="code-confirm">تأكيد الكود الجديد</label><input id="code-confirm" type="password" autocomplete="new-password" minlength="6" maxlength="32">
    <div class="mini" id="code-msg" aria-live="polite"></div>
    <button class="btn btn-primary btn-block" id="code-save">حفظ الكود الجديد</button>
  </div>`;
}

function render() {
  const box = $('#adm');
  if (!A.hash) { box.innerHTML = lockHTML(''); bindLock(); return; }
  const tabs = `<div class="tabs">
    <button data-tab="orders" class="${A.tab === 'orders' ? 'on' : ''}">الطلبات (${A.orders.length})</button>
    <button data-tab="products" class="${A.tab === 'products' ? 'on' : ''}">الموديلات</button>
    <button data-tab="settings" class="${A.tab === 'settings' ? 'on' : ''}">الإعدادات</button>
  </div>`;
  let body = '';
  if (A.tab === 'orders') body = viewOrders();
  else if (A.tab === 'products') body = viewProducts();
  else body = viewSettings();
  box.innerHTML = `<h1>لوحة الإدارة</h1>${tabs}${body}
    <div style="text-align:center;margin-top:18px"><button id="logout" style="font-size:12px;color:var(--muted)">خروج</button></div>`;
  bind();
}

function bind() {
  const lo = $('#logout');
  if (lo) lo.addEventListener('click', () => {
    A.hash = '';
    sessionStorage.removeItem(PASS_KEY);
    if (A.poll) { clearInterval(A.poll); A.poll = null; }
    render();
  });
  $$('[data-tab]').forEach((b) => b.addEventListener('click', () => { A.tab = b.dataset.tab; A.editing = null; render(); }));
  $$('[data-st]').forEach((b) => b.addEventListener('click', async () => {
    b.disabled = true;
    const r = await rpc('nano_admin_set_status', { p_hash: A.hash, p_id: b.dataset.id, p_status: b.dataset.st });
    if (r && r.ok) { await loadOrders(); render(); toast('اتحدث'); } else { b.disabled = false; toast('حصلت مشكلة'); }
  }));
  $$('[data-edit]').forEach((b) => b.addEventListener('click', () => { A.editing = b.dataset.edit; render(); const e = $('#editBox'); if (e) e.scrollIntoView({ behavior: 'smooth' }); }));
  const np = $('#newProd');
  if (np) np.addEventListener('click', () => { A.editing = ''; render(); const e = $('#editBox'); if (e) e.scrollIntoView({ behavior: 'smooth' }); });
  const cancel = $('#e-cancel');
  if (cancel) cancel.addEventListener('click', () => { A.editing = null; render(); });
  const save = $('#e-save');
  if (save) save.addEventListener('click', async () => {
    const id = $('#e-id').value || null;
    const priceRaw = $('#e-price').value.trim();
    const p = {
      id: id,
      name: $('#e-name').value.trim(),
      cat: $('#e-cat').value,
      price: priceRaw === '' ? null : Number(priceRaw),
      price_note: $('#e-pricenote').value.trim(),
      sizes: $('#e-sizes').value.split(',').map((s) => s.trim()).filter(Boolean),
      descr: $('#e-desc').value.trim(),
      image: $('#e-image').value.trim(),
      sort: Number($('#e-sort').value) || 100,
      active: $('#e-active').value === '1',
    };
    if (!p.name || !p.image) { toast('الاسم والصورة مطلوبين'); return; }
    save.disabled = true;
    const r = await rpc('nano_admin_save_product', { p_hash: A.hash, p });
    save.disabled = false;
    if (r && r.ok) { A.editing = null; await loadCatalog(); render(); toast('اتحفظ'); } else toast('حصلت مشكلة');
  });
  const ssave = $('#s-save');
  if (ssave) ssave.addEventListener('click', async () => {
    const s = Object.assign({}, A.settings);
    ['name', 'tagline', 'phone', 'address', 'hours', 'facebook', 'delivery', 'hero_title', 'hero_sub', 'about'].forEach((k) => {
      const el = $('#s-' + k);
      if (el) s[k] = el.value.trim();
    });
    ssave.disabled = true;
    const r = await rpc('nano_admin_save_settings', { p_hash: A.hash, p: s });
    ssave.disabled = false;
    if (r && r.ok) { await loadCatalog(); toast('اتحفظ'); } else toast('حصلت مشكلة');
  });
  const codeSave = $('#code-save');
  if (codeSave) codeSave.addEventListener('click', async () => {
    const current = ($('#code-current').value || '').trim();
    const next = ($('#code-new').value || '').trim();
    const confirm = ($('#code-confirm').value || '').trim();
    const msg = $('#code-msg');
    msg.textContent = '';
    if (!current || !next || !confirm) { msg.textContent = 'اكتب الكود الحالي والجديد وأكّده.'; return; }
    if (next.length < 6 || next.length > 32) { msg.textContent = 'الكود الجديد لازم يكون من 6 إلى 32 حرفًا أو رقم.'; return; }
    if (next !== confirm) { msg.textContent = 'تأكيد الكود الجديد غير مطابق.'; return; }
    if (next === current) { msg.textContent = 'اختار كود جديد مختلف عن الحالي.'; return; }
    codeSave.disabled = true;
    try {
      const nextHash = await sha256(next);
      const r = await rpc('nano_admin_change_code', { p_current_hash: await sha256(current), p_new_hash: nextHash });
      if (r && r.ok) {
        A.hash = nextHash;
        sessionStorage.setItem(PASS_KEY, nextHash);
        $('#code-current').value = '';
        $('#code-new').value = '';
        $('#code-confirm').value = '';
        msg.textContent = 'تم تغيير كود الدخول. احتفظ بالكود الجديد.';
        toast('اتغير كود الدخول');
      } else {
        msg.textContent = (r && r.locked) ? 'محاولات كتير — استني شوية.' : 'الكود الحالي غير صحيح، ولم يتغير الكود.';
      }
    } catch (e) {
      msg.textContent = 'تعذر تأكيد التغيير بسبب مشكلة اتصال.';
    } finally {
      codeSave.disabled = false;
    }
  });
}

function startPoll() {
  if (A.poll) clearInterval(A.poll);
  A.poll = setInterval(async () => {
    if (!A.hash || A.tab !== 'orders') return;
    const before = A.orders.length + ':' + A.orders.map((o) => o.status).join('');
    const ok = await loadOrders();
    if (!ok) return;
    const after = A.orders.length + ':' + A.orders.map((o) => o.status).join('');
    if (before !== after) render();
  }, 7000);
}

/* ---------------- boot ---------------- */
(async function boot() {
  if (!CFG.supabaseUrl) { $('#adm').innerHTML = '<div class="lock"><h1>مفيش اتصال</h1></div>'; return; }
  if (A.hash) {
    await loadAll();
    render();
    startPoll();
  } else {
    render();
  }
})();
