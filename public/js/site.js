(() => {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- hero slider ---------- */
  const slider = $('.slider');
  const slides = $$('.slide', slider);
  const dots = $$('.dot', slider);
  let cur = 0, timer = null;
  const go = (i) => {
    if (slides.length < 2) return;
    cur = (i + slides.length) % slides.length;
    slides.forEach((s, k) => s.classList.toggle('is-active', k === cur));
    dots.forEach((d, k) => { d.classList.toggle('is-active', k === cur); d.setAttribute('aria-selected', k === cur); });
  };
  const auto = () => { clearInterval(timer); if (slides.length > 1) timer = setInterval(() => go(cur + 1), 5500); };
  $('.sl-arrow.prev')?.addEventListener('click', () => { go(cur - 1); auto(); });
  $('.sl-arrow.next')?.addEventListener('click', () => { go(cur + 1); auto(); });
  dots.forEach((d) => d.addEventListener('click', () => { go(+d.dataset.i); auto(); }));
  if (slider) {
    let x0 = null;
    slider.addEventListener('touchstart', (e) => { x0 = e.touches[0].clientX; }, { passive: true });
    slider.addEventListener('touchend', (e) => {
      if (x0 === null) return; const dx = e.changedTouches[0].clientX - x0; x0 = null;
      if (Math.abs(dx) > 40) { go(cur + (dx < 0 ? 1 : -1)); auto(); }
    });
    slider.addEventListener('mouseenter', () => clearInterval(timer));
    slider.addEventListener('mouseleave', auto);
  }
  auto();

  /* ---------- countdown ---------- */
  const cd = $('#countdown');
  if (cd) {
    const start = Date.parse(cd.dataset.start);
    const pad = (n) => String(n).padStart(2, '0');
    const tick = () => {
      const ms = start - Date.now();
      if (isNaN(start)) { cd.hidden = true; return; }
      if (ms <= 0) { cd.classList.add('live'); cd.textContent = '🎉 The party is ON!'; return clearInterval(t); }
      const s = Math.floor(ms / 1000);
      $('[data-u=d]', cd).textContent = pad(Math.floor(s / 86400));
      $('[data-u=h]', cd).textContent = pad(Math.floor(s / 3600) % 24);
      $('[data-u=m]', cd).textContent = pad(Math.floor(s / 60) % 60);
      $('[data-u=s]', cd).textContent = pad(s % 60);
    };
    const t = setInterval(tick, 1000); tick();
  }

  /* ---------- reveal on scroll ---------- */
  if ('IntersectionObserver' in window && !reduce) {
    const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { threshold: 0.12 });
    $$('.reveal').forEach((el, i) => { el.style.transitionDelay = (i % 4) * 80 + 'ms'; io.observe(el); });
  } else $$('.reveal').forEach((el) => el.classList.add('in'));

  /* ---------- sticky mobile CTA ---------- */
  const sticky = $('.sticky-book'), book = $('#book');
  if (sticky && book && 'IntersectionObserver' in window) {
    let bookVisible = false;
    new IntersectionObserver(([e]) => { bookVisible = e.isIntersecting; upd(); }).observe(book);
    const upd = () => sticky.classList.toggle('show', scrollY > 400 && !bookVisible);
    addEventListener('scroll', upd, { passive: true });
  }

  /* ---------- gold sparks ---------- */
  const cv = $('#sparks');
  if (cv && !reduce) {
    const ctx = cv.getContext('2d'); let W, H, parts = [];
    const size = () => { const d = Math.min(devicePixelRatio || 1, 2); W = cv.width = innerWidth * d; H = cv.height = innerHeight * d; };
    size(); addEventListener('resize', size);
    const N = innerWidth < 700 ? 28 : 60;
    for (let i = 0; i < N; i++) parts.push({ x: Math.random(), y: Math.random(), r: Math.random() * 1.8 + .4, v: Math.random() * .0008 + .0003, a: Math.random() * Math.PI * 2, c: Math.random() < .7 ? '255,205,80' : '255,110,40' });
    const draw = () => {
      ctx.clearRect(0, 0, W, H);
      for (const p of parts) {
        p.y -= p.v; p.a += .02; if (p.y < -0.02) { p.y = 1.02; p.x = Math.random(); }
        const tw = .35 + .45 * Math.sin(p.a);
        ctx.beginPath(); ctx.arc((p.x + Math.sin(p.a * .3) * .004) * W, p.y * H, p.r * (devicePixelRatio || 1), 0, 7);
        ctx.fillStyle = `rgba(${p.c},${tw})`; ctx.shadowColor = `rgba(${p.c},.9)`; ctx.shadowBlur = 8; ctx.fill();
      }
      if (!document.hidden) requestAnimationFrame(draw); else setTimeout(() => requestAnimationFrame(draw), 500);
    };
    requestAnimationFrame(draw);
  }

  /* ---------- smart booking ---------- */
  const form = $('#bookingForm');
  if (!form || !window.WahhPricing) return;
  const P = window.WahhPricing;
  let prices = {}; try { prices = JSON.parse(form.dataset.prices || '{}'); } catch { /* defaults */ }
  const msg = $('#formMsg'), btn = $('#bookBtn'), btnText = $('#bookBtnText');
  const cats = $$('.cat');
  let base = null; // individual | couple | family
  const famSize = prices.familySize || 5;

  const category = () => base === 'family' ? form.famMode.value : base === 'individual' ? (['single_boy', 'single_girl', 'boys_group', 'girls_group'].includes(form.opt.value) ? form.opt.value : '') : base;
  const num = (el) => (el.value === '' ? '' : Number(el.value));
  const input = () => {
    const c = category();
    if (c === 'couple') return { category: c, couples: num(form.couples) }; // 1 male + 1 female per couple, always
    if (c === 'single_boy' || c === 'single_girl') return { category: c, participants: 1 };
    if (c === 'boys_group' || c === 'girls_group') return { category: c, participants: num(form.participants) };
    const o = { category: c, males: num(form.males), females: num(form.females) };
    if (c === 'family_custom') o.members = num(form.members);
    return o;
  };

  const selectCat = (c, scroll) => {
    base = c;
    cats.forEach((b) => { const on = b.dataset.cat === c; b.classList.toggle('is-on', on); b.setAttribute('aria-checked', on); });
    form.hidden = false;
    // sensible starting counts for each category
    if (c === 'individual') { $$('input[name=opt]', form).forEach((r) => { r.checked = false; }); form.participants.value = 2; }
    else { const r = $(`input[name=opt][value=${c}]`, form); if (r) r.checked = true; }
    if (c === 'family') { form.males.value = 0; form.females.value = 0; form.members.value = famSize + 1; form.famMode.value = 'family'; }
    if (c === 'couple') form.couples.value = form.couples.value || 1;
    clearErrs(); msg.hidden = true;
    update();
    if (scroll) form.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
  };
  cats.forEach((b) => b.addEventListener('click', () => selectCat(b.dataset.cat, true)));
  $('#changeCat').addEventListener('click', () => $('.cats').scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'center' }));

  // steppers
  $$('.stepper', form).forEach((st) => {
    const inp = $('input', st);
    $$('[data-step]', st).forEach((b) => b.addEventListener('click', () => {
      const min = Number(inp.min), max = Number(inp.max);
      inp.value = Math.min(max, Math.max(min, (parseInt(inp.value, 10) || 0) + Number(b.dataset.step)));
      update(true);
    }));
    inp.addEventListener('input', () => { inp.value = inp.value.replace(/[^\d]/g, '').slice(0, 2); update(true); });
  });
  $$('input[name=famMode]', form).forEach((r) => r.addEventListener('change', () => update(true)));
  // One option list for everything: 4 Individual / Group options + Couple + Family
  $$('input[name=opt]', form).forEach((r) => r.addEventListener('change', () => {
    setErr('category', '');
    if (r.value === 'couple' || r.value === 'family') { selectCat(r.value, false); return; }
    if (base !== 'individual') {
      base = 'individual';
      cats.forEach((b) => { const on = b.dataset.cat === 'individual'; b.classList.toggle('is-on', on); b.setAttribute('aria-checked', on); });
      clearErrs(); msg.hidden = true;
    }
    update(true);
  }));
  form.mobile.addEventListener('input', () => { form.mobile.value = form.mobile.value.replace(/[^\d+]/g, ''); });

  const setErr = (field, text) => {
    const el = $(`.err[data-for="${field}"]`, form); if (el) el.textContent = text || '';
    form.elements[field]?.closest?.('.field')?.classList.toggle('has-err', !!text);
  };
  const clearErrs = () => $$('.err', form).forEach((e) => { e.textContent = ''; e.closest('.field')?.classList.remove('has-err'); });

  function update(fromCount) {
    const cat = category();
    $$('[data-only]', form).forEach((el) => { el.hidden = !el.dataset.only.split(' ').includes(cat); });
    $$('[data-base]', form).forEach((el) => { el.hidden = el.dataset.base !== base; });
    if (cat === 'boys_group' || cat === 'girls_group') $('#grpLbl').textContent = cat === 'boys_group' ? 'Number of Boys (minimum 2)' : 'Number of Girls (minimum 2)';
    if (cat === 'single_boy' || cat === 'single_girl') $('#singleCount').textContent = cat === 'single_boy' ? '1 boy' : '1 girl';
    const r = P.calculate(input(), prices);
    if (base === 'individual' && !cat) { r.label = 'Individual / Group Entry'; r.errors = { category: 'Choose Single Boy, Single Girl, Only Boys Group or Only Girls Group.' }; }
    $('#selCat').textContent = r.label || '';
    $('#sCat').textContent = r.label || '–';
    $('#sM').textContent = r.males; $('#sF').textContent = r.females; $('#sT').textContent = r.participants;
    $('#sB').textContent = (r.ok || r.custom) ? (r.breakdown || '–') : '–';
    const total = $('#sTotal');
    if (r.custom) { total.textContent = 'Custom quote'; total.classList.add('small-t'); }
    else { total.textContent = P.inr(r.ok ? r.amount : 0); total.classList.remove('small-t'); }
    if (cat === 'couple') $('#coupleHint').textContent = `= ${r.males} male + ${r.females} female (${r.participants} people)`;
    btnText.textContent = r.custom ? 'REQUEST FAMILY PRICE ON WHATSAPP' : 'CONFIRM YOUR BOOKING ON WHATSAPP';
    // live rule messages (shown once the user has started choosing counts)
    const ruleErr = r.errors.category || r.errors.participants || r.errors.females || r.errors.males || r.errors.members || r.errors.couples || '';
    $('#sErr').textContent = fromCount || form.dataset.tried ? ruleErr : '';
    form.classList.toggle('is-valid', r.ok);
    return r;
  }

  const show = (html, isErr) => { msg.hidden = false; msg.className = 'form-msg' + (isErr ? ' error' : ''); msg.innerHTML = html; };

  form.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    form.dataset.tried = '1';
    clearErrs();
    const r = update();
    const errs = { ...r.errors };
    const name = form.name.value.trim();
    if (name.length < 2 || !/^[\p{L}\p{M} .'-]+$/u.test(name)) errs.name = 'Please enter your full name.';
    if (!/^(?:\+?91|0)?[6-9]\d{9}$/.test(form.mobile.value.replace(/[\s-]/g, ''))) errs.mobile = 'Please enter a valid 10-digit mobile number.';
    Object.entries(errs).forEach(([k, v]) => setErr(k, v));
    if (Object.keys(errs).length) {
      const first = ['participants', 'members', 'couples', 'males', 'females', 'name', 'mobile'].find((k) => errs[k]);
      if (errs.category) { setErr('category', errs.category); $('.ind-mode').scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'center' }); return; }
      if (first) form.elements[first].focus(); else $('#sErr').scrollIntoView({ block: 'center' });
      return;
    }
    btn.disabled = true; const label = btnText.textContent; btnText.textContent = 'Preparing WhatsApp…';
    const isMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
    const win = isMobile ? null : window.open('', '_blank');
    try {
      const res = await fetch('/api/bookings', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...input(), name: form.name.value, mobile: form.mobile.value, message: form.message.value, website: form.website.value }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        win?.close();
        if (data.errors) { Object.entries(data.errors).forEach(([k, v]) => setErr(k, v)); show(Object.values(data.errors).map((t) => String(t).replace(/</g, '&lt;')).join('<br>'), true); }
        else show(String(data.error || 'Could not submit. Please try again.').replace(/</g, '&lt;'), true);
        return;
      }
      const a = document.createElement('a'); a.href = data.waUrl; a.target = '_blank'; a.rel = 'noopener'; a.className = 'btn btn-gold'; a.textContent = 'Open WhatsApp again';
      const ref = String(data.ref).replace(/[^\w-]/g, '');
      show(data.custom
        ? `<h4>Request saved (Ref: ${ref})</h4><p>WhatsApp is opening with your custom family price request. <strong>Tap Send in WhatsApp</strong> and the organisers will reply with your family price. Your booking is not confirmed yet.</p>`
        : `<h4>Almost done! (Ref: ${ref})</h4><p>WhatsApp is opening with your booking details. <strong>Tap Send in WhatsApp to complete your booking.</strong> Your entry is confirmed only after the organisers reply to you on WhatsApp.</p>`);
      msg.appendChild(a);
      if (win && !win.closed) win.location.href = data.waUrl; else window.location.href = data.waUrl;
    } catch {
      win?.close();
      show('Network error. Please check your internet and try again.', true);
    } finally {
      btn.disabled = false; btnText.textContent = label;
      msg.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'center' });
    }
  });

  // Deep links like /#book-couple preselect a category
  const m = location.hash.match(/^#book-(individual|couple|family)$/);
  if (m) selectCat(m[1], true);
})();
