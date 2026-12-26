/* Dev Gothi — photography & drone. Introduction first, then selected work. */
{
const PHOTOS = { // id: [caption, width/height, focal point (0 top … 1 bottom) used when cropped]
  'sails':['Two sails at sundown',1.5,.6],'shore':['Shoreline, last light',.576,.55],'goldedge':['Gold edge',1.477,.5],
  'matcha':['Her perfect matcha',1.524,.35],'headshot':['Studio headshot',1.5,.3],'blazer':['Portrait, grey backdrop',1.976,.3],
  'snow':['Snow day',.686,.42],'robin':['American robin',.8,.4],'flamingo':['Flamingo',.8,.3],
  'jelly1':['Drift',.75,.35],'jelly2':['Deep blue',.667,.4]
};
const sm = id => `img/sm/${id}.webp`, lg = id => `img/lg/${id}.webp`;
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const pad = (n, l = 2) => String(n).padStart(l, '0');
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const touch = matchMedia('(hover: none) and (pointer: coarse)').matches;   // phones and tablets
const fine = matchMedia('(hover: hover) and (pointer: fine)').matches;
const hasG = typeof window.gsap !== 'undefined' && typeof window.ScrollTrigger !== 'undefined';
const motion = hasG && !reduced;
if (hasG) { gsap.registerPlugin(ScrollTrigger); ScrollTrigger.config({ ignoreMobileResize: true }); }

/* ---------- smooth scroll ----------
   Mouse and trackpad only. Phones keep their own native scrolling: Lenis would make every swipe wait for this script. */
let lenis = null;
if (motion && window.Lenis && !touch) {
  lenis = new Lenis({ lerp: .1, wheelMultiplier: 1 });
  lenis.on('scroll', ScrollTrigger.update);
  gsap.ticker.add(t => lenis.raf(t * 1000));
  gsap.ticker.lagSmoothing(0);
  lenis.stop();
}
const goTo = (t, o = {}) => {
  if (lenis) return lenis.scrollTo(t, { duration: 1.4, ...o });
  if (t === 0) return scrollTo({ top: 0, behavior: 'smooth' });
  (typeof t === 'string' ? $(t) : t)?.scrollIntoView({ behavior: 'smooth' });
};

/* ---------- split helpers ---------- */
const splitChars = el => { el.innerHTML = [...el.textContent].map(c => c === ' ' ? '<span class="ch">&nbsp;</span>' : `<span class="ch">${esc(c)}</span>`).join(''); return $$('.ch', el); };
$$('.js-rise').forEach(el => { el.innerHTML = el.innerHTML.split(/<br\s*\/?>/i).map(line => line.trim().split(/\s+/).map(w => `<span class="rw"><span>${w}</span></span>`).join(' ')).join('<br>'); });
$$('.js-words').forEach(el => { el.innerHTML = el.textContent.trim().split(/\s+/).map(w => `<span class="w">${esc(w)}</span>`).join(' '); });

/* ---------- first page ----------
   Wide screens: half-circle wheel, geometry and speed measured from the reference (centre x = W + 0.513R, y = 0.86H,
   R = 0.625H, 14 slots, tilt = angle − 180°, 3.82°/s). Drag or scroll throws it, then it eases back to cruise.
   Phones: the introduction is a card in the middle and the photos orbit it like planets — smaller and softer at the
   back (top), bigger and closer at the bottom. Scrolling through the section adds one full orbit, then they fly out. */
let navigating = false;
const ORBIT_MQ = matchMedia('(max-width:899px),(max-aspect-ratio:1/1)');
const WHEEL = ['matcha', 'sails', 'robin', 'blazer', 'flamingo', 'snow', 'headshot', 'goldedge', 'jelly1', 'shore', 'jelly2'];
const wheelEl = $('.js-wheel'), hiSec = $('.hi'), stage = $('.hi__stage'), cardEl = $('.js-card'), pathEl = $('.js-path');
let W = { orbit: null }, wCards = [], wAngle = 0, wVel = 0, wDrag = null, wOn = true, wIn = motion ? 0 : 1, wLast = performance.now(), sp = 0;
const cruise = () => W.orbit ? 13 : -3.82;
const smooth = k => k * k * (3 - 2 * k);

const outBack = k => 1 + 2.1 * Math.pow(k - 1, 3) + 1.1 * Math.pow(k - 1, 2);

// rounded-oval path, resampled so photos move at a constant speed along it
const orbitPath = (rx, ry) => {
  const raw = [], M = 1440, sg = (v, e) => Math.sign(v) * Math.pow(Math.abs(v), e);
  for (let i = 0; i <= M; i++) { const a = i / M * Math.PI * 2; raw.push([rx * sg(Math.cos(a), .7), ry * sg(Math.sin(a), .7)]); }
  const len = [0]; for (let i = 1; i <= M; i++) len.push(len[i - 1] + Math.hypot(raw[i][0] - raw[i - 1][0], raw[i][1] - raw[i - 1][1]));
  const total = len[M], out = [], K = 720; let k = 0;
  for (let i = 0; i < K; i++) { const d = i / K * total; while (len[k + 1] < d) k++; const f = (d - len[k]) / ((len[k + 1] - len[k]) || 1); out.push([raw[k][0] + (raw[k + 1][0] - raw[k][0]) * f, raw[k][1] + (raw[k + 1][1] - raw[k][1]) * f]); }
  return { pts: out, total };
};
const pathAt = u => { const P = W.path, n = P.length, f = ((u % 1) + 1) % 1 * n, i = Math.floor(f), g = f - i, a = P[i % n], b = P[(i + 1) % n]; return [a[0] + (b[0] - a[0]) * g, a[1] + (b[1] - a[1]) * g]; };

const wGeo = () => {
  const orbit = ORBIT_MQ.matches, vw = stage.clientWidth, vh = stage.clientHeight, navB = $('.nav').offsetTop + $('.nav').offsetHeight;
  const changed = W.orbit !== orbit;
  if (orbit) {
    const cy = navB + (vh - navB) / 2;
    stage.style.setProperty('--cy', cy.toFixed(1) + 'px');
    const pw = clamp(vw * .27, 84, 150), cw = cardEl.offsetWidth, ch = cardEl.offsetHeight;
    const rx = Math.min(vw * .5 - pw * .1, cw / 2 + pw), ry = Math.min((vh - navB) / 2 - pw * .42, ch / 2 + pw * .9);
    const { pts, total } = orbitPath(rx, ry);
    W = { orbit, vw, vh, cx: vw / 2, cy, pw, rx, ry, path: pts, slots: clamp(Math.round(total / (pw * 1.6)), 7, WHEEL.length) };
    pathEl.setAttribute('d', 'M' + pts.filter((_, i) => i % 6 === 0).map(q => `${(W.cx + q[0]).toFixed(1)} ${(cy + q[1]).toFixed(1)}`).join('L') + 'Z');
  } else {
    const R = Math.min(vh * .625, vw * .47), cw = R * .667, cx = vw + R * .513;
    W = { orbit, vw, vh, R, cx, cy: vh * .86, cw, ch: cw / 1.5, slots: 14 };
    // everything left of the wheel belongs to the photo + text, split into two equal columns
    const pad0 = parseFloat(getComputedStyle(cardEl).left) || 24, free = cx - R - cw * .53 - pad0 - clamp(vw * .02, 16, 34);
    stage.style.setProperty('--free', free.toFixed(0) + 'px');
    stage.style.setProperty('--navb', navB + 'px');
    const colW = (free - clamp(vw * .024, 20, 40)) / 2;
    stage.style.setProperty('--hfs', clamp(colW / 3.55, 44, 168).toFixed(1) + 'px');
    // size the text so the column fills the same height as the photo
    const panel = $('.js-card .hi__panel'), avail = panel.clientHeight - 34;
    for (let fs = Math.min(56, colW / 10); fs >= 16; fs -= .5) { stage.style.setProperty('--lfs', fs.toFixed(1) + 'px'); if (panel.children[0].offsetHeight + panel.children[1].offsetHeight + 24 <= avail) break; }
  }
  W.step = 360 / W.slots; W.top = hiSec.offsetTop; W.span = hiSec.offsetHeight - stage.offsetHeight;
  if (changed || wCards.length !== W.slots) {
    wheelEl.innerHTML = Array.from({ length: W.slots }, (_, i) => { const id = WHEEL[i % WHEEL.length];
      return `<div class="wcard" data-w="${id}" role="img" aria-label="${esc(PHOTOS[id][0])}"><img src="${orbit ? `img/xs/${id}.webp` : sm(id)}" alt="" style="object-position:50% ${Math.round(PHOTOS[id][2] * 100)}%" decoding="async" draggable="false"></div>`; }).join('');
    wCards = $$('.wcard', wheelEl);
  }
  if (changed) { wVel = cruise(); cardEl.style.transform = ''; wheelEl.style.opacity = ''; }
  wCards.forEach((c, i) => {
    let w = W.cw, h = W.ch;
    if (orbit) { const ar = clamp(PHOTOS[WHEEL[i]][1], .74, 1.4); w = W.pw * Math.sqrt(ar); h = w / ar; }
    c.style.width = w.toFixed(1) + 'px'; c.style.height = h.toFixed(1) + 'px'; c.style.marginLeft = (-w / 2).toFixed(1) + 'px'; c.style.marginTop = (-h / 2).toFixed(1) + 'px';
  });
};
wGeo();
let wLastW = innerWidth;
addEventListener('resize', () => { if (innerWidth !== wLastW || !W.orbit || !ORBIT_MQ.matches) { wLastW = innerWidth; wGeo(); } });   // ignores the phone address bar
addEventListener('load', wGeo);
document.fonts?.ready.then(wGeo);

const setZ = (c, z) => { if (c._z !== z) c.style.zIndex = c._z = z; };        // only touch the stacking order when it really changes
const drawWheel = () => {
  const { R, cx, cy, step } = W, rr = R * (1 + (1 - wIn) * .35);
  wCards.forEach((c, i) => {
    const th = 180 + wAngle + i * step, r = th * Math.PI / 180;             // position angle on the wheel
    const rot = (((th - 180) % 360) + 540) % 360 - 180;                      // card tilt follows the wheel
    c.style.transform = `translate3d(${(cx + Math.cos(r) * rr).toFixed(2)}px,${(cy + Math.sin(r) * rr).toFixed(2)}px,0) rotate(${rot.toFixed(2)}deg)`;
    setZ(c, 1000 + Math.round(rot / step));
  });
  wheelEl.style.opacity = wIn < 1 ? wIn : '';
};
const drawOrbit = () => {
  const { cx, cy, ry, slots } = W;
  const out = smooth(clamp((sp - .72) / .28, 0, 1));                         // end of the scroll: planets fly out
  const base = (wAngle + sp * 360) / 360;
  wCards.forEach((c, i) => {
    const k = clamp(wIn * 1.7 - i * .06, 0, 1), e = k >= 1 ? 1 : outBack(k);  // launch from behind the card, one after another
    const q = pathAt(base + i / slots - (1 - k) * .3), d = q[1] / ry;         // d: −1 back … 1 front
    const spread = e * (1 + out * .75), s = (.74 + .23 * (d + 1)) * (.25 + .75 * Math.min(1, e)) * (1 + out * .7);
    c.style.transform = `translate3d(${(cx + q[0] * spread).toFixed(2)}px,${(cy + q[1] * spread).toFixed(2)}px,0) scale(${s.toFixed(4)}) rotate(${(q[0] / W.rx * 7).toFixed(2)}deg)`;
    setZ(c, 50 + Math.round(d * 40));                                // always behind the card, so the text is never covered
    c.style.opacity = (Math.min(1, k * 4) * (.84 + .16 * d) * (1 - out * out)).toFixed(3);
  });
  pathEl.style.opacity = (1 - out).toFixed(3);
  const sway = Math.sin(clamp(sp / .72, 0, 1) * Math.PI * 2) * 9 * (1 - out); // the card turns gently with the orbit
  cardEl.style.transform = `translate(-50%,-50%) perspective(900px) rotateY(${sway.toFixed(2)}deg) rotateX(${(out * 16).toFixed(2)}deg) scale(${(1 - out * .12).toFixed(3)})`;
};
const wheelLoop = t => {
  const dt = Math.min(64, t - wLast) / 1000; wLast = t;
  if (W.orbit) {
    const target = W.span > 0 ? clamp((scrollY - W.top) / W.span, 0, 1) : 0;
    sp += (target - sp) * (1 - Math.exp(-dt * 11)); if (Math.abs(target - sp) < .0002) sp = target;
  }
  if (!wDrag || W.orbit) { wVel += (cruise() - wVel) * (1 - Math.exp(-dt * 1.8)); if (!reduced) wAngle += wVel * dt; }
  W.orbit ? drawOrbit() : drawWheel();
  if (wOn) requestAnimationFrame(wheelLoop);
};
requestAnimationFrame(wheelLoop);
new IntersectionObserver(([e]) => { const was = wOn; wOn = e.isIntersecting; if (wOn && !was) { wLast = performance.now(); requestAnimationFrame(wheelLoop); } }).observe(hiSec);

// Touch: only a deliberate quick tap counts. Resting a thumb, slipping a little, or stopping a scroll never opens or moves anything.
const press = { x: 0, y: 0, t: 0, touch: false, stopped: false };
let lastScroll = -1e4;
addEventListener('scroll', () => { lastScroll = performance.now(); }, { passive: true });
addEventListener('pointerdown', e => { const n = performance.now(); Object.assign(press, { x: e.clientX, y: e.clientY, t: n, touch: e.pointerType === 'touch', stopped: n - lastScroll < 180 }); }, { capture: true, passive: true });
const isTap = e => !press.touch || (!press.stopped && performance.now() - press.t < 350 && lastScroll < press.t && Math.hypot(e.clientX - press.x, e.clientY - press.y) < 10);
document.addEventListener('click', e => { if (e.detail && e.target.closest?.('.scard,.gtile,.sel__all') && !isTap(e)) { e.preventDefault(); e.stopPropagation(); } }, true);

// Wide: drag the wheel with momentum (drag down → photos move down). Phones: the orbit follows the scroll only.
wheelEl.addEventListener('pointerdown', e => { wDrag = { x: e.clientX, y: e.clientY, ly: e.clientY, lastT: performance.now(), moved: false, id: e.pointerId }; });
addEventListener('pointermove', e => {
  if (!wDrag || W.orbit) return;
  if (!wDrag.moved && Math.hypot(e.clientX - wDrag.x, e.clientY - wDrag.y) > 6) { wDrag.moved = true; try { wheelEl.setPointerCapture(wDrag.id); } catch {} }
  if (!wDrag.moved) return;
  const step = (wDrag.ly - e.clientY) / W.R * 180 / Math.PI; wDrag.ly = e.clientY;
  const now = performance.now(), ddt = Math.max(8, now - wDrag.lastT) / 1000;
  wVel = clamp(wVel * .4 + step / ddt * .6, -240, 240); wDrag.lastT = now; wAngle += step;
}, { passive: true });
addEventListener('pointerup', e => {
  if (!wDrag) return;
  if (!wDrag.moved && isTap(e)) { const c = document.elementFromPoint(e.clientX, e.clientY)?.closest('.wcard'); if (c) open(c.dataset.w, WHEEL); }
  if (performance.now() - wDrag.lastT > 120) wVel = cruise();
  wDrag = null;
});
addEventListener('pointercancel', () => { if (wDrag) { wDrag = null; wVel = cruise(); } });
// wide screens: scrolling throws the wheel (phones map the scroll to the orbit directly, above)
let lastSY = scrollY;
addEventListener('scroll', () => { const d = scrollY - lastSY; lastSY = scrollY; if (wOn && !wDrag && !W.orbit) wVel = clamp(wVel - d * 1.4, -220, 220); }, { passive: true });

/* ---------- preloader + intro ---------- */
const enter = () => {
  document.body.classList.remove('is-loading'); lenis?.start();
  if (!motion) { $('.pre').remove(); return; }
  const o = { k: 0 }, tl = gsap.timeline();
  tl.to('.pre', { opacity: 0, duration: .7, ease: 'power2.inOut', onComplete: () => $('.pre').remove() }, 0)
    .from('.nav', { opacity: 0, y: -16, duration: .9, ease: 'expo.out' }, .6);
  if (W.orbit) {
    // the photo lands, the card unfolds under it, then the photos launch into orbit
    const half = $('.js-card .hi__panel').offsetHeight / 2;
    tl.fromTo('.js-card .hi__me', { y: half, scale: .4, rotation: -14, opacity: 0, borderRadius: '22px' }, { scale: 1, rotation: 0, opacity: 1, duration: .95, ease: 'back.out(1.5)' }, .3)
      .set('.js-card', { boxShadow: '0 26px 60px rgba(0,0,0,0)' }, 0)
      .to('.js-card .hi__me', { y: 0, borderRadius: '22px 22px 0px 0px', duration: .85, ease: 'power3.inOut', clearProps: 'all' }, 1.1)
      .fromTo('.js-card .hi__panel', { y: half, rotationX: -96, opacity: 0, transformPerspective: 900 }, { y: 0, rotationX: 0, opacity: 1, duration: .85, ease: 'power3.inOut', clearProps: 'all' }, 1.1)
      .to('.js-card', { boxShadow: '0 26px 60px rgba(0,0,0,.18)', duration: .6, clearProps: 'boxShadow' }, 1.5)
      .from('.js-card .hi__line > span', { yPercent: 110, duration: .7, ease: 'expo.out', stagger: .06 }, 1.45)
      .from('.js-card .hi__lead', { opacity: 0, y: 10, duration: .6, ease: 'power2.out' }, 1.6)
      .fromTo('.js-path', { strokeDasharray: '1 1', strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: 1.8, ease: 'power2.inOut', clearProps: 'all' }, 1.6)
      .to(o, { k: 1, duration: 2.3, ease: 'none', onUpdate: () => wIn = o.k }, 1.75);
  } else {
    tl.to(o, { k: 1, duration: 2, ease: 'power4.out', onUpdate: () => wIn = o.k }, .2)
      .fromTo('.js-card .hi__mei', { clipPath: 'inset(100% 0% 0% 0% round 10px)' }, { clipPath: 'inset(0% 0% 0% 0% round 10px)', duration: 1.4, ease: 'expo.inOut', clearProps: 'clipPath' }, .1)
      .from('.js-card .hi__mei img', { scale: 1.25, duration: 2, ease: 'expo.out' }, .4)
      .from('.js-card .hi__line > span', { yPercent: 110, duration: 1.2, ease: 'expo.out', stagger: .1 }, .55)
      .from('.js-card .hi__lead, .js-card .hi__links', { opacity: 0, y: 18, duration: 1, ease: 'expo.out', stagger: .05 }, .75);
  }
};
if (motion) {
  const c = { v: 0 }, preEl = $('.js-pre'), dot = $('.pre__dot');
  gsap.to(c, { v: 360, duration: 1.4, ease: 'power2.inOut', onUpdate: () => { preEl.textContent = pad(Math.round(c.v), 3) + '°'; dot.style.transform = `rotate(${c.v}deg)`; } });
  const dec = im => im.decode ? im.decode().catch(() => {}) : new Promise(r => { if (im.complete) r(); else im.onload = im.onerror = r; });
  const ready = Promise.all([document.fonts ? document.fonts.ready : 1, dec($('.hi__mei img')), ...$$('.wcard img').slice(0, 11).map(dec)]);
  Promise.all([ready, new Promise(r => setTimeout(r, 1300))]).then(() => requestAnimationFrame(() => requestAnimationFrame(enter)));
  setTimeout(() => document.body.classList.contains('is-loading') && enter(), 6000);
} else enter();

/* ---------- work: sticky headline + rising photos ---------- */
const SERIES = [
  ['Golden Hour', 'Sunsets', 'Landscape', ['sails', 'shore', 'goldedge']],
  ['Portraits', 'Studio & events', 'People', ['matcha', 'headshot', 'blazer']],
  ['Couples', 'Winter session', 'People', ['snow']],
  ['Wildlife', 'Birds', 'Wildlife', ['robin', 'flamingo']],
  ['Deep Blue', 'Aquarium', 'Nature', ['jelly1', 'jelly2']]
];
const PICKS = [ // photo, series, side, width, parallax speed
  ['sails', 0, 'l', '42vw', -18], ['matcha', 1, 'r', '36vw', 22], ['robin', 3, 'c', '25vw', -8], ['blazer', 1, 'l', '44vw', 16],
  ['flamingo', 3, 'r', '25vw', -20], ['snow', 2, 'l', '27vw', 10], ['headshot', 1, 'r', '36vw', -14]
];
const cardsEl = $('.js-cards');
cardsEl.innerHTML = PICKS.map(([id, si, side, w, sp], k) => { const x = SERIES[si], ph = PHOTOS[id]; return `
  <button class="scard scard--${side}" style="--w:${w};--ar:${ph[1]}" data-series="${si}" data-photo="${id}" data-speed="${sp}" data-cursor="View">
    <div class="scard__img"><img src="${sm(id)}" srcset="${sm(id)} 900w, ${lg(id)} 1800w" sizes="(max-width: 800px) 60vw, ${w}" alt="${esc(ph[0])}" loading="lazy" decoding="async" draggable="false"></div>
    <div class="scard__cap"><span class="mono">${pad(k + 1)}</span><b>${esc(ph[0])}</b><span class="mono">${esc(x[0])} — ${esc(x[2])}</span></div>
  </button>`; }).join('');
cardsEl.addEventListener('click', e => { const c = e.target.closest('[data-series]'); if (c) open(c.dataset.photo, SERIES[+c.dataset.series][3]); });
if (motion) {
  gsap.from('.sel__line>span', { yPercent: 110, duration: 1.2, ease: 'expo.out', stagger: .08, scrollTrigger: { trigger: '.sel', start: 'top 70%' } });
  gsap.from('.sel__label, .sel__intro', { opacity: 0, y: 20, duration: 1, ease: 'expo.out', stagger: .1, scrollTrigger: { trigger: '.sel', start: 'top 60%' } });
  // Scroll-linked movement. On touch the browser runs it itself, in step with the finger (see "scroll-linked" in style.css).
  if (!touch) {
  gsap.to('.sel__sticky > *', { scale: .94, opacity: .35, ease: 'none', stagger: 0, scrollTrigger: { trigger: '.sel__cards', start: 'top 60%', end: 'bottom bottom', scrub: true } });
  $$('.scard').forEach(c => {
    const sp = +c.dataset.speed;
    gsap.fromTo(c, { y: sp * 6 }, { y: -sp * 6, ease: 'none', force3D: true, scrollTrigger: { trigger: c, start: 'top bottom', end: 'bottom top', scrub: true } });
    gsap.fromTo($('.scard__img', c), { scale: .84 }, { scale: 1, ease: 'none', scrollTrigger: { trigger: c, start: 'top bottom', end: 'top 40%', scrub: true } });
    gsap.fromTo($('img', c), { scale: 1.25, yPercent: -5 }, { scale: 1, yPercent: 5, ease: 'none', scrollTrigger: { trigger: c, start: 'top bottom', end: 'bottom top', scrub: true } });
  }); } else if (!CSS.supports('animation-timeline: view()')) gsap.to('.sel__sticky > *', { opacity: .06, ease: 'none', scrollTrigger: { trigger: '.sel__cards', start: 'top 65%', end: 'top 22%', scrub: true } });
  $$('.scard').forEach(c => {
    gsap.from($('.scard__cap', c), { opacity: 0, y: 16, duration: .9, ease: 'expo.out', scrollTrigger: { trigger: c, start: 'top 75%' } });
  });
}

/* ---------- drone reel ---------- */
const reel = $('.reel'), video = $('.js-reel'), src = $('source', video);
const topo = $('.js-topo');
topo.innerHTML = Array.from({ length: 16 }, (_, k) => {
  const cy = 30 + k * 28, amp = 18 + (k % 5) * 6, ph = k * .7;
  let d = `M -20 ${cy}`;
  for (let x = 0; x <= 840; x += 40) d += ` L ${x} ${(cy + Math.sin(x / 90 + ph) * amp + Math.cos(x / 37 + k) * 6).toFixed(1)}`;
  return `<path class="t" d="${d}"/>`;
}).join('');
const path = $('.reel__path'), drone = $('.js-drone'), alt = $('.js-alt'), hdg = $('.js-hdg');
const plen = path.getTotalLength();
let dk = 0, reelOn = false;
const droneLoop = () => {
  if (reelOn && !reel.classList.contains('has-video')) {
    dk = (dk + (reduced ? 0 : .0012)) % 1;
    const p = path.getPointAtLength(dk * plen), q = path.getPointAtLength(Math.min(plen, dk * plen + 2));
    drone.setAttribute('cx', p.x); drone.setAttribute('cy', p.y);
    alt.textContent = pad(Math.round(40 + 70 * Math.sin(dk * Math.PI)), 3);
    hdg.textContent = pad(Math.round((Math.atan2(q.x - p.x, p.y - q.y) * 180 / Math.PI + 360) % 360), 3);
    topo.style.transform = `translate(${(-dk * 60).toFixed(1)}px,${(Math.sin(dk * 6.28) * 10).toFixed(1)}px)`;
  }
  requestAnimationFrame(droneLoop);
};
if (!reel.classList.contains('has-poster')) droneLoop();
src.addEventListener('error', () => reel.classList.remove('has-video'));
video.addEventListener('loadeddata', () => { reel.classList.add('has-video'); video.play().catch(() => {}); });
let reelLoaded = false;
new IntersectionObserver(([e]) => {
  reelOn = e.isIntersecting;
  if (reelOn && !reelLoaded) { reelLoaded = true; video.load(); }
  if (reel.classList.contains('has-video')) reelOn ? video.play().catch(() => {}) : video.pause();
}, { threshold: .2 }).observe(reel);

/* ---------- reveals ---------- */
if (motion) {
  $$('.js-rise').forEach(el => gsap.from($$('.rw>span', el), { yPercent: 110, duration: 1.2, ease: 'expo.out', stagger: .07, scrollTrigger: { trigger: el, start: 'top 88%' } }));
  if (!touch) gsap.fromTo('.reel', { scale: .82 }, { scale: 1, ease: 'none', force3D: true, scrollTrigger: { trigger: '.reel', start: 'top 95%', end: 'top 25%', scrub: true } });
  gsap.from('.drone__item', { y: 50, opacity: 0, duration: 1, ease: 'expo.out', stagger: .08, scrollTrigger: { trigger: '.drone__grid', start: 'top 88%' } });
  $$('.js-words').forEach(el => { const ws = $$('.w', el);
    ScrollTrigger.create({ trigger: el, start: 'top 85%', end: 'bottom 55%', scrub: true, onUpdate: s => { const k = s.progress * ws.length; ws.forEach((w, i) => w.style.opacity = i < k ? 1 : .15); } }); });
  gsap.from('.contact__arrow', { rotate: -90, opacity: 0, duration: 1.2, ease: 'expo.out', scrollTrigger: { trigger: '.contact__big', start: 'top 85%' } });
} else $$('.w').forEach(w => w.style.opacity = 1);

/* ---------- run things only while they are on screen ---------- */
const offIO = new IntersectionObserver(es => es.forEach(e => e.target.classList.toggle('is-off', !e.isIntersecting)), { rootMargin: '120px' });
$$('.mq, .cm__wall').forEach(e => offIO.observe(e));
// phones: the top bar is a solid strip, dark while the drone section is behind it
new IntersectionObserver(([e]) => $('.nav').classList.toggle('on-dark', e.isIntersecting), { rootMargin: '-4% 0px -95% 0px' }).observe($('.drone'));

/* ---------- cursor ---------- */
if (fine && motion) {
  document.documentElement.classList.add('has-cur');
  const cur = $('.cur'), lab = $('span', cur);
  const xTo = gsap.quickTo(cur, 'x', { duration: .35, ease: 'power3' }), yTo = gsap.quickTo(cur, 'y', { duration: .35, ease: 'power3' });
  addEventListener('pointermove', e => { xTo(e.clientX); yTo(e.clientY); });
  document.addEventListener('pointerover', e => {
    const l = e.target.closest('[data-cursor]'), a = e.target.closest('a,button');
    cur.classList.toggle('is-l', !!l); lab.textContent = l ? l.dataset.cursor : '';
    cur.classList.toggle('is-a', !l && !!a);
  });
}

/* ---------- lightbox ---------- */
const lb = $('.lb'), lbImg = $('.lb__img'), lbCap = $('.lb__cap');
let lbList = [], lbI = 0, lastFocus;
const show = d => {
  const id = lbList[lbI]; lbImg.src = lg(id); lbImg.alt = PHOTOS[id][0];
  lbCap.textContent = `${pad(lbI + 1)} / ${pad(lbList.length)} — ${PHOTOS[id][0]}`;
  if (motion) gsap.fromTo(lbImg, { opacity: 0, x: d * 50 }, { opacity: 1, x: 0, duration: .6, ease: 'expo.out' });
};
const open = (id, list) => { lbList = list; lbI = Math.max(0, list.indexOf(id)); lastFocus = document.activeElement; show(0); lb.classList.add('is-open'); lb.setAttribute('aria-hidden', 'false'); document.body.classList.add('lb-open'); lenis?.stop(); $('.lb__x').focus(); };
const close = () => { lb.classList.remove('is-open'); lb.setAttribute('aria-hidden', 'true'); if (!galOpen) { document.body.classList.remove('lb-open'); lenis?.start(); } lastFocus?.focus(); };
const step = d => { lbI = (lbI + d + lbList.length) % lbList.length; show(d); };
$('.lb__x').onclick = close; $('.lb__n').onclick = () => step(1); $('.lb__p').onclick = () => step(-1);
lb.addEventListener('click', e => { if (e.target === lb) close(); });
addEventListener('keydown', e => { if (!lb.classList.contains('is-open')) return; if (e.key === 'Escape') close(); if (e.key === 'ArrowRight') step(1); if (e.key === 'ArrowLeft') step(-1); });

/* ---------- anchors + clock ---------- */
document.addEventListener('click', e => {
  const a = e.target.closest('a[href^="#"]'); if (!a) return;
  const id = a.getAttribute('href'); if (id !== '#top' && !$(id)) return;
  e.preventDefault(); navigating = true; setTimeout(() => navigating = false, 1800); goTo(id === '#top' ? 0 : id);
});
const clock = $('.js-clock');
const tick = () => clock.textContent = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Toronto', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date());
tick(); setInterval(tick, 20000);
addEventListener('load', () => hasG && ScrollTrigger.refresh());

/* ---------- all photos ---------- */
const ALL = ['sails', 'matcha', 'robin', 'blazer', 'flamingo', 'snow', 'headshot', 'shore', 'goldedge', 'jelly1', 'jelly2'];
const gal = $('.gal'), galGrid = $('.js-gal-grid');
$$('.js-allcount').forEach(e => e.textContent = `(${ALL.length})`);
$('.js-gal-n').textContent = `(${ALL.length})`;
galGrid.innerHTML = ALL.map(id => `<button class="gtile" data-g="${id}" data-cursor="View" aria-label="Open ${esc(PHOTOS[id][0])}"><img src="${sm(id)}" alt="${esc(PHOTOS[id][0])}" width="900" height="${Math.round(900 / PHOTOS[id][1])}" loading="lazy" decoding="async"></button>`).join('');
const galList = ALL.slice();
let galOpen = false, galFocus = null;
const showTiles = () => { $$('.gtile', galGrid).forEach((t, i) => { t.classList.remove('in'); setTimeout(() => t.classList.add('in'), reduced ? 0 : 60 + i * 45); }); };
const openGal = () => { galFocus = document.activeElement; galOpen = true; gal.classList.add('is-open'); gal.setAttribute('aria-hidden', 'false'); document.body.classList.add('lb-open'); lenis?.stop(); setTimeout(showTiles, reduced ? 0 : 350); $('.js-gal-x').focus(); };
const closeGal = () => { galOpen = false; gal.classList.remove('is-open'); gal.setAttribute('aria-hidden', 'true'); document.body.classList.remove('lb-open'); lenis?.start(); galFocus?.focus(); };
$$('.js-all').forEach(b => b.addEventListener('click', openGal));
$('.js-gal-x').addEventListener('click', closeGal);
galGrid.addEventListener('click', e => { const t = e.target.closest('[data-g]'); if (t) open(t.dataset.g, galList); });
addEventListener('keydown', e => { if (e.key === 'Escape' && galOpen && !lb.classList.contains('is-open')) closeGal(); }, true);

/* ---------- comments ---------- */
// Stored in the artifact's shared database when previewed in Claude, in /api/comments (Vercel Blob) when deployed,
// otherwise in this browser only.
const wall = $('.js-cm-wall'), cmForm = $('.js-cm-form'), cmMsg = $('.js-cm-msg'), cmCount = $('.js-cm-count');
const cmm = $('.cmm'), toast = $('.js-toast');
const fmtDate = t => new Date(t).toLocaleDateString('en-CA', { year: 'numeric', month: 'short', day: 'numeric' });
const AV = ['#111', '#3d5a4a', '#6b4e3d', '#2f4a6b', '#7a5c2e', '#4b3f63'];
const avColor = n => AV[[...n].reduce((a, c) => a + c.charCodeAt(0), 0) % AV.length];
const initials = n => n.trim().split(/\s+/).slice(0, 2).map(w => w[0]).join('').toUpperCase();
const cardHTML = x => `<article class="cmc"><q>${esc(x.text)}</q><div class="cmc__who"><span class="cmc__av" style="background:${avColor(x.name)}">${esc(initials(x.name))}</span><div><b>${esc(x.name)}</b><span>${esc(x.shoot || '')} · ${fmtDate(x.t)}</span></div></div></article>`;
const PAST = [   // client reviews carried over word for word from the previous site
  { name: 'James R.', shoot: 'Corporate', text: 'Professional, discreet, and incredibly talented. Our corporate event looked premium in every shot.', t: Date.UTC(2025, 8, 20, 16) },
  { name: 'Priya N.', shoot: 'Photo editing', text: 'Editing service is exceptional — consistent, clean, and beautiful. Highly recommended.', t: Date.UTC(2025, 7, 10, 16) },
  { name: 'The Kowalski Family', shoot: 'Portrait session', text: 'Relaxed portrait session and stunning results. We printed them large in our living room.', t: Date.UTC(2025, 6, 5, 16) }
];
const renderComments = items => {
  items = [...items.filter(x => x && x.name && x.text), ...PAST].sort((a, b) => b.t - a.t);
  cmCount.textContent = `${items.length} comments`;
  const rows = items.length >= 6 ? [items.filter((_, i) => i % 2 === 0), items.filter((_, i) => i % 2 === 1)] : [items];
  wall.innerHTML = rows.map((row, r) => {
    let set = row.slice(); while (set.length < 5) set = set.concat(row);   // enough cards to fill the screen
    const html = set.map(cardHTML).join('');
    return `<div class="cm__row${r ? ' cm__row--rev' : ''}" style="--dur:${set.length * 8}s">${html}${html}</div>`;
  }).join('');
  if (reduced) $$('.cm__row', wall).forEach(r => r.style.animation = 'none');
};
let cmFocus = null;
const openCm = () => { cmFocus = document.activeElement; cmm.classList.add('is-open'); cmm.setAttribute('aria-hidden', 'false'); lenis?.stop(); setTimeout(() => cmForm.querySelector('input[name=name]').focus(), 200); };
const closeCm = () => { cmm.classList.remove('is-open'); cmm.setAttribute('aria-hidden', 'true'); lenis?.start(); cmFocus?.focus(); };
$$('.js-cm-open').forEach(b => b.addEventListener('click', openCm));
$('.js-cm-close').addEventListener('click', closeCm);
cmm.addEventListener('click', e => { if (e.target === cmm) closeCm(); });
addEventListener('keydown', e => { if (e.key === 'Escape' && cmm.classList.contains('is-open')) closeCm(); });
const showToast = msg => { toast.textContent = msg; toast.classList.add('is-on'); clearTimeout(showToast.t); showToast.t = setTimeout(() => toast.classList.remove('is-on'), 3200); };

const store = { mode: 'local', db: null };
const LKEY = 'dg-comments';
const localGet = () => { try { return JSON.parse(localStorage.getItem(LKEY) || '[]'); } catch { return []; } };
(async () => {
  renderComments([]);
  let db = null;
  try { if (window.claude && typeof window.claude.use === 'function') db = await Promise.race([window.claude.use('db'), new Promise(r => setTimeout(() => r(null), 9000))]); } catch { db = null; }
  if (db) {
    store.mode = 'db'; store.db = db;
    try { db.collection('comments').onSnapshot(snap => renderComments(snap.docs.map(d => d.data())), () => {}); } catch {}
    return;
  }
  try {
    const r = await fetch('api/comments', { headers: { accept: 'application/json' }, cache: 'no-store' });
    const json = (r.headers.get('content-type') || '').includes('json');
    if (json && r.ok) { store.mode = 'api'; renderComments(await r.json()); return; }
    if (json && r.status === 503) { store.mode = 'off'; return; }
  } catch {}
  store.mode = 'local'; renderComments(localGet());
})();
cmForm.addEventListener('submit', async e => {
  e.preventDefault();
  if (store.mode === 'off') { cmMsg.textContent = 'Comments open soon.'; return; }
  const f = new FormData(cmForm);
  if (f.get('website')) return;
  const item = { name: String(f.get('name') || '').trim().slice(0, 60), shoot: String(f.get('shoot') || ''), text: String(f.get('text') || '').trim().slice(0, 800), t: Date.now() };
  if (!item.name || item.text.length < 3) { cmMsg.textContent = 'Add your name and a comment.'; return; }
  const btn = cmForm.querySelector('button'); btn.disabled = true; cmMsg.textContent = 'Posting…';
  try {
    if (store.mode === 'db') await store.db.doc('comments/c' + item.t + Math.random().toString(36).slice(2, 7)).set(item);
    else if (store.mode === 'api') {
      const r = await fetch('api/comments', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(item) });
      if (!r.ok) throw new Error();
      const r2 = await fetch('api/comments', { cache: 'no-store' }); renderComments(await r2.json());
    } else { const all = localGet(); all.push(item); try { localStorage.setItem(LKEY, JSON.stringify(all)); } catch {} renderComments(all); }
    cmForm.reset(); cmMsg.textContent = ''; closeCm(); showToast('Thanks — your comment is up.');
  } catch { cmMsg.textContent = 'That didn\'t post. Please try again.'; }
  btn.disabled = false;
});

}
