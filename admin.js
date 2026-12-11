(() => {
'use strict';
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const MODE = { tiers: 'عطور بجودات (أوريجينال / أوتلت / ...)', sizes: 'عطور بأحجام', simple: 'منتج بسعر واحد' };
const secs = () => DB.settings.sections, tiers = () => DB.settings.tiers;
const secById = id => secs().find(s => s.id === id), tierById = id => tiers().find(t => t.id === id);
const secName = id => (secById(id) || {}).name || '';
const keysFor = (mode, tierId) => mode === 'tiers' ? (tierId && tierById(tierId) ? [[tierId, tierById(tierId).name]] : tiers().map(t => [t.id, t.name])) : [['std', 'السعر']];
// شبكة الأسعار: خانة سعر لكل جودة، ومع أكثر من جودة تظهر علامة إتاحة الحجم في كل جودة
const priceGrid = (attr, aattr, ml, vals, defs, av, keys) => '<div class="pgrid">' + keys.map(([k, t]) => `<label><small>${keys.length > 1 ? `<input type="checkbox" ${aattr}="${ml}:${k}" ${av && av[k] === false ? '' : 'checked'}>` : ''}${esc(t)}</small><input type="number" inputmode="decimal" min="0" ${attr}="${ml}:${k}" placeholder="${defs && defs[k] != null ? 'الافتراضي ' + defs[k] : 'سعر القطعة'}" value="${vals && vals[k] != null ? vals[k] : ''}"></label>`).join('') + '</div>';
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
  DB = JSON.parse(j.text); JB.migrate(DB);
  status('متصل — التعديلات تُنشر على الموقع عند الحفظ');
  renderAll();
}
async function save() {
  if (!DB) return;
  const out = JB.compat(JSON.parse(JSON.stringify(DB)));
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
function resize(file, max) {
  max = max || 1000;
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
async function stageImage(file, path, max) { pending[path] = await resize(file, max); return path; }

/* ---------- تبويبات ---------- */
const TABS = ['products', 'sections', 'offers', 'sizes', 'bulk'];
$('#tabs').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  [...$('#tabs').children].forEach(x => x.classList.toggle('on', x === b));
  TABS.forEach(t => $('#t-' + t).hidden = t !== b.dataset.t);
});
function renderAll() { renderProducts(); renderSections(); renderOffers(); renderSizes(); renderBulk(); }
const mv = (arr, i, d) => { const j = i + d; if (j < 0 || j >= arr.length) return false; [arr[i], arr[j]] = [arr[j], arr[i]]; return true; };

/* ---------- العطور / المنتجات ---------- */
let fq = '', fc = 'all';
function filtered() {
  const q = AR(fq).trim().toLowerCase();
  return DB.products.filter(p => {
    if (fc === 'none' && p.sec) return false;
    if (fc === 'hidden' && !p.hidden) return false;
    if (fc !== 'all' && fc !== 'none' && fc !== 'hidden' && p.sec !== fc) return false;
    return !q || String(p.id) === q || AR(p.name).toLowerCase().includes(q);
  });
}
function renderProducts() {
  const el = $('#t-products');
  const keep = document.activeElement && document.activeElement.id === 'pq';
  el.innerHTML = `<div class="bar"><input id="pq" type="search" placeholder="بحث بالرقم أو الاسم" value="${esc(fq)}">
    <select id="pf"><option value="all">كل المنتجات</option><option value="none">غير مصنفة</option><option value="hidden">المخفية</option>${secs().map(s => `<option value="${esc(s.id)}">${esc(s.name)}</option>`).join('')}</select>
    <button class="btn fill" id="addP">إضافة منتج</button></div>
    <div class="note" style="margin-bottom:8px">إجمالي ${DB.products.length} منتج — الأكثر مبيعاً: ${DB.products.filter(p => p.best).length}/6 — المخفي: ${DB.products.filter(p => p.hidden).length}</div><div id="plist"></div>`;
  $('#pf').value = fc;
  const list = filtered(), part = list.slice(0, shown);
  $('#plist').innerHTML = part.map(p => `<button class="arow" data-id="${p.id}"><img src="${esc(imgSrc(p.img))}" alt="" loading="lazy">
    <span class="m"><b>${esc(p.name)}</b><small>${p.sec && secById(p.sec) ? `<span class="tag g">${esc(secName(p.sec))}</span>` : '<span class="tag">غير مصنف</span>'}${p.tier && tierById(p.tier) ? `<span class="tag g">${esc(tierById(p.tier).name)}</span>` : ''}${p.best ? '<span class="tag g">★ الأكثر مبيعاً</span>' : ''}${p.hidden ? '<span class="tag">مخفي</span>' : ''}</small></span></button>`).join('') +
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
  if (isNew) p = { id: Math.max(0, ...DB.products.map(x => x.id)) + 1, name: '', img: '', sec: null, tier: null, best: false, hidden: false, over: {}, _new: true };
  p.over = p.over || {};
  const bestCount = () => DB.products.filter(x => x.best && x.id !== p.id).length;
  const draw = (keepScroll) => {
    const top = sheet.scrollTop;
    const sec = p.sec ? secById(p.sec) : null;
    const tiered = sec && sec.mode === 'tiers';
    if (!tiered) p.tier = null;
    const selS = `<option value="">غير مصنف (يظهر في أقسام العطور)</option>` + secs().map(s => `<option value="${esc(s.id)}" ${p.sec === s.id ? 'selected' : ''}>${esc(s.name)}${s.hidden ? ' (مخفي)' : ''}</option>`).join('');
    const selT = `<option value="">بدون تحديد (يظهر في كل الجودات)</option>` + tiers().map(t => `<option value="${esc(t.id)}" ${p.tier === t.id ? 'selected' : ''}>${esc(t.name)}</option>`).join('');
    let pricing;
    if (!sec) pricing = '<p class="note">اختر القسم أولاً لتظهر الأحجام والأسعار الخاصة بهذا المنتج.</p>';
    else if (sec.mode === 'simple') pricing = `<label class="f"><span>سعر القطعة (ج.م)</span><input type="number" id="pprice" min="0" inputmode="decimal" value="${p.price != null && p.price !== '' ? p.price : ''}" placeholder="فارغ = السعر عند التأكيد"></label>`;
    else {
      const keys = keysFor(sec.mode, p.tier);
      pricing = '<p class="note" style="margin:0 0 8px">اترك السعر فارغاً لاستخدام السعر الافتراضي للقسم. أزل العلامة لإخفاء الحجم نهائياً عن العميل.</p>' + (sec.sizes || []).map(s => {
        const o = p.over[s.ml] || {}, on = o.on != null ? o.on : s.on;
        const av = {}; keys.forEach(([k]) => { av[k] = (o.q && o.q[k] != null) ? o.q[k] : !(s.q && s.q[k] === false); });
        return `<div class="card"><label class="ck" style="margin:0 0 6px"><input type="checkbox" data-on="${s.ml}" ${on ? 'checked' : ''}>${s.ml} مل</label>${priceGrid('data-pr', 'data-pq', s.ml, o.price, s.price, av, keys)}</div>`;
      }).join('') || '<p class="note">لا توجد أحجام لهذا القسم. أضفها من تبويب «الأحجام والأسعار».</p>';
    }
    openSheet(`<h2>${isNew ? 'إضافة منتج جديد' : 'منتج رقم ' + p.id}</h2>
    ${p.img ? `<img class="thumb" id="pthumb" src="${esc(imgSrc(p.img))}" alt="">` : '<img class="thumb" id="pthumb" alt="" hidden>'}
    <label class="f"><span>${isNew ? 'صورة المنتج (إلزامية)' : 'تغيير الصورة'}</span><input type="file" id="pfile" accept="image/*"></label>
    <label class="f"><span>الاسم (يظهر تحت الصورة)</span><input type="text" id="pname" value="${esc(p.name)}" placeholder="مثال: اسم العطر"></label>
    <label class="f"><span>القسم</span><select id="psec">${selS}</select></label>
    ${tiered ? `<label class="f"><span>الاختيار داخل القسم</span><select id="ptier">${selT}</select></label>` : ''}
    <label class="ck"><input type="checkbox" id="pbest" ${p.best ? 'checked' : ''}>من الأكثر مبيعاً (6 كحد أقصى)</label>
    <label class="ck"><input type="checkbox" id="phid" ${p.hidden ? 'checked' : ''}>إخفاء هذا المنتج من الموقع</label>
    <button class="btn" id="ntToggle" style="width:100%;margin-top:12px;text-align:right">النوتات العطرية ${p.notes ? '▴' : '▾'}</button>
    <div id="ntBox" ${p.notes ? '' : 'hidden'} style="margin-top:8px">
      <textarea id="pnotes" rows="4" placeholder="اكتب النوتات هنا، مثال: أعلى: برغموت · قلب: ورد · قاعدة: عنبر ومسك">${esc(p.notes || '')}</textarea>
      <label class="ck"><input type="checkbox" id="pnshow" ${p.notesShow === false ? '' : 'checked'}>إظهار النوتات في الموقع (تظهر فقط لو فيها كلام)</label>
    </div>
    <h3 style="margin:16px 0 4px;color:#e8c765;font-size:17px">${sec && sec.mode === 'simple' ? 'السعر' : 'الأحجام والأسعار لهذا المنتج'}</h3>${pricing}
    <button class="btn fill" id="pdone" style="width:100%;margin-top:6px">${isNew ? 'إضافة المنتج' : 'تم'}</button>
    ${isNew ? '' : '<button class="btn red" id="pdel" style="width:100%;margin-top:10px">حذف المنتج نهائياً</button>'}`);
    if (keepScroll) sheet.scrollTop = top;
  };
  draw();
  sheet.onchange = async e => {
    const t = e.target; markDirty();
    if (t.id === 'pfile' && t.files[0]) {
      try { const path = `assets/uploads/p-${p.id}-${stamp()}.jpg`; p.img = await stageImage(t.files[0], path); const th = $('#pthumb'); th.src = imgSrc(p.img); th.hidden = false; } catch (er) { toast(er.message); }
    } else if (t.id === 'pname') p.name = t.value.trim();
    else if (t.id === 'psec') { p.sec = t.value || null; const s = p.sec && secById(p.sec); if (!s || s.mode !== 'tiers') p.tier = null; draw(true); }
    else if (t.id === 'ptier') { p.tier = t.value || null; draw(true); }
    else if (t.id === 'pprice') { if (t.value === '') delete p.price; else p.price = Math.max(0, +t.value); }
    else if (t.id === 'phid') p.hidden = t.checked;
    else if (t.id === 'pnotes') { const v = t.value.trim(); if (v) p.notes = v; else delete p.notes; }
    else if (t.id === 'pnshow') { if (t.checked) delete p.notesShow; else p.notesShow = false; }
    else if (t.id === 'pbest') { if (t.checked && bestCount() >= 6) { t.checked = false; toast('الحد الأقصى 6 منتجات في الأكثر مبيعاً. أزل واحداً أولاً.'); } else p.best = t.checked; }
    else if (t.dataset.on) {
      const ml = t.dataset.on, sec = secById(p.sec), def = sec.sizes.find(s => String(s.ml) === ml).on; const o = p.over[ml] = p.over[ml] || {};
      if (t.checked === def) delete o.on; else o.on = t.checked; if (!Object.keys(o).length) delete p.over[ml];
    } else if (t.dataset.pr) {
      const [ml, k] = t.dataset.pr.split(':'), o = p.over[ml] = p.over[ml] || {}; o.price = o.price || {};
      if (t.value === '') delete o.price[k]; else o.price[k] = Math.max(0, +t.value);
      if (!Object.keys(o.price).length) delete o.price; if (!Object.keys(o).length) delete p.over[ml];
    } else if (t.dataset.pq) {
      const [ml, k] = t.dataset.pq.split(':'), sz = secById(p.sec).sizes.find(x => String(x.ml) === ml);
      const defv = !(sz.q && sz.q[k] === false), o = p.over[ml] = p.over[ml] || {}; o.q = o.q || {};
      if (t.checked === defv) delete o.q[k]; else o.q[k] = t.checked;
      if (!Object.keys(o.q).length) delete o.q; if (!Object.keys(o).length) delete p.over[ml];
    }
  };
  sheet.onclick = e => {
    if (e.target.id === 'ntToggle') { const bx = $('#ntBox'); bx.hidden = !bx.hidden; e.target.textContent = 'النوتات العطرية ' + (bx.hidden ? '▾' : '▴'); return; }
    if (e.target.id === 'pdel') { if (confirm('حذف المنتج رقم ' + p.id + ' نهائياً؟')) { DB.products = DB.products.filter(x => x.id !== p.id); markDirty(); closeSheet(); } return; }
    if (e.target.id === 'pdone') {
      const nm = $('#pname').value.trim(); if (nm) p.name = nm;
      if (isNew) {
        if (!p.img) return toast('اختر صورة للمنتج أولاً');
        if (!p.name) p.name = String(p.id);
        delete p._new; DB.products.push(p); markDirty();
      }
      closeSheet();
    }
  };
}

/* ---------- الأقسام والجودات ---------- */
const imgBox = (label, path, fileAttr, delAttr) => `<div class="imgrow">${path ? `<img class="sthumb" src="${esc(imgSrc(path))}" alt="">` : '<span class="sthumb empty">لا توجد</span>'}
  <div style="flex:1;min-width:0"><span class="note">${label}</span><input type="file" accept="image/*" ${fileAttr}>${path ? `<button class="btn red sm" ${delAttr}>حذف الصورة</button>` : ''}</div></div>`;
function renderSections() {
  const el = $('#t-sections');
  el.innerHTML = `<div class="card"><h3>الأقسام</h3><p>غيّر اسم أي قسم، أخفِه، أضف قسماً جديداً، وتحكم في صورة القسم في الصفحة الرئيسية وصورة الهيدر التي تظهر أعلى صفحته.</p>
    ${secs().map((s, i) => `<div class="card sub" data-si="${i}">
      <label class="f" style="margin-top:0"><span>اسم القسم</span><input type="text" data-sn value="${esc(s.name)}"></label>
      <div class="note" style="margin-top:4px">النوع: ${MODE[s.mode] || ''}</div>
      <label class="ck"><input type="checkbox" data-sh ${s.hidden ? 'checked' : ''}>إخفاء هذا القسم من الموقع</label>
      ${imgBox('صورة القسم في الصفحة الرئيسية', s.img, 'data-sfile="img"', 'data-sdel="img"')}
      ${imgBox('صورة هيدر القسم (تظهر أعلى صفحة القسم)', s.hdr, 'data-sfile="hdr"', 'data-sdel="hdr"')}
      <label class="ck"><input type="checkbox" data-shs ${s.showHdr !== false ? 'checked' : ''}>إظهار صورة الهيدر</label>
      <div class="mvrow"><button class="btn sm" data-mv="-1">▲ أعلى</button><button class="btn sm" data-mv="1">▼ أسفل</button><button class="btn red sm" data-sdelete>حذف القسم</button></div></div>`).join('')}
    <button class="btn fill" id="addS" style="width:100%">إضافة قسم جديد</button></div>
  <div class="card"><h3>اختيارات عطور الرجال والنساء</h3><p>الأيقونات البرتقالية التي تظهر أول ما يدخل العميل قسم الرجال أو النساء (أوريجينال، أوتلت، ماستر بوكس، كوبي).</p>
    ${tiers().map((t, i) => `<div class="card sub" data-ti="${i}">
      <label class="f" style="margin-top:0"><span>الاسم</span><input type="text" data-tn value="${esc(t.name)}"></label>
      <label class="ck"><input type="checkbox" data-th ${t.hidden ? 'checked' : ''}>إخفاء هذا الاختيار</label>
      <div class="mvrow"><button class="btn sm" data-tmv="-1">▲ أعلى</button><button class="btn sm" data-tmv="1">▼ أسفل</button><button class="btn red sm" data-tdel>حذف</button></div></div>`).join('')}
    <button class="btn fill" id="addT" style="width:100%">إضافة اختيار جديد</button></div>`;
}
$('#t-sections').addEventListener('change', async e => {
  const t = e.target, c = t.closest('.card.sub'); if (!c) return;
  if (c.dataset.si != null) {
    const s = secs()[+c.dataset.si]; markDirty();
    if (t.matches('[data-sn]')) { const v = t.value.trim(); if (v) s.name = v; else t.value = s.name; }
    else if (t.matches('[data-sh]')) s.hidden = t.checked;
    else if (t.matches('[data-shs]')) s.showHdr = t.checked;
    else if (t.matches('[data-sfile]') && t.files[0]) {
      const f = t.dataset.sfile;
      try { s[f] = await stageImage(t.files[0], `assets/uploads/sec-${s.id}-${f}-${stamp()}.jpg`, f === 'hdr' ? 1400 : 800); renderSections(); } catch (er) { toast(er.message); }
    }
  } else if (c.dataset.ti != null) {
    const x = tiers()[+c.dataset.ti]; markDirty();
    if (t.matches('[data-tn]')) { const v = t.value.trim(); if (v) x.name = v; else t.value = x.name; }
    else if (t.matches('[data-th]')) x.hidden = t.checked;
  }
});
$('#t-sections').addEventListener('click', e => {
  const t = e.target;
  if (t.id === 'addS') return addSection();
  if (t.id === 'addT') return addTier();
  const c = t.closest('.card.sub'); if (!c) return;
  if (c.dataset.si != null) {
    const i = +c.dataset.si, s = secs()[i];
    if (t.matches('[data-mv]')) { if (mv(secs(), i, +t.dataset.mv)) { markDirty(); renderSections(); } }
    else if (t.matches('[data-sdel]')) { s[t.dataset.sdel] = ''; markDirty(); renderSections(); }
    else if (t.matches('[data-sdelete]')) {
      const n = DB.products.filter(p => p.sec === s.id).length;
      if (confirm(`حذف قسم «${s.name}» نهائياً؟` + (n ? `\nسيصبح ${n} منتج بدون قسم (غير مصنف).` : '') + '\nلو تريد إخفاءه فقط استخدم خيار الإخفاء.')) {
        DB.products.forEach(p => { if (p.sec === s.id) { p.sec = null; p.tier = null; } });
        secs().splice(i, 1); markDirty(); renderSections();
      }
    }
  } else if (c.dataset.ti != null) {
    const i = +c.dataset.ti, x = tiers()[i];
    if (t.matches('[data-tmv]')) { if (mv(tiers(), i, +t.dataset.tmv)) { markDirty(); renderSections(); } }
    else if (t.matches('[data-tdel]')) {
      const n = DB.products.filter(p => p.tier === x.id).length;
      if (confirm(`حذف الاختيار «${x.name}» نهائياً؟` + (n ? `\nسيظهر ${n} منتج في كل الاختيارات.` : '') + '\nلو تريد إخفاءه فقط استخدم خيار الإخفاء.')) {
        DB.products.forEach(p => { if (p.tier === x.id) p.tier = null; });
        tiers().splice(i, 1); markDirty(); renderSections();
      }
    }
  }
});
function addSection() {
  openSheet(`<h2>إضافة قسم جديد</h2>
    <label class="f"><span>اسم القسم</span><input type="text" id="sname" placeholder="مثال: بخور وعود"></label>
    <label class="f"><span>نوع القسم</span><select id="smode">
      <option value="sizes">عطور أو منتجات بأحجام وأسعار (مثل بادي سبلاش)</option>
      <option value="tiers">عطور بجودات (مثل الرجال والنساء)</option>
      <option value="simple">منتج بسعر واحد (مثل كوزماتكس)</option></select></label>
    <label class="f" id="smlw"><span>الأحجام بالمل (افصل بينها بفاصلة)</span><input type="text" id="sml" value="50, 75, 100" inputmode="numeric"></label>
    <button class="btn fill" id="sdone" style="width:100%;margin-top:14px">إضافة القسم</button>`);
  sheet.onchange = e => { if (e.target.id === 'smode') $('#smlw').hidden = e.target.value === 'simple'; };
  sheet.onclick = e => {
    if (e.target.id !== 'sdone') return;
    const name = $('#sname').value.trim(); if (!name) return toast('اكتب اسم القسم');
    const mode = $('#smode').value, sec = { id: 'x' + stamp(), name, mode, hidden: false, img: '', hdr: '', showHdr: true };
    if (mode !== 'simple') {
      const mls = [...new Set(AR($('#sml').value).split(/[,،\s]+/).map(Number).filter(n => n > 0))].sort((a, b) => a - b);
      if (!mls.length) return toast('اكتب حجماً واحداً على الأقل');
      sec.sizes = JB.mkSizes(mls, JB.keysOf(mode, tiers()), [], null);
    }
    secs().push(sec); markDirty(); closeSheet();
    [...$('#tabs').children].find(b => b.dataset.t === 'sections').click();
  };
}
function addTier() {
  openSheet(`<h2>إضافة اختيار جديد</h2><label class="f"><span>الاسم</span><input type="text" id="tname" placeholder="مثال: تستر"></label>
    <button class="btn fill" id="tdone" style="width:100%;margin-top:14px">إضافة</button>`);
  sheet.onchange = null;
  sheet.onclick = e => {
    if (e.target.id !== 'tdone') return;
    const name = $('#tname').value.trim(); if (!name) return toast('اكتب الاسم');
    tiers().push({ id: 't' + stamp(), name, hidden: false }); markDirty(); closeSheet();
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

/* ---------- الأحجام الافتراضية لكل قسم ---------- */
function renderSizes() {
  const list = secs().filter(s => s.mode !== 'simple');
  $('#t-sizes').innerHTML = `<p class="note">كل الأسعار هنا هي سعر القطعة الواحدة بالجملة، والإجمالي = سعر القطعة × عدد القطع (دستة = 12 قطعة). اختر هنا الأحجام التي تظهر في كل قسم وأسعارها الافتراضية. الحجم الذي تزيل علامته لا يظهر للعميل نهائياً. تقدر تغيّر الأحجام والأسعار لمنتج معين من صفحة تعديله. الحجم بلا سعر يظهر للعميل «السعر عند التأكيد».</p>` +
    (list.map(s => { const keys = keysFor(s.mode, null); return `<div class="card" data-sec="${esc(s.id)}"><h3>${esc(s.name)}</h3>` +
      (s.sizes.map(z => `<div class="card sub"><label class="ck" style="margin:0 0 6px"><input type="checkbox" data-d="${z.ml}" ${z.on ? 'checked' : ''}>${z.ml} مل</label>${priceGrid('data-dp', 'data-dq', z.ml, z.price, null, z.q || {}, keys)}<button class="btn red sm" data-dsz="${z.ml}" style="margin-top:8px">حذف هذا الحجم</button></div>`).join('') || '<p class="note">لا توجد أحجام.</p>') +
      `<div class="bar" style="margin:10px 0 0"><input type="number" min="1" inputmode="numeric" data-newml placeholder="حجم جديد بالمل"><button class="btn" data-addsz>إضافة حجم</button></div></div>`; }).join('') || '<p class="note">لا توجد أقسام بأحجام.</p>');
}
$('#t-sizes').addEventListener('change', e => {
  const t = e.target, c = t.closest('[data-sec]'); if (!c) return; const sec = secById(c.dataset.sec); markDirty();
  const find = ml => sec.sizes.find(x => String(x.ml) === ml);
  if (t.dataset.d) find(t.dataset.d).on = t.checked;
  if (t.dataset.dq) { const [ml, k] = t.dataset.dq.split(':'), z = find(ml); z.q = z.q || {}; z.q[k] = t.checked; }
  if (t.dataset.dp) { const [ml, k] = t.dataset.dp.split(':'), z = find(ml); z.price = z.price || {}; z.price[k] = t.value === '' ? null : Math.max(0, +t.value); }
});
$('#t-sizes').addEventListener('click', e => {
  const t = e.target, c = t.closest('[data-sec]'); if (!c) return; const sec = secById(c.dataset.sec);
  if (t.dataset.dsz) { if (confirm('حذف حجم ' + t.dataset.dsz + ' مل من قسم «' + sec.name + '»؟')) { sec.sizes = sec.sizes.filter(x => String(x.ml) !== t.dataset.dsz); markDirty(); renderSizes(); } }
  else if (t.matches('[data-addsz]')) {
    const ml = Math.round(+AR(c.querySelector('[data-newml]').value));
    if (!(ml > 0)) return toast('اكتب حجماً صحيحاً');
    if (sec.sizes.some(x => x.ml === ml)) return toast('هذا الحجم موجود بالفعل');
    sec.sizes.push(...JB.mkSizes([ml], JB.keysOf(sec.mode, tiers()), [], null)); sec.sizes.sort((a, b) => a.ml - b.ml); markDirty(); renderSizes();
  }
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
  $('#t-bulk').innerHTML = `<div class="card"><h3>تصنيف مجموعة منتجات دفعة واحدة</h3>
    <p>اكتب أرقام المنتجات، مثال: 1-20, 25, 30-35</p>
    <textarea id="bids" rows="2" placeholder="أرقام المنتجات"></textarea>
    <label class="f"><span>القسم</span><select id="bsec"><option value="">بدون تغيير</option><option value="__none">بدون قسم (غير مصنف)</option>${secs().map(s => `<option value="${esc(s.id)}">${esc(s.name)}</option>`).join('')}</select></label>
    <label class="f"><span>الاختيار (أوريجينال / أوتلت / ...) — للرجال والنساء فقط</span><select id="btier"><option value="">بدون تغيير</option><option value="__none">بدون تحديد (يظهر في كل الاختيارات)</option>${tiers().map(t => `<option value="${esc(t.id)}">${esc(t.name)}</option>`).join('')}</select></label>
    <label class="f"><span>الظهور</span><select id="bvis"><option value="">بدون تغيير</option><option value="hide">إخفاء</option><option value="show">إظهار</option></select></label>
    <button class="btn fill" id="bapply" style="width:100%;margin-top:12px">تطبيق</button></div>
    <div class="card"><h3>الأكثر مبيعاً (6 كحد أقصى)</h3><p>اكتب أرقام المنتجات الستة التي تظهر في الصفحة الرئيسية.</p>
    <input type="text" id="bbest" value="${DB.products.filter(p => p.best).map(p => p.id).join(', ')}">
    <button class="btn fill" id="bbapply" style="width:100%;margin-top:12px">تعيين الأكثر مبيعاً</button></div>`;
}
$('#t-bulk').addEventListener('click', e => {
  if (e.target.id === 'bapply') {
    const ids = parseIds($('#bids').value).filter(i => DB.products.some(p => p.id === i));
    const sec = $('#bsec').value, tier = $('#btier').value, vis = $('#bvis').value;
    if (!ids.length) return toast('اكتب أرقام منتجات صحيحة');
    if (!sec && !tier && !vis) return toast('اختر قسماً أو اختياراً أو ظهوراً لتطبيقه');
    DB.products.forEach(p => {
      if (!ids.includes(p.id)) return;
      if (sec) { p.sec = sec === '__none' ? null : sec; const s = p.sec && secById(p.sec); if (!s || s.mode !== 'tiers') p.tier = null; }
      if (tier) { const s = p.sec && secById(p.sec); p.tier = (tier === '__none' || !s || s.mode !== 'tiers') ? null : tier; }
      if (vis) p.hidden = vis === 'hide';
    });
    markDirty(); toast('تم تعديل ' + ids.length + ' منتج'); renderProducts(); $('#bids').value = '';
  }
  if (e.target.id === 'bbapply') {
    const ids = parseIds($('#bbest').value).filter(i => DB.products.some(p => p.id === i));
    if (ids.length > 6) return toast('الحد الأقصى 6 منتجات');
    DB.products.forEach(p => p.best = ids.includes(p.id)); markDirty(); toast('تم تعيين الأكثر مبيعاً'); renderProducts();
  }
});

/* ---------- الدخول ---------- */
$('#loginBtn').addEventListener('click', () => login($('#pw').value));
$('#pw').addEventListener('keydown', e => { if (e.key === 'Enter') login($('#pw').value); });
$('#logoutBtn').addEventListener('click', () => { if (!dirty || confirm('فيه تعديلات لم تُحفظ. تسجيل الخروج؟')) { markDirty(false); logout(); } });
if (KEY) { document.body.classList.add('in'); loadDB().catch(e => status('⚠ ' + e.message)); }
})();
