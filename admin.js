(() => {
'use strict';
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const CATS = { oriental: 'شرقية', western: 'غربية', bodysplash: 'بادي سبلاش', blends: 'تركيبات عطرية' };
const QK = [['original', 'أوريجينال'], ['outlet', 'أوتلت'], ['copy', 'ماستر بوكس'], ['std', 'تركيبات وبادي سبلاش']];
const priceGrid = (attr, aattr, ml, vals, defs, av) => '<div class="pgrid">' + QK.map(([k, t]) => `<label><small><input type="checkbox" ${aattr}="${ml}:${k}" ${av && av[k] === false ? '' : 'checked'}>${t}</small><input type="number" inputmode="decimal" min="0" ${attr}="${ml}:${k}" placeholder="${defs && defs[k] != null ? 'الافتراضي ' + defs[k] : 'سعر القطعة'}" value="${vals && vals[k] != null ? vals[k] : ''}"></label>`).join('') + '</div>';
const GEN = { men: 'رجالي', women: 'نسائي', unisex: 'للجنسين' };
const AR = s => String(s ?? '').replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d));
let DB = null, dirty = false, shown = 80;
const pending = {};   // path -> {b64, preview}
const imgSrc = p => (pending[p] && pending[p].preview) || p;

const toast = m => { const t = $('#toast'); t.textContent = m; t.style.display = 'block'; clearTimeout(toast.t); toast.t = setTimeout(() => t.style.display = 'none', 2600); };
const status = m => { $('#status').textContent = m; };
function markDirty(v = true) { dirty = v; $('#saveBtn').disabled = !v; }
addEventListener('beforeunload', e => { if (dirty) { e.preventDefault(); e.returnValue = ''; } });

/* ---------- Worker (كلمة السر + النشر على GitHub) ---------- */
const WORKER = window.ADMIN_WORKER || 'https://aljabali-admin.download-my-app.workers.dev';
const REPO = window.ADMIN_REPO || ('MyDigital-ID/' + (location.pathname.split('/')[1] || ''));
let KEY = sessionStorage.getItem('jbw_admin_key') || '';
const ERR = { invalid_data: 'البيانات ناقصة فلم تُحفظ', path_not_allowed: 'مسار غير مسموح', bad_image: 'الصورة كبيرة أو غير صالحة', repo_not_allowed: 'المستودع غير مسموح في إعدادات الـ Worker', origin_not_allowed: 'الموقع غير مسموح في ALLOWED_ORIGINS بالـ Worker', file_not_found: 'ملف site-data.json غير موجود في المستودع' };
async function api(path, opt = {}) {
  let r;
  try { r = await fetch(WORKER + path + (path.includes('?') ? '&' : '?') + 'repo=' + encodeURIComponent(REPO), { ...opt, headers: { 'X-Admin-Key': KEY, 'Content-Type': 'application/json' } }); }
  catch (e) { throw new Error('تعذر الوصول للـ Worker، تأكد من الإنترنت'); }
  let j = {}; try { j = await r.json(); } catch (_) {}
  if (r.status === 401) { logout(); throw new Error('كلمة السر غير صحيحة أو انتهت الجلسة'); }
  if (!r.ok) throw new Error(ERR[j.error] || (j.error === 'github_error' ? 'GitHub رفض الطلب (' + (j.status || r.status) + ')، راجع صلاحيات التوكن' : 'خطأ ' + r.status));
  return j;
}
async function login(pw) {
  const le = $('#lerr'); le.textContent = '';
  if (!pw) { le.textContent = 'اكتب كلمة السر'; return; }
  const b = $('#loginBtn'); b.disabled = true;
  try {
    const r = await fetch(WORKER + '/ping', { headers: { 'X-Admin-Key': pw } });
    if (r.status === 401) { le.textContent = 'كلمة السر غير صحيحة'; return; }
    if (!r.ok) { le.textContent = 'خطأ في الاتصال (' + r.status + ')'; return; }
    KEY = pw; sessionStorage.setItem('jbw_admin_key', pw); document.body.classList.add('in'); $('#pw').value = '';
    await loadDB().catch(e => status('⚠ ' + e.message));
  } catch (e) { le.textContent = 'تعذر الوصول للـ Worker، تأكد من الإنترنت'; }
  finally { b.disabled = false; }
}
function logout() { KEY = ''; sessionStorage.removeItem('jbw_admin_key'); DB = null; document.body.classList.remove('in'); }
async function loadDB() {
  status('جارٍ تحميل البيانات…');
  const j = await api('/file?path=site-data.json');
  DB = JSON.parse(j.text);
  status('متصل — التعديلات تُنشر على الموقع عند الحفظ');
  renderAll();
}
async function save() {
  if (!DB) return;
  const out = JSON.parse(JSON.stringify(DB));
  const btn = $('#saveBtn'); btn.disabled = true; btn.textContent = 'جارٍ الحفظ…';
  try {
    for (const [p, v] of Object.entries(pending)) {
      status('رفع صورة…');
      await api('/file', { method: 'PUT', body: JSON.stringify({ path: p, b64: v.b64, message: 'upload image' }) });
      delete pending[p];
    }
    status('نشر البيانات…');
    await api('/file', { method: 'PUT', body: JSON.stringify({ path: 'site-data.json', text: JSON.stringify(out, null, 1), message: 'update from admin panel' }) });
    markDirty(false); status('تم الحفظ ✔ — يظهر في الموقع خلال دقيقة تقريباً'); toast('تم الحفظ والنشر');
  } catch (e) { markDirty(true); status('⚠ ' + e.message); toast('فشل الحفظ: ' + e.message); }
  btn.textContent = 'حفظ ونشر التغييرات';
}
$('#saveBtn').addEventListener('click', save);

