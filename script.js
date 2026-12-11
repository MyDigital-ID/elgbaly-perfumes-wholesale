(() => {
'use strict';
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const I = p => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${p}</svg>`;
const ICON = {
  men: I('<circle cx="10" cy="14" r="5"/><path d="M14 10l6-6M15 4h5v5"/>'),
  women: I('<circle cx="12" cy="9" r="5"/><path d="M12 14v8M9 18h6"/>'),
  blends: I('<path d="M10 3h4M11 3v6l-5 9a2 2 0 0 0 1.8 3h8.4a2 2 0 0 0 1.8-3l-5-9V3"/><path d="M8.5 15h7"/>'),
  bodysplash: I('<rect x="7" y="10" width="8" height="11" rx="2"/><path d="M9 10V6h4v4M13 6h3M19 4l1.5-1M19 7h2.5M19 10l1.5 1"/>'),
  cosmetics: I('<path d="M8 21h8v-6H8z"/><path d="M9 15V10h6v5"/><path d="M10 10l1-6h2l1 6"/>'),
  devices: I('<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>'),
  watches: I('<circle cx="12" cy="12" r="5"/><path d="M12 9.5V12l1.8 1M9 7l.6-4h4.8L15 7M9 17l.6 4h4.8l.6-4"/>'),
  other: I('<path d="M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z"/>')
};
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const norm = s => String(s ?? '').replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).trim().toLowerCase();
const money = n => Number(n).toLocaleString('en-US') + ' ج.م';
const toast = m => { const t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('on'), 2400); };

let DB = null, CART = [], replacing = null, editing = null, CUR = { sec: null, tier: null };
try { CART = JSON.parse(localStorage.getItem('jbw_cart_v2') || '[]'); } catch (e) { CART = []; }
const saveCart = () => { try { localStorage.setItem('jbw_cart_v2', JSON.stringify(CART)); } catch (e) {} updateBadge(); };

/* ---------- الخلفية: غامق / فاتح ---------- */
function applyTheme(t, save) {
  const light = t === 'light';
  document.documentElement.setAttribute('data-theme', light ? 'light' : 'dark');
  $$('.theme button').forEach(b => { const on = b.dataset.th === (light ? 'light' : 'dark'); b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
  const m = document.querySelector('meta[name="theme-color"]'); if (m) m.content = light ? '#f6d3dd' : '#050f2e';
  if (save) { try { localStorage.setItem('jb_theme', light ? 'light' : 'dark'); } catch (e) {} }
}
document.addEventListener('click', e => { const b = e.target.closest('.theme [data-th]'); if (b) applyTheme(b.dataset.th, true); });
applyTheme(document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark', false);

/* ---------- الأقسام والجودات ---------- */
const secs = () => DB.settings.sections;
const secById = id => secs().find(s => s.id === id);
const visSecs = () => secs().filter(s => !s.hidden);
const visTiers = () => DB.settings.tiers.filter(t => !t.hidden);
const tierById = id => DB.settings.tiers.find(t => t.id === id);
const tierName = id => (tierById(id) || {}).name || '';
const secIcon = s => ICON[s.id] || ICON.other;
const byId = id => DB.products.find(p => p.id === id);
const visible = () => DB.products.filter(p => {
  if (p.hidden) return false;
  if (p.sec) { const s = secById(p.sec); if (!s || s.hidden) return false; }
  if (p.tier) { const t = tierById(p.tier); if (!t || t.hidden) return false; }
  return true;
});
// المنتج غير المصنف يظهر في أقسام العطور (كما كان) ولا يظهر في الأقسام ذات السعر الواحد
const inSec = (p, sec) => p.sec === sec.id || (p.sec == null && sec.mode !== 'simple');
const scopeSec = sec => visible().filter(p => inSec(p, sec));
const listFor = (sec, tier) => scopeSec(sec).filter(p => sec.mode !== 'tiers' || !tier || !p.tier || p.tier === tier);
const FALLBACK = { mode: 'sizes', sizes: [], name: '', id: '' };
function secOf(p, ctx) {
  if (p.sec) return secById(p.sec) || FALLBACK;
  return ctx || visSecs().find(s => s.mode === 'tiers') || visSecs().find(s => s.mode !== 'simple') || FALLBACK;
}

/* ---------- الأحجام والأسعار ---------- */
const pr0 = v => (v != null && v !== '' && Number(v) > 0) ? Number(v) : null;
// الحجم غير المفعّل من لوحة التحكم لا يظهر للعميل نهائياً
function sizesOf(p, k, sec) {
  if (sec.mode === 'simple') return [{ ml: 0, on: true, price: pr0(p.price) }];
  return (sec.sizes || []).map(s => {
    const o = (p.over || {})[s.ml] || {};
    const price = pr0((o.price && o.price[k] != null) ? o.price[k] : (s.price ? s.price[k] : null));
    const qa = (o.q && o.q[k] != null) ? o.q[k] : (s.q && s.q[k] != null ? s.q[k] : true);
    return { ml: s.ml, on: (o.on != null ? o.on : s.on) && qa, price };
  }).filter(s => s.on);
}
const priceOf = (p, ml, k, sec) => { const s = sizesOf(p, k, sec).find(x => x.ml === ml); return s ? s.price : null; };
function minPrice(p, k, sec) {
  const keys = k ? [k] : (sec.mode === 'tiers' ? (p.tier ? [p.tier] : visTiers().map(t => t.id)) : ['std']);
  const v = keys.flatMap(x => sizesOf(p, x, sec).map(s => s.price)).filter(x => x != null);
  return v.length ? Math.min(...v) : null;
}
const notesHtml = p => (p.notes && String(p.notes).trim() && p.notesShow !== false) ? `<div class="notes"><b>النوتات العطرية</b><p>${esc(String(p.notes).trim()).replace(/\n/g, '<br>')}</p></div>` : '';
const dispName = p => /^\d+$/.test(String(p.name)) ? 'عطر رقم ' + p.name : p.name;

async function load() {
  try {
    DB = await (await fetch('site-data.json?t=' + Date.now(), { cache: 'no-store' })).json();
    JB.migrate(DB);
  } catch (e) { $('#app').insertAdjacentHTML('afterbegin', '<p class="empty">تعذر تحميل البيانات. تأكد من الاتصال بالإنترنت وأعد المحاولة.</p>'); return; }
  const s = DB.settings;
  $('#lnkCall').href = 'tel:+' + s.phone; $('#lnkWa').href = 'https://wa.me/' + s.phone;
  $('#lnkFb').href = s.facebook; $('#lnkMap').href = s.map;
  $('#sideAddr').textContent = s.address + ' — ' + s.phoneDisplay; $('#footAddr').textContent = s.address;
  CART = CART.filter(it => it.t === 'offer' || byId(it.pid)); saveCart();
  route();
}

/* ---------- Coverflow ---------- */
const cfTimers = [];
function coverflow(host, items, opt = {}) {
  host.innerHTML = '';
  if (!items.length) return;
  const els = items.map((it, i) => {
    const d = document.createElement('div');
    d.className = 'cf-item';
    d.innerHTML = `<img src="${esc(it.img)}" alt="" draggable="false" loading="${i < 4 ? 'eager' : 'lazy'}"><div class="cap">${it.cap}</div>`;
    host.appendChild(d); return d;
  });
  let a = 0, sx = 0, dx = 0, drag = false, moved = false, last = 0, cap = false;
  const SP = () => Math.max(84, Math.min((host.clientWidth || 360) * 0.34, 150));
  function paint(off = 0) {
    const sp = SP();
    els.forEach((e, i) => {
      const d = i - a + off, ad = Math.abs(d);
      if (ad > 2.7) { e.style.opacity = 0; e.style.pointerEvents = 'none'; e.style.transform = `translateX(${d * sp}px) scale(.6)`; return; }
      e.style.opacity = String(Math.max(0, 1 - ad * 0.18));
      e.style.pointerEvents = 'auto';
      e.style.zIndex = String(100 - Math.round(ad * 10));
      e.style.transform = `translateX(${d * sp}px) translateZ(${-ad * 110}px) rotateY(${Math.max(-1, Math.min(1, d)) * -42}deg) scale(${1 - Math.min(ad, 2) * 0.06})`;
      e.style.filter = ad < 0.5 ? 'none' : `brightness(${1 - Math.min(ad, 2) * 0.22})`;
    });
  }
  const clamp = v => Math.max(0, Math.min(els.length - 1, v));
  host.onpointerdown = e => { drag = true; moved = false; cap = false; sx = e.clientX; dx = 0; last = Date.now(); host.classList.add('drag'); };
  host.onpointermove = e => { if (!drag) return; dx = e.clientX - sx; if (Math.abs(dx) > 6) { moved = true; if (!cap) { cap = true; try { host.setPointerCapture(e.pointerId); } catch (_) {} } } paint(dx / SP()); };
  const end = () => { if (!drag) return; drag = false; host.classList.remove('drag'); a = clamp(a - Math.round(dx / SP())); dx = 0; last = Date.now(); paint(); };
  host.onpointerup = end; host.onpointercancel = end;
  els.forEach((e, i) => e.addEventListener('click', () => {
    if (moved) { moved = false; return; }
    last = Date.now();
    if (i === a) opt.onTap && opt.onTap(items[i]); else { a = i; paint(); }
  }));
  paint();
  if (opt.auto && els.length > 1) cfTimers.push(setInterval(() => { if (!drag && Date.now() - last > 6000 && host.offsetParent) { a = (a + 1) % els.length; paint(); } }, opt.auto));
}

/* ---------- الشاشات ---------- */
const views = { home: $('#v-home'), cat: $('#v-cat'), list: $('#v-list') };
function show(name) { Object.entries(views).forEach(([k, v]) => v.hidden = k !== name); }
function setTop() {
  $('#top').classList.toggle('solid', !views.home.hidden ? scrollY > innerWidth * 0.5 : true);
  $('#toTop').hidden = scrollY < 500;
  $('#backBtn').hidden = BACK === null;
}
let BACK = null;
$('#toTop').addEventListener('click', () => scrollTo({ top: 0, behavior: 'smooth' }));
$('#backBtn').addEventListener('click', () => { if (BACK !== null) location.hash = BACK; });
$('#homeBtn').addEventListener('click', e => {
  e.preventDefault(); closeAll(); clearReplace();
  if (location.hash && location.hash !== '#') location.hash = ''; else scrollTo({ top: 0, behavior: 'smooth' });
});
addEventListener('scroll', setTop, { passive: true });

const frame = (href, img, title, icon, sub) => `<a class="frame" href="${href}">${img ? `<img src="${esc(img)}" alt="" loading="lazy">` : `<span class="ph">${icon}</span>`}<span class="ic">${icon}</span><span class="t">${esc(title)}${sub ? `<small>${sub}</small>` : ''}</span><span class="ch">‹</span></a>`;
const card = (p, k, ctx) => {
  const sec = secOf(p, ctx), mp = minPrice(p, k, sec);
  const txt = mp != null ? (sec.mode === 'simple' ? money(mp) : 'يبدأ من ' + money(mp)) + ' للقطعة' : 'السعر عند التأكيد';
  return `<button class="card" data-id="${p.id}" data-s="${esc(ctx ? ctx.id : '')}" ${k ? `data-k="${esc(k)}"` : ''}><img src="${esc(p.img)}" alt="" loading="lazy" decoding="async"><div class="n">${esc(p.name)}</div><div class="p">${txt}</div></button>`;
};
const hdrHtml = (el, sec) => {
  const on = sec && sec.hdr && sec.showHdr !== false;
  el.hidden = !on; el.innerHTML = on ? `<img src="${esc(sec.hdr)}" alt="${esc(sec.name)}">` : '';
};

function renderHome() {
  cfTimers.splice(0).forEach(clearInterval);
  const best = visible().filter(p => p.best).slice(0, 6);
  $('#bestSec').hidden = !best.length;
  coverflow($('#cfBest'), best.map(p => ({ img: p.img, cap: esc(p.name), id: p.id })), { auto: 3800, onTap: it => openProduct(byId(it.id), null, null) });
  const vt = visTiers();
  $('#tiersStrip').hidden = !vt.length;
  $('#tiersStrip').innerHTML = vt.map(t => `<span>${esc(t.name)}</span>`).join('<i></i>');
  $('#catFrames').innerHTML = visSecs().map(s => frame('#s/' + encodeURIComponent(s.id), s.img, s.name, secIcon(s), s.id === 'blends' ? 'عبوات الجبالي' : '')).join('');
  const offs = (DB.offers || []).filter(o => o.visible);
  $('#offSec').hidden = !offs.length;
  coverflow($('#cfOff'), offs.map(o => ({ img: o.img, cap: `<span>${esc(o.text)}</span>`, o })), { onTap: it => openOffer(it.o) });
  $('#sideSecs').innerHTML = visSecs().map(s => `<a href="#s/${encodeURIComponent(s.id)}" data-nav>${esc(s.name)}</a>`).join('');
}

function route() {
  if (!DB) return;
  closeAll(); BACK = null; CUR = { sec: null, tier: null };
  const [t, a0, b0] = location.hash.replace(/^#/, '').split('/');
  const a = a0 ? decodeURIComponent(a0) : '', b = b0 ? decodeURIComponent(b0) : '';
  clearSearch();
  const sec = a ? secById(a) : null, usable = sec && !sec.hidden;
  if (t === 's' && usable && sec.mode === 'tiers') {
    CUR = { sec, tier: null };
    show('cat'); $('#catTitle').textContent = sec.name; hdrHtml($('#catHdr'), sec);
    const vt = visTiers();
    $('#tierBtns').innerHTML = vt.map(x => `<a class="tbtn" href="#l/${encodeURIComponent(sec.id)}/${encodeURIComponent(x.id)}"><span>${esc(x.name)}</span></a>`).join('');
    $('#catGrid').innerHTML = vt.length ? '' : '<p class="empty" style="grid-column:1/-1">لا توجد اختيارات متاحة حالياً.</p>';
    BACK = ''; scrollTo(0, 0);
  } else if (t === 's' && usable) {
    CUR = { sec, tier: null };
    show('list'); $('#listTitle').textContent = sec.name; hdrHtml($('#listHdr'), sec);
    drawList(sec, null); BACK = ''; scrollTo(0, 0);
  } else if (t === 'l' && usable && sec.mode === 'tiers' && tierById(b) && !tierById(b).hidden) {
    CUR = { sec, tier: b };
    show('list'); $('#listTitle').textContent = sec.name + ' — ' + tierName(b); hdrHtml($('#listHdr'), sec);
    drawList(sec, b); BACK = '#s/' + encodeURIComponent(sec.id); scrollTo(0, 0);
  } else {
    show('home'); renderHome();
    if (t) scrollTo(0, 0);
  }
  setTop();
}
function drawList(sec, tier) {
  const list = listFor(sec, tier);
  $('#listGrid').innerHTML = list.length ? list.map(p => card(p, tier, sec)).join('') : '<p class="empty" style="grid-column:1/-1">لا توجد منتجات في هذا القسم حالياً.</p>';
}
addEventListener('hashchange', route);

/* ---------- البحث (في الرئيسية وداخل كل قسم) ---------- */
const SV = {
  home: { inp: '#q', res: '#searchRes', blocks: '#homeBlocks', scope: () => visible() },
  cat: { inp: '#qc', res: '#catRes', blocks: '#catBlocks', scope: () => scopeSec(CUR.sec) },
  list: { inp: '#ql', res: '#listRes', blocks: '#listBlocks', scope: () => listFor(CUR.sec, CUR.tier) }
};
function searchRender(name) {
  const v = SV[name], q = norm($(v.inp).value), res = $(v.res);
  if (!q || (name !== 'home' && !CUR.sec)) { res.hidden = true; res.innerHTML = ''; $(v.blocks).hidden = false; return; }
  const list = v.scope().filter(p => norm(p.name).includes(q) || String(p.id) === q);
  $(v.blocks).hidden = true; res.hidden = false;
  res.innerHTML = list.length ? `<div class="grid">${list.map(p => card(p, name === 'list' ? CUR.tier : null, CUR.sec)).join('')}</div>` : '<p class="empty">لا توجد نتيجة. جرّب رقم العطر أو جزءاً من اسمه.</p>';
}
function clearSearch() { Object.keys(SV).forEach(n => { $(SV[n].inp).value = ''; searchRender(n); }); }
Object.keys(SV).forEach(n => { let t; $(SV[n].inp).addEventListener('input', () => { clearTimeout(t); t = setTimeout(() => searchRender(n), 180); }); });
document.addEventListener('click', e => {
  const c = e.target.closest('.card');
  if (c) openProduct(byId(+c.dataset.id), c.dataset.k || null, c.dataset.s ? secById(c.dataset.s) : null);
});

/* ---------- النوافذ ---------- */
const scrim = $('#scrim');
function openLayer(el) { closeAll(); el.classList.add('on'); scrim.classList.add('on'); document.body.classList.add('lock'); }
function closeAll() { editing = null; ['#side', '#pm', '#cart'].forEach(s => $(s).classList.remove('on')); scrim.classList.remove('on'); document.body.classList.remove('lock'); }
scrim.addEventListener('click', closeAll);
addEventListener('keydown', e => { if (e.key === 'Escape') closeAll(); });
$('#menuBtn').addEventListener('click', () => openLayer($('#side')));
$('#side').addEventListener('click', e => { if (e.target.closest('[data-nav]')) closeAll(); });
$('#goOff').addEventListener('click', e => {
  e.preventDefault(); closeAll();
  const go = () => $('#offSec').scrollIntoView({ behavior: 'smooth', block: 'start' });
  if (location.hash && location.hash !== '#') { location.hash = ''; setTimeout(go, 150); } else go();
});

/* ---------- المنتج ---------- */
const PCS = [5, 10, 15, 20, 30];
const piecesOf = pk => pk.t === 'd' ? 12 * pk.n : pk.t === 'h' ? 6 : pk.t === 'q' ? 3 : pk.n;
const packLabel = pk => pk.t === 'd' ? `${pk.n} دستة (${12 * pk.n} قطعة)` : pk.t === 'h' ? 'نصف دستة (6 قطع)' : pk.t === 'q' ? 'ربع دستة (3 قطع)' : `${pk.n} قطعة`;
function openProduct(p, key, ctx, pre) {
  if (!p) return;
  const sec = secOf(p, ctx), tiered = sec.mode === 'tiers', simple = sec.mode === 'simple';
  const okT = x => x && tierById(x) && !tierById(x).hidden ? x : null;
  let k = tiered ? (okT(p.tier) || okT(key) || (visTiers()[0] || {}).id || 'std') : 'std', sel = pre ? pre.ml : null, pack = pre ? { ...pre.pack } : { t: 'd', n: 1 };
  const withQ = tiered && !p.tier && !okT(key), isEdit = !!pre;
  const el = $('#pm');
  const draw = () => {
    const sz = sizesOf(p, k, sec);
    if (!sz.find(s => s.ml === sel)) sel = sz.length ? sz[0].ml : null;
    const cur = sz.find(s => s.ml === sel), pcs = piecesOf(pack), total = cur && cur.price != null ? cur.price * pcs : null;
    const sizeBlock = simple
      ? `<div class="sum"><span>سعر القطعة</span><span>${cur && cur.price != null ? money(cur.price) : 'السعر عند التأكيد'}</span></div>`
      : `<div class="lbl">اختر الحجم (السعر للقطعة)</div>
      <div class="chips">${sz.map(s => `<button class="chip ${s.ml === sel ? 'on' : ''}" data-ml="${s.ml}"><b>${s.ml} مل</b><small>${s.price != null ? money(s.price) : 'السعر عند التأكيد'}</small></button>`).join('')}</div>`;
    el.innerHTML = `<button class="x" data-x aria-label="إغلاق">×</button>
      <div class="pm-img"><img src="${esc(p.img)}" alt=""></div>
      <h3 class="pm-n">${esc(p.name)}</h3>
      <div class="tags">${p.sec ? `<span>${esc(sec.name)}</span>` : ''}${tiered && (p.tier || okT(key)) ? `<span>${esc(tierName(k))}</span>` : ''}</div>${notesHtml(p)}` +
      (withQ ? `<div class="lbl">الجودة</div><div class="chips q3">${visTiers().map(t => `<button class="chip ${t.id === k ? 'on' : ''}" data-k="${esc(t.id)}"><b>${esc(t.name)}</b></button>`).join('')}</div>` : '') +
      (sz.length ? `${sizeBlock}
      <div class="lbl">الكمية</div>
      <div class="pk ${pack.t === 'd' ? 'on' : ''}" data-pk="d"><span><b>دستة</b><small>12 قطعة</small></span><div class="qty"><button data-dn="-1" aria-label="أقل">−</button><b>${pack.t === 'd' ? pack.n : 1}</b><button data-dn="1" aria-label="أكثر">+</button></div></div>
      <div class="pk ${pack.t === 'h' ? 'on' : ''}" data-pk="h"><span><b>نصف دستة</b><small>6 قطع</small></span></div>
      <div class="pk ${pack.t === 'q' ? 'on' : ''}" data-pk="q"><span><b>ربع دستة</b><small>3 قطع</small></span></div>
      <div class="lbl">أو عدد قطع فردية</div>
      <div class="chips pc">${PCS.map(n => `<button class="chip ${pack.t === 'p' && pack.n === n ? 'on' : ''}" data-pc="${n}"><b>${n} قطع</b></button>`).join('')}</div>
      <div class="sum"><span>${pcs} قطعة</span><span>${total != null ? money(total) : 'السعر عند التأكيد'}</span></div>
      <button class="cta" data-add>${isEdit ? 'حفظ التعديل' : 'أضف إلى السلة'}</button>`
      : '<p class="none">' + (withQ ? 'غير متاح بهذه الجودة حالياً.' : 'هذا المنتج غير متاح حالياً.') + '</p>');
  };
  el.onclick = e => {
    if (e.target.closest('[data-x]')) return closeAll();
    const dn = e.target.closest('[data-dn]');
    if (dn) { pack = { t: 'd', n: Math.max(1, Math.min(99, (pack.t === 'd' ? pack.n : 1) + +dn.dataset.dn)) }; return draw(); }
    const pc = e.target.closest('[data-pc]'); if (pc) { pack = { t: 'p', n: +pc.dataset.pc }; return draw(); }
    const pkr = e.target.closest('[data-pk]'); if (pkr) { const t = pkr.dataset.pk; if (t !== pack.t) pack = t === 'd' ? { t: 'd', n: 1 } : { t, n: 1 }; return draw(); }
    const kq = e.target.closest('[data-k]'); if (kq) { k = kq.dataset.k; return draw(); }
    const chip = e.target.closest('[data-ml]'); if (chip) { sel = +chip.dataset.ml; return draw(); }
    if (e.target.closest('[data-add]') && sel != null) { addToCart({ pid: p.id, ml: sel, k, s: sec.id, pack: { ...pack } }); closeAll(); }
  };
  draw(); openLayer(el); el.scrollTop = 0;
}
function openOffer(o) {
  const el = $('#pm');
  const price = (o.price !== undefined && o.price !== null && o.price !== '') ? Number(o.price) : null;
  el.innerHTML = `<button class="x" data-x aria-label="إغلاق">×</button><div class="pm-img"><img src="${esc(o.img)}" alt=""></div>
    <div class="offer-t">${esc(o.text)}</div>
    <div class="sum"><span>سعر العرض</span><span>${price != null ? money(price) : 'السعر عند التأكيد'}</span></div>
    <button class="cta" data-addo>إضافة العرض</button>
    <button class="cta ghost" data-x>رجوع</button>`;
  el.onclick = e => {
    if (e.target.closest('[data-addo]')) { addOfferToCart(o); closeAll(); return; }
    if (e.target.closest('[data-x]')) closeAll();
  };
  openLayer(el); el.scrollTop = 0;
}

/* ---------- السلة ---------- */
const GOVS = ['القاهرة', 'الجيزة', 'الإسكندرية', 'القليوبية', 'الشرقية', 'الدقهلية', 'الغربية', 'المنوفية', 'البحيرة', 'كفر الشيخ', 'دمياط', 'بورسعيد', 'الإسماعيلية', 'السويس', 'شمال سيناء', 'جنوب سيناء', 'الفيوم', 'بني سويف', 'المنيا', 'أسيوط', 'سوهاج', 'قنا', 'الأقصر', 'أسوان', 'البحر الأحمر', 'الوادي الجديد', 'مطروح'];
const isOffer = it => it.t === 'offer';
const form = { name: '', phone: '', gov: '', addr: '', note: '' };
let step = 1;
function updateBadge() { const b = $('#badge'); b.hidden = !CART.length; b.textContent = CART.length; }
function clearReplace() { replacing = null; const c = $('#repChip'); if (c) c.remove(); }
function addToCart(item) {
  let at = -1;
  if (replacing) { at = CART.indexOf(replacing); clearReplace(); if (at >= 0) CART.splice(at, 1); }
  if (editing) { at = CART.indexOf(editing); editing = null; if (at >= 0) CART.splice(at, 1); }
  const f = at < 0 && item.pack.t === 'd' ? CART.find(i => !isOffer(i) && i.pid === item.pid && i.ml === item.ml && i.k === item.k && i.pack.t === 'd') : null;
  if (f) f.pack.n = Math.min(99, f.pack.n + item.pack.n);
  else if (at >= 0) CART.splice(at, 0, item); else CART.push(item);
  saveCart(); toast('تمت الإضافة إلى السلة');
}
function addOfferToCart(o) {
  const price = (o.price !== undefined && o.price !== null && o.price !== '') ? Number(o.price) : null;
  const f = CART.find(i => isOffer(i) && i.oid === o.id);
  if (f) f.q = Math.min(99, f.q + 1); else CART.push({ t: 'offer', oid: o.id, text: o.text, img: o.img, price, q: 1 });
  saveCart(); toast('تمت إضافة العرض إلى السلة');
}
const cartHead = t => `<button class="x" data-x aria-label="إغلاق">×</button><div class="ch-h">${t}</div>`;
const qtyBox = q => `<div class="qty"><button data-q="-1" aria-label="أقل">−</button><b>${q}</b><button data-q="1" aria-label="أكثر">+</button></div>`;
function drawCart() {
  const c = $('#cart');
  if (!CART.length) { step = 1; c.innerHTML = cartHead('سلة المشتريات') + '<p class="none">السلة فارغة. اختر منتجاً من الأقسام وأضفه هنا.</p>'; return; }
  if (step === 2) return drawForm();
  let total = 0, unpriced = false;
  const rows = CART.map((it, i) => {
    if (isOffer(it)) {
      if (it.price != null) total += it.price * it.q; else unpriced = true;
      return `<div class="row" data-i="${i}"><img src="${esc(it.img)}" alt="">
        <div class="inf"><b>عرض</b><div class="otx">${esc(it.text)}</div>${qtyBox(it.q)}</div>
        <div class="sd"><span class="pr">${it.price != null ? money(it.price * it.q) : '—'}</span><button class="mini del" data-del>حذف</button></div></div>`;
    }
    const p = byId(it.pid), pr = priceOf(p, it.ml, it.k, secOf(p, secById(it.s))), pcs = piecesOf(it.pack);
    if (pr != null) total += pr * pcs; else unpriced = true;
    return `<div class="row" data-i="${i}"><img src="${esc(p.img)}" alt="">
      <div class="inf"><b>${esc(p.name)}</b><small>${[it.k !== 'std' ? tierName(it.k) : '', it.ml ? it.ml + ' مل' : ''].filter(Boolean).join(' · ')}</small><div class="pkl">${packLabel(it.pack)}</div></div>
      <div class="sd"><span class="pr">${pr != null ? money(pr * pcs) : '—'}</span><button class="mini" data-edit>تعديل</button><button class="mini" data-rep>استبدال</button><button class="mini del" data-del>حذف</button></div></div>`;
  }).join('');
  c.innerHTML = cartHead('سلة المشتريات') + rows +
    `<div class="total"><span>الإجمالي<small>${unpriced ? 'الأصناف بدون سعر يحددها المحل عند التأكيد' : ''}</small></span><span>${total ? money(total) : '—'}</span></div>
     <button class="cta" data-next>تأكيد الطلب</button>`;
}
function drawForm() {
  $('#cart').innerHTML = cartHead('بيانات الطلب') +
    `<label class="fld"><span>الاسم</span><input id="fName" autocomplete="name" value="${esc(form.name)}"></label>
     <label class="fld"><span>الموبايل</span><input id="fPhone" type="tel" inputmode="tel" autocomplete="tel" value="${esc(form.phone)}"></label>
     <label class="fld"><span>المحافظة</span><select id="fGov"><option value="" disabled ${form.gov ? '' : 'selected'}>اختر المحافظة</option>${GOVS.map(g => `<option ${g === form.gov ? 'selected' : ''}>${g}</option>`).join('')}</select></label>
     <label class="fld"><span>العنوان</span><textarea id="fAddr" rows="2">${esc(form.addr)}</textarea></label>
     <label class="fld"><span>ملاحظات إضافية</span><textarea id="fNote" rows="3" placeholder="ملاحظات حول طريقة التغليف - موعد الاستلام - رقم موبايل إضافي">${esc(form.note)}</textarea></label>
     <button class="cta" data-send>إرسال الطلب عبر واتساب</button>
     <button class="cta ghost" data-back>رجوع للسلة</button>`;
}
function openCart() { clearReplace(); step = 1; drawCart(); openLayer($('#cart')); $('#cart').scrollTop = 0; }
$('#cartBtn').addEventListener('click', openCart);
$('#cart').addEventListener('click', e => {
  if (e.target.closest('[data-x]')) return closeAll();
  if (e.target.closest('[data-next]')) { step = 2; drawCart(); $('#cart').scrollTop = 0; return; }
  if (e.target.closest('[data-back]')) { step = 1; drawCart(); $('#cart').scrollTop = 0; return; }
  if (e.target.closest('[data-send]')) return sendOrder();
  const row = e.target.closest('.row');
  if (row) {
    const i = +row.dataset.i, it = CART[i];
    const q = e.target.closest('[data-q]');
    if (q && isOffer(it)) { it.q = Math.max(1, Math.min(99, it.q + +q.dataset.q)); saveCart(); drawCart(); return; }
    if (e.target.closest('[data-del]')) { CART.splice(i, 1); saveCart(); drawCart(); return; }
    if (e.target.closest('[data-edit]')) { openProduct(byId(it.pid), it.k, secById(it.s), { ml: it.ml, pack: it.pack }); editing = it; return; }
    if (e.target.closest('[data-rep]')) {
      replacing = it; closeAll();
      const b = document.createElement('button'); b.id = 'repChip'; b.className = 'rep-chip'; b.textContent = 'اختر العطر البديل — إلغاء الاستبدال';
      b.onclick = clearReplace; document.body.appendChild(b); return;
    }
  }
});
const FIELD = { fName: 'name', fPhone: 'phone', fGov: 'gov', fAddr: 'addr', fNote: 'note' };
['input', 'change'].forEach(ev => $('#cart').addEventListener(ev, e => { if (FIELD[e.target.id]) form[FIELD[e.target.id]] = e.target.value; }));
function sendOrder() {
  const bad = (m, id) => { toast(m); const el = $('#' + id); if (el) el.focus(); };
  const phone = norm(form.phone).replace(/\D/g, '');
  if (form.name.trim().length < 2) return bad('اكتب اسمك', 'fName');
  if (phone.length < 10 || phone.length > 15) return bad('اكتب رقم موبايل صحيح', 'fPhone');
  if (!form.gov) return bad('اختر المحافظة', 'fGov');
  if (form.addr.trim().length < 5) return bad('اكتب العنوان بالتفصيل', 'fAddr');
  let total = 0, unpriced = false;
  const lines = CART.map((it, n) => {
    if (isOffer(it)) {
      if (it.price != null) total += it.price * it.q; else unpriced = true;
      return `${n + 1}) عرض: ${it.text.replace(/\s+/g, ' ')} × ${it.q}` + (it.price != null ? ` = ${money(it.price * it.q)}` : ' (السعر عند التأكيد)');
    }
    const p = byId(it.pid), pr = priceOf(p, it.ml, it.k, secOf(p, secById(it.s))), pcs = piecesOf(it.pack);
    if (pr != null) total += pr * pcs; else unpriced = true;
    return `${n + 1}) ${dispName(p)}${it.k !== 'std' ? ' (' + tierName(it.k) + ')' : ''}${it.ml ? ' — ' + it.ml + ' مل' : ''} — ${packLabel(it.pack)}` +
      (pr != null ? ` × ${money(pr)} للقطعة = ${money(pr * pcs)}` : ' (السعر عند التأكيد)');
  });
  const note = form.note.trim();
  const msg = `طلب جملة جديد من موقع عطور الجبالي للجملة\nالاسم: ${form.name.trim()}\nالموبايل: ${form.phone.trim()}\nالمحافظة: ${form.gov}\nالعنوان: ${form.addr.trim()}\n\n${lines.join('\n')}\n\n` +
    (total ? `الإجمالي: ${money(total)}${unpriced ? ' + أصناف بدون سعر' : ''}\n` : '') + (note ? `ملاحظات: ${note}\n` : '');
  const a = document.createElement('a');
  a.href = `https://wa.me/${DB.settings.phone}?text=${encodeURIComponent(msg)}`; a.target = '_blank'; a.rel = 'noopener';
  document.body.appendChild(a); a.click(); a.remove();
  CART = []; saveCart(); form.note = ''; step = 1; closeAll(); toast('تم تجهيز طلبك على واتساب');
}

/* ---------- تثبيت التطبيق ---------- */
let dip = null;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); dip = e; $('#installItem').hidden = false; });
$('#installItem').addEventListener('click', async () => { if (!dip) return; try { dip.prompt(); await dip.userChoice; } catch (_) {} dip = null; $('#installItem').hidden = true; });
if (/iphone|ipad|ipod/i.test(navigator.userAgent) && !navigator.standalone) $('#iosHint').hidden = false;
addEventListener('appinstalled', () => { $('#installItem').hidden = true; });


updateBadge();
load();
})();
