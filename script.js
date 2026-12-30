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

let DB = null, CART = [], replacing = null, editing = null, CUR = { sec: null, br: null };
try { CART = JSON.parse(localStorage.getItem('jbw_cart_v3') || '[]'); } catch (e) { CART = []; }
const saveCart = () => { try { localStorage.setItem('jbw_cart_v3', JSON.stringify(CART)); } catch (e) {} updateBadge(); };

/* ---------- نصوص الموقع (كلها قابلة للتعديل من لوحة التحكم) ---------- */
const T = k => { const t = DB && DB.settings && DB.settings.texts; return (t && Object.prototype.hasOwnProperty.call(t, k)) ? String(t[k]) : (JB.TD[k] ?? ''); };
function applyTexts() {
  $$('[data-t]').forEach(el => { const v = T(el.dataset.t); el.textContent = v; el.hidden = !v; });
  $$('[data-tp]').forEach(el => { el.placeholder = T(el.dataset.tp); });
}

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

/* ---------- الأقسام والفروع والتصنيفات ---------- */
const secs = () => DB.settings.sections;
const secById = id => secs().find(s => s.id === id);
const visSecs = () => secs().filter(s => !s.hidden);
const brById = (sec, id) => (sec.branches || []).find(b => b.id === id);
const visBr = sec => (sec.branches || []).filter(b => !b.hidden);
const visGrp = sec => (sec.groups || []).filter(g => !g.hidden && (g.items || []).some(i => !i.hidden));
const byId = id => DB.products.find(p => p.id === id);
const secIcon = s => s.icon ? `<span class="em">${esc(s.icon)}</span>` : (ICON[s.id] || ICON.other);
const visible = () => DB.products.filter(p => {
  if (p.hidden) return false;
  const s = secById(p.sec); if (!s || s.hidden) return false;
  const b = p.br && brById(s, p.br); if (b && b.hidden) return false;
  return true;
});
const scopeSec = sec => visible().filter(p => p.sec === sec.id);
const listFor = (sec, br) => scopeSec(sec).filter(p => !br || p.br === br);
const othersOf = sec => scopeSec(sec).filter(p => !p.br || !brById(sec, p.br));   // منتجات بلا فرع
const FALLBACK = { mode: 'sizes', sizes: [], name: '', id: '', branches: [], groups: [] };
const secOf = p => secById(p.sec) || FALLBACK;
const keyOf = (p, sec) => { if (!sec.priceByBranch) return 'std'; const b = brById(sec, p.br); return b ? b.id : ((sec.branches || [])[0] || {}).id || 'std'; };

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
function wholesaleCfgOf(p, ml) {
  return ml === 0 ? (p.wholesale || {}) : ((((p.over || {})[ml] || {}).wholesale) || {});
}
// تعديل الأسعار: الأخص يكسب (الصنف ثم القسم ثم كل الأقسام) لكل خانة على حدة
function adjOf(p, f) {
  const L = (DB.settings && DB.settings.priceAdj) || [], sid = secOf(p).id;
  for (const r of [L.find(x => x.pid === p.id), L.find(x => x.pid == null && x.sec === sid), L.find(x => x.pid == null && x.sec === 'all')])
    if (r && r[f] != null) return Number(r[f]);
  return null;
}
const adjMul = pct => 1 + Math.max(-100, Number(pct) || 0) / 100;
function unitPriceOf(p, ml, k, sec) {
  const u = baseUnitOf(p, ml, k, sec);
  return u == null ? null : Math.round(u * adjMul(adjOf(p, 'd')) * 100) / 100;
}
function baseUnitOf(p, ml, k, sec) {
  const cfg = wholesaleCfgOf(p, ml);
  if (cfg.dozenPrice != null && cfg.dozenPrice !== '' && Number.isFinite(Number(cfg.dozenPrice))) return Number(cfg.dozenPrice) / 12;
  return priceOf(p, ml, k, sec);
}
function minPrice(p, sec) {
  const k = keyOf(p, sec), v = sizesOf(p, k, sec).map(s => unitPriceOf(p, s.ml, k, sec)).filter(x => x != null);
  return v.length ? Math.min(...v) : null;
}
const notesHtml = p => (p.notes && String(p.notes).trim() && p.notesShow !== false) ? `<div class="notes"><b>${esc(T('prod.details'))}</b><p>${esc(String(p.notes).trim()).replace(/\n/g, '<br>')}</p></div>` : '';
const dispName = p => /^\d+$/.test(String(p.name)) ? (T('prod.num') + ' ' + p.name).trim() : p.name;
const sfx = () => T('prod.piece') ? ' ' + T('prod.piece') : '';
const askTxt = () => T('prod.ask');

