(() => {
'use strict';
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const AR = s => String(s ?? '').replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d));
const WH = JB.SITE === 'wholesale';
let DB = null, dirty = false;
const pending = {};   // path -> {b64, preview}
const imgSrc = p => (pending[p] && pending[p].preview) || p;
const stamp = () => Date.now().toString(36) + Math.floor(Math.random() * 46656).toString(36);
const toast = m => { const t = $('#toast'); t.textContent = m; t.style.display = 'block'; clearTimeout(toast.t); toast.t = setTimeout(() => t.style.display = 'none', 2600); };
const status = m => { $('#status').textContent = m; };
function markDirty(v = true) { dirty = v; $('#saveBtn').disabled = !v; }
addEventListener('beforeunload', e => { if (dirty) { e.preventDefault(); e.returnValue = ''; } });

/* ---------- Worker (كلمة السر + النشر على GitHub) ---------- */
const WORKER = window.ADMIN_WORKER || 'https://aljabali-admin.download-my-app.workers.dev';
const REPO = window.ADMIN_REPO || 'MyDigital-ID/elgbaly-perfumes';
const KEYNAME = (WH ? 'jbw' : 'jb') + '_admin_key';
let KEY = sessionStorage.getItem(KEYNAME) || '';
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
    KEY = pw; sessionStorage.setItem(KEYNAME, pw); document.body.classList.add('in'); $('#pw').value = '';
    await loadDB().catch(e => status('⚠ ' + e.message));
  } catch (e) { le.textContent = 'تعذر الوصول للـ Worker، تأكد من الإنترنت'; }
  finally { b.disabled = false; }
}
function logout() { KEY = ''; sessionStorage.removeItem(KEYNAME); DB = null; document.body.classList.remove('in'); }
async function loadDB() {
  status('جارٍ تحميل البيانات…');
  const j = await api('/file?path=site-data.json');
  DB = JSON.parse(j.text); JB.migrate(DB);
  status('متصل — التعديلات تُنشر على الموقع عند الحفظ');
  renderAll();
}
async function save() {
  const ae = document.activeElement; if (ae && ae.blur) ae.blur();
  await new Promise(r => setTimeout(r, 80));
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
async function stageImage(file, path, max) { pending[path] = await resize(file, max); return path; }

/* ---------- اختصارات البيانات ---------- */
const secs = () => DB.settings.sections;
const secById = id => secs().find(s => s.id === id);
const brById = (sec, id) => (sec.branches || []).find(b => b.id === id);
const prodsOf = sec => DB.products.filter(p => p.sec === sec.id);
const keyFor = (sec, p) => sec.priceByBranch ? ((brById(sec, p.br) || (sec.branches || [])[0] || {}).id || 'std') : 'std';
const grpItemName = (sec, p) => (sec.groups || []).map(g => { const i = (g.items || []).find(x => x.id === (p.grp || {})[g.id]); return i ? i.name : ''; }).filter(Boolean);
const mv = (arr, i, d) => { const j = i + d; if (j < 0 || j >= arr.length) return false; [arr[i], arr[j]] = [arr[j], arr[i]]; return true; };
const moneyHint = WH ? 'سعر القطعة' : 'السعر';

/* ---------- تبويبات ---------- */
const TABS = ['site', 'texts', 'offers', 'packs', 'adj'];
$('#tabs').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  [...$('#tabs').children].forEach(x => x.classList.toggle('on', x === b));
  TABS.forEach(t => $('#t-' + t).hidden = t !== b.dataset.t);
});
/* ---------- الكميات ---------- */
const pkWord = n => n === 1 ? 'قطعة واحدة' : n === 2 ? 'قطعتين' : n + ' قطع';
function packsCfg() {
  const p = DB.settings.packs || {};
  const pcs = Array.isArray(p.pcs) ? p.pcs.map(Number).filter(n => n >= 1 && n <= 999) : [5, 10, 15, 20, 30];
  return { dozen: p.dozen !== false, half: p.half !== false, quarter: p.quarter !== false, pcs: [...new Set(pcs)].sort((x, y) => x - y) };
}
function savePacks(c) { DB.settings.packs = { dozen: c.dozen, half: c.half, quarter: c.quarter, pcs: c.pcs }; markDirty(); renderPacks(); }
const packsEmpty = c => !c.dozen && !c.half && !c.quarter && !c.pcs.length;
function renderPacks() {
  const c = packsCfg();
  $('#t-packs').innerHTML = `<div class="card"><h3>الكميات التي تظهر للعميل</h3>
    <p class="note">أي كمية تعطّلها أو تحذفها هنا تختفي من نافذة المنتج في الموقع. سعر الدستة هو الأساس، وتُضبط نسب الزيادة وخصم الكميات لكل منتج على حدة.</p>
    <label class="ck"><input type="checkbox" data-pk="dozen" ${c.dozen ? 'checked' : ''}>دستة (12 قطعة) — مع عدّاد لزيادة عدد الدست</label>
    <label class="ck"><input type="checkbox" data-pk="half" ${c.half ? 'checked' : ''}>نصف دستة (6 قطع)</label>
    <label class="ck"><input type="checkbox" data-pk="quarter" ${c.quarter ? 'checked' : ''}>ربع دستة (3 قطع)</label></div>
    <div class="card"><h3>القطع الفردية</h3>
    <div class="pcs">${c.pcs.length ? c.pcs.map(n => `<span class="pchip">${pkWord(n)}<button data-pdel="${n}" aria-label="حذف">✕</button></span>`).join('') : '<span class="note">لا توجد قطع فردية.</span>'}</div>
    <label class="f"><span>إضافة عدد قطع جديد</span><div style="display:flex;gap:8px"><input type="number" id="pnew" min="1" max="999" inputmode="numeric" placeholder="مثال: 1 أو 2 أو 3"><button class="btn fill" id="padd" style="white-space:nowrap">إضافة</button></div></label></div>`;
}
$('#t-packs').addEventListener('change', e => {
  const k = e.target.dataset.pk; if (!k) return;
  const c = packsCfg(); c[k] = e.target.checked;
  if (packsEmpty(c)) { e.target.checked = true; return toast('لازم تفضل كمية واحدة على الأقل'); }
  savePacks(c);
});
$('#t-packs').addEventListener('click', e => {
  const c = packsCfg();
  if (e.target.id === 'padd') {
    const v = Math.floor(+$('#pnew').value);
    if (!(v >= 1 && v <= 999)) return toast('اكتب رقم من 1 إلى 999');
    if (c.pcs.includes(v)) return toast('الرقم ده موجود بالفعل');
    c.pcs.push(v); c.pcs.sort((x, y) => x - y); return savePacks(c);
  }
  const d = e.target.closest('[data-pdel]'); if (!d) return;
  c.pcs = c.pcs.filter(n => n !== +d.dataset.pdel);
  if (packsEmpty(c)) return toast('لازم تفضل كمية واحدة على الأقل');
  savePacks(c);
});
document.addEventListener('input', e => {
  const t = e.target;
  if (DB && t.matches('input,textarea,select') && !t.matches('[type=search],[type=file],#pnew,#pw') && t.closest('#t-site,#t-texts,#t-offers,#t-packs,#sheet')) markDirty();
});