/* ---------- صور ---------- */
function resize(file, max = 1000) {
  return new Promise((res, rej) => {
    const url = URL.createObjectURL(file), im = new Image();
    im.onload = () => {
      const k = Math.min(1, max / Math.max(im.width, im.height)), c = document.createElement('canvas');
      c.width = Math.round(im.width * k); c.height = Math.round(im.height * k);
      c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
      const d = c.toDataURL('image/jpeg', 0.86); URL.revokeObjectURL(url);
      res({ b64: d.split(',')[1], preview: d });
    };
    im.onerror = () => rej(new Error('تعذر قراءة الصورة'));
    im.src = url;
  });
}
const stamp = () => Date.now().toString(36);
async function stageImage(file, path) { pending[path] = await resize(file); return path; }

/* ---------- تبويبات ---------- */
$('#tabs').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  [...$('#tabs').children].forEach(x => x.classList.toggle('on', x === b));
  ['products', 'offers', 'sizes', 'bulk'].forEach(t => $('#t-' + t).hidden = t !== b.dataset.t);
});
function renderAll() { renderProducts(); renderOffers(); renderSizes(); renderBulk(); }

/* ---------- العطور ---------- */
let fq = '', fc = 'all';
function filtered() {
  const q = AR(fq).trim().toLowerCase();
  return DB.products.filter(p => {
    if (fc === 'none' && p.cat) return false;
    if (fc !== 'all' && fc !== 'none' && p.cat !== fc) return false;
    if (fc === 'hidden') return false;
    return !q || String(p.id) === q || AR(p.name).toLowerCase().includes(q);
  });
}
function renderProducts() {
  const el = $('#t-products');
  const keep = document.activeElement && document.activeElement.id === 'pq';
  el.innerHTML = `<div class="bar"><input id="pq" type="search" placeholder="بحث بالرقم أو الاسم" value="${esc(fq)}">
    <select id="pf"><option value="all">كل العطور</option><option value="none">غير مصنفة</option><option value="oriental">شرقية</option><option value="western">غربية</option><option value="bodysplash">بادي سبلاش</option><option value="blends">تركيبات عطرية</option></select>
    <button class="btn fill" id="addP">إضافة عطر</button></div>
    <div class="note" style="margin-bottom:8px">إجمالي ${DB.products.length} عطر — الأكثر مبيعاً: ${DB.products.filter(p => p.best).length}/6 — المخفي: ${DB.products.filter(p => p.hidden).length}</div><div id="plist"></div>`;
  $('#pf').value = fc;
  const list = filtered(), part = list.slice(0, shown);
  $('#plist').innerHTML = part.map(p => `<button class="arow" data-id="${p.id}"><img src="${esc(imgSrc(p.img))}" alt="" loading="lazy">
    <span class="m"><b>${esc(p.name)}</b><small>${p.cat ? `<span class="tag g">${CATS[p.cat]}</span>` : '<span class="tag">غير مصنف</span>'}${p.gender ? `<span class="tag g">${GEN[p.gender]}</span>` : ''}${p.best ? '<span class="tag g">★ الأكثر مبيعاً</span>' : ''}${p.hidden ? '<span class="tag">مخفي</span>' : ''}</small></span></button>`).join('') +
    (list.length > shown ? `<button class="btn" id="more" style="width:100%">عرض المزيد (${list.length - shown})</button>` : '') + (list.length ? '' : '<p class="note">لا توجد نتائج.</p>');
  if (keep) { const q = $('#pq'); q.focus(); q.setSelectionRange(q.value.length, q.value.length); }
}
$('#t-products').addEventListener('input', e => { if (e.target.id === 'pq') { fq = e.target.value; shown = 80; renderProducts(); } });
$('#t-products').addEventListener('change', e => { if (e.target.id === 'pf') { fc = e.target.value; shown = 80; renderProducts(); } });
$('#t-products').addEventListener('click', e => {
  if (e.target.id === 'more') { shown += 80; return renderProducts(); }
  if (e.target.id === 'addP') return editProduct(null);
  const r = e.target.closest('.arow'); if (r) editProduct(DB.products.find(p => p.id === +r.dataset.id));
});