async function load() {
  try {
    DB = await (await fetch('site-data.json?t=' + Date.now(), { cache: 'no-store' })).json();
    JB.migrate(DB);
  } catch (e) { $('#app').insertAdjacentHTML('afterbegin', '<p class="empty">تعذر تحميل البيانات. تأكد من الاتصال بالإنترنت وأعد المحاولة.</p>'); return; }
  const s = DB.settings;
  $('#lnkCall').href = 'tel:+' + s.phone; $('#lnkWa').href = 'https://wa.me/' + s.phone;
  $('#lnkFb').href = s.facebook; $('#lnkMap').href = s.map;
  $('#sideAddr').textContent = s.address + ' — ' + s.phoneDisplay; $('#footAddr').textContent = s.address;
  applyTexts();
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

const frame = (href, img, title, icon, sub) => `<a class="frame" href="${href}">${img ? `<img src="${esc(img)}" alt="" loading="lazy">` : `<span class="ph">${icon}</span>`}<span class="ic">${icon}</span><span class="t">${esc(title)}${sub ? `<small>${esc(sub)}</small>` : ''}</span><span class="ch">‹</span></a>`;
function card(p, szSel) {
  const sec = secOf(p); let txt;
  if (sec.mode === 'simple') { const pr = unitPriceOf(p, 0, keyOf(p, sec), sec); txt = pr != null ? money(pr) + sfx() : askTxt(); }
  else {
    const sz = sizesOf(p, keyOf(p, sec), sec), one = szSel ? sz.find(x => x.ml === +szSel) : null, mp = minPrice(p, sec);
    const op = one ? unitPriceOf(p, one.ml, keyOf(p, sec), sec) : null;
    txt = one ? (op != null ? `${one.ml} ${T('prod.ml')}: ${money(op)}${sfx()}` : askTxt()) : (mp != null ? `${T('prod.from')} ${money(mp)}${sfx()}` : askTxt());
  }
  return `<button class="card" data-id="${p.id}" ${szSel ? `data-sz="${szSel}"` : ''}><img src="${esc(p.img)}" alt="" loading="lazy" decoding="async"><div class="n">${esc(p.name)}</div><div class="p">${txt}</div></button>`;
}
const hdrHtml = (el, sec) => {
  const on = sec && sec.hdr && sec.showHdr !== false;
  el.hidden = !on; el.innerHTML = on ? `<img src="${esc(sec.hdr)}" alt="${esc(sec.name)}">` : '';
};
const noteHtml = (el, sec) => { el.hidden = !(sec && sec.note); el.textContent = sec && sec.note ? sec.note : ''; };
const brIcon = b => !b.icon || !b.icon.v ? '' : (b.icon.k === 'img' ? `<img class="bimg" src="${esc(b.icon.v)}" alt="">` : `<i class="bem">${esc(b.icon.v)}</i>`);

function renderHome() {
  cfTimers.splice(0).forEach(clearInterval);
  const best = visible().filter(p => p.best).slice(0, 6);
  $('#bestSec').hidden = !best.length || !T('home.best');
  coverflow($('#cfBest'), best.map(p => ({ img: p.img, cap: esc(p.name), id: p.id })), { auto: 3800, onTap: it => openProduct(byId(it.id)) });
  const words = T('home.strip').split('|').map(x => x.trim()).filter(Boolean);
  $('#tiersStrip').hidden = !words.length;
  $('#tiersStrip').innerHTML = words.map(w => `<span>${esc(w)}</span>`).join('<i></i>');
  $('#catFrames').innerHTML = visSecs().map(s => frame('#s/' + encodeURIComponent(s.id), s.img, s.name, secIcon(s), s.sub)).join('');
  const offs = (DB.offers || []).filter(o => o.visible);
  $('#offSec').hidden = !offs.length;
  coverflow($('#cfOff'), offs.map(o => ({ img: o.img, cap: `<span>${esc(o.text)}</span>`, o })), { onTap: it => openOffer(it.o) });
  $('#sideSecs').innerHTML = visSecs().map(s => `<a href="#s/${encodeURIComponent(s.id)}" data-nav>${esc(s.name)}</a>`).join('');
}

function route() {
  if (!DB) return;
  closeAll(); BACK = null; CUR = { sec: null, br: null };
  const [t, a0, b0] = location.hash.replace(/^#/, '').split('/');
  const a = a0 ? decodeURIComponent(a0) : '', b = b0 ? decodeURIComponent(b0) : '';
  Object.values(SV).forEach(v => { v.sz = ''; v.gf = {}; });
  const sec = a ? secById(a) : null, usable = sec && !sec.hidden;
  if (t === 's' && usable && visBr(sec).length) {
    CUR = { sec, br: null };
    show('cat'); $('#catTitle').textContent = sec.name; hdrHtml($('#catHdr'), sec); noteHtml($('#catNote'), sec);
    $('#tierBtns').innerHTML = visBr(sec).map(x => `<a class="tbtn ${x.icon && x.icon.v ? 'wi' : ''}" href="#l/${encodeURIComponent(sec.id)}/${encodeURIComponent(x.id)}">${brIcon(x)}<span>${esc(x.name)}</span></a>`).join('');
    const oth = othersOf(sec);
    $('#catGrid').innerHTML = oth.length ? `<h3 class="oth">${esc(T('sec.others'))}</h3>` + oth.map(p => card(p)).join('') : '';
    BACK = ''; scrollTo(0, 0);
  } else if (t === 's' && usable) {
    CUR = { sec, br: null };
    show('list'); $('#listTitle').textContent = sec.name; hdrHtml($('#listHdr'), sec); noteHtml($('#listNote'), sec);
    drawList(sec, null); BACK = ''; scrollTo(0, 0);
  } else if (t === 'l' && usable && brById(sec, b) && !brById(sec, b).hidden) {
    CUR = { sec, br: b };
    show('list'); $('#listTitle').textContent = sec.name + ' — ' + brById(sec, b).name; hdrHtml($('#listHdr'), sec); noteHtml($('#listNote'), sec);
    drawList(sec, b); BACK = '#s/' + encodeURIComponent(sec.id); scrollTo(0, 0);
  } else {
    show('home'); renderHome();
    if (t) scrollTo(0, 0);
  }
  clearSearch(); setTop();
}
function drawList(sec, br) {
  const list = listFor(sec, br);
  $('#listGrid').innerHTML = list.length ? list.map(p => card(p)).join('') : `<p class="empty" style="grid-column:1/-1">${esc(T('sec.empty'))}</p>`;
}
addEventListener('hashchange', route);

/* ---------- البحث + فلتر الحجم + التصنيفات (في الرئيسية وداخل كل قسم) ---------- */
const SV = {
  home: { inp: '#q', res: '#searchRes', blocks: '#homeBlocks', fb: '#fbHome', scope: () => visible(), sz: '', gf: {} },
  cat: { inp: '#qc', res: '#catRes', blocks: '#catBlocks', fb: '#fbCat', scope: () => CUR.sec ? scopeSec(CUR.sec) : [], sz: '', gf: {} },
  list: { inp: '#ql', res: '#listRes', blocks: '#listBlocks', fb: '#fbList', scope: () => CUR.sec ? listFor(CUR.sec, CUR.br) : [], sz: '', gf: {} }
};
function sizeOpts(list) {
  const set = new Set();
  list.forEach(p => { const s = secOf(p); if (s.mode === 'simple') return; sizesOf(p, keyOf(p, s), s).forEach(z => set.add(z.ml)); });
  return [...set].sort((x, y) => x - y);
}
function drawFbar(name) {
  const v = SV[name], host = $(v.fb), sizes = sizeOpts(v.scope()), sec = name === 'home' ? null : CUR.sec, gs = sec ? visGrp(sec) : [];
  host.hidden = !sizes.length && !gs.length;
  host.innerHTML = (sizes.length ? `<label class="szf"><span>${esc(T('sec.size'))}</span><select data-szsel><option value="">${esc(T('sec.allsizes'))}</option>${sizes.map(m => `<option value="${m}" ${String(m) === String(v.sz) ? 'selected' : ''}>${m} ${esc(T('prod.ml'))}</option>`).join('')}</select></label>` : '') +
    gs.map(g => `<div class="grp" data-g="${esc(g.id)}"><b>${esc(g.name)}</b><button class="gc ${!v.gf[g.id] ? 'on' : ''}" data-gi="">${esc(T('sec.all'))}</button>${g.items.filter(i => !i.hidden).map(i => `<button class="gc ${v.gf[g.id] === i.id ? 'on' : ''}" data-gi="${esc(i.id)}">${esc(i.name)}</button>`).join('')}</div>`).join('');
}
const isActive = name => { const v = SV[name]; return !!(norm($(v.inp).value) || v.sz || Object.values(v.gf).some(Boolean)); };
function searchRender(name) {
  const v = SV[name], q = norm($(v.inp).value), res = $(v.res);
  if (!isActive(name) || (name !== 'home' && !CUR.sec)) { res.hidden = true; res.innerHTML = ''; $(v.blocks).hidden = false; return; }
  const list = v.scope().filter(p => {
    if (q && !(norm(p.name).includes(q) || String(p.id) === q)) return false;
    if (v.sz) { const s = secOf(p); if (s.mode === 'simple' || !sizesOf(p, keyOf(p, s), s).some(z => z.ml === +v.sz)) return false; }
    for (const gid in v.gf) if (v.gf[gid] && (p.grp || {})[gid] !== v.gf[gid]) return false;
    return true;
  });
  $(v.blocks).hidden = true; res.hidden = false;
  res.innerHTML = list.length ? `<div class="grid">${list.map(p => card(p, v.sz)).join('')}</div>` : `<p class="empty">${esc(T('sec.nores'))}</p>`;
}
function clearSearch() { Object.keys(SV).forEach(n => { $(SV[n].inp).value = ''; drawFbar(n); searchRender(n); }); }
Object.keys(SV).forEach(n => {
  let t; $(SV[n].inp).addEventListener('input', () => { clearTimeout(t); t = setTimeout(() => searchRender(n), 180); });
  const fb = $(SV[n].fb);
  fb.addEventListener('change', e => { if (e.target.matches('[data-szsel]')) { SV[n].sz = e.target.value; searchRender(n); } });
  fb.addEventListener('click', e => {
    const b = e.target.closest('.gc'); if (!b) return;
    SV[n].gf[b.closest('.grp').dataset.g] = b.dataset.gi; drawFbar(n); searchRender(n);
  });
});
document.addEventListener('click', e => {
  const c = e.target.closest('.card');
  if (c) openProduct(byId(+c.dataset.id), c.dataset.sz ? +c.dataset.sz : null);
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
const tagsHtml = (p, sec) => {
  const out = [];
  if (sec.name) out.push(sec.name);
  const b = brById(sec, p.br); if (b) out.push(b.name);
  (sec.groups || []).forEach(g => { const i = (g.items || []).find(x => x.id === (p.grp || {})[g.id]); if (i) out.push(i.name); });
  return out.map(x => `<span>${esc(x)}</span>`).join('');
};

/* ---------- المنتج (جملة: دستة / نصف / ربع / قطع) ---------- */
const packsCfg = () => {
  const p = (DB.settings && DB.settings.packs) || {};
  let pcs = Array.isArray(p.pcs) ? p.pcs : [5, 10, 15, 20, 30];
  pcs = [...new Set(pcs.map(Number).filter(n => n >= 1 && n <= 999))].sort((x, y) => x - y);
  const c = { dozen: p.dozen !== false, half: p.half !== false, quarter: p.quarter !== false, pcs };
  if (!c.dozen && !c.half && !c.quarter && !c.pcs.length) c.dozen = true;
  return c;
};
const defPack = () => { const c = packsCfg(); return c.dozen ? { t: 'd', n: 1 } : c.half ? { t: 'h', n: 1 } : c.quarter ? { t: 'q', n: 1 } : { t: 'p', n: c.pcs[0] }; };
const pcsWord = n => n === 1 ? T('pk.one') : n === 2 ? T('pk.two') : `${n} ${T('pk.piece')}`;
const pcsBtn = n => n === 1 ? T('pk.one') : n === 2 ? T('pk.two') : `${n} ${T('pk.pcs')}`;
const piecesOf = pk => pk.t === 'd' ? 12 * pk.n : pk.t === 'h' ? 6 : pk.t === 'q' ? 3 : pk.n;
function packPrice(p, ml, k, sec, pack) {
  const cfg = wholesaleCfgOf(p, ml);
  const unit = baseUnitOf(p, ml, k, sec);
  const dozen = cfg.dozenPrice != null && cfg.dozenPrice !== '' ? Number(cfg.dozenPrice) : (unit != null ? unit * 12 : null);
  if (dozen == null || !Number.isFinite(dozen)) return null;
  let total;
  const pct = (f, old) => adjMul(adjOf(p, f) ?? Math.max(0, Number(old) || 0));
  if (pack.t === 'd') total = dozen * pack.n * adjMul(adjOf(p, 'd'));
  else if (pack.t === 'h') total = (dozen / 2) * pct('h', cfg.halfPct);
  else if (pack.t === 'q') total = (dozen / 4) * pct('q', cfg.quarterPct);
  else total = (dozen / 12) * pack.n * pct('p', cfg.piecePct);
  const minDozens = Number(cfg.discountMinDozens) || 0, discountPct = Math.max(0, Math.min(100, Number(cfg.discountPct) || 0));
  if (pack.t === 'd' && minDozens >= 2 && pack.n >= minDozens && discountPct > 0) total *= 1 - discountPct / 100;
  return Math.round((total + Number.EPSILON) * 100) / 100;
}
const packLabel = pk => pk.t === 'd' ? `${pk.n} ${T('pk.dozen')} (${12 * pk.n} ${T('pk.piece')})` : pk.t === 'h' ? `${T('pk.half')} (${T('pk.half.sub')})` : pk.t === 'q' ? `${T('pk.quarter')} (${T('pk.quarter.sub')})` : pcsWord(pk.n);
function openProduct(p, selMl, pre) {
  if (!p) return;
  const sec = secOf(p), simple = sec.mode === 'simple', k = keyOf(p, sec);
  let sel = pre ? pre.ml : (selMl || null), pack = pre ? { ...pre.pack } : defPack();
  const isEdit = !!pre, el = $('#pm');
  const draw = () => {
    const sz = sizesOf(p, k, sec);
    if (!sz.find(s => s.ml === sel)) sel = sz.length ? sz[0].ml : null;
    const C = packsCfg(), plist = C.pcs.slice();
    if (pack.t === 'p' && !plist.includes(pack.n)) { plist.push(pack.n); plist.sort((x, y) => x - y); }
    const cur = sz.find(s => s.ml === sel), pcs = piecesOf(pack), total = cur ? packPrice(p, sel, k, sec, pack) : null;
    const sizeBlock = simple
      ? `<div class="sum"><span>${esc(T('prod.price'))}</span><span>${cur && unitPriceOf(p, cur.ml, k, sec) != null ? money(unitPriceOf(p, cur.ml, k, sec)) : esc(askTxt())}</span></div>`
      : `<div class="lbl">${esc(T('prod.size'))}</div><div class="chips">${sz.map(s => `<button class="chip ${s.ml === sel ? 'on' : ''}" data-ml="${s.ml}"><b>${s.ml} ${esc(T('prod.ml'))}</b><small>${unitPriceOf(p, s.ml, k, sec) != null ? money(unitPriceOf(p, s.ml, k, sec)) : esc(askTxt())}</small></button>`).join('')}</div>`;
    el.innerHTML = `<button class="x" data-x aria-label="إغلاق">×</button>
      <div class="pm-img"><img src="${esc(p.img)}" alt=""></div>
      <h3 class="pm-n">${esc(p.name)}</h3>
      <div class="tags">${tagsHtml(p, sec)}</div>${notesHtml(p)}` +
      (sz.length ? `${sizeBlock}
      <div class="lbl">${esc(T('prod.qty'))}</div>
      ${C.dozen || pack.t === 'd' ? `<div class="pk ${pack.t === 'd' ? 'on' : ''}" data-pk="d"><span><b>${esc(T('pk.dozen'))}</b><small>${esc(T('pk.dozen.sub'))}</small></span><div class="qty"><button data-dn="-1" aria-label="أقل">−</button><b>${pack.t === 'd' ? pack.n : 1}</b><button data-dn="1" aria-label="أكثر">+</button></div></div>` : ''}
      ${C.half || pack.t === 'h' ? `<div class="pk ${pack.t === 'h' ? 'on' : ''}" data-pk="h"><span><b>${esc(T('pk.half'))}</b><small>${esc(T('pk.half.sub'))}</small></span></div>` : ''}
      ${C.quarter || pack.t === 'q' ? `<div class="pk ${pack.t === 'q' ? 'on' : ''}" data-pk="q"><span><b>${esc(T('pk.quarter'))}</b><small>${esc(T('pk.quarter.sub'))}</small></span></div>` : ''}
      ${plist.length ? `<div class="lbl">${esc(T('pk.single'))}</div>
      <div class="chips pc">${plist.map(n => `<button class="chip ${pack.t === 'p' && pack.n === n ? 'on' : ''}" data-pc="${n}"><b>${esc(pcsBtn(n))}</b></button>`).join('')}</div>` : ''}
      <div class="sum"><span>${esc(pcsWord(pcs))}</span><span>${total != null ? money(total) : esc(askTxt())}</span></div>
      <button class="cta" data-add>${esc(isEdit ? T('pk.save') : T('prod.add'))}</button>`
      : `<p class="none">${esc(T('prod.unavail'))}</p>`);
  };
  el.onclick = e => {
    if (e.target.closest('[data-x]')) return closeAll();
    const dn = e.target.closest('[data-dn]');
    if (dn) { pack = { t: 'd', n: Math.max(1, Math.min(99, (pack.t === 'd' ? pack.n : 1) + +dn.dataset.dn)) }; return draw(); }
    const pc = e.target.closest('[data-pc]'); if (pc) { pack = { t: 'p', n: +pc.dataset.pc }; return draw(); }
    const pkr = e.target.closest('[data-pk]'); if (pkr) { const t = pkr.dataset.pk; if (t !== pack.t) pack = t === 'd' ? { t: 'd', n: 1 } : { t, n: 1 }; return draw(); }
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
    <div class="sum"><span>${esc(T('offer.price'))}</span><span>${price != null ? money(price) : esc(askTxt())}</span></div>
    <button class="cta" data-addo>${esc(T('offer.add'))}</button>
    <button class="cta ghost" data-x>${esc(T('offer.back'))}</button>`;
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
const brName = (s, k) => { const sec = secById(s); const b = sec && brById(sec, k); return b ? b.name : ''; };
function addOfferToCart(o) {
  const price = (o.price !== undefined && o.price !== null && o.price !== '') ? Number(o.price) : null;
  const f = CART.find(i => isOffer(i) && i.oid === o.id);
  if (f) f.q = Math.min(99, f.q + 1); else CART.push({ t: 'offer', oid: o.id, text: o.text, img: o.img, price, q: 1 });
  saveCart(); toast(T('cart.offerAdded'));
}
function clearReplace() { replacing = null; const c = $('#repChip'); if (c) c.remove(); }
const cartHead = t => `<button class="x" data-x aria-label="إغلاق">×</button><div class="ch-h">${esc(t)}</div>`;
const qtyBox = q => `<div class="qty"><button data-q="-1" aria-label="أقل">−</button><b>${q}</b><button data-q="1" aria-label="أكثر">+</button></div>`;
function drawForm() {
  $('#cart').innerHTML = cartHead(T('form.title')) +
    `<label class="fld"><span>${esc(T('form.name'))}</span><input id="fName" autocomplete="name" value="${esc(form.name)}"></label>
     <label class="fld"><span>${esc(T('form.phone'))}</span><input id="fPhone" type="tel" inputmode="tel" autocomplete="tel" value="${esc(form.phone)}"></label>
     <label class="fld"><span>${esc(T('form.gov'))}</span><select id="fGov"><option value="" disabled ${form.gov ? '' : 'selected'}>${esc(T('form.govph'))}</option>${GOVS.map(g => `<option ${g === form.gov ? 'selected' : ''}>${g}</option>`).join('')}</select></label>
     <label class="fld"><span>${esc(T('form.addr'))}</span><textarea id="fAddr" rows="2">${esc(form.addr)}</textarea></label>
     <label class="fld"><span>${esc(T('form.note'))}</span><textarea id="fNote" rows="3" placeholder="${esc(T('form.noteph'))}">${esc(form.note)}</textarea></label>
     <button class="cta" data-send>${esc(T('form.send'))}</button>
     <button class="cta ghost" data-back>${esc(T('form.back'))}</button>`;
}
function openCart() { clearReplace(); step = 1; drawCart(); openLayer($('#cart')); $('#cart').scrollTop = 0; }
$('#cartBtn').addEventListener('click', openCart);
const FIELD = { fName: 'name', fPhone: 'phone', fGov: 'gov', fAddr: 'addr', fNote: 'note' };
function finishOrder(msg) {
  const a = document.createElement('a');
  a.href = `https://wa.me/${DB.settings.phone}?text=${encodeURIComponent(msg)}`; a.target = '_blank'; a.rel = 'noopener';
  document.body.appendChild(a); a.click(); a.remove();
  CART = []; saveCart(); form.note = ''; step = 1; closeAll(); toast(T('form.done'));
}
function checkForm() {
  const bad = (m, id) => { toast(m); const el = $('#' + id); if (el) el.focus(); return false; };
  const phone = norm(form.phone).replace(/\D/g, '');
  if (form.name.trim().length < 2) return bad(T('form.e1'), 'fName');
  if (phone.length < 10 || phone.length > 15) return bad(T('form.e2'), 'fPhone');
  if (!form.gov) return bad(T('form.e3'), 'fGov');
  if (form.addr.trim().length < 5) return bad(T('form.e4'), 'fAddr');
  return true;
}
const msgBody = (lines, total, unpriced) => {
  const note = form.note.trim();
  return `${T('order.head')}\nالاسم: ${form.name.trim()}\nالموبايل: ${form.phone.trim()}\nالمحافظة: ${form.gov}\nالعنوان: ${form.addr.trim()}\n\n${lines.join('\n')}\n\n` +
    (total ? `${T('cart.total')}: ${money(total)}${unpriced ? ' + أصناف بدون سعر' : ''}\n` : '') + (note ? `ملاحظات: ${note}\n` : '');
};
function updateBadge() { const b = $('#badge'); b.hidden = !CART.length; b.textContent = CART.length; }
function addToCart(item) {
  let at = -1;
  if (replacing) { at = CART.indexOf(replacing); clearReplace(); if (at >= 0) CART.splice(at, 1); }
  if (editing) { at = CART.indexOf(editing); editing = null; if (at >= 0) CART.splice(at, 1); }
  const f = at < 0 && item.pack.t === 'd' ? CART.find(i => !isOffer(i) && i.pid === item.pid && i.ml === item.ml && i.k === item.k && i.pack.t === 'd') : null;
  if (f) f.pack.n = Math.min(99, f.pack.n + item.pack.n);
  else if (at >= 0) CART.splice(at, 0, item); else CART.push(item);
  saveCart(); toast(T('cart.added'));
}
function drawCart() {
  const c = $('#cart');
  if (!CART.length) { step = 1; c.innerHTML = cartHead(T('cart.title')) + `<p class="none">${esc(T('cart.empty'))}</p>`; return; }
  if (step === 2) return drawForm();
  let total = 0, unpriced = false;
  const rows = CART.map((it, i) => {
    if (isOffer(it)) {
      if (it.price != null) total += it.price * it.q; else unpriced = true;
      return `<div class="row" data-i="${i}"><img src="${esc(it.img)}" alt="">
        <div class="inf"><b>${esc(T('cart.offer'))}</b><div class="otx">${esc(it.text)}</div>${qtyBox(it.q)}</div>
        <div class="sd"><span class="pr">${it.price != null ? money(it.price * it.q) : '—'}</span><button class="mini del" data-del>${esc(T('cart.del'))}</button></div></div>`;
    }
    const p = byId(it.pid), pr = packPrice(p, it.ml, it.k, secById(it.s) || secOf(p), it.pack);
    if (pr != null) total += pr; else unpriced = true;
    return `<div class="row" data-i="${i}"><img src="${esc(p.img)}" alt="">
      <div class="inf"><b>${esc(p.name)}</b><small>${[it.k !== 'std' ? brName(it.s, it.k) : '', it.ml ? it.ml + ' ' + T('prod.ml') : ''].filter(Boolean).join(' · ')}</small><div class="pkl">${esc(packLabel(it.pack))}</div></div>
      <div class="sd"><span class="pr">${pr != null ? money(pr) : '—'}</span><button class="mini" data-edit>${esc(T('cart.edit'))}</button><button class="mini" data-rep>${esc(T('cart.replace'))}</button><button class="mini del" data-del>${esc(T('cart.del'))}</button></div></div>`;
  }).join('');
  c.innerHTML = cartHead(T('cart.title')) + rows +
    `<div class="total"><span>${esc(T('cart.total'))}<small>${unpriced ? esc(T('cart.unpriced')) : ''}</small></span><span>${total ? money(total) : '—'}</span></div>
     <button class="cta" data-next>${esc(T('cart.next'))}</button>`;
}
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
    if (e.target.closest('[data-edit]')) { openProduct(byId(it.pid), null, { ml: it.ml, pack: it.pack }); editing = it; return; }
    if (e.target.closest('[data-rep]')) {
      replacing = it; closeAll();
      const b = document.createElement('button'); b.id = 'repChip'; b.className = 'rep-chip'; b.textContent = T('cart.repChip');
      b.onclick = clearReplace; document.body.appendChild(b); return;
    }
  }
});
['input', 'change'].forEach(ev => $('#cart').addEventListener(ev, e => { if (FIELD[e.target.id]) form[FIELD[e.target.id]] = e.target.value; }));
function sendOrder() {
  if (!checkForm()) return;
  let total = 0, unpriced = false;
  const lines = CART.map((it, n) => {
    if (isOffer(it)) {
      if (it.price != null) total += it.price * it.q; else unpriced = true;
      return `${n + 1}) ${T('cart.offer')}: ${it.text.replace(/\s+/g, ' ')} × ${it.q}` + (it.price != null ? ` = ${money(it.price * it.q)}` : ` (${askTxt()})`);
    }
    const p = byId(it.pid), pr = packPrice(p, it.ml, it.k, secById(it.s) || secOf(p), it.pack);
    if (pr != null) total += pr; else unpriced = true;
    return `${n + 1}) ${dispName(p)}${it.k !== 'std' && brName(it.s, it.k) ? ' (' + brName(it.s, it.k) + ')' : ''}${it.ml ? ' — ' + it.ml + ' ' + T('prod.ml') : ''} — ${packLabel(it.pack)}` +
      (pr != null ? ` = ${money(pr)}` : ` (${askTxt()})`);
  });
  finishOrder(msgBody(lines, total, unpriced));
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