/* ---------- تعديل الأسعار ---------- */
const ADJ = [['d', 'سعر الدستة'], ['h', 'نصف دستة'], ['q', 'ربع دستة'], ['p', 'القطعة']];
let adjSec = 'all', adjPid = null;
const adjList = () => DB.settings.priceAdj || [];
const prodById = id => DB.products.find(p => p.id === id);
const prodTitle = p => (/^\d+$/.test(String(p.name)) ? 'صنف ' + p.name : p.name) + ' — ' + ((secById(p.sec) || {}).name || '');
const adjRule = () => adjList().find(r => adjPid != null ? r.pid === adjPid : (r.pid == null && r.sec === adjSec));
function renderAdj() {
  if (adjPid != null && !prodById(adjPid)) adjPid = null;
  const r = adjRule() || {}, L = adjList().filter(x => x.pid == null ? (x.sec === 'all' || secById(x.sec)) : prodById(x.pid));
  const target = x => x.pid != null ? prodTitle(prodById(x.pid)) : x.sec === 'all' ? 'كل الأقسام' : 'كل أصناف ' + secById(x.sec).name;
  const txt = x => ADJ.filter(([f]) => x[f] != null).map(([f, n]) => `${n}: ${x[f] === 0 ? 'بدون تعديل' : (x[f] > 0 ? 'زيادة ' : 'خصم ') + Math.abs(x[f]) + '%'}`).join('<br>');
  $('#t-adj').innerHTML = `<div class="card"><h3>تعديل الأسعار</h3>
    <label class="f"><span>القسم</span><select id="asec"><option value="all">كل الأقسام</option>${secs().map(s => `<option value="${esc(s.id)}" ${s.id === adjSec ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select></label>
    <label class="f"><span>الصنف</span><input type="search" id="afind" placeholder="ابحث برقم أو اسم الصنف"></label>
    <div id="ares"></div>
    <p><b>التعديل على: ${esc(adjPid != null ? prodTitle(prodById(adjPid)) : 'الكل')}</b>${adjPid != null ? ' <button class="btn" id="aall">الكل</button>' : ''}</p>
    ${ADJ.map(([f, n]) => `<label class="f"><span>${n}</span><div style="display:flex;gap:8px;align-items:center"><select data-asign="${f}" style="width:auto"><option value="1">زيادة</option><option value="-1" ${r[f] < 0 ? 'selected' : ''}>خصم</option></select><input type="text" inputmode="decimal" data-aval="${f}" value="${r[f] != null ? Math.abs(r[f]) : ''}" placeholder="بدون" style="flex:1;min-width:0"><b>%</b></div></label>`).join('')}
    <p class="note">الخانة الفاضية لا تغيّر شيئًا. اكتب 0 لاستثناء صنف من تعديل القسم. بعد التطبيق اضغط «حفظ ونشر التغييرات».</p>
    <button class="btn fill" id="aok" style="width:100%">تطبيق</button></div>
    <div class="card"><h3>التعديلات الحالية</h3>${L.length ? L.map(x => `<div class="card sub" style="margin:8px 0"><b>${esc(target(x))}</b><p>${txt(x)}</p><button class="btn" data-aedit="${adjList().indexOf(x)}">تعديل</button> <button class="btn" data-adel="${adjList().indexOf(x)}">إلغاء</button></div>`).join('') : '<p class="note">لا توجد تعديلات.</p>'}</div>`;
}
$('#t-adj').addEventListener('change', e => { if (e.target.id === 'asec') { adjSec = e.target.value; adjPid = null; renderAdj(); } });
$('#t-adj').addEventListener('input', e => {
  if (e.target.id !== 'afind') return;
  const q = AR(e.target.value).trim().toLowerCase();
  const found = q ? DB.products.filter(p => (adjSec === 'all' || p.sec === adjSec) && AR(p.name).toLowerCase().includes(q)).sort((a, b) => (AR(b.name) === q) - (AR(a.name) === q)).slice(0, 8) : [];
  $('#ares').innerHTML = found.map(p => `<button class="btn" data-apick="${p.id}" style="display:flex;gap:8px;align-items:center;width:100%;margin:4px 0"><img src="${esc(imgSrc(p.img))}" alt="" style="width:40px;height:40px;object-fit:cover">${esc(prodTitle(p))}</button>`).join('') || (q ? '<p class="note">لا يوجد صنف بهذا الاسم.</p>' : '');
});
$('#t-adj').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.apick) { adjPid = DB.products.find(p => String(p.id) === b.dataset.apick).id; return renderAdj(); }
  if (b.id === 'aall') { adjPid = null; return renderAdj(); }
  if (b.dataset.aedit) { const x = adjList()[+b.dataset.aedit]; adjPid = x.pid ?? null; adjSec = x.pid != null ? prodById(x.pid).sec : x.sec; renderAdj(); return $('#t-adj').scrollIntoView(); }
  if (b.dataset.adel) { DB.settings.priceAdj.splice(+b.dataset.adel, 1); markDirty(); return renderAdj(); }
  if (b.id !== 'aok') return;
  const rule = adjPid != null ? { pid: adjPid } : { sec: adjSec };
  for (const [f, n] of ADJ) {
    const raw = AR($(`[data-aval="${f}"]`).value).replace(/[٫,]/g, '.').replace('%', '').trim();
    if (raw === '') continue;
    const v = Number(raw), sign = Number($(`[data-asign="${f}"]`).value);
    if (!(v >= 0 && v <= (sign < 0 ? 100 : 500))) return toast('راجع نسبة ' + n);
    rule[f] = v * sign || 0;
  }
  if (!ADJ.some(([f]) => rule[f] != null)) return toast('اكتب نسبة واحدة على الأقل');
  const old = adjRule(), L = adjList().filter(x => x !== old);
  L.push(rule); DB.settings.priceAdj = L; markDirty(); renderAdj(); toast('تم التطبيق، اضغط حفظ ونشر');
});
function renderAll() { renderSite(); renderTexts(); renderOffers(); renderPacks(); renderAdj(); }

/* ---------- نافذة سفلية ---------- */
const sheet = $('#sheet'), scrim = $('#scrim');
function openSheet(html) { sheet.innerHTML = html; sheet.classList.add('on'); scrim.classList.add('on'); sheet.scrollTop = 0; sheet.onchange = null; sheet.onclick = null; sheet.oninput = null; }
function closeSheet() { sheet.classList.remove('on'); scrim.classList.remove('on'); renderAll(); }
scrim.addEventListener('click', closeSheet);

/* =====================================================================
   تبويب «الموقع»: لوحة التحكم تعرض الموقع زي ما يشوفه العميل، وكل تعديل من نفس المكان
   ===================================================================== */
const NAV = { sec: null, br: '', gf: {}, q: '', sel: null, shown: 60 };
function renderSite() {
  const el = $('#t-site');
  const sec = NAV.sec && secById(NAV.sec);
  if (!sec) { NAV.sec = null; return renderSiteHome(el); }
  renderSection(el, sec);
}
function iconThumb(s) {
  if (s.img) return `<img src="${esc(imgSrc(s.img))}" alt="">`;
  return `<span class="ph">${s.icon ? esc(s.icon) : '▦'}</span>`;
}
function renderSiteHome(el) {
  el.innerHTML = `<p class="note">دي أقسام الموقع زي ما يشوفها العميل. اضغط على أي قسم لتدخله وتعدّل فيه كل حاجة: الفروع والتصنيفات والمنتجات والأسعار والصور.</p>` +
    secs().map((s, i) => `<div class="srow2" data-si="${i}">
      <button class="open" data-a="open" data-id="${esc(s.id)}">${iconThumb(s)}<span class="m"><b>${esc(s.name)}</b><small>${prodsOf(s).length} منتج · ${(s.branches || []).length} فرع${s.hidden ? ' · <em>مخفي</em>' : ''}</small></span></button>
      <div class="mv"><button class="btn sm" data-a="secmv" data-d="-1" aria-label="أعلى">▲</button><button class="btn sm" data-a="secmv" data-d="1" aria-label="أسفل">▼</button></div></div>`).join('') +
    `<button class="btn fill wide" data-a="addsec">+ قسم جديد</button>`;
}
function filteredProducts(sec) {
  const q = AR(NAV.q).trim().toLowerCase();
  return prodsOf(sec).filter(p => {
    if (NAV.br && p.br !== NAV.br) return false;
    for (const g in NAV.gf) if (NAV.gf[g] && (p.grp || {})[g] !== NAV.gf[g]) return false;
    return !q || String(p.id) === q || AR(p.name).toLowerCase().includes(q);
  });
}
function renderSection(el, sec) {
  const prods = prodsOf(sec), nb = (sec.branches || []).length, ng = (sec.groups || []).length;
  const keep = document.activeElement && document.activeElement.id === 'pq';
  const list = filteredProducts(sec), part = list.slice(0, NAV.shown), sel = NAV.sel;
  let h = `<div class="crumb"><button class="btn sm" data-a="home">← كل الأقسام</button></div>
  <div class="card"><label class="f" style="margin-top:0"><span>اسم القسم</span><input type="text" data-a="secname" value="${esc(sec.name)}"></label>
    <label class="ck"><input type="checkbox" data-a="sechide" ${sec.hidden ? 'checked' : ''}>إخفاء هذا القسم من الموقع</label>
    <div class="mvrow"><button class="btn sm" data-a="secset">⚙ إعدادات القسم: الصور والأحجام والأسعار والملاحظة</button></div></div>`;
  if (!nb && !ng && !sec.noWizard) h += `<div class="card wz"><h3>تحب تقسّم القسم؟</h3><p>مش لازم، تقدر تسيبه كل المنتجات مع بعض.</p>
    <p><b>فروع:</b> أيقونات يدخل منها العميل، زي أوريجينال وأوتلت أو ماكينات حلاقة رجالي ونسائي.<br><b>تصنيفات:</b> أزرار فلترة فوق المنتجات، زي النوع: رجالي | نسائي.</p>
    <div class="mvrow"><button class="btn fill sm" data-a="addbr">+ إنشاء فروع</button><button class="btn fill sm" data-a="addgrp">+ إنشاء تصنيفات</button><button class="btn sm" data-a="wzskip">لا، سيبه كده</button></div></div>`;
  h += `<div class="card"><h3>الفروع</h3><div class="chips2">
    <button class="chip ${NAV.br === '' ? 'on' : ''}" data-a="brsel" data-v="">الكل (${prods.length})</button>` +
    (sec.branches || []).map(b => `<button class="chip ${NAV.br === b.id ? 'on' : ''}" data-a="brsel" data-v="${esc(b.id)}">${b.icon && b.icon.v && b.icon.k !== 'img' ? esc(b.icon.v) + ' ' : ''}${esc(b.name)} (${prods.filter(p => p.br === b.id).length})${b.hidden ? ' 🚫' : ''}</button>`).join('') +
    `<button class="chip add" data-a="addbr">+ فرع جديد</button></div>
    <div class="mvrow">${nb ? '<button class="btn sm" data-a="mngbr">إدارة الفروع (الأسماء والأيقونات والترتيب)</button>' : ''}${NAV.br ? '<button class="btn sm" data-a="pickbr">اختيار منتجات هذا الفرع</button>' : ''}</div></div>`;
  h += `<div class="card"><h3>التصنيفات</h3>` +
    (sec.groups || []).map(g => `<div class="grp2"><b>${esc(g.name)}${g.hidden ? ' 🚫' : ''}</b><button class="chip ${!NAV.gf[g.id] ? 'on' : ''}" data-a="gfsel" data-g="${esc(g.id)}" data-v="">الكل</button>${(g.items || []).map(i => `<button class="chip ${NAV.gf[g.id] === i.id ? 'on' : ''}" data-a="gfsel" data-g="${esc(g.id)}" data-v="${esc(i.id)}">${esc(i.name)} (${prods.filter(p => (p.grp || {})[g.id] === i.id).length})</button>`).join('')}</div>`).join('') +
    `<div class="mvrow"><button class="btn sm" data-a="addgrp">+ تصنيف جديد</button>${ng ? '<button class="btn sm" data-a="mnggrp">إدارة التصنيفات وتوزيع المنتجات</button>' : ''}</div></div>`;
  h += `<div class="card"><h3>المنتجات (${list.length})${NAV.br ? ' — ' + esc((brById(sec, NAV.br) || {}).name || '') : ''}</h3>
    <div class="bar"><input id="pq" type="search" placeholder="بحث بالاسم أو الرقم" value="${esc(NAV.q)}"><button class="btn fill" data-a="addprod">+ منتج جديد هنا</button></div>
    <div class="mvrow" style="margin:0 0 10px">${sel ? `<button class="btn sm" data-a="selall">تحديد كل المعروض</button><button class="btn sm" data-a="selcancel">إلغاء التحديد</button>` : '<button class="btn sm" data-a="selon">تحديد عدة منتجات</button>'}</div>`;
  if (sel) h += `<div class="selbar"><b>${sel.size} محدد</b><button class="btn sm" data-a="selmove" ${sel.size ? '' : 'disabled'}>نقل إلى…</button><button class="btn sm" data-a="selhide" ${sel.size ? '' : 'disabled'}>إخفاء</button><button class="btn sm" data-a="selshow" ${sel.size ? '' : 'disabled'}>إظهار</button><button class="btn sm red" data-a="seldel" ${sel.size ? '' : 'disabled'}>حذف</button></div>`;
  h += part.map(p => `<div class="arow" data-id="${p.id}">${sel ? `<input type="checkbox" class="pick" data-a="pick" data-id="${p.id}" ${sel.has(p.id) ? 'checked' : ''}>` : ''}<button class="open" data-a="editprod" data-id="${p.id}"><img src="${esc(imgSrc(p.img))}" alt="" loading="lazy"><span class="m"><b>${esc(p.name)}</b><small>${[brById(sec, p.br) ? '<span class="tag g">' + esc(brById(sec, p.br).name) + '</span>' : '', ...grpItemName(sec, p).map(x => '<span class="tag g">' + esc(x) + '</span>'), p.best ? '<span class="tag g">★ الأكثر مبيعاً</span>' : '', p.hidden ? '<span class="tag">مخفي</span>' : ''].join('')}</small></span></button></div>`).join('') +
    (list.length > NAV.shown ? `<button class="btn wide" data-a="more">عرض المزيد (${list.length - NAV.shown})</button>` : '') +
    (list.length ? '' : '<p class="note">لا توجد منتجات هنا بعد. اضغط «+ منتج جديد هنا» وأضف أول منتج.</p>') + `</div>`;
  el.innerHTML = h;
  if (keep) { const q = $('#pq'); q.focus(); q.setSelectionRange(q.value.length, q.value.length); }
}
const siteEl = $('#t-site');
siteEl.addEventListener('input', e => { if (e.target.id === 'pq') { NAV.q = e.target.value; NAV.shown = 60; renderSite(); } });
siteEl.addEventListener('change', e => {
  const t = e.target, a = t.dataset.a, sec = NAV.sec && secById(NAV.sec);
  if (a === 'secname') { const v = t.value.trim(); if (v) { sec.name = v; markDirty(); } else t.value = sec.name; }
  else if (a === 'sechide') { sec.hidden = t.checked; markDirty(); }
  else if (a === 'pick') { const id = +t.dataset.id; t.checked ? NAV.sel.add(id) : NAV.sel.delete(id); renderSite(); }
});
siteEl.addEventListener('click', e => {
  const b = e.target.closest('[data-a]'); if (!b || b.matches('input,select')) return;
  const a = b.dataset.a, sec = NAV.sec && secById(NAV.sec);
  switch (a) {
    case 'open': NAV.sec = b.dataset.id; NAV.br = ''; NAV.gf = {}; NAV.q = ''; NAV.sel = null; NAV.shown = 60; renderSite(); window.scrollTo(0, 0); break;
    case 'home': NAV.sec = null; NAV.sel = null; renderSite(); break;
    case 'secmv': { const i = +b.closest('.srow2').dataset.si; if (mv(secs(), i, +b.dataset.d)) { markDirty(); renderSite(); } break; }
    case 'addsec': addSection(); break;
    case 'secset': sectionSettings(sec); break;
    case 'wzskip': sec.noWizard = true; markDirty(); renderSite(); break;
    case 'brsel': NAV.br = b.dataset.v; NAV.shown = 60; renderSite(); break;
    case 'gfsel': NAV.gf[b.dataset.g] = b.dataset.v; NAV.shown = 60; renderSite(); break;
    case 'addbr': addBranch(sec); break;
    case 'mngbr': manageBranches(sec); break;
    case 'pickbr': pickForBranch(sec, brById(sec, NAV.br)); break;
    case 'addgrp': addGroup(sec); break;
    case 'mnggrp': manageGroups(sec); break;
    case 'addprod': editProduct(null, { sec: sec.id, br: NAV.br || ((sec.branches || [])[0] || {}).id || null, grp: { ...Object.fromEntries(Object.entries(NAV.gf).filter(([, v]) => v)) } }); break;
    case 'editprod': editProduct(DB.products.find(p => p.id === +b.dataset.id)); break;
    case 'more': NAV.shown += 60; renderSite(); break;
    case 'selon': NAV.sel = new Set(); renderSite(); break;
    case 'selcancel': NAV.sel = null; renderSite(); break;
    case 'selall': filteredProducts(sec).forEach(p => NAV.sel.add(p.id)); renderSite(); break;
    case 'selmove': moveSheet([...NAV.sel], sec); break;
    case 'selhide': case 'selshow': DB.products.forEach(p => { if (NAV.sel.has(p.id)) p.hidden = a === 'selhide'; }); markDirty(); toast('تم'); renderSite(); break;
    case 'seldel': if (confirm('حذف ' + NAV.sel.size + ' منتج نهائياً؟')) { DB.products = DB.products.filter(p => !NAV.sel.has(p.id)); NAV.sel = null; markDirty(); renderSite(); } break;
  }
});

/* ---------- قسم جديد ---------- */
function addSection() {
  openSheet(`<h2>إضافة قسم جديد</h2>
    <label class="f"><span>اسم القسم</span><input type="text" id="sname" placeholder="مثال: بخور وعود"></label>
    <label class="f"><span>طريقة البيع</span><select id="smode"><option value="sizes">منتجات بأحجام وأسعار مختلفة (مثل العطور)</option><option value="simple">منتج بسعر واحد (مثل الأجهزة)</option></select></label>
    <label class="f" id="smlw"><span>الأحجام بالمل (افصل بينها بفاصلة)</span><input type="text" id="sml" value="50, 75, 100" inputmode="numeric"></label>
    <button class="btn fill wide" id="sdone" style="margin-top:14px">إنشاء القسم</button>`);
  sheet.onchange = e => { if (e.target.id === 'smode') $('#smlw').hidden = e.target.value === 'simple'; };
  sheet.onclick = e => {
    if (e.target.id !== 'sdone') return;
    const name = $('#sname').value.trim(); if (!name) return toast('اكتب اسم القسم');
    const mode = $('#smode').value, sec = { id: 'x' + stamp(), name, mode, priceByBranch: false, hidden: false, img: '', hdr: '', showHdr: true, note: '', icon: '', branches: [], groups: [] };
    if (mode !== 'simple') {
      const mls = [...new Set(AR($('#sml').value).split(/[,،\s]+/).map(Number).filter(n => n > 0))].sort((a, b) => a - b);
      if (!mls.length) return toast('اكتب حجماً واحداً على الأقل');
      sec.sizes = JB.mkSizes(mls, ['std'], [], null);
    }
    secs().push(sec); markDirty(); NAV.sec = sec.id; NAV.br = ''; NAV.gf = {}; NAV.q = ''; NAV.sel = null;
    closeSheet(); window.scrollTo(0, 0);
  };
}

/* ---------- إعدادات القسم ---------- */
const imgBox = (label, path, fa, da) => `<div class="imgrow">${path ? `<img class="sthumb" src="${esc(imgSrc(path))}" alt="">` : '<span class="sthumb empty">لا توجد</span>'}<div style="flex:1;min-width:0"><span class="note">${label}</span><input type="file" accept="image/*" ${fa}>${path ? `<button class="btn red sm" ${da}>حذف الصورة</button>` : ''}</div></div>`;
function sectionSettings(sec) {
  const draw = () => {
    const top = sheet.scrollTop, keys = sec.priceByBranch ? (sec.branches || []).map(b => [b.id, b.name]) : [['std', moneyHint]];
    const sizes = sec.mode === 'simple' ? '<p class="note">هذا القسم بسعر واحد لكل منتج، والسعر تكتبه عند إضافة المنتج.</p>' :
      `<h3 class="sh">الأحجام والأسعار الافتراضية للقسم</h3><p class="note">${WH ? 'الأسعار القديمة هنا سعر القطعة وتُستخدم كقيمة افتراضية فقط عند عدم تحديد سعر دستة خاص بالمنتج. ' : ''}الحجم اللي تشيل علامته مبيظهرش للعميل خالص. تقدر تحدد سعر الدستة ونسب الزيادة لكل منتج من صفحة تعديل المنتج.</p>
      ${(sec.branches || []).length ? `<label class="ck"><input type="checkbox" data-pbb ${sec.priceByBranch ? 'checked' : ''}>الأسعار تختلف حسب الفرع (مثل أوريجينال وأوتلت)</label>` : ''}` +
      (sec.sizes || []).map(z => `<div class="card sub"><label class="ck" style="margin:0 0 6px"><input type="checkbox" data-on="${z.ml}" ${z.on ? 'checked' : ''}>${z.ml} مل</label><div class="pgrid">${keys.map(([k, t]) => `<label><small>${esc(t)}</small><input type="number" inputmode="decimal" min="0" data-dp="${z.ml}:${esc(k)}" placeholder="سعر" value="${z.price && z.price[k] != null ? z.price[k] : ''}"></label>`).join('')}</div><button class="btn red sm" data-dsz="${z.ml}" style="margin-top:8px">حذف هذا الحجم</button></div>`).join('') +
      `<div class="bar"><input type="number" min="1" inputmode="numeric" id="newml" placeholder="حجم جديد بالمل"><button class="btn" data-addsz>إضافة حجم</button></div>`;
    openSheet(`<h2>إعدادات قسم «${esc(sec.name)}»</h2>
      ${imgBox('صورة القسم في الصفحة الرئيسية', sec.img, 'data-sfile="img"', 'data-sdel="img"')}
      ${imgBox('صورة هيدر القسم (تظهر أعلى صفحته)', sec.hdr, 'data-sfile="hdr"', 'data-sdel="hdr"')}
      <label class="ck"><input type="checkbox" data-shs ${sec.showHdr !== false ? 'checked' : ''}>إظهار صورة الهيدر</label>
      <label class="f"><span>رمز القسم (إيموجي اختياري، يظهر بجانب الاسم)</span><input type="text" data-icon maxlength="4" value="${esc(sec.icon || '')}" placeholder="مثال: 💧"></label>
      <label class="f"><span>سطر صغير تحت اسم القسم في الرئيسية (اختياري)</span><input type="text" data-sub value="${esc(sec.sub || '')}"></label>
      <label class="f"><span>ملاحظة تظهر تحت عنوان القسم للعميل (اختياري)</span><textarea rows="2" data-note>${esc(sec.note || '')}</textarea></label>
      ${sizes}
      <button class="btn fill wide" data-done style="margin-top:14px">تم</button>
      <button class="btn red wide" data-delsec style="margin-top:10px">حذف القسم نهائياً</button>`);
    sheet.scrollTop = top;
    sheet.onchange = async e => {
      const t = e.target; markDirty();
      if (t.matches('[data-sfile]') && t.files[0]) { const f = t.dataset.sfile; try { sec[f] = await stageImage(t.files[0], `assets/uploads/sec-${sec.id}-${f}-${stamp()}.jpg`, f === 'hdr' ? 1400 : 800); draw(); } catch (er) { toast(er.message); } }
      else if (t.matches('[data-shs]')) sec.showHdr = t.checked;
      else if (t.matches('[data-icon]')) sec.icon = t.value.trim();
      else if (t.matches('[data-sub]')) { const v = t.value.trim(); if (v) sec.sub = v; else delete sec.sub; }
      else if (t.matches('[data-note]')) sec.note = t.value.trim();
      else if (t.matches('[data-pbb]')) { sec.priceByBranch = t.checked; draw(); }
      else if (t.dataset.on) sec.sizes.find(z => String(z.ml) === t.dataset.on).on = t.checked;
      else if (t.dataset.dp) { const [ml, k] = t.dataset.dp.split(':'), z = sec.sizes.find(x => String(x.ml) === ml); z.price = z.price || {}; z.price[k] = t.value === '' ? null : Math.max(0, +t.value); }
    };
    sheet.onclick = e => {
      const t = e.target;
      if (t.matches('[data-sdel]')) { sec[t.dataset.sdel] = ''; markDirty(); draw(); }
      else if (t.matches('[data-dsz]')) { if (confirm('حذف حجم ' + t.dataset.dsz + ' مل من القسم؟')) { sec.sizes = sec.sizes.filter(z => String(z.ml) !== t.dataset.dsz); markDirty(); draw(); } }
      else if (t.matches('[data-addsz]')) {
        const ml = Math.round(+AR($('#newml').value)); if (!(ml > 0)) return toast('اكتب حجماً صحيحاً');
        if (sec.sizes.some(z => z.ml === ml)) return toast('هذا الحجم موجود بالفعل');
        sec.sizes.push(...JB.mkSizes([ml], ['std'], [], null)); sec.sizes.sort((a, b) => a.ml - b.ml); markDirty(); draw();
      }
      else if (t.matches('[data-done]')) closeSheet();
      else if (t.matches('[data-delsec]')) {
        const n = prodsOf(sec).length;
        if (confirm(`حذف قسم «${sec.name}» نهائياً؟` + (n ? `\nسيُحذف معه ${n} منتج.` : '') + '\nلو تريد إخفاءه فقط استخدم خيار الإخفاء.')) {
          DB.products = DB.products.filter(p => p.sec !== sec.id); secs().splice(secs().indexOf(sec), 1); NAV.sec = null; markDirty(); closeSheet();
        }
      }
    };
  };
  draw();
}
/* ---------- اختيار المنتجات (قائمة بعلامات صح) ---------- */
function pickProducts(opt) {
  // opt: {title, list: ()=>products, isIn:p=>bool, apply:(p,on)=>void, onNew:()=>void, onDone:()=>void}
  const checked = new Set(opt.list().filter(opt.isIn).map(p => p.id)), start = new Set(checked);
  let q = '', shown = 60;
  const commit = () => { DB.products.forEach(p => { const on = checked.has(p.id), was = start.has(p.id); if (on !== was) { opt.apply(p, on); if (on) start.add(p.id); else start.delete(p.id); } }); markDirty(); };
  const draw = () => {
    const top = sheet.scrollTop, qq = AR(q).trim().toLowerCase();
    const all = opt.list().filter(p => !qq || String(p.id) === qq || AR(p.name).toLowerCase().includes(qq)), part = all.slice(0, shown);
    openSheet(`<h2>${esc(opt.title)}</h2><p class="note">علّم على المنتجات اللي تظهر هنا، أو أضف منتج جديد.</p>
      <div class="bar"><input type="search" id="pkq" placeholder="بحث" value="${esc(q)}"><button class="btn" id="pknew">+ منتج جديد</button></div>
      <div class="note"><b>${checked.size}</b> محدد</div>
      ${part.map(p => `<label class="arow pickrow"><input type="checkbox" data-pid="${p.id}" ${checked.has(p.id) ? 'checked' : ''}><img src="${esc(imgSrc(p.img))}" alt="" loading="lazy"><span class="m"><b>${esc(p.name)}</b>${opt.hint ? `<small>${opt.hint(p)}</small>` : ''}</span></label>`).join('')}
      ${all.length > shown ? `<button class="btn wide" id="pkmore">عرض المزيد (${all.length - shown})</button>` : ''}
      <button class="btn fill wide" id="pkdone" style="margin-top:12px">حفظ الاختيار</button>`);
    sheet.scrollTop = top;
    const qi = $('#pkq'); if (qi && q) { qi.focus(); qi.setSelectionRange(q.length, q.length); }
    sheet.oninput = e => { if (e.target.id === 'pkq') { q = e.target.value; shown = 60; draw(); } };
    sheet.onchange = e => { const id = e.target.dataset && e.target.dataset.pid; if (id) { e.target.checked ? checked.add(+id) : checked.delete(+id); const n = sheet.querySelector('.note b'); if (n) n.textContent = checked.size; } };
    sheet.onclick = e => {
      if (e.target.id === 'pkmore') { shown += 60; draw(); }
      else if (e.target.id === 'pknew') { commit(); opt.onNew && opt.onNew(); }
      else if (e.target.id === 'pkdone') { commit(); opt.onDone ? opt.onDone() : closeSheet(); }
    };
  };
  draw();
}

/* ---------- الفروع ---------- */
function iconFields(ic, key) {
  return `<div class="imgrow">${ic.k === 'img' && ic.v ? `<img class="sthumb" src="${esc(imgSrc(ic.v))}" alt="">` : `<span class="sthumb empty">${ic.k === 'emoji' && ic.v ? esc(ic.v) : 'بدون'}</span>`}
    <div style="flex:1;min-width:0"><input type="text" maxlength="4" data-${key}-em placeholder="رمز إيموجي مثل 💧 (اختياري)" value="${ic.k === 'emoji' ? esc(ic.v) : ''}"><input type="file" accept="image/*" data-${key}-file style="margin-top:6px">${ic.v ? `<button class="btn red sm" data-${key}-clr>إزالة الأيقونة</button>` : ''}</div></div>`;
}
function addBranch(sec) {
  const ic = { k: '', v: '' }; let name = '';
  const draw = () => {
    openSheet(`<h2>فرع جديد في «${esc(sec.name)}»</h2>
      <label class="f"><span>اسم الفرع</span><input type="text" id="bname" value="${esc(name)}" placeholder="مثال: رجالي، ماكينات حلاقة، أوريجينال"></label>
      <div class="note" style="margin-top:10px">أيقونة الفرع (اختياري، وبدونها يظهر زر بالاسم فقط)</div>${iconFields(ic, 'b')}
      <button class="btn fill wide" id="bgo" style="margin-top:14px">إضافة واختيار المنتجات اللي تظهر فيه</button>
      <button class="btn wide" id="bonly" style="margin-top:8px">إضافة الفرع فقط</button>`);
    sheet.oninput = e => { if (e.target.id === 'bname') name = e.target.value; };
    sheet.onchange = async e => {
      const t = e.target;
      if (t.matches('[data-b-em]')) { const v = t.value.trim(); ic.k = v ? 'emoji' : ''; ic.v = v; draw(); }
      else if (t.matches('[data-b-file]') && t.files[0]) { try { ic.v = await stageImage(t.files[0], `assets/uploads/br-${stamp()}.jpg`, 300); ic.k = 'img'; draw(); } catch (er) { toast(er.message); } }
    };
    sheet.onclick = e => {
      if (e.target.matches('[data-b-clr]')) { ic.k = ''; ic.v = ''; draw(); return; }
      if (e.target.id !== 'bgo' && e.target.id !== 'bonly') return;
      const nm = ($('#bname').value || name).trim(); if (!nm) return toast('اكتب اسم الفرع');
      const b = { id: 'b' + stamp(), name: nm, hidden: false, icon: { ...ic } };
      sec.branches.push(b); markDirty(); NAV.br = b.id;
      if (e.target.id === 'bonly') return closeSheet();
      pickForBranch(sec, b);
    };
  };
  draw();
}
function pickForBranch(sec, b) {
  if (!b) return;
  pickProducts({
    title: `منتجات فرع «${b.name}»`,
    list: () => DB.products.slice().sort((x, y) => (x.sec === sec.id ? 0 : 1) - (y.sec === sec.id ? 0 : 1)),
    isIn: p => p.sec === sec.id && p.br === b.id,
    hint: p => p.sec === sec.id ? (brById(sec, p.br) ? 'فرع: ' + esc(brById(sec, p.br).name) : 'بدون فرع') : 'قسم آخر: ' + esc((secById(p.sec) || {}).name || ''),
    apply: (p, on) => { if (on) { if (p.sec !== sec.id) { p.sec = sec.id; p.grp = {}; } p.br = b.id; } else if (p.br === b.id) p.br = null; },
    onNew: () => editProduct(null, { sec: sec.id, br: b.id, grp: {} }, () => pickForBranch(sec, b)),
    onDone: closeSheet
  });
}
function manageBranches(sec) {
  const draw = () => {
    const top = sheet.scrollTop;
    openSheet(`<h2>فروع «${esc(sec.name)}»</h2><p class="note">غيّر الاسم أو الأيقونة أو الترتيب، أو أخفِ الفرع أو احذفه.</p>` +
      sec.branches.map((b, i) => `<div class="card sub" data-bi="${i}"><label class="f" style="margin-top:0"><span>اسم الفرع</span><input type="text" data-bn value="${esc(b.name)}"></label>
        ${iconFields(b.icon || { k: '', v: '' }, 'i')}
        <label class="ck"><input type="checkbox" data-bh ${b.hidden ? 'checked' : ''}>إخفاء الفرع من الموقع</label>
        <div class="mvrow"><button class="btn sm" data-bmv="-1">▲</button><button class="btn sm" data-bmv="1">▼</button><button class="btn sm" data-bpick>منتجات الفرع</button><button class="btn red sm" data-bdel>حذف</button></div></div>`).join('') +
      `<button class="btn fill wide" id="badd">+ فرع جديد</button><button class="btn wide" id="bdone" style="margin-top:8px">تم</button>`);
    sheet.scrollTop = top;
    sheet.onchange = async e => {
      const t = e.target, c = t.closest('[data-bi]'); if (!c) return; const b = sec.branches[+c.dataset.bi]; markDirty();
      if (t.matches('[data-bn]')) { const v = t.value.trim(); if (v) b.name = v; else t.value = b.name; }
      else if (t.matches('[data-bh]')) b.hidden = t.checked;
      else if (t.matches('[data-i-em]')) { const v = t.value.trim(); b.icon = { k: v ? 'emoji' : '', v }; draw(); }
      else if (t.matches('[data-i-file]') && t.files[0]) { try { b.icon = { k: 'img', v: await stageImage(t.files[0], `assets/uploads/br-${stamp()}.jpg`, 300) }; draw(); } catch (er) { toast(er.message); } }
    };
    sheet.onclick = e => {
      const t = e.target;
      if (t.id === 'badd') return addBranch(sec);
      if (t.id === 'bdone') return closeSheet();
      const c = t.closest('[data-bi]'); if (!c) return; const i = +c.dataset.bi, b = sec.branches[i];
      if (t.matches('[data-i-clr]')) { b.icon = { k: '', v: '' }; markDirty(); draw(); }
      else if (t.matches('[data-bmv]')) { if (mv(sec.branches, i, +t.dataset.bmv)) { markDirty(); draw(); } }
      else if (t.matches('[data-bpick]')) pickForBranch(sec, b);
      else if (t.matches('[data-bdel]')) {
        const n = DB.products.filter(p => p.sec === sec.id && p.br === b.id).length;
        if (confirm(`حذف الفرع «${b.name}»؟` + (n ? `\nالـ ${n} منتج اللي فيه هيفضلوا في القسم بدون فرع.` : ''))) {
          DB.products.forEach(p => { if (p.sec === sec.id && p.br === b.id) p.br = null; }); sec.branches.splice(i, 1); if (NAV.br === b.id) NAV.br = ''; markDirty(); draw();
        }
      }
    };
  };
  draw();
}

/* ---------- التصنيفات ---------- */
function addGroup(sec) {
  openSheet(`<h2>تصنيف جديد في «${esc(sec.name)}»</h2><p class="note">التصنيف بيظهر للعميل كأزرار فلترة فوق المنتجات، مثال: «النوع» وقيمه «رجالي» و«نسائي».</p>
    <label class="f"><span>اسم التصنيف</span><input type="text" id="gname" placeholder="مثال: النوع"></label>
    <label class="f"><span>قيم التصنيف (كل قيمة في سطر أو افصل بفاصلة)</span><textarea id="gitems" rows="3" placeholder="رجالي&#10;نسائي"></textarea></label>
    <button class="btn fill wide" id="ggo" style="margin-top:14px">إنشاء وتوزيع المنتجات</button>`);
  sheet.onclick = e => {
    if (e.target.id !== 'ggo') return;
    const name = $('#gname').value.trim(), items = [...new Set($('#gitems').value.split(/[\n,،]+/).map(x => x.trim()).filter(Boolean))];
    if (!name) return toast('اكتب اسم التصنيف'); if (!items.length) return toast('اكتب قيمة واحدة على الأقل');
    const g = { id: 'g' + stamp(), name, hidden: false, items: items.map((n, i) => ({ id: 'i' + stamp() + i, name: n, hidden: false })) };
    sec.groups.push(g); markDirty(); manageGroups(sec);
  };
}
function pickForItem(sec, g, it) {
  pickProducts({
    title: `منتجات «${it.name}» (${g.name})`,
    list: () => prodsOf(sec),
    isIn: p => (p.grp || {})[g.id] === it.id,
    hint: p => { const i = (g.items || []).find(x => x.id === (p.grp || {})[g.id]); return i ? esc(g.name) + ': ' + esc(i.name) : esc(g.name) + ': بدون'; },
    apply: (p, on) => { p.grp = p.grp || {}; if (on) p.grp[g.id] = it.id; else if (p.grp[g.id] === it.id) delete p.grp[g.id]; },
    onNew: () => editProduct(null, { sec: sec.id, br: NAV.br || null, grp: { [g.id]: it.id } }, () => pickForItem(sec, g, it)),
    onDone: () => manageGroups(sec)
  });
}
function manageGroups(sec) {
  const draw = () => {
    const top = sheet.scrollTop;
    openSheet(`<h2>تصنيفات «${esc(sec.name)}»</h2><p class="note">اضغط «اختيار المنتجات» عند كل قيمة لتحديد منتجاتها.</p>` +
      sec.groups.map((g, gi) => `<div class="card sub" data-gi="${gi}"><label class="f" style="margin-top:0"><span>اسم التصنيف</span><input type="text" data-gn value="${esc(g.name)}"></label>
        <label class="ck"><input type="checkbox" data-gh ${g.hidden ? 'checked' : ''}>إخفاء التصنيف من الموقع</label>
        ${g.items.map((it, ii) => `<div class="itrow" data-ii="${ii}"><input type="text" data-in value="${esc(it.name)}"><label class="ck" style="margin:0"><input type="checkbox" data-ih ${it.hidden ? 'checked' : ''}>إخفاء</label><button class="btn sm" data-ipick>اختيار المنتجات</button><button class="btn red sm" data-idel>حذف</button></div>`).join('')}
        <div class="bar" style="margin-top:8px"><input type="text" data-newitem placeholder="قيمة جديدة"><button class="btn sm" data-additem>إضافة</button></div>
        <div class="mvrow"><button class="btn red sm" data-gdel>حذف التصنيف</button></div></div>`).join('') +
      `<button class="btn fill wide" id="gadd">+ تصنيف جديد</button><button class="btn wide" id="gdone" style="margin-top:8px">تم</button>`);
    sheet.scrollTop = top;
    sheet.onchange = e => {
      const t = e.target, c = t.closest('[data-gi]'); if (!c) return; const g = sec.groups[+c.dataset.gi]; markDirty();
      const r = t.closest('[data-ii]'), it = r && g.items[+r.dataset.ii];
      if (t.matches('[data-gn]')) { const v = t.value.trim(); if (v) g.name = v; else t.value = g.name; }
      else if (t.matches('[data-gh]')) g.hidden = t.checked;
      else if (t.matches('[data-in]')) { const v = t.value.trim(); if (v) it.name = v; else t.value = it.name; }
      else if (t.matches('[data-ih]')) it.hidden = t.checked;
    };
    sheet.onclick = e => {
      const t = e.target;
      if (t.id === 'gadd') return addGroup(sec);
      if (t.id === 'gdone') return closeSheet();
      const c = t.closest('[data-gi]'); if (!c) return; const gi = +c.dataset.gi, g = sec.groups[gi];
      const r = t.closest('[data-ii]'), it = r && g.items[+r.dataset.ii];
      if (t.matches('[data-ipick]')) pickForItem(sec, g, it);
      else if (t.matches('[data-idel]')) { if (confirm('حذف القيمة «' + it.name + '»؟')) { DB.products.forEach(p => { if ((p.grp || {})[g.id] === it.id) delete p.grp[g.id]; }); g.items.splice(+r.dataset.ii, 1); markDirty(); draw(); } }
      else if (t.matches('[data-additem]')) { const inp = c.querySelector('[data-newitem]'), v = inp.value.trim(); if (!v) return toast('اكتب القيمة'); g.items.push({ id: 'i' + stamp(), name: v, hidden: false }); markDirty(); draw(); }
      else if (t.matches('[data-gdel]')) { if (confirm('حذف التصنيف «' + g.name + '» نهائياً؟')) { DB.products.forEach(p => { if (p.grp) delete p.grp[g.id]; }); sec.groups.splice(gi, 1); NAV.gf = {}; markDirty(); draw(); } }
    };
  };
  draw();
}

/* ---------- نقل عدة منتجات ---------- */
function moveSheet(ids, cur) {
  let tgt = cur.id;
  const draw = () => {
    const sec = secById(tgt), same = tgt === cur.id;
    openSheet(`<h2>نقل ${ids.length} منتج</h2>
      <label class="f"><span>إلى القسم</span><select id="mvsec">${secs().map(s => `<option value="${esc(s.id)}" ${s.id === tgt ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select></label>
      ${(sec.branches || []).length ? `<label class="f"><span>الفرع</span><select id="mvbr">${same ? '<option value="__keep">كما هو</option>' : ''}<option value="__none">بدون فرع</option>${sec.branches.map(b => `<option value="${esc(b.id)}" ${!same && b === sec.branches[0] ? 'selected' : ''}>${esc(b.name)}</option>`).join('')}</select></label>` : ''}
      ${(sec.groups || []).map(g => `<label class="f"><span>${esc(g.name)}</span><select data-mg="${esc(g.id)}"><option value="__keep">كما هو</option><option value="__none">بدون</option>${g.items.map(i => `<option value="${esc(i.id)}">${esc(i.name)}</option>`).join('')}</select></label>`).join('')}
      <button class="btn fill wide" id="mvgo" style="margin-top:14px">نقل</button>`);
    sheet.onchange = e => { if (e.target.id === 'mvsec') { tgt = e.target.value; draw(); } };
    sheet.onclick = e => {
      if (e.target.id !== 'mvgo') return;
      const br = $('#mvbr') ? $('#mvbr').value : '__none', gs = {}; sheet.querySelectorAll('[data-mg]').forEach(s => { gs[s.dataset.mg] = s.value; });
      DB.products.forEach(p => {
        if (!ids.includes(p.id)) return;
        if (p.sec !== tgt) { p.sec = tgt; p.grp = {}; p.br = null; }
        if (br !== '__keep') p.br = br === '__none' ? null : br;
        Object.entries(gs).forEach(([g, v]) => { if (v === '__keep') return; p.grp = p.grp || {}; if (v === '__none') delete p.grp[g]; else p.grp[g] = v; });
      });
      markDirty(); NAV.sel = null; NAV.sec = tgt; NAV.br = ''; NAV.gf = {}; toast('تم النقل'); closeSheet();
    };
  };
  draw();
}
/* ---------- المنتج: كل حاجة في مكان واحد ---------- */
function editProduct(p, preset, after) {
  const isNew = !p;
  if (isNew) p = { id: Math.max(0, ...DB.products.map(x => x.id)) + 1, name: '', img: '', sec: preset.sec, br: preset.br || null, grp: { ...(preset.grp || {}) }, best: false, hidden: false, over: {} };
  p.over = p.over || {}; p.grp = p.grp || {};
  let newBr = false;
  const finish = () => { if (after) { markDirty(); after(); } else closeSheet(); };
  const draw = () => {
    const top = sheet.scrollTop, sec = secById(p.sec) || secs()[0], k = keyFor(sec, p);
    if (!secById(p.sec)) p.sec = sec.id;
    const brs = sec.branches || [];
    const oldUnitFor = ml => {
      if (sec.mode === 'simple') return p.price != null && p.price !== '' ? Number(p.price) : null;
      const z = (sec.sizes || []).find(x => String(x.ml) === String(ml));
      const o = (p.over || {})[ml] || {};
      const v = o.price && o.price[k] != null ? o.price[k] : (z && z.price ? z.price[k] : null);
      return v != null && v !== '' ? Number(v) : null;
    };
    const wholesaleFields = (ml, oldUnit) => {
      const o = ml === 0 ? (p.wholesale || {}) : (((p.over || {})[ml] || {}).wholesale || {});
      const dozen = o.dozenPrice != null ? o.dozenPrice : (oldUnit != null ? oldUnit * 12 : '');
      const val = key => o[key] != null ? o[key] : '';
      return `<div class="card sub" style="margin:8px 0">
        ${ml ? `<b>${ml} مل</b>` : '<b>تسعير المنتج</b>'}
        <label class="f"><span>سعر الدستة (ج.م) — السعر الأساسي</span><input type="number" min="0" step="0.01" inputmode="decimal" data-wd="${ml}" value="${dozen}" placeholder="${oldUnit != null ? 'الحالي للقطعة ' + oldUnit + ' — الدستة ' + (oldUnit * 12) : 'اكتب سعر الدستة'}"></label>
        <label class="f"><span>زيادة نصف الدستة (%) — اختياري</span><input type="number" min="0" max="500" step="0.1" inputmode="decimal" data-wpct="${ml}:halfPct" value="${val('halfPct')}" placeholder="اتركها فارغة بدون زيادة"></label>
        <label class="f"><span>زيادة ربع الدستة (%) — اختياري</span><input type="number" min="0" max="500" step="0.1" inputmode="decimal" data-wpct="${ml}:quarterPct" value="${val('quarterPct')}" placeholder="اتركها فارغة بدون زيادة"></label>
        <label class="f"><span>زيادة البيع بالقطعة (%) — اختياري</span><input type="number" min="0" max="500" step="0.1" inputmode="decimal" data-wpct="${ml}:piecePct" value="${val('piecePct')}" placeholder="اتركها فارغة بدون زيادة"></label>
        <label class="f"><span>خصم عند شراء عدد دستات (اختياري)</span><input type="number" min="2" max="999" step="1" inputmode="numeric" data-wmin="${ml}" value="${val('discountMinDozens')}" placeholder="مثلاً 5 دستات"></label>
        <label class="f"><span>نسبة خصم الدستات (%)</span><input type="number" min="0" max="100" step="0.1" inputmode="decimal" data-wdisc="${ml}" value="${val('discountPct')}" placeholder="مثلاً 10"></label>
      </div>`;
    };
    let pricing;
    if (sec.mode === 'simple') pricing = wholesaleFields(0, oldUnitFor(0));
    else pricing = `<p class="note" style="margin:0 0 8px">حدد سعر الدستة لكل منتج وحجم بشكل مستقل. نسب الزيادة اختيارية، واترك أي نسبة فارغة إذا لم ترغب في تطبيقها.</p>` +
      ((sec.sizes || []).map(z => {
        const o = p.over[z.ml] || {}, on = o.on != null ? o.on : z.on;
        return `<div class="card sub"><label class="ck" style="margin:0 0 6px"><input type="checkbox" data-on="${z.ml}" ${on ? 'checked' : ''}>إتاحة حجم ${z.ml} مل</label>${wholesaleFields(z.ml, oldUnitFor(z.ml))}</div>`;
      }).join('') || '<p class="note">لا توجد أحجام لهذا القسم. أضفها من ⚙ إعدادات القسم.</p>');
    openSheet(`<h2>${isNew ? 'إضافة منتج جديد' : 'تعديل منتج رقم ' + p.id}</h2>
      ${p.img ? `<img class="thumb" id="pthumb" src="${esc(imgSrc(p.img))}" alt="">` : '<img class="thumb" id="pthumb" alt="" hidden>'}
      <label class="f"><span>${isNew || !p.img ? 'صورة المنتج (إلزامية)' : 'تغيير الصورة'}</span><input type="file" id="pfile" accept="image/*"></label>
      <label class="f"><span>الاسم</span><input type="text" id="pname" value="${esc(p.name)}" placeholder="اسم المنتج"></label>
      <label class="f"><span>الوصف والتفاصيل (تظهر للعميل في نافذة المنتج)</span><textarea id="pnotes" rows="4" placeholder="اكتب أي تفاصيل تحب العميل يشوفها">${esc(p.notes || '')}</textarea></label>
      <label class="ck"><input type="checkbox" id="pnshow" ${p.notesShow === false ? '' : 'checked'}>إظهار التفاصيل في الموقع</label>
      <h3 class="sh">مكان المنتج في الموقع</h3>
      <label class="f"><span>القسم</span><select id="psec">${secs().map(s => `<option value="${esc(s.id)}" ${s.id === p.sec ? 'selected' : ''}>${esc(s.name)}${s.hidden ? ' (مخفي)' : ''}</option>`).join('')}</select></label>
      <label class="f"><span>الفرع</span><select id="pbr"><option value="">${brs.length ? 'بدون فرع' : 'لا توجد فروع في هذا القسم'}</option>${brs.map(b => `<option value="${esc(b.id)}" ${b.id === p.br ? 'selected' : ''}>${esc(b.name)}</option>`).join('')}<option value="__new">+ إنشاء فرع جديد…</option></select></label>
      ${newBr ? `<div class="bar"><input type="text" id="nbname" placeholder="اسم الفرع الجديد"><button class="btn fill sm" id="nbadd">إضافة الفرع</button></div>` : ''}
      ${(sec.groups || []).map(g => `<label class="f"><span>${esc(g.name)}</span><select data-pg="${esc(g.id)}"><option value="">بدون</option>${g.items.map(i => `<option value="${esc(i.id)}" ${(p.grp || {})[g.id] === i.id ? 'selected' : ''}>${esc(i.name)}</option>`).join('')}</select></label>`).join('')}
      <h3 class="sh">${sec.mode === 'simple' ? 'تسعير المنتج' : 'الأحجام وتسعير كل حجم'}</h3>${pricing}
      <label class="ck"><input type="checkbox" id="pbest" ${p.best ? 'checked' : ''}>من الأكثر مبيعاً (6 كحد أقصى)</label>
      <label class="ck"><input type="checkbox" id="phid" ${p.hidden ? 'checked' : ''}>إخفاء هذا المنتج من الموقع</label>
      <button class="btn fill wide" id="pdone" style="margin-top:14px">${isNew ? 'إضافة المنتج' : 'تم'}</button>
      ${isNew ? '' : '<button class="btn wide" id="pcopy" style="margin-top:8px">نسخ المنتج (مثلاً لفرع آخر)</button><button class="btn red wide" id="pdel" style="margin-top:8px">حذف المنتج نهائياً</button>'}`);
    sheet.scrollTop = top;
    sheet.onchange = async e => {
      const t = e.target; markDirty();
      if (t.id === 'pfile' && t.files[0]) { try { p.img = await stageImage(t.files[0], `assets/uploads/p-${p.id}-${stamp()}.jpg`); const th = $('#pthumb'); th.src = imgSrc(p.img); th.hidden = false; } catch (er) { toast(er.message); } }
      else if (t.id === 'pname') p.name = t.value.trim();
      else if (t.id === 'pnotes') { const v = t.value.trim(); if (v) p.notes = v; else delete p.notes; }
      else if (t.id === 'pnshow') { if (t.checked) delete p.notesShow; else p.notesShow = false; }
      else if (t.id === 'psec') { p.sec = t.value; p.grp = {}; p.br = ((secById(p.sec).branches || [])[0] || {}).id || null; newBr = false; draw(); }
      else if (t.id === 'pbr') { if (t.value === '__new') { newBr = true; draw(); } else { p.br = t.value || null; newBr = false; draw(); } }
      else if (t.dataset.pg) { if (t.value) p.grp[t.dataset.pg] = t.value; else delete p.grp[t.dataset.pg]; }
      else if (t.dataset.wd != null) {
        const ml = +t.dataset.wd, cfg = ml === 0 ? (p.wholesale = p.wholesale || {}) : ((p.over[ml] = p.over[ml] || {}).wholesale = (p.over[ml].wholesale || {}));
        if (t.value === '') delete cfg.dozenPrice; else cfg.dozenPrice = Math.max(0, +t.value);
      }
      else if (t.dataset.wpct) {
        const [ml, field] = t.dataset.wpct.split(':'), cfg = +ml === 0 ? (p.wholesale = p.wholesale || {}) : ((p.over[ml] = p.over[ml] || {}).wholesale = (p.over[ml].wholesale || {}));
        if (t.value === '') delete cfg[field]; else cfg[field] = Math.max(0, Math.min(500, +t.value));
      }
      else if (t.dataset.wmin != null) {
        const ml = +t.dataset.wmin, cfg = ml === 0 ? (p.wholesale = p.wholesale || {}) : ((p.over[ml] = p.over[ml] || {}).wholesale = (p.over[ml].wholesale || {}));
        if (t.value === '') delete cfg.discountMinDozens; else cfg.discountMinDozens = Math.max(2, Math.floor(+t.value));
      }
      else if (t.dataset.wdisc != null) {
        const ml = +t.dataset.wdisc, cfg = ml === 0 ? (p.wholesale = p.wholesale || {}) : ((p.over[ml] = p.over[ml] || {}).wholesale = (p.over[ml].wholesale || {}));
        if (t.value === '') delete cfg.discountPct; else cfg.discountPct = Math.max(0, Math.min(100, +t.value));
      }
      else if (t.id === 'phid') p.hidden = t.checked;
      else if (t.id === 'pbest') { if (t.checked && DB.products.filter(x => x.best && x.id !== p.id).length >= 6) { t.checked = false; toast('الحد الأقصى 6 منتجات في الأكثر مبيعاً. أزل واحداً أولاً.'); } else p.best = t.checked; }
      else if (t.dataset.on) { const ml = t.dataset.on, z = sec.sizes.find(x => String(x.ml) === ml), o = p.over[ml] = p.over[ml] || {}; if (t.checked === z.on) delete o.on; else o.on = t.checked; if (!Object.keys(o).length) delete p.over[ml]; }
      else if (t.dataset.pr) { const ml = t.dataset.pr, o = p.over[ml] = p.over[ml] || {}; o.price = o.price || {}; if (t.value === '') delete o.price[k]; else o.price[k] = Math.max(0, +t.value); if (!Object.keys(o.price).length) delete o.price; if (!Object.keys(o).length) delete p.over[ml]; }
    };
    sheet.onclick = e => {
      const t = e.target;
      if (t.id === 'nbadd') { const nm = $('#nbname').value.trim(); if (!nm) return toast('اكتب اسم الفرع'); const b = { id: 'b' + stamp(), name: nm, hidden: false, icon: { k: '', v: '' } }; sec.branches.push(b); p.br = b.id; newBr = false; markDirty(); draw(); }
      else if (t.id === 'pdel') { if (confirm('حذف المنتج رقم ' + p.id + ' نهائياً؟')) { DB.products = DB.products.filter(x => x.id !== p.id); markDirty(); finish(); } }
      else if (t.id === 'pcopy') { const c = JSON.parse(JSON.stringify(p)); c.id = Math.max(...DB.products.map(x => x.id)) + 1; c.best = false; DB.products.push(c); markDirty(); toast('تم النسخ — عدّل الفرع أو السعر'); editProduct(c, null, after); }
      else if (t.id === 'pdone') {
        const nm = $('#pname').value.trim(); if (nm) p.name = nm;
        if (isNew) {
          if (!p.img) return toast('اختر صورة للمنتج أولاً');
          if (!p.name) return toast('اكتب اسم المنتج');
          DB.products.push(p); markDirty();
        }
        finish();
      }
    };
  };
  draw();
}

/* =====================================================================
   تبويب «النصوص»: بيانات المحل + كل كلمة مكتوبة في الموقع
   ===================================================================== */
const CONTACT = [['phone', 'رقم الواتساب للطلبات (بالصيغة الدولية بدون +، مثال 201277772068)'], ['phoneDisplay', 'رقم الهاتف كما يظهر للعميل'], ['address', 'العنوان'], ['facebook', 'رابط صفحة فيسبوك'], ['map', 'رابط الموقع على الخريطة']];
function renderTexts() {
  const el = $('#t-texts'), S = DB.settings, ov = S.texts || {};
  const groups = [...new Set(JB.TL.map(t => t.g))];
  el.innerHTML = `<div class="card"><h3>بيانات المحل</h3>${CONTACT.map(([k, l]) => `<label class="f"><span>${l}</span><input type="text" data-sk="${k}" value="${esc(S[k] || '')}"></label>`).join('')}</div>
    <p class="note">أي كلمة مكتوبة في الموقع تقدر تغيّرها من هنا. لو مسحت الكلمة بتختفي من الموقع. وزر ↺ يرجّع الكلمة الأصلية.</p>` +
    groups.map(g => `<details class="card"><summary>${esc(g)}</summary>${JB.TL.filter(t => t.g === g).map(t => {
      const has = Object.prototype.hasOwnProperty.call(ov, t.k), val = has ? ov[t.k] : t.v, long = String(t.v).length > 45 || String(val).length > 45;
      return `<label class="f"><span>${esc(t.l)} ${has ? `<button class="rst" data-rst="${esc(t.k)}" type="button">↺</button>` : ''}</span>${long ? `<textarea rows="2" data-tk="${esc(t.k)}">${esc(val)}</textarea>` : `<input type="text" data-tk="${esc(t.k)}" value="${esc(val)}">`}</label>`;
    }).join('')}</details>`).join('');
}
$('#t-texts').addEventListener('change', e => {
  const t = e.target; markDirty();
  if (t.dataset.sk) { DB.settings[t.dataset.sk] = t.value.trim(); return; }
  if (t.dataset.tk) {
    const k = t.dataset.tk, def = JB.TD[k]; DB.settings.texts = DB.settings.texts || {};
    if (t.value === def) delete DB.settings.texts[k]; else DB.settings.texts[k] = t.value;
    const keep = [...document.querySelectorAll('#t-texts details')].map(d => d.open); renderTexts(); document.querySelectorAll('#t-texts details').forEach((d, i) => { d.open = keep[i]; });
  }
});
$('#t-texts').addEventListener('click', e => {
  const r = e.target.closest('[data-rst]'); if (!r) return;
  delete DB.settings.texts[r.dataset.rst]; markDirty();
  const keep = [...document.querySelectorAll('#t-texts details')].map(d => d.open); renderTexts(); document.querySelectorAll('#t-texts details').forEach((d, i) => { d.open = keep[i]; });
});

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

/* ---------- الدخول ---------- */
$('#loginBtn').addEventListener('click', () => login($('#pw').value));
$('#pw').addEventListener('keydown', e => { if (e.key === 'Enter') login($('#pw').value); });
$('#logoutBtn').addEventListener('click', () => { if (!dirty || confirm('فيه تعديلات لم تُحفظ. تسجيل الخروج؟')) { markDirty(false); logout(); } });
if (KEY) { document.body.classList.add('in'); loadDB().catch(e => status('⚠ ' + e.message)); }
})();