/* ---------- نافذة التعديل ---------- */
const sheet = $('#sheet'), scrim = $('#scrim');
function openSheet(html) { sheet.innerHTML = html; sheet.classList.add('on'); scrim.classList.add('on'); sheet.scrollTop = 0; }
function closeSheet() { sheet.classList.remove('on'); scrim.classList.remove('on'); renderAll(); }
scrim.addEventListener('click', closeSheet);

function editProduct(p) {
  const isNew = !p;
  if (isNew) p = { id: Math.max(0, ...DB.products.map(x => x.id)) + 1, name: '', img: '', cat: null, gender: null, best: false, hidden: false, over: {}, _new: true };
  const sel = (map, v, blank) => `<option value="">${blank}</option>` + Object.entries(map).map(([k, t]) => `<option value="${k}" ${v === k ? 'selected' : ''}>${t}</option>`).join('');
  const sizes = DB.settings.sizes.map(s => {
    const o = (p.over || {})[s.ml] || {}, on = o.on != null ? o.on : s.on;
    const av = {}; QK.forEach(([k]) => { av[k] = (o.q && o.q[k] != null) ? o.q[k] : !(s.q && s.q[k] === false); });
    return `<div class="card"><label class="ck" style="margin:0 0 6px"><input type="checkbox" data-on="${s.ml}" ${on ? 'checked' : ''}>${s.ml} مل</label>${priceGrid('data-pr', 'data-pq', s.ml, o.price, s.price, av)}</div>`;
  }).join('');
  openSheet(`<h2>${isNew ? 'إضافة عطر جديد' : 'عطر رقم ' + p.id}</h2>
    ${p.img ? `<img class="thumb" id="pthumb" src="${esc(imgSrc(p.img))}" alt="">` : '<img class="thumb" id="pthumb" alt="" hidden>'}
    <label class="f"><span>${isNew ? 'صورة العطر (إلزامية)' : 'تغيير الصورة'}</span><input type="file" id="pfile" accept="image/*"></label>
    <label class="f"><span>الاسم (يظهر تحت الصورة)</span><input type="text" id="pname" value="${esc(p.name)}" placeholder="مثال: اسم العطر"></label>
    <label class="f"><span>القسم</span><select id="pcat">${sel(CATS, p.cat, 'غير مصنف (يظهر في كل الأقسام)')}</select></label>
    <label class="f"><span>الفئة</span><select id="pgen">${sel(GEN, p.gender, 'غير مصنف (يظهر في كل الفئات)')}</select></label>
    <label class="ck"><input type="checkbox" id="pbest" ${p.best ? 'checked' : ''}>من الأكثر مبيعاً (6 كحد أقصى)</label>
    <label class="ck"><input type="checkbox" id="phid" ${p.hidden ? 'checked' : ''}>إخفاء هذا العطر من الموقع</label>
    <button class="btn" id="ntToggle" style="width:100%;margin-top:12px;text-align:right">النوتات العطرية ${p.notes ? '▴' : '▾'}</button>
    <div id="ntBox" ${p.notes ? '' : 'hidden'} style="margin-top:8px">
      <textarea id="pnotes" rows="4" placeholder="اكتب النوتات هنا، مثال: أعلى: برغموت · قلب: ورد · قاعدة: عنبر ومسك">${esc(p.notes || '')}</textarea>
      <label class="ck"><input type="checkbox" id="pnshow" ${p.notesShow === false ? '' : 'checked'}>إظهار النوتات في الموقع (تظهر فقط لو فيها كلام)</label>
    </div>
    <h3 style="margin:16px 0 4px;color:#e8c765;font-size:17px">الأحجام والأسعار لهذا العطر</h3><p class="note" style="margin:0 0 8px">اترك السعر فارغاً لاستخدام السعر الافتراضي. أزل العلامة لإخفاء الحجم.</p>${sizes}
    <button class="btn fill" id="pdone" style="width:100%;margin-top:6px">${isNew ? 'إضافة العطر' : 'تم'}</button>
    ${isNew ? '' : '<button class="btn red" id="pdel" style="width:100%;margin-top:10px">حذف العطر نهائياً</button>'}`);
  p.over = p.over || {};
  const bestCount = () => DB.products.filter(x => x.best && x.id !== p.id).length;
  sheet.onchange = async e => {
    const t = e.target; markDirty();
    if (t.id === 'pfile' && t.files[0]) {
      try { const path = `assets/uploads/p-${p.id}-${stamp()}.jpg`; p.img = await stageImage(t.files[0], path); const th = $('#pthumb'); th.src = imgSrc(p.img); th.hidden = false; } catch (er) { toast(er.message); }
    } else if (t.id === 'pname') p.name = t.value.trim();
    else if (t.id === 'pcat') p.cat = t.value || null;
    else if (t.id === 'pgen') p.gender = t.value || null;
    else if (t.id === 'phid') p.hidden = t.checked;
    else if (t.id === 'pnotes') { const v = t.value.trim(); if (v) p.notes = v; else delete p.notes; }
    else if (t.id === 'pnshow') { if (t.checked) delete p.notesShow; else p.notesShow = false; }
    else if (t.id === 'pbest') { if (t.checked && bestCount() >= 6) { t.checked = false; toast('الحد الأقصى 6 عطور في الأكثر مبيعاً. أزل واحداً أولاً.'); } else p.best = t.checked; }
    else if (t.dataset.on) {
      const ml = t.dataset.on, def = DB.settings.sizes.find(s => String(s.ml) === ml).on; const o = p.over[ml] = p.over[ml] || {};
      if (t.checked === def) delete o.on; else o.on = t.checked; if (!Object.keys(o).length) delete p.over[ml];
    } else if (t.dataset.pr) {
      const [ml, k] = t.dataset.pr.split(':'), o = p.over[ml] = p.over[ml] || {}; o.price = o.price || {};
      if (t.value === '') delete o.price[k]; else o.price[k] = Math.max(0, +t.value);
      if (!Object.keys(o.price).length) delete o.price; if (!Object.keys(o).length) delete p.over[ml];
    } else if (t.dataset.pq) {
      const [ml, k] = t.dataset.pq.split(':'), sz = DB.settings.sizes.find(x => String(x.ml) === ml);
      const defv = !(sz.q && sz.q[k] === false), o = p.over[ml] = p.over[ml] || {}; o.q = o.q || {};
      if (t.checked === defv) delete o.q[k]; else o.q[k] = t.checked;
      if (!Object.keys(o.q).length) delete o.q; if (!Object.keys(o).length) delete p.over[ml];
    }
  };
  sheet.onclick = e => {
    if (e.target.id === 'ntToggle') { const bx = $('#ntBox'); bx.hidden = !bx.hidden; e.target.textContent = 'النوتات العطرية ' + (bx.hidden ? '▾' : '▴'); return; }
    if (e.target.id === 'pdel') { if (confirm('حذف العطر رقم ' + p.id + ' نهائياً؟')) { DB.products = DB.products.filter(x => x.id !== p.id); markDirty(); closeSheet(); } return; }
    if (e.target.id === 'pdone') {
      const nm = $('#pname').value.trim(); if (nm) p.name = nm;
      if (isNew) {
        if (!p.img) return toast('اختر صورة للعطر أولاً');
        if (!p.name) p.name = String(p.id);
        delete p._new; DB.products.push(p); markDirty();
      }
      closeSheet();
    }
  };
}

