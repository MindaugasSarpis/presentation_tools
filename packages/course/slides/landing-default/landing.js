// The default list of lectures (presentation-course): scroll reveal and a prefetch of a
// lecture on hover. No 3D backdrop: a course that wants one keeps its own landing/
// (a Vite app whose vite.config.mjs writes dist-assets/assets/landing.{js,css}).
const html = document.documentElement;
html.classList.add('js', 'static-bg');
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const reveal = document.querySelectorAll('.reveal');
if (reduced || !('IntersectionObserver' in window)) reveal.forEach((el) => el.classList.add('in'));
else {
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
  }, { rootMargin: '0px 0px -8% 0px', threshold: 0.05 });
  reveal.forEach((el) => io.observe(el));
}
const prefetched = new Set();
document.querySelectorAll('a.row').forEach((a) => a.addEventListener('pointerenter', () => {
  if (prefetched.has(a.href)) return;
  prefetched.add(a.href);
  const link = document.createElement('link');
  link.rel = 'prefetch';
  link.href = a.href;
  document.head.appendChild(link);
}));
