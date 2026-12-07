(() => {
'use strict';
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const CATS = { oriental: 'عطور شرقية', western: 'عطور غربية', bodysplash: 'بادي سبلاش', blends: 'تركيبات عطرية' };
const QCATS = ['oriental', 'western'];                       // الأقسام التي فيها اختيار الجودة
const QUALS = { original: 'أوريجينال', outlet: 'أوتلت', copy: 'ماستر بوكس' };
const GEN = { men: 'عطور رجالي', women: 'عطور نسائي', unisex: 'عطور للجنسين' };
const GENS = { men: 'رجالي', women: 'نسائي', unisex: 'للجنسين' };
const I = p => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${p}</svg>`;
const ICON = {
  oriental: I('<path d="M5 13h14l-1.5 6a2 2 0 0 1-2 1.5h-7a2 2 0 0 1-2-1.5z"/><path d="M9 11c0-2 1-3 1-5s-1-2-1-4M14 11c0-2 1-3 1-5s-1-2-1-4"/>'),
  western: I('<path d="M9 3h6v3H9z"/><path d="M8 6h8v2l1 2v9a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2v-9l1-2z"/><path d="M10 14h4"/>'),
  bodysplash: I('<rect x="7" y="10" width="8" height="11" rx="2"/><path d="M9 10V6h4v4M13 6h3M19 4l1.5-1M19 7h2.5M19 10l1.5 1"/>'),
  blends: I('<path d="M10 3h4M11 3v6l-5 9a2 2 0 0 0 1.8 3h8.4a2 2 0 0 0 1.8-3l-5-9V3"/><path d="M8.5 15h7"/>'),
  men: I('<circle cx="10" cy="14" r="5"/><path d="M14 10l6-6M15 4h5v5"/>'),
  women: I('<circle cx="12" cy="9" r="5"/><path d="M12 14v8M9 18h6"/>'),
  unisex: I('<circle cx="9" cy="12" r="5"/><circle cx="15" cy="12" r="5"/>'),
  original: I('<path d="M6 4h12l4 6-10 11L2 10z"/><path d="M2 10h20M9 4l-2 6 5 11M15 4l2 6-5 11"/>'),
  outlet: I('<path d="M3 12V4h8l10 10-8 8z"/><circle cx="7.5" cy="8.5" r="1.3"/>'),
  copy: I('<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>')
};
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const norm = s => String(s ?? '').replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).trim().toLowerCase();
const money = n => Number(n).toLocaleString('en-US') + ' ج.م';
const toast = m => { const t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('on'), 2400); };

let DB = null, CART = [], replacing = null, editing = null;
try { CART = JSON.parse(localStorage.getItem('jbw_cart_v1') || '[]'); } catch (e) { CART = []; }
const saveCart = () => { try { localStorage.setItem('jbw_cart_v1', JSON.stringify(CART)); } catch (e) {} updateBadge(); };

/* ---------- البيانات والأسعار ---------- */
const byId = id => DB.products.find(p => p.id === id);
const visible = () => DB.products.filter(p => !p.hidden);
const hasQ = cat => cat == null || QCATS.includes(cat);
const defKey = p => hasQ(p.cat) ? 'original' : 'std';
// مفتاح السعر: original / outlet / copy للأقسام ذات الجودات، و std لتركيبات عطرية وبادي سبلاش
function sizesOf(p, k) {
  return DB.settings.sizes.map(s => {
    const o = (p.over || {})[s.ml] || {};
    const price = (o.price && o.price[k] != null) ? o.price[k] : (s.price && s.price[k] != null ? s.price[k] : null);
    const qa = (o.q && o.q[k] != null) ? o.q[k] : (s.q && s.q[k] != null ? s.q[k] : true);
    return { ml: s.ml, on: (o.on != null ? o.on : s.on) && qa, price };
  }).filter(s => s.on);
}
const priceOf = (p, ml, k) => { const s = sizesOf(p, k).find(x => x.ml === ml); return s ? s.price : null; };
function minPrice(p, k) {
  const keys = k ? [k] : (hasQ(p.cat) ? ['original', 'outlet', 'copy'] : ['std']);
  const v = keys.flatMap(x => sizesOf(p, x).map(s => s.price)).filter(x => x != null);
  return v.length ? Math.min(...v) : null;
}
const notesHtml = p => (p.notes && String(p.notes).trim() && p.notesShow !== false) ? `<div class="notes"><b>النوتات العطرية</b><p>${esc(String(p.notes).trim()).replace(/\n/g, '<br>')}</p></div>` : '';
const dispName = p => /^\d+$/.test(String(p.name)) ? 'عطر رقم ' + p.name : p.name;

async function load() {
  try { DB = await (await fetch('site-data.json?t=' + Date.now(), { cache: 'no-store' })).json(); }
  catch (e) { $('#app').insertAdjacentHTML('afterbegin', '<p class="empty">تعذر تحميل البيانات. تأكد من الاتصال بالإنترنت وأعد المحاولة.</p>'); return; }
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
const views = { home: $('#v-home'), cat: $('#v-cat'), q: $('#v-q'), list: $('#v-list') };
function show(name) { Object.entries(views).forEach(([k, v]) => v.hidden = k !== name); }
function setTop() {
  $('#top').classList.toggle('solid', !views.home.hidden ? scrollY > innerWidth * 0.5 : true);
  $('#toTop').hidden = scrollY < 500;
  $('#backBtn').hidden = BACK === null;
}
let BACK = null;
$('#toTop').addEventListener('click', () => scrollTo({ top: 0, behavior: 'smooth' }));
$('#backBtn').addEventListener('click', () => { if (BACK !== null) location.hash = BACK; });
addEventListener('scroll', setTop, { passive: true });

const frame = (href, img, title, icon, sub) => `<a class="frame" href="${href}"><img src="${esc(img)}" alt="" loading="lazy"><span class="ic">${icon}</span><span class="t">${title}${sub ? `<small>${sub}</small>` : ''}</span><span class="ch">‹</span></a>`;
const card = (p, k) => {
  const mp = minPrice(p, k);
  return `<button class="card" data-id="${p.id}" ${k ? `data-k="${k}"` : ''}><img src="${esc(p.img)}" alt="" loading="lazy" decoding="async"><div class="n">${esc(p.name)}</div><div class="p">${mp != null ? 'يبدأ من ' + money(mp) + ' للقطعة' : 'السعر عند التأكيد'}</div></button>`;
};

function renderHome() {
  cfTimers.splice(0).forEach(clearInterval);
  const best = visible().filter(p => p.best).slice(0, 6);
  $('#bestSec').hidden = !best.length;
  coverflow($('#cfBest'), best.map(p => ({ img: p.img, cap: esc(p.name), id: p.id })), { auto: 3800, onTap: it => openProduct(byId(it.id), null) });
  const ci = DB.settings.catImages;
  $('#catFrames').innerHTML = Object.entries(CATS).map(([k, t]) => frame('#c/' + k, ci[k], t, ICON[k], k === 'blends' ? 'عبوات الجبالي' : '')).join('');
  const offs = (DB.offers || []).filter(o => o.visible);
  $('#offSec').hidden = !offs.length;
  coverflow($('#cfOff'), offs.map(o => ({ img: o.img, cap: `<span>${esc(o.text)}</span>`, o })), { onTap: it => openOffer(it.o) });
}

function route() {
  if (!DB) return;
  closeAll(); BACK = null;
  const [t, a, b, c] = location.hash.replace(/^#/, '').split('/');
  $('#q').value = ''; searchRender();
  const ci = DB.settings.catImages;
  if (t === 'c' && CATS[a]) {
    show('cat'); $('#catTitle').textContent = CATS[a];
    $('#genFrames').innerHTML = Object.keys(GEN).map(g => frame(hasQ(a) && QCATS.includes(a) ? `#q/${a}/${g}` : `#l/${a}/${g}/std`, ci[g], GEN[g], ICON[g])).join('');
    BACK = '';
    scrollTo(0, 0);
  } else if (t === 'q' && QCATS.includes(a) && GEN[b]) {
    show('q'); $('#qTitle').textContent = CATS[a].replace('عطور ', '') + ' — ' + GENS[b];
    $('#qFrames').innerHTML = Object.keys(QUALS).map(k => frame(`#l/${a}/${b}/${k}`, ci[k], QUALS[k], ICON[k])).join('');
    BACK = '#c/' + a;
    scrollTo(0, 0);
  } else if (t === 'l' && CATS[a] && GEN[b] && (QCATS.includes(a) ? QUALS[c] : c === 'std')) {
    show('list');
    $('#listTitle').textContent = CATS[a].replace('عطور ', '') + ' — ' + GENS[b] + (QUALS[c] ? ' — ' + QUALS[c] : '');
    const list = visible().filter(p => (p.cat == null || p.cat === a) && (p.gender == null || p.gender === b));
    $('#listGrid').innerHTML = list.length ? list.map(p => card(p, c)).join('') : '<p class="empty" style="grid-column:1/-1">لا توجد عطور في هذا القسم حالياً.</p>';
    BACK = QCATS.includes(a) ? `#q/${a}/${b}` : '#c/' + a;
    scrollTo(0, 0);
  } else {
    show('home'); renderHome();
    if (t) scrollTo(0, 0);
  }
  setTop();
}
addEventListener('hashchange', route);