/* ---------- العروض ---------- */
function renderOffers() {
  const el = $('#t-offers');
  el.innerHTML = `<div class="bar"><button class="btn fill" id="addO">إضافة عرض</button></div>
    <p class="note">يظهر قسم العروض في آخر الصفحة الرئيسية. أي عرض تخفيه لا يظهر للعملاء، ولو أخفيت كل العروض يختفي القسم كله.</p>` +
    (DB.offers || []).map((o, i) => `<div class="card" data-i="${i}"><div style="display:flex;gap:10px;align-items:center"><img src="${esc(imgSrc(o.img))}" alt="" style="width:76px;height:76px;border-radius:8px;object-fit:cover"><div style="flex:1">
      <textarea rows="3" data-txt placeholder="نص العرض أو الخصم">${esc(o.text)}</textarea></div></div>
      <label class="f"><span>سعر العرض (اختياري)</span><input type="number" min="0" inputmode="decimal" data-oprice value="${o.price != null ? o.price : ''}" placeholder="فارغ = السعر عند التأكيد"></label>
      <label class="ck"><input type="checkbox" data-vis ${o.visible ? 'checked' : ''}>إظهار العرض في الموقع</label>
      <label class="f"><span>تغيير صورة العرض</span><input type="file" accept="image/*" data-file></label>
      <button class="btn red" data-del style="margin-top:10px">حذف العرض</button></div>`).join('');
}
$('#t-offers').addEventListener('change', async e => {
  const c = e.target.closest('.card'); if (!c) return; const o = DB.offers[+c.dataset.i]; markDirty();
  if (e.target.matches('[data-txt]')) o.text = e.target.value;
  else if (e.target.matches('[data-vis]')) o.visible = e.target.checked;
  else if (e.target.matches('[data-oprice]')) { const v = e.target.value; if (v === '') delete o.price; else o.price = Math.max(0, +v); }
  else if (e.target.matches('[data-file]') && e.target.files[0]) { try { o.img = await stageImage(e.target.files[0], `assets/uploads/offer-${o.id}-${stamp()}.jpg`); renderOffers(); } catch (er) { toast(er.message); } }
});
$('#t-offers').addEventListener('click', e => {
  if (e.target.id === 'addO') return addOffer();
  if (e.target.matches('[data-del]')) { const c = e.target.closest('.card'); if (confirm('حذف هذا العرض؟')) { DB.offers.splice(+c.dataset.i, 1); markDirty(); renderOffers(); } }
});
function addOffer() {
  openSheet(`<h2>إضافة عرض</h2><label class="f"><span>صورة العرض (إلزامية)</span><input type="file" id="ofile" accept="image/*"></label>
    <label class="f"><span>نص العرض أو الخصم</span><textarea id="otxt" rows="3"></textarea></label>
    <label class="f"><span>سعر العرض (اختياري)</span><input type="number" id="oprice" min="0" inputmode="decimal" placeholder="فارغ = السعر عند التأكيد"></label>
    <button class="btn fill" id="odone" style="width:100%;margin-top:14px">إضافة</button>`);
  sheet.onchange = null;
  sheet.onclick = async e => {
    if (e.target.id !== 'odone') return;
    const f = $('#ofile').files[0]; if (!f) return toast('اختر صورة للعرض');
    const id = 'o' + stamp();
    try { const img = await stageImage(f, `assets/uploads/offer-${id}.jpg`); const pv = $('#oprice').value; (DB.offers = DB.offers || []).push({ id, img, text: $('#otxt').value.trim(), visible: true, ...(pv !== '' ? { price: Math.max(0, +pv) } : {}) }); markDirty(); closeSheet(); } catch (er) { toast(er.message); }
  };
}

