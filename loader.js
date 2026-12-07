/* الافتتاحية بالفيديو + تسجيل التطبيق (Service Worker) */
(() => {
'use strict';
const splash = document.getElementById('splash'), sv = document.getElementById('sv');
let done = false;
function hideSplash() {
  if (done || !splash) return; done = true;
  splash.classList.add('out');
  setTimeout(() => splash.remove(), 800);
}
if (sv) {
  sv.addEventListener('ended', () => setTimeout(hideSplash, 1000));   // آخر فريم يثبت ثانية ثم تظهر الرئيسية
  sv.addEventListener('error', () => setTimeout(hideSplash, 300));
  const p = sv.play(); if (p && p.catch) p.catch(() => setTimeout(hideSplash, 1200));
  const snd = document.getElementById('snd');
  if (snd) snd.addEventListener('click', () => {
    sv.muted = !sv.muted;
    document.getElementById('sndOff').hidden = !sv.muted;
    document.getElementById('sndOn').hidden = sv.muted;
    if (!sv.muted) sv.play().catch(() => {});
  });
}
setTimeout(hideSplash, 9000);   // أمان لو تعطل الفيديو
if ('serviceWorker' in navigator) addEventListener('load', () => navigator.serviceWorker.register('service-worker.js').catch(() => {}));
})();