/* ---------- البحث ---------- */
let st;
function searchRender() {
  const q = norm($('#q').value), res = $('#searchRes');
  if (!q) { res.hidden = true; res.innerHTML = ''; $('#homeBlocks').hidden = false; return; }
  const list = visible().filter(p => norm(p.name).includes(q) || String(p.id) === q);
  $('#homeBlocks').hidden = true; res.hidden = false;
  res.innerHTML = list.length ? `<div class="grid">${list.map(p => card(p, null)).join('')}</div>` : '<p class="empty">لا توجد نتيجة. جرّب رقم العطر أو جزءاً من اسمه.</p>';
}
$('#q').addEventListener('input', () => { clearTimeout(st); st = setTimeout(searchRender, 180); });
document.addEventListener('click', e => {
  const c = e.target.closest('.card');
  if (c) openProduct(byId(+c.dataset.id), c.dataset.k || null);
});

/* ---------- النوافذ ---------- */
const scrim = $('#scrim');
function openLayer(el) { closeAll(); el.classList.add('on'); scrim.classList.add('on'); document.body.classList.add('lock'); }
function closeAll() { editing = null; ['#side', '#pm', '#cart'].forEach(s => $(s).classList.remove('on')); scrim.classList.remove('on'); document.body.classList.remove('lock'); }
scrim.addEventListener('click', closeAll);
addEventListener('keydown', e => { if (e.key === 'Escape') closeAll(); });
$('#menuBtn').addEventListener('click', () => openLayer($('#side')));
$('#homeBtn').addEventListener('click', e => {
  e.preventDefault(); closeAll(); clearReplace();
  if (location.hash && location.hash !== '#') location.hash = ''; else scrollTo({ top: 0, behavior: 'smooth' });
});
$$('#side [data-nav]').forEach(a => a.addEventListener('click', closeAll));
$('#goOff').addEventListener('click', e => {
  e.preventDefault(); closeAll();
  const go = () => $('#offSec').scrollIntoView({ behavior: 'smooth', block: 'start' });
  if (location.hash && location.hash !== '#') { location.hash = ''; setTimeout(go, 150); } else go();
});

