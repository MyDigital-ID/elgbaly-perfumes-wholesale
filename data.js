/* هيكل البيانات المشترك بين الموقع ولوحة التحكم + تحويل البيانات القديمة تلقائياً */
(function (root) {
'use strict';
const PERF = [50, 75, 100, 125, 200], BLEND = [30, 50, 75, 100];
const TIERS = [
  { id: 'original', name: 'أوريجينال' },
  { id: 'outlet', name: 'أوتلت' },
  { id: 'masterbox', name: 'ماستر بوكس' },
  { id: 'copy', name: 'كوبي' }
];
// mode: tiers = أيقونات الجودات ثم العطور | sizes = عطور بأحجام | simple = منتج بسعر واحد
const SECS = [
  { id: 'men', name: 'عطور رجال', mode: 'tiers', ml: PERF },
  { id: 'women', name: 'عطور نساء', mode: 'tiers', ml: PERF },
  { id: 'blends', name: 'عطور تركيب', mode: 'sizes', ml: BLEND },
  { id: 'bodysplash', name: 'بادي سبلاش', mode: 'sizes', ml: PERF },
  { id: 'cosmetics', name: 'كوزماتكس', mode: 'simple', ml: [] },
  { id: 'devices', name: 'أجهزة كهربائية', mode: 'simple', ml: [] },
  { id: 'watches', name: 'ساعات ومحافظ', mode: 'simple', ml: [] }
];
const OLD_IMG = { men: 'men', women: 'women', blends: 'blends', bodysplash: 'bodysplash' };

const keysOf = (mode, tiers) => mode === 'tiers' ? tiers.map(t => t.id) : ['std'];
function mkSizes(mls, keys, oldSizes, keyMap) {
  return mls.map(ml => {
    const o = (oldSizes || []).find(s => s.ml === ml);
    const price = {}, q = {};
    keys.forEach(k => {
      const ok = keyMap && keyMap[k] !== undefined ? keyMap[k] : k;
      price[k] = o && ok && o.price && o.price[ok] != null ? o.price[ok] : null;
      if (o && ok && o.q && o.q[ok] === false) q[k] = false;
    });
    const s = { ml, on: o ? o.on !== false : true, price };
    if (Object.keys(q).length) s.q = q;
    return s;
  });
}

function migrate(DB) {
  DB.settings = DB.settings || {};
  DB.products = DB.products || [];
  const S = DB.settings;
  if (Array.isArray(S.sections) && Array.isArray(S.tiers)) { fix(DB); return DB; }

  // ---- من الهيكل القديم (شرقي/غربي + رجالي/نسائي) إلى الهيكل الجديد ----
  const old = S.sizes || [], ci = S.catImages || {};
  S.tiers = TIERS.map(t => ({ id: t.id, name: t.name, hidden: false }));
  S.sections = SECS.map(d => {
    const keys = keysOf(d.mode, S.tiers);
    const sec = { id: d.id, name: d.name, mode: d.mode, hidden: false, img: ci[OLD_IMG[d.id]] || '', hdr: '', showHdr: true };
    if (d.mode !== 'simple') sec.sizes = mkSizes(d.ml, keys, old, { masterbox: 'copy', copy: null });
    return sec;
  });
  delete S.sizes; delete S.catImages;

  DB.products.forEach(p => {
    const cat = p.cat, gen = p.gender;
    let sec = null;
    if (cat === 'bodysplash' || cat === 'blends') sec = cat;
    else if ((cat === 'oriental' || cat === 'western') && (gen === 'men' || gen === 'women')) sec = gen;
    else if (!cat && (gen === 'men' || gen === 'women')) sec = gen;
    p.sec = sec; p.tier = null;
    delete p.cat; delete p.gender;
    const over = p.over || {}, out = {};
    Object.keys(over).forEach(ml => {
      const o = over[ml], n = {};
      if (o.on != null) n.on = o.on;
      if (o.price) {
        n.price = {};
        Object.keys(o.price).forEach(k => {
          const nk = k === 'copy' ? 'masterbox' : k;
          if (o.price[k]) n.price[nk] = o.price[k];          // الصفر = غير محدد
        });
        if (!Object.keys(n.price).length) delete n.price;
      }
      if (o.q) {
        n.q = {};
        Object.keys(o.q).forEach(k => { n.q[k === 'copy' ? 'masterbox' : k] = o.q[k]; });
      }
      if (Object.keys(n).length) out[ml] = n;
    });
    p.over = out;
  });
  fix(DB);
  return DB;
}

// إكمال أي حقول ناقصة بعد التحويل أو بعد إضافة أقسام من لوحة التحكم
function fix(DB) {
  const S = DB.settings;
  S.tiers.forEach(t => { if (t.hidden == null) t.hidden = false; });
  S.sections.forEach(s => {
    if (s.hidden == null) s.hidden = false;
    if (s.showHdr == null) s.showHdr = true;
    if (s.img == null) s.img = '';
    if (s.hdr == null) s.hdr = '';
    if (s.mode !== 'simple' && !Array.isArray(s.sizes)) s.sizes = [];
  });
  DB.products.forEach(p => {
    if (p.sec === undefined) p.sec = null;
    if (p.tier === undefined) p.tier = null;
    if (!p.over) p.over = {};
  });
  DB.offers = DB.offers || [];
}

// حقول بالشكل القديم تُكتب مع الحفظ حتى يقبل الـ Worker الملف (فحص الشكل القديم) — الموقع الجديد لا يستخدمها
const LEGACY_IMG = { oriental: 'assets/images/21.jpg', western: 'assets/images/13.jpg', bodysplash: 'assets/images/42.jpg', blends: 'assets/images/14.jpg', men: 'assets/images/93.jpg', women: 'assets/images/16.jpg', unisex: 'assets/images/122.jpg', original: 'assets/images/94.jpg', outlet: 'assets/images/57.jpg', copy: 'assets/images/58.jpg' };
function compat(DB) {
  const S = DB.settings, mls = new Set([30, 50, 75, 100, 125, 150, 200]);
  (S.sections || []).forEach(s => (s.sizes || []).forEach(z => mls.add(z.ml)));
  S.sizes = [...mls].sort((a, b) => a - b).map(ml => ({ ml, on: true, price: { original: null, outlet: null, copy: null, std: null } }));
  S.catImages = Object.assign({}, LEGACY_IMG, S.catImages || {});
  (S.sections || []).forEach(s => { if (s.img && ['men', 'women', 'blends', 'bodysplash'].includes(s.id)) S.catImages[s.id] = s.img; });
  DB.products.forEach(p => { if (p.cat === undefined) p.cat = null; if (p.gender === undefined) p.gender = null; });
  return DB;
}
root.JB = { migrate, fix, compat, keysOf, mkSizes, TIERS, SECS, PERF, BLEND };
if (typeof module !== 'undefined') module.exports = root.JB;
})(typeof window !== 'undefined' ? window : globalThis);
