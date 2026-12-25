/* هيكل البيانات المشترك بين الموقع ولوحة التحكم + تحويل البيانات القديمة تلقائياً (الإصدار 3) */
(function (root) {
'use strict';
const SITE = 'wholesale';           // retail | wholesale
const W = SITE === 'wholesale';
const PERF = [50, 75, 100, 125, 200], BLEND = [30, 50, 75, 100];

/* ===== كل نصوص الموقع القابلة للتعديل من لوحة التحكم =====
   [المجموعة, المفتاح, الوصف, النص الافتراضي للتجزئة, النص الافتراضي للجملة (اختياري), null = للجملة فقط] */
const TX = [
  ['الصفحة الرئيسية', 'home.search', 'خانة البحث في الرئيسية', 'ابحث باسم العطر أو رقمه'],
  ['الصفحة الرئيسية', 'home.welcome', 'جملة ترحيب تحت البانر (اتركها فارغة لإخفائها)', ''],
  ['الصفحة الرئيسية', 'home.best', 'عنوان الأكثر مبيعاً', 'الأكثر مبيعاً'],
  ['الصفحة الرئيسية', 'home.strip', 'شريط الكلمات (افصل بين الكلمات بعلامة | واتركه فارغاً لإخفائه)', 'أوريجينال|أوتلت|ماستر بوكس|كوبي'],
  ['الصفحة الرئيسية', 'home.offers', 'عنوان العروض', 'العروض والخصومات'],
  ['الصفحة الرئيسية', 'theme.dark', 'زر الخلفية الغامقة', 'غامق'],
  ['الصفحة الرئيسية', 'theme.light', 'زر الخلفية الفاتحة', 'فاتح'],
  ['داخل الأقسام', 'sec.search', 'خانة البحث داخل القسم', 'ابحث داخل هذا القسم'],
  ['داخل الأقسام', 'sec.allsizes', 'اختيار كل الأحجام', 'كل الأحجام'],
  ['داخل الأقسام', 'sec.size', 'كلمة «الحجم» قبل الاختيار', 'الحجم'],
  ['داخل الأقسام', 'sec.all', 'زر «الكل» في التصنيفات', 'الكل'],
  ['داخل الأقسام', 'sec.others', 'عنوان المنتجات التي بلا فرع', 'منتجات أخرى'],
  ['داخل الأقسام', 'sec.empty', 'رسالة القسم الفارغ', 'لا توجد منتجات في هذا القسم حالياً.'],
  ['داخل الأقسام', 'sec.nores', 'رسالة عدم وجود نتيجة بحث', 'لا توجد نتيجة. جرّب رقم العطر أو جزءاً من اسمه.'],
  ['نافذة المنتج', 'prod.details', 'عنوان التفاصيل', 'تفاصيل'],
  ['نافذة المنتج', 'prod.size', 'عنوان اختيار الحجم', 'اختر الحجم', 'اختر الحجم (السعر للقطعة)'],
  ['نافذة المنتج', 'prod.qty', 'كلمة الكمية', 'الكمية'],
  ['نافذة المنتج', 'prod.add', 'زر الإضافة للسلة', 'أضف إلى السلة'],
  ['نافذة المنتج', 'prod.price', 'كلمة السعر', 'السعر', 'سعر القطعة'],
  ['نافذة المنتج', 'prod.ask', 'عند عدم وجود سعر', 'السعر عند التأكيد'],
  ['نافذة المنتج', 'prod.from', 'كلمة «يبدأ من»', 'يبدأ من'],
  ['نافذة المنتج', 'prod.piece', 'كلمة بعد السعر في الكروت', '', 'للقطعة'],
  ['نافذة المنتج', 'prod.ml', 'اختصار الملي', 'مل'],
  ['نافذة المنتج', 'prod.unavail', 'رسالة المنتج غير المتاح', 'هذا المنتج غير متاح حالياً.'],
  ['نافذة المنتج', 'prod.num', 'كلمة قبل رقم العطر', 'عطر رقم'],
  ['نافذة المنتج', 'pk.dozen', 'دستة', 'دستة', null],
  ['نافذة المنتج', 'pk.dozen.sub', 'وصف الدستة', '12 قطعة', null],
  ['نافذة المنتج', 'pk.half', 'نصف دستة', 'نصف دستة', null],
  ['نافذة المنتج', 'pk.half.sub', 'وصف نصف الدستة', '6 قطع', null],
  ['نافذة المنتج', 'pk.quarter', 'ربع دستة', 'ربع دستة', null],
  ['نافذة المنتج', 'pk.quarter.sub', 'وصف ربع الدستة', '3 قطع', null],
  ['نافذة المنتج', 'pk.single', 'عنوان القطع الفردية', 'أو عدد قطع فردية', null],
  ['نافذة المنتج', 'pk.pcs', 'كلمة «قطع» على الأزرار', 'قطع', null],
  ['نافذة المنتج', 'pk.piece', 'كلمة «قطعة»', 'قطعة', null],
  ['نافذة المنتج', 'pk.one', 'كلمة «قطعة واحدة»', 'قطعة واحدة', null],
  ['نافذة المنتج', 'pk.two', 'كلمة «قطعتين»', 'قطعتين', null],
  ['نافذة المنتج', 'pk.save', 'زر حفظ التعديل', 'حفظ التعديل', null],
  ['السلة والطلب', 'cart.title', 'عنوان السلة', 'سلة المشتريات'],
  ['السلة والطلب', 'cart.empty', 'رسالة السلة الفارغة', 'السلة فارغة. اختر منتجاً من الأقسام وأضفه هنا.'],
  ['السلة والطلب', 'cart.offer', 'كلمة «عرض»', 'عرض'],
  ['السلة والطلب', 'cart.total', 'كلمة الإجمالي', 'الإجمالي'],
  ['السلة والطلب', 'cart.unpriced', 'تنبيه الأصناف بلا سعر', 'الأصناف بدون سعر يحددها المحل عند التأكيد'],
  ['السلة والطلب', 'cart.next', 'زر تأكيد الطلب', 'تأكيد الطلب'],
  ['السلة والطلب', 'cart.replace', 'زر الاستبدال', 'استبدال'],
  ['السلة والطلب', 'cart.edit', 'زر التعديل', 'تعديل', null],
  ['السلة والطلب', 'cart.del', 'زر الحذف', 'حذف'],
  ['السلة والطلب', 'cart.added', 'رسالة الإضافة للسلة', 'تمت الإضافة إلى السلة'],
  ['السلة والطلب', 'cart.offerAdded', 'رسالة إضافة العرض', 'تمت إضافة العرض إلى السلة'],
  ['السلة والطلب', 'cart.repChip', 'شريط الاستبدال', 'اختر العطر البديل — إلغاء الاستبدال'],
  ['السلة والطلب', 'form.title', 'عنوان بيانات الطلب', 'بيانات الطلب'],
  ['السلة والطلب', 'form.name', 'خانة الاسم', 'الاسم'],
  ['السلة والطلب', 'form.phone', 'خانة الموبايل', 'الموبايل'],
  ['السلة والطلب', 'form.gov', 'خانة المحافظة', 'المحافظة'],
  ['السلة والطلب', 'form.govph', 'اختيار المحافظة', 'اختر المحافظة'],
  ['السلة والطلب', 'form.addr', 'خانة العنوان', 'العنوان'],
  ['السلة والطلب', 'form.note', 'خانة الملاحظات', 'ملاحظات إضافية'],
  ['السلة والطلب', 'form.noteph', 'نص داخل خانة الملاحظات', 'ملاحظات حول طريقة التغليف - موعد الاستلام - رقم موبايل إضافي'],
  ['السلة والطلب', 'form.send', 'زر الإرسال', 'إرسال الطلب عبر واتساب'],
  ['السلة والطلب', 'form.back', 'زر الرجوع للسلة', 'رجوع للسلة'],
  ['السلة والطلب', 'form.done', 'رسالة بعد الإرسال', 'تم تجهيز طلبك على واتساب'],
  ['السلة والطلب', 'form.e1', 'تنبيه الاسم', 'اكتب اسمك'],
  ['السلة والطلب', 'form.e2', 'تنبيه الموبايل', 'اكتب رقم موبايل صحيح'],
  ['السلة والطلب', 'form.e3', 'تنبيه المحافظة', 'اختر المحافظة'],
  ['السلة والطلب', 'form.e4', 'تنبيه العنوان', 'اكتب العنوان بالتفصيل'],
  ['السلة والطلب', 'order.head', 'أول سطر في رسالة الواتساب', 'طلب جديد من موقع عطور الجبالي', 'طلب جملة جديد من موقع عطور الجبالي للجملة'],
  ['السلة والطلب', 'offer.price', 'كلمة سعر العرض', 'سعر العرض'],
  ['السلة والطلب', 'offer.add', 'زر إضافة العرض', 'إضافة العرض'],
  ['السلة والطلب', 'offer.back', 'زر الرجوع من العرض', 'رجوع'],
  ['القائمة الجانبية', 'side.title', 'اسم المحل في القائمة', 'عطور الجبالي'],
  ['القائمة الجانبية', 'side.sub', 'السطر تحت الاسم', 'اسم يعني الثقة', 'قسم الجملة'],
  ['القائمة الجانبية', 'side.home', 'الرئيسية', 'الرئيسية'],
  ['القائمة الجانبية', 'side.offers', 'العروض', 'العروض والخصومات'],
  ['القائمة الجانبية', 'side.call', 'الاتصال', 'اتصال بالمحل'],
  ['القائمة الجانبية', 'side.wa', 'واتساب', 'واتساب'],
  ['القائمة الجانبية', 'side.fb', 'فيسبوك', 'صفحتنا على فيسبوك'],
  ['القائمة الجانبية', 'side.map', 'الخريطة', 'الموقع على الخريطة'],
  ['القائمة الجانبية', 'side.install', 'تثبيت التطبيق', 'تثبيت التطبيق على الهاتف'],
  ['القائمة الجانبية', 'side.ios', 'تلميح الآيفون', 'للتثبيت على الآيفون: اضغط مشاركة ثم «إضافة إلى الشاشة الرئيسية».'],
  ['أسفل الصفحة', 'foot.brand', 'اسم المحل أسفل الصفحة', 'عطور الجبالي', 'عطور الجبالي للجملة'],
  ['أسفل الصفحة', 'foot.tag', 'العبارة تحت الاسم', 'اسم يعني الثقة'],
  ['أسفل الصفحة', 'foot.rights', 'حقوق الملكية', 'جميع الحقوق محفوظة']
];
const TL = [], TD = {};
TX.forEach(r => {
  const only = r[4] === null;                       // مفتاح للجملة فقط
  if (only && !W) return;
  const v = (W && typeof r[4] === 'string') ? r[4] : r[3];
  TL.push({ g: r[0], k: r[1], l: r[2], v }); TD[r[1]] = v;
});

const keysOf = (sec, brId) => sec.priceByBranch ? (brId ? [brId] : (sec.branches || []).map(b => b.id)) : ['std'];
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

/* ---------- الإصدار 1 ← 2 (شرقي/غربي + رجالي/نسائي ← أقسام وجودات) ---------- */
const OLD_IMG = { men: 'men', women: 'women', blends: 'blends', bodysplash: 'bodysplash' };
const TIERS0 = [{ id: 'original', name: 'أوريجينال' }, { id: 'outlet', name: 'أوتلت' }, { id: 'masterbox', name: 'ماستر بوكس' }, { id: 'copy', name: 'كوبي' }];
const SECS0 = [
  { id: 'men', name: 'عطور رجال', mode: 'tiers', ml: PERF }, { id: 'women', name: 'عطور نساء', mode: 'tiers', ml: PERF },
  { id: 'blends', name: 'عطور تركيب', mode: 'sizes', ml: BLEND }, { id: 'bodysplash', name: 'بادي سبلاش', mode: 'sizes', ml: PERF },
  { id: 'cosmetics', name: 'كوزماتكس', mode: 'simple', ml: [] }, { id: 'devices', name: 'أجهزة كهربائية', mode: 'simple', ml: [] },
  { id: 'watches', name: 'ساعات ومحافظ', mode: 'simple', ml: [] }
];
function toV2(DB) {
  const S = DB.settings, old = S.sizes || [], ci = S.catImages || {};
  S.tiers = TIERS0.map(t => ({ id: t.id, name: t.name, hidden: false }));
  S.sections = SECS0.map(d => {
    const keys = d.mode === 'tiers' ? S.tiers.map(t => t.id) : ['std'];
    const sec = { id: d.id, name: d.name, mode: d.mode, hidden: false, img: ci[OLD_IMG[d.id]] || '', hdr: '', showHdr: true };
    if (d.mode !== 'simple') sec.sizes = mkSizes(d.ml, keys, old, { masterbox: 'copy', copy: null });
    return sec;
  });
  DB.products.forEach(p => {
    const cat = p.cat, gen = p.gender; let sec = null;
    if (cat === 'bodysplash' || cat === 'blends') sec = cat;
    else if ((cat === 'oriental' || cat === 'western' || !cat) && (gen === 'men' || gen === 'women')) sec = gen;
    p.sec = sec; p.tier = null; delete p.cat; delete p.gender;
    const over = p.over || {}, out = {};
    Object.keys(over).forEach(ml => {
      const o = over[ml], n = {};
      if (o.on != null) n.on = o.on;
      if (o.price) { n.price = {}; Object.keys(o.price).forEach(k => { if (o.price[k]) n.price[k === 'copy' ? 'masterbox' : k] = o.price[k]; }); if (!Object.keys(n.price).length) delete n.price; }
      if (o.q) { n.q = {}; Object.keys(o.q).forEach(k => { n.q[k === 'copy' ? 'masterbox' : k] = o.q[k]; }); }
      if (Object.keys(n).length) out[ml] = n;
    });
    p.over = out;
  });
}

/* ---------- الإصدار 2 ← 3 (فروع + تصنيفات + كل منتج له قسم) ---------- */
function toV3(DB) {
  const S = DB.settings, T = S.tiers || [];
  S.sections.forEach(s => {
    const tiered = s.mode === 'tiers';
    s.priceByBranch = tiered; s.mode = s.mode === 'simple' ? 'simple' : 'sizes';
    s.branches = tiered ? T.map(t => ({ id: t.id, name: t.name, hidden: !!t.hidden, icon: { k: '', v: '' } })) : [];
    s.groups = s.groups || []; s.note = s.note || ''; s.icon = s.icon || '';
    if (W && s.id === 'blends' && s.sub == null) s.sub = 'عبوات الجبالي';
  });
  const firstSec = DB.settings.sections.find(s => s.id === 'men') || DB.settings.sections[0];
  DB.products.forEach(p => {
    // لا يوجد «غير مصنف»: أي منتج بلا قسم يوضع في عطور رجال ← أول فرع، وتنقله من لوحة التحكم
    let sec = p.sec && DB.settings.sections.find(s => s.id === p.sec);
    if (!sec) { sec = firstSec; p.sec = sec.id; p.tier = null; }
    const brs = sec.branches || [];
    p.br = brs.length ? ((p.tier && brs.find(b => b.id === p.tier)) ? p.tier : brs[0].id) : null;
    delete p.tier; p.grp = p.grp || {};
  });
  delete S.tiers; DB.version = 3;
}

function fix(DB) {
  const S = DB.settings;
  S.texts = S.texts || {}; S.sections = S.sections || [];
  S.sections.forEach(s => {
    if (s.hidden == null) s.hidden = false; if (s.showHdr == null) s.showHdr = true;
    s.img = s.img || ''; s.hdr = s.hdr || ''; s.note = s.note || ''; s.icon = s.icon || '';
    if (!Array.isArray(s.branches)) s.branches = []; if (!Array.isArray(s.groups)) s.groups = [];
    s.branches.forEach(b => { if (!b.icon) b.icon = { k: '', v: '' }; if (b.hidden == null) b.hidden = false; });
    s.groups.forEach(g => { if (!Array.isArray(g.items)) g.items = []; });
    if (s.mode !== 'simple' && !Array.isArray(s.sizes)) s.sizes = [];
    if (s.priceByBranch == null) s.priceByBranch = false;
  });
  DB.products.forEach(p => { if (p.br === undefined) p.br = null; if (!p.over) p.over = {}; if (!p.grp) p.grp = {}; });
  DB.offers = DB.offers || []; DB.version = 3;
}
function migrate(DB) {
  DB.settings = DB.settings || {}; DB.products = DB.products || [];
  if (!(DB.version >= 3)) {
    if (!(Array.isArray(DB.settings.sections) && Array.isArray(DB.settings.tiers))) toV2(DB);
    toV3(DB);
  }
  fix(DB); return DB;
}

// حقول بالشكل القديم تُكتب مع الحفظ حتى يقبل الـ Worker الملف (يفحص settings.sizes) — الموقع لا يستخدمها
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

root.JB = { SITE, migrate, fix, compat, keysOf, mkSizes, TL, TD, PERF, BLEND };
if (typeof module !== 'undefined') module.exports = root.JB;
})(typeof window !== 'undefined' ? window : globalThis);