/* ---------- المنتج ---------- */
const PCS = [5, 10, 15, 20, 30];
const piecesOf = pk => pk.t === 'd' ? 12 * pk.n : pk.t === 'h' ? 6 : pk.t === 'q' ? 3 : pk.n;
const packLabel = pk => pk.t === 'd' ? `${pk.n} دستة (${12 * pk.n} قطعة)` : pk.t === 'h' ? 'نصف دستة (6 قطع)' : pk.t === 'q' ? 'ربع دستة (3 قطع)' : `${pk.n} قطعة`;
function openProduct(p, key, pre) {
  if (!p) return;
  const el = $('#pm');
  let k = key || defKey(p), sel = pre ? pre.ml : null, pack = pre ? { ...pre.pack } : { t: 'd', n: 1 };
  const withQ = k !== 'std', isEdit = !!pre;
  const draw = () => {
    const sz = sizesOf(p, k);
    if (!sz.find(s => s.ml === sel)) sel = sz.length ? sz[0].ml : null;
    const cur = sz.find(s => s.ml === sel), pcs = piecesOf(pack), total = cur && cur.price != null ? cur.price * pcs : null;
    el.innerHTML = `<button class="x" data-x aria-label="إغلاق">×</button>
      <div class="pm-img"><img src="${esc(p.img)}" alt=""></div>
      <h3 class="pm-n">${esc(p.name)}</h3>
      <div class="tags">${p.cat ? `<span>${CATS[p.cat]}</span>` : ''}${p.gender ? `<span>${GENS[p.gender]}</span>` : ''}</div>${notesHtml(p)}` +
      (withQ ? `<div class="lbl">الجودة</div><div class="chips q3">${Object.entries(QUALS).map(([x, t]) => `<button class="chip ${x === k ? 'on' : ''}" data-k="${x}"><b>${t}</b></button>`).join('')}</div>` : '') +
      (sz.length ? `<div class="lbl">اختر الحجم (السعر للقطعة)</div>
      <div class="chips">${sz.map(s => `<button class="chip ${s.ml === sel ? 'on' : ''}" data-ml="${s.ml}"><b>${s.ml} مل</b><small>${s.price != null ? money(s.price) : 'السعر عند التأكيد'}</small></button>`).join('')}</div>
      <div class="lbl">الكمية</div>
      <div class="pk ${pack.t === 'd' ? 'on' : ''}" data-pk="d"><span><b>دستة</b><small>12 قطعة</small></span><div class="qty"><button data-dn="-1" aria-label="أقل">−</button><b>${pack.t === 'd' ? pack.n : 1}</b><button data-dn="1" aria-label="أكثر">+</button></div></div>
      <div class="pk ${pack.t === 'h' ? 'on' : ''}" data-pk="h"><span><b>نصف دستة</b><small>6 قطع</small></span></div>
      <div class="pk ${pack.t === 'q' ? 'on' : ''}" data-pk="q"><span><b>ربع دستة</b><small>3 قطع</small></span></div>
      <div class="lbl">أو عدد قطع فردية</div>
      <div class="chips pc">${PCS.map(n => `<button class="chip ${pack.t === 'p' && pack.n === n ? 'on' : ''}" data-pc="${n}"><b>${n} قطع</b></button>`).join('')}</div>
      <div class="sum"><span>${pcs} قطعة</span><span>${total != null ? money(total) : 'السعر عند التأكيد'}</span></div>
      <button class="cta" data-add>${isEdit ? 'حفظ التعديل' : 'أضف إلى السلة'}</button>`
      : '<p class="none">' + (withQ ? 'غير متاح بهذه الجودة حالياً.' : 'هذا العطر غير متاح حالياً.') + '</p>');
  };
  el.onclick = e => {
    if (e.target.closest('[data-x]')) return closeAll();
    const dn = e.target.closest('[data-dn]');
    if (dn) { pack = { t: 'd', n: Math.max(1, Math.min(99, (pack.t === 'd' ? pack.n : 1) + +dn.dataset.dn)) }; return draw(); }
    const pc = e.target.closest('[data-pc]'); if (pc) { pack = { t: 'p', n: +pc.dataset.pc }; return draw(); }
    const pkr = e.target.closest('[data-pk]'); if (pkr) { const t = pkr.dataset.pk; if (t !== pack.t) pack = t === 'd' ? { t: 'd', n: 1 } : { t, n: 1 }; return draw(); }
    const kq = e.target.closest('[data-k]'); if (kq) { k = kq.dataset.k; return draw(); }
    const chip = e.target.closest('[data-ml]'); if (chip) { sel = +chip.dataset.ml; return draw(); }
    if (e.target.closest('[data-add]') && sel != null) { addToCart({ pid: p.id, ml: sel, k, pack: { ...pack } }); closeAll(); }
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
  if (!CART.length) { step = 1; c.innerHTML = cartHead('سلة المشتريات') + '<p class="none">السلة فارغة. اختر عطراً من الأقسام وأضفه هنا.</p>'; return; }
  if (step === 2) return drawForm();
  let total = 0, unpriced = false;
  const rows = CART.map((it, i) => {
    if (isOffer(it)) {
      if (it.price != null) total += it.price * it.q; else unpriced = true;
      return `<div class="row" data-i="${i}"><img src="${esc(it.img)}" alt="">
        <div class="inf"><b>عرض</b><div class="otx">${esc(it.text)}</div>${qtyBox(it.q)}</div>
        <div class="sd"><span class="pr">${it.price != null ? money(it.price * it.q) : '—'}</span><button class="mini del" data-del>حذف</button></div></div>`;
    }
    const p = byId(it.pid), pr = priceOf(p, it.ml, it.k), pcs = piecesOf(it.pack);
    if (pr != null) total += pr * pcs; else unpriced = true;
    return `<div class="row" data-i="${i}"><img src="${esc(p.img)}" alt="">
      <div class="inf"><b>${esc(p.name)}</b><small>${[it.k !== 'std' ? QUALS[it.k] : '', it.ml + ' مل'].filter(Boolean).join(' · ')}</small><div class="pkl">${packLabel(it.pack)}</div></div>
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
    if (e.target.closest('[data-edit]')) { openProduct(byId(it.pid), it.k, { ml: it.ml, pack: it.pack }); editing = it; return; }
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
    const p = byId(it.pid), pr = priceOf(p, it.ml, it.k), pcs = piecesOf(it.pack);
    if (pr != null) total += pr * pcs; else unpriced = true;
    return `${n + 1}) ${dispName(p)}${it.k !== 'std' ? ' (' + QUALS[it.k] + ')' : ''} — ${it.ml} مل — ${packLabel(it.pack)}` +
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