/* ---------- الأحجام الافتراضية ---------- */
function renderSizes() {
  $('#t-sizes').innerHTML = `<p class="note">كل الأسعار هنا هي سعر القطعة الواحدة بالجملة، والإجمالي = سعر القطعة × عدد القطع (دستة = 12 قطعة). الأسعار الافتراضية تنطبق على كل العطور، وتقدر تغيّرها لعطر معين من صفحة تعديله. علامة ✓ بجانب اسم الجودة = الحجم متاح في هذه الجودة، وأزلها لإخفاء الحجم في هذه الجودة فقط (يفضل ظاهراً في الجودات الأخرى). الحجم بلا سعر يظهر للعميل «السعر عند التأكيد».</p>` +
    DB.settings.sizes.map(s => `<div class="card"><label class="ck" style="margin:0 0 6px"><input type="checkbox" data-d="${s.ml}" ${s.on ? 'checked' : ''}>${s.ml} مل</label>${priceGrid('data-dp', 'data-dq', s.ml, s.price, null, s.q || {})}</div>`).join('');
}
$('#t-sizes').addEventListener('change', e => {
  const t = e.target; markDirty();
  if (t.dataset.d) DB.settings.sizes.find(s => String(s.ml) === t.dataset.d).on = t.checked;
  if (t.dataset.dq) { const [ml, k] = t.dataset.dq.split(':'), s = DB.settings.sizes.find(x => String(x.ml) === ml); s.q = s.q || {}; s.q[k] = t.checked; }
  if (t.dataset.dp) { const [ml, k] = t.dataset.dp.split(':'), s = DB.settings.sizes.find(x => String(x.ml) === ml); s.price = s.price || {}; s.price[k] = t.value === '' ? null : Math.max(0, +t.value); }
});

