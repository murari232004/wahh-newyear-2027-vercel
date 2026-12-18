(() => {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  // Tiny DOM builder: all text goes through textContent (no HTML injection)
  const h = (tag, attrs = {}, ...kids) => {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v == null || v === false) continue;
      if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else if (k === 'value') el.value = v;
      else if (k === 'checked') el.checked = !!v;
      else el.setAttribute(k, v === true ? '' : v);
    }
    for (const c of kids.flat()) if (c != null && c !== false) el.append(c instanceof Node ? c : document.createTextNode(String(c)));
    return el;
  };
  const toast = (text, bad) => {
    const t = $('#toast'); t.textContent = text; t.className = 'toast show' + (bad ? ' bad' : '');
    clearTimeout(toast.t); toast.t = setTimeout(() => (t.className = 'toast'), 3000);
  };
  const api = async (url, opts = {}) => {
    const o = { credentials: 'same-origin', ...opts, headers: { 'X-Admin-Request': '1', ...(opts.headers || {}) } };
    if (o.body && !(o.body instanceof FormData)) { o.body = JSON.stringify(o.body); o.headers['Content-Type'] = 'application/json'; }
    const r = await fetch(url, o);
    if (r.status === 401) { showLogin(); throw new Error('Please log in'); }
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(d.error || 'Request failed');
    return d;
  };
  const run = async (fn, okMsg) => { try { await fn(); if (okMsg) toast(okMsg); } catch (e) { toast(e.message, true); } };
  const pickFile = () => new Promise((res) => {
    const i = h('input', { type: 'file', accept: 'image/png,image/jpeg,image/webp,image/gif,image/avif' });
    i.onchange = () => res(i.files[0] || null); i.click();
  });
  const fd = (obj) => { const f = new FormData(); for (const [k, v] of Object.entries(obj)) f.append(k, v); return f; };

  let S = null; let tab = 'bookings';
  const main = $('#main');

  const showLogin = () => { $('#app').hidden = true; $('#login').hidden = false; };
  const load = async () => { S = await api('/api/admin/state'); $('#login').hidden = true; $('#app').hidden = false; render(); };

  $('#loginForm').addEventListener('submit', async (e) => {
    e.preventDefault(); $('#loginErr').textContent = '';
    const f = e.target;
    const r = await fetch('/api/admin/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: f.email.value, password: f.password.value }) });
    if (!r.ok) { $('#loginErr').textContent = (await r.json().catch(() => ({}))).error || 'Login failed'; return; }
    f.reset(); load();
  });
  $('#logout').addEventListener('click', async () => { await fetch('/api/admin/logout', { method: 'POST' }); showLogin(); });
  $('#tabs').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-tab]'); if (!b) return;
    tab = b.dataset.tab; document.querySelectorAll('#tabs button').forEach(x => x.classList.toggle('on', x === b)); render();
  });

  const render = () => { main.replaceChildren(); ({ bookings, banners, event, whatsapp, sponsors, settings })[tab](); };
  const head = (title, sub) => [h('h2', {}, title), h('p', { class: 'sub' }, sub)];
  const field = (label, name, value, opts = {}) => h('label', {}, label,
    opts.area ? h('textarea', { name, rows: opts.rows || 4 }, value ?? '') : h('input', { name, value: value ?? '', type: opts.type || 'text', placeholder: opts.ph || '' }));

  /* ---------- BOOKINGS ---------- */
  const CAT = { single_boy: 'Single Boy', single_girl: 'Single Girl', boys_group: 'Only Boys Group', girls_group: 'Only Girls Group',
    couple: 'Couple', family: 'Family (5)', family_custom: 'Family – custom price request' };
  const OLD_CAT = { individual: 'Individual (mixed, earlier version)' };
  const catLabel = (c) => CAT[c] || OLD_CAT[c] || 'General (old form)';
  const rupee = (n) => '₹' + Number(n || 0).toLocaleString('en-IN');
  async function bookings() {
    main.append(...head('Booking Enquiries', 'Everyone who used the booking form. Mark them as you follow up on WhatsApp. Prices are calculated by the website, so nobody can change them.'));
    const stats = h('div', { class: 'stats' }); main.append(stats);
    const filter = h('select', { style: 'width:auto' }, ['All statuses', 'Pending', 'Contacted', 'Confirmed', 'Cancelled'].map(s => h('option', { value: s }, s)));
    const catF = h('select', { style: 'width:auto' }, h('option', { value: '' }, 'All categories'),
      h('optgroup', { label: 'Individual / Group' }, ['single_boy', 'single_girl', 'boys_group', 'girls_group'].map(k => h('option', { value: k }, CAT[k]))),
      h('option', { value: 'ind_all' }, 'All Individual / Group'),
      ['couple', 'family', 'family_custom'].map(k => h('option', { value: k }, CAT[k])),
      h('option', { value: 'legacy' }, 'Older bookings'));
    const search = h('input', { placeholder: 'Search name or mobile…', style: 'max-width:240px' });
    main.append(h('div', { class: 'row', style: 'margin-bottom:14px' }, search, catF, filter,
      h('a', { class: 'b right', href: '/api/admin/bookings.csv' }, '⬇ Download Excel / CSV'),
      h('button', { class: 'b', onclick: () => render() }, '↻ Refresh')));
    const wrap = h('div', { class: 'tbl-wrap' }); main.append(wrap);
    let rows = [];
    try { rows = await api('/api/admin/bookings'); } catch (e) { return toast(e.message, true); }
    const draw = () => {
      const by = (st) => rows.filter(r => r.status === st);
      const ppl = (a) => a.reduce((n, r) => n + Number(r.participants || 0), 0);
      const amt = (a) => a.reduce((n, r) => n + Number(r.amount || 0), 0);
      const custom = rows.filter(r => r.category === 'family_custom' && r.status !== 'Confirmed' && r.status !== 'Cancelled').length;
      stats.replaceChildren(
        h('div', { class: 'stat' }, h('b', {}, rows.length), h('span', {}, `Total enquiries · ${ppl(rows)} people`)),
        ...['Pending', 'Contacted'].map(st => h('div', { class: 'stat' }, h('b', {}, by(st).length), h('span', {}, `${st} · ${ppl(by(st))} people`))),
        h('div', { class: 'stat' }, h('b', {}, by('Confirmed').length), h('span', {}, `Confirmed · ${ppl(by('Confirmed'))} people · ${rupee(amt(by('Confirmed')))}`)),
        h('div', { class: 'stat' + (custom ? ' warn' : '') }, h('b', {}, custom), h('span', {}, 'Family price requests to quote')));
      const q = search.value.trim().toLowerCase();
      const list = rows.filter(r => (filter.value === 'All statuses' || r.status === filter.value)
        && (!catF.value || (catF.value === 'legacy' ? (!r.category || r.category === 'individual')
          : catF.value === 'ind_all' ? ['single_boy', 'single_girl', 'boys_group', 'girls_group'].includes(r.category) : r.category === catF.value))
        && (!q || r.name.toLowerCase().includes(q) || r.mobile.includes(q.replace(/\D/g, '') || q)));
      wrap.replaceChildren(h('table', {},
        h('thead', {}, h('tr', {}, ['Date', 'Customer', 'Category', 'Male / Female / Total', 'Price', 'Message', 'Status', ''].map(t => h('th', {}, t)))),
        h('tbody', {}, list.length ? list.map(r => {
          const sel = h('select', { onchange: () => run(async () => { await api('/api/admin/bookings/' + r.id, { method: 'PATCH', body: { status: sel.value } }); r.status = sel.value; draw(); }, 'Status updated') },
            ['Pending', 'Contacted', 'Confirmed', 'Cancelled'].map(s => h('option', { value: s, selected: s === r.status }, s)));
          const isCustom = r.category === 'family_custom';
          return h('tr', { class: isCustom ? 'row-custom' : '' },
            h('td', {}, new Date(r.created_at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }), r.ref ? h('div', { class: 'tag' }, r.ref) : null),
            h('td', {}, h('strong', {}, r.name), h('br'), h('a', { href: 'tel:' + r.mobile, style: 'color:var(--gold)' }, r.mobile), ' · ',
              h('a', { href: 'https://wa.me/91' + r.mobile, target: '_blank', rel: 'noopener', class: 'tag' }, 'WhatsApp ↗')),
            h('td', {}, h('span', { class: 'cat-pill c-' + (r.category || 'legacy') }, catLabel(r.category)), CAT[r.category] && r.category.includes('_') && !r.category.startsWith('family') ? h('div', { class: 'tag' }, 'Individual / Group') : null, r.couples ? h('div', { class: 'tag' }, `${r.couples} couple${r.couples > 1 ? 's' : ''}`) : null),
            h('td', {}, r.category ? `${r.males ?? 0} M / ${r.females ?? 0} F / ` : '', h('strong', {}, String(r.participants))),
            h('td', {}, isCustom ? h('strong', { class: 'quote' }, 'Custom quote needed') : r.amount != null ? h('strong', { style: 'color:var(--gold);font-size:16px' }, rupee(r.amount)) : '—',
              r.breakdown && !isCustom ? h('div', { class: 'tag' }, r.breakdown) : null),
            h('td', {}, h('div', { class: 'msg' }, r.message || '—')),
            h('td', {}, h('span', { class: 'pill s-' + r.status }, r.status), h('div', { style: 'margin-top:6px' }, sel)),
            h('td', {}, h('button', { class: 'b sm danger', onclick: () => { if (confirm(`Delete enquiry from ${r.name}? This cannot be undone.`)) run(async () => { await api('/api/admin/bookings/' + r.id, { method: 'DELETE' }); rows = rows.filter(x => x !== r); draw(); }, 'Deleted'); } }, 'Delete')));
        }) : h('tr', {}, h('td', { colspan: 8, style: 'text-align:center;color:var(--muted);padding:30px' }, 'No enquiries match.')))));
    };
    search.oninput = draw; filter.onchange = draw; catF.onchange = draw; draw();
  }

  /* ---------- BANNERS ---------- */
  function banners() {
    main.append(...head('Hero Banners', `Up to ${S.maxBanners} banners rotate at the top of the website. Recommended size 2000×1000 px (2:1). Images are shown uncropped.`));
    const list = h('div', { class: 'items' });
    S.banners.forEach((b, i) => {
      const title = h('input', { value: b.title || '', placeholder: 'Banner title (used as image description for SEO)' });
      list.append(h('div', { class: 'item' + (b.enabled ? '' : ' off') },
        h('img', { class: 'thumb', src: '/img/' + b.image_id, alt: '' }),
        h('div', { class: 'meta' },
          h('div', { class: 'tag' }, `Slide ${i + 1}`), title,
          h('div', { class: 'row' },
            h('label', { class: 'switch' }, h('input', { type: 'checkbox', checked: !!b.enabled, onchange: (e) => run(async () => { await api('/api/admin/banners/' + b.id, { method: 'PATCH', body: { enabled: e.target.checked } }); await load(); }, e.target.checked ? 'Banner enabled' : 'Banner hidden') }), 'Show on website'),
            h('button', { class: 'b sm', onclick: () => run(async () => { await api('/api/admin/banners/' + b.id, { method: 'PATCH', body: { title: title.value } }); }, 'Saved') }, 'Save title'),
            h('button', { class: 'b sm', disabled: i === 0, onclick: () => move(i, -1) }, '↑ Up'),
            h('button', { class: 'b sm', disabled: i === S.banners.length - 1, onclick: () => move(i, 1) }, '↓ Down'),
            h('button', { class: 'b sm', onclick: async () => { const f = await pickFile(); if (f) run(async () => { toast('Uploading…'); await api(`/api/admin/banners/${b.id}/image`, { method: 'POST', body: fd({ image: f }) }); await load(); }, 'Banner replaced'); } }, 'Replace image'),
            h('button', { class: 'b sm danger', onclick: () => { if (confirm('Delete this banner?')) run(async () => { await api('/api/admin/banners/' + b.id, { method: 'DELETE' }); await load(); }, 'Banner deleted'); } }, 'Delete')))));
    });
    const move = (i, d) => run(async () => {
      const ids = S.banners.map(b => b.id); [ids[i], ids[i + d]] = [ids[i + d], ids[i]];
      await api('/api/admin/banners/reorder', { method: 'POST', body: { ids } }); await load();
    }, 'Order updated');
    main.append(list);
    if (S.banners.length < S.maxBanners) {
      main.append(h('div', { class: 'upload', style: 'margin-top:14px' },
        h('p', {}, 'Add a new banner (PNG, JPG or WEBP, max 10 MB)'),
        h('button', { class: 'b gold', onclick: async () => { const f = await pickFile(); if (f) run(async () => { toast('Uploading & optimising…'); await api('/api/admin/banners', { method: 'POST', body: fd({ image: f, title: '' }) }); await load(); }, 'Banner added'); } }, '+ Upload banner')));
    } else main.append(h('p', { class: 'hint', style: 'margin-top:14px' }, `Maximum ${S.maxBanners} banners reached. Replace or delete one to add another.`));
  }

  /* ---------- EVENT ---------- */
  function event() {
    const e = S.event;
    main.append(...head('Event Details', 'Everything shown in the Event Details, Activities and Venue sections.'));
    const form = h('form', {},
      h('div', { class: 'panel' }, h('h3', {}, 'Basics'),
        h('div', { class: 'grid2' }, field('Event title', 'title', e.title), field('Featuring / line-up', 'lineup', e.lineup),
          field('Organiser', 'organiser', e.organiser), field('In association with', 'association', e.association)),
        field('Event description', 'description', e.description, { area: true })),
      h('div', { class: 'panel' }, h('h3', {}, 'Date, time & price'),
        h('div', { class: 'grid2' },
          field('Date (as shown on site)', 'dateText', e.dateText, { ph: 'Thursday, 31 December 2026' }),
          field('Time (as shown on site)', 'timeText', e.timeText, { ph: '7:00 PM to 12:00 AM' }),
          field('Countdown start (date & time, IST)', 'startLocal', isoToLocal(e.startISO), { type: 'datetime-local' }),
          field('End (date & time, IST)', 'endLocal', isoToLocal(e.endISO), { type: 'datetime-local' }),
          field('Entry price text', 'price', e.price, { ph: 'Starting @ ₹299' }),
          field('Entry price number (for Google)', 'priceValue', e.priceValue, { type: 'number' }))),
      h('div', { class: 'panel' }, h('h3', {}, 'Venue'),
        h('div', { class: 'grid2' }, field('Venue (short, used in cards)', 'venue', e.venue), field('Google Maps search text', 'mapQuery', e.mapQuery),
          field('Venue name (location section)', 'venueName', e.venueName), field('Location / area', 'venueArea', e.venueArea))),
      h('div', { class: 'panel' }, h('h3', {}, 'Activities'),
        h('p', { class: 'hint' }, 'Name · icon · short line. Remove a row to hide that activity.'),
        h('div', { id: 'acts' }),
        h('button', { type: 'button', class: 'b sm', onclick: () => $('#acts').append(actRow({ name: '', icon: 'star', text: '' })) }, '+ Add activity')),
      h('button', { class: 'b gold', type: 'submit' }, 'Save event details'));
    main.append(form);
    e.activities.forEach(a => $('#acts').append(actRow(a)));
    const pr = S.pricing;
    const pf = h('form', { class: 'panel', style: 'margin-top:18px' }, h('h3', {}, 'Booking package prices (₹)'),
      h('p', { class: 'hint' }, `Used by the live price calculator and checked again by the server. Family package is always exactly ${pr.familySize} members with at least 1 female.`),
      h('div', { class: 'grid2' }, field('Individual / Group — per person', 'individual', pr.individual, { type: 'number' }),
        field('Couple — per couple (1 male + 1 female)', 'couple', pr.couple, { type: 'number' }),
        field(`Family — ${pr.familySize} members`, 'family', pr.family, { type: 'number' })),
      h('button', { class: 'b gold', type: 'submit' }, 'Save prices'));
    pf.onsubmit = (ev) => { ev.preventDefault(); const f = pf.elements;
      run(async () => { const r = await api('/api/admin/settings/pricing', { method: 'PUT', body: { individual: f.individual.value, couple: f.couple.value, family: f.family.value } }); S.pricing = r.value; }, 'Prices saved — live on website'); };
    main.append(pf);
    form.onsubmit = (ev) => {
      ev.preventDefault();
      const f = form.elements;
      const body = {}; ['title', 'lineup', 'organiser', 'association', 'description', 'dateText', 'timeText', 'price', 'priceValue', 'venue', 'mapQuery', 'venueName', 'venueArea'].forEach(k => body[k] = f[k].value);
      body.startISO = localToIso(f.startLocal.value) || e.startISO; body.endISO = localToIso(f.endLocal.value) || e.endISO;
      body.activities = [...document.querySelectorAll('.act-row')].map(r => ({ name: r.children[0].value, icon: r.children[1].value, text: r.children[2].value }));
      run(async () => { const r = await api('/api/admin/settings/event', { method: 'PUT', body }); S.event = r.value; }, 'Event details saved — live on website');
    };
  }
  const ICONS = ['dance', 'dj', 'mic', 'game', 'music', 'star', 'food', 'camera', 'gift', 'sparkles', 'crown'];
  const actRow = (a) => {
    const row = h('div', { class: 'act-row' },
      h('input', { value: a.name, placeholder: 'Activity name' }),
      h('select', {}, ICONS.map(i => h('option', { value: i, selected: i === a.icon }, i))),
      h('input', { value: a.text, placeholder: 'Short description' }),
      h('button', { type: 'button', class: 'b sm danger', onclick: () => row.remove() }, '✕'));
    return row;
  };
  const isoToLocal = (iso) => { const d = new Date(iso); if (isNaN(d)) return ''; const ist = new Date(d.getTime() + 330 * 60000); return ist.toISOString().slice(0, 16); };
  const localToIso = (v) => v ? v + ':00+05:30' : '';

  /* ---------- WHATSAPP ---------- */
  function whatsapp() {
    const w = S.whatsapp;
    main.append(...head('WhatsApp & Contacts', 'Where booking messages are sent, and the contact numbers shown on the site.'));
    const preview = h('div', { class: 'preview' }), preview2 = h('div', { class: 'preview' });
    const form = h('form', {},
      h('div', { class: 'panel' }, h('h3', {}, 'Booking WhatsApp number'),
        field('WhatsApp number with country code', 'bookingNumber', w.bookingNumber, { ph: '919296147869' }),
        h('p', { class: 'hint' }, 'Digits only, with 91 in front for India. A 10-digit number gets 91 added automatically.')),
      h('div', { class: 'panel' }, h('h3', {}, 'Contact numbers shown on website'),
        field('One number per line', 'contacts', (w.contacts || []).join('\n'), { area: true, rows: 3 })),
      h('div', { class: 'panel' }, h('h3', {}, 'Booking message template'),
        h('p', { class: 'hint' }, 'Placeholders: {name} {mobile} {category} {males} {females} {participants} {breakdown} {total} {message} {ref} {event}. *text* shows bold in WhatsApp.'),
        field('Template', 'template', w.template, { area: true, rows: 8 }),
        h('div', { class: 'tag', style: 'margin-bottom:6px' }, 'Preview'), preview),
      h('div', { class: 'panel' }, h('h3', {}, 'Custom family price request template (families above 5 members)'),
        h('p', { class: 'hint' }, 'Same placeholders. {participants} is the total family members.'),
        field('Template', 'customTemplate', w.customTemplate, { area: true, rows: 7 }),
        h('div', { class: 'tag', style: 'margin-bottom:6px' }, 'Preview'), preview2),
      h('button', { class: 'b gold', type: 'submit' }, 'Save WhatsApp settings'));
    main.append(form);
    const fill = (t, v) => t.replace(/\{(\w+)\}/g, (m, k) => v[k] ?? m);
    const upd = () => {
      preview.textContent = fill(form.elements.template.value, { name: 'Rahul Kumar', mobile: '9876543210', category: 'Individual / Group Entry – Only Boys Group', males: '3', females: '0', participants: '3', breakdown: '3 people × ₹299 = ₹897', total: '₹897', message: '-', ref: 'NY27-AB12CD', event: S.event.title });
      preview2.textContent = fill(form.elements.customTemplate.value, { name: 'Sunita Devi', mobile: '9876543210', category: 'Custom Family Booking (more than 5 members)', males: '3', females: '4', participants: '7', breakdown: 'Custom family price: quotation on WhatsApp', total: 'To be quoted by organiser', message: '-', ref: 'NY27-CD34EF', event: S.event.title });
    };
    form.elements.template.oninput = upd; form.elements.customTemplate.oninput = upd; upd();
    form.onsubmit = (ev) => {
      ev.preventDefault(); const f = form.elements;
      run(async () => { const r = await api('/api/admin/settings/whatsapp', { method: 'PUT', body: { bookingNumber: f.bookingNumber.value, contacts: f.contacts.value.split(/\n|,/).map(s => s.trim()).filter(Boolean), template: f.template.value, customTemplate: f.customTemplate.value } }); S.whatsapp = r.value; f.bookingNumber.value = r.value.bookingNumber; }, 'WhatsApp settings saved');
    };
  }

  /* ---------- SPONSORS ---------- */
  function sponsors() {
    main.append(...head('Sponsors & Creative Partners', 'Logos shown in the Sponsors section. Square or transparent PNG logos look best.'));
    const list = h('div', { class: 'items' });
    S.sponsors.forEach((s) => {
      const name = h('input', { value: s.name });
      const kind = h('select', {}, h('option', { value: 'sponsor', selected: s.kind === 'sponsor' }, 'Sponsor'), h('option', { value: 'partner', selected: s.kind === 'partner' }, 'Creative partner'));
      list.append(h('div', { class: 'item' },
        h('img', { class: 'thumb logo', src: '/img/' + s.image_id, alt: '' }),
        h('div', { class: 'meta' }, name, h('div', { class: 'row' }, h('div', { style: 'width:180px' }, kind),
          h('button', { class: 'b sm', onclick: () => run(async () => { await api('/api/admin/sponsors/' + s.id, { method: 'PATCH', body: { name: name.value, kind: kind.value } }); await load(); }, 'Saved') }, 'Save'),
          h('button', { class: 'b sm', onclick: async () => { const f = await pickFile(); if (f) run(async () => { await api(`/api/admin/sponsors/${s.id}/image`, { method: 'POST', body: fd({ image: f }) }); await load(); }, 'Logo replaced'); } }, 'Replace logo'),
          h('button', { class: 'b sm danger', onclick: () => { if (confirm(`Remove ${s.name}?`)) run(async () => { await api('/api/admin/sponsors/' + s.id, { method: 'DELETE' }); await load(); }, 'Removed'); } }, 'Remove')))));
    });
    main.append(list);
    const nm = h('input', { placeholder: 'Sponsor name' });
    const kd = h('select', {}, h('option', { value: 'sponsor' }, 'Sponsor'), h('option', { value: 'partner' }, 'Creative partner'));
    main.append(h('div', { class: 'panel', style: 'margin-top:16px' }, h('h3', {}, 'Add a logo'),
      h('div', { class: 'grid2' }, h('label', {}, 'Name', nm), h('label', {}, 'Type', kd)),
      h('button', { class: 'b gold', onclick: async () => {
        if (!nm.value.trim()) return toast('Enter the sponsor name first', true);
        const f = await pickFile(); if (f) run(async () => { await api('/api/admin/sponsors', { method: 'POST', body: fd({ image: f, name: nm.value, kind: kd.value }) }); await load(); }, 'Logo added');
      } }, '+ Choose logo & upload')));
  }

  /* ---------- SETTINGS ---------- */
  function settings() {
    const s = S.site;
    main.append(...head('General Settings', 'Website title, logo, footer and social links.'));
    main.append(h('div', { class: 'panel' }, h('h3', {}, 'Website logo'),
      h('div', { class: 'row' },
        s.logoImageId ? h('img', { class: 'thumb logo', src: '/img/' + s.logoImageId, alt: '' }) : h('span', { class: 'tag' }, 'No logo — the brand name is shown as text.'),
        h('button', { class: 'b', onclick: async () => { const f = await pickFile(); if (f) run(async () => { await api('/api/admin/logo', { method: 'POST', body: fd({ image: f }) }); await load(); }, 'Logo updated'); } }, s.logoImageId ? 'Change logo' : 'Upload logo'),
        s.logoImageId && h('button', { class: 'b danger', onclick: () => run(async () => { await api('/api/admin/logo', { method: 'DELETE' }); await load(); }, 'Logo removed') }, 'Remove'))));
    const form = h('form', {},
      h('div', { class: 'panel' }, h('h3', {}, 'Website text'),
        field('Browser / Google title', 'title', s.title),
        field('Brand name (top-left and footer)', 'brandName', s.brandName),
        field('Google & WhatsApp share description', 'seoDescription', s.seoDescription, { area: true, rows: 3 }),
        field('Footer text', 'footerText', s.footerText, { area: true, rows: 3 })),
      h('div', { class: 'panel' }, h('h3', {}, 'Social media links (full https:// links, leave blank to hide)'),
        h('div', { class: 'grid2' }, ...['instagram', 'facebook', 'youtube', 'whatsapp'].map(k => field(k[0].toUpperCase() + k.slice(1), 'so_' + k, s.socials?.[k], { ph: 'https://' })))),
      h('button', { class: 'b gold', type: 'submit' }, 'Save settings'));
    form.onsubmit = (ev) => {
      ev.preventDefault(); const f = form.elements;
      run(async () => { const r = await api('/api/admin/settings/site', { method: 'PUT', body: { title: f.title.value, brandName: f.brandName.value, seoDescription: f.seoDescription.value, footerText: f.footerText.value, socials: { instagram: f.so_instagram.value, facebook: f.so_facebook.value, youtube: f.so_youtube.value, whatsapp: f.so_whatsapp.value } } }); S.site = r.value; }, 'Settings saved');
    };
    main.append(form);
    const acc = h('form', { class: 'panel', style: 'margin-top:18px' }, h('h3', {}, `Admin login (currently ${S.admin.email})`),
      h('div', { class: 'grid2' }, field('New email (optional)', 'newEmail', '', { type: 'email' }), field('New password (min 8 chars, optional)', 'newPassword', '', { type: 'password' })),
      field('Current password (required)', 'currentPassword', '', { type: 'password' }),
      h('button', { class: 'b', type: 'submit' }, 'Update login'));
    acc.onsubmit = (ev) => { ev.preventDefault(); const f = acc.elements; run(async () => { await api('/api/admin/account', { method: 'POST', body: { currentPassword: f.currentPassword.value, newEmail: f.newEmail.value, newPassword: f.newPassword.value } }); acc.reset(); await load(); }, 'Login details updated'); };
    main.append(acc);
  }

  load().catch(() => showLogin());
})();