/* ---------- تصنيف جماعي ---------- */
function parseIds(txt) {
  const ids = new Set();
  AR(txt).split(/[,،\s]+/).filter(Boolean).forEach(part => {
    const m = /^(\d+)-(\d+)$/.exec(part);
    if (m) { for (let i = +m[1]; i <= +m[2]; i++) ids.add(i); } else if (/^\d+$/.test(part)) ids.add(+part);
  });
  return [...ids];
}
function renderBulk() {
  const opt = (map, blank) => `<option value="">${blank}</option>` + Object.entries(map).map(([k, t]) => `<option value="${k}">${t}</option>`).join('');
  $('#t-bulk').innerHTML = `<div class="card"><h3>تصنيف مجموعة عطور دفعة واحدة</h3>
    <p>اكتب أرقام العطور، مثال: 1-20, 25, 30-35</p>
    <textarea id="bids" rows="2" placeholder="أرقام العطور"></textarea>
    <label class="f"><span>القسم</span><select id="bcat">${opt(CATS, 'بدون تغيير')}</select></label>
    <label class="f"><span>الفئة</span><select id="bgen">${opt(GEN, 'بدون تغيير')}</select></label>
    <label class="f"><span>الظهور</span><select id="bvis"><option value="">بدون تغيير</option><option value="hide">إخفاء</option><option value="show">إظهار</option></select></label>
    <button class="btn fill" id="bapply" style="width:100%;margin-top:12px">تطبيق</button></div>
    <div class="card"><h3>الأكثر مبيعاً (6 عطور كحد أقصى)</h3><p>اكتب أرقام العطور الستة التي تظهر في الصفحة الرئيسية.</p>
    <input type="text" id="bbest" value="${DB.products.filter(p => p.best).map(p => p.id).join(', ')}">
    <button class="btn fill" id="bbapply" style="width:100%;margin-top:12px">تعيين الأكثر مبيعاً</button></div>`;
}
$('#t-bulk').addEventListener('click', e => {
  if (e.target.id === 'bapply') {
    const ids = parseIds($('#bids').value).filter(i => DB.products.some(p => p.id === i));
    const cat = $('#bcat').value, gen = $('#bgen').value, vis = $('#bvis').value;
    if (!ids.length) return toast('اكتب أرقام عطور صحيحة');
    if (!cat && !gen && !vis) return toast('اختر قسماً أو فئة أو ظهوراً لتطبيقه');
    DB.products.forEach(p => { if (ids.includes(p.id)) { if (cat) p.cat = cat; if (gen) p.gender = gen; if (vis) p.hidden = vis === 'hide'; } });
    markDirty(); toast('تم تعديل ' + ids.length + ' عطر'); renderProducts(); $('#bids').value = '';
  }
  if (e.target.id === 'bbapply') {
    const ids = parseIds($('#bbest').value).filter(i => DB.products.some(p => p.id === i));
    if (ids.length > 6) return toast('الحد الأقصى 6 عطور');
    DB.products.forEach(p => p.best = ids.includes(p.id)); markDirty(); toast('تم تعيين الأكثر مبيعاً'); renderProducts();
  }
});

/* ---------- الدخول ---------- */
$('#loginBtn').addEventListener('click', () => login($('#pw').value));
$('#pw').addEventListener('keydown', e => { if (e.key === 'Enter') login($('#pw').value); });
$('#logoutBtn').addEventListener('click', () => { if (!dirty || confirm('فيه تعديلات لم تُحفظ. تسجيل الخروج؟')) { markDirty(false); logout(); } });
if (KEY) { document.body.classList.add('in'); loadDB().catch(e => status('⚠ ' + e.message)); }
})();
