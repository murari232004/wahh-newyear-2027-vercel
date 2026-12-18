const express = require('express');
const path = require('path');
const crypto = require('crypto');
const multer = require('multer');
const bcrypt = require('bcryptjs');
const helmet = require('helmet');
const compression = require('compression');
const { rateLimit } = require('express-rate-limit');
const { createDb } = require('./db');
const store = require('./store');
const { renderHome, buildWhatsAppText, normaliseWaNumber } = require('./views');
const pricing = require('./pricing');

const PORT = process.env.PORT || 3000;
const PROD = process.env.NODE_ENV === 'production';
const COOKIE = 'wm_admin';
const MAX_BANNERS = 3;
const STATUSES = ['Pending', 'Contacted', 'Confirmed', 'Cancelled'];

async function buildApp() {
  const db = await createDb();
  await store.seed(db);
  const secret = (await db.get('SELECT value FROM settings WHERE key = ?', ['__secret'])).value;

  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use(helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", 'https://fonts.googleapis.com', "'unsafe-inline'"],
        fontSrc: ["'self'", 'https://fonts.gstatic.com'],
        imgSrc: ["'self'", 'data:'],
        connectSrc: ["'self'"],
        frameSrc: ['https://www.google.com', 'https://maps.google.com'],
        formAction: ["'self'"],
        upgradeInsecureRequests: PROD ? [] : null,
      },
    },
    crossOriginEmbedderPolicy: false,
  }));
  app.use(compression());
  app.use(express.json({ limit: '200kb' }));

  // ---------- auth helpers (HMAC-signed, httpOnly cookie) ----------
  const sign = (payload) => {
    const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
    const mac = crypto.createHmac('sha256', secret).update(body).digest('base64url');
    return body + '.' + mac;
  };
  const verify = (token) => {
    if (!token || !token.includes('.')) return null;
    const [body, mac] = token.split('.');
    const good = crypto.createHmac('sha256', secret).update(body).digest('base64url');
    if (mac.length !== good.length || !crypto.timingSafeEqual(Buffer.from(mac), Buffer.from(good))) return null;
    try { const p = JSON.parse(Buffer.from(body, 'base64url').toString()); return p.exp > Date.now() ? p : null; } catch { return null; }
  };
  const readCookie = (req) => {
    const m = (req.headers.cookie || '').match(new RegExp('(?:^|; )' + COOKIE + '=([^;]+)'));
    return m ? decodeURIComponent(m[1]) : null;
  };
  const requireAdmin = async (req, res, next) => {
    const p = verify(readCookie(req));
    if (!p) return res.status(401).json({ error: 'Not logged in' });
    const admin = await db.get('SELECT id, email FROM admins WHERE id = ?', [p.aid]);
    if (!admin) return res.status(401).json({ error: 'Not logged in' });
    // CSRF guard: state-changing admin calls must come from our own admin JS
    if (req.method !== 'GET' && req.get('X-Admin-Request') !== '1') return res.status(403).json({ error: 'Forbidden' });
    req.admin = admin; next();
  };
  const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

  const upload = multer({
    storage: multer.memoryStorage(),
    // Vercel Functions have a 4.5 MB request-body limit; keep uploads below it.
    limits: { fileSize: 4 * 1024 * 1024, files: 1 },
    fileFilter: (req, file, cb) => cb(/^image\/(png|jpe?g|webp|gif|avif)$/.test(file.mimetype) ? null : new Error('Only PNG, JPG, WEBP, GIF or AVIF images are allowed'), true),
  });

  // ---------- public ----------
  const publicData = async () => {
    const [site, event, whatsapp, prices] = await Promise.all(['site', 'event', 'whatsapp', 'pricing'].map(k => store.getSetting(db, k)));
    const banners = await db.all('SELECT id, image_id, title FROM banners WHERE enabled = 1 ORDER BY sort_order, created_at');
    const sponsors = await db.all('SELECT id, name, kind, image_id FROM sponsors ORDER BY sort_order, created_at');
    return { site, event, whatsapp, pricing: prices, banners, sponsors };
  };

  app.get('/', wrap(async (req, res) => {
    const data = await publicData();
    const origin = (process.env.PUBLIC_URL || `${req.protocol}://${req.get('host')}`).replace(/\/$/, '');
    res.set('Cache-Control', 'no-cache');
    res.type('html').send(renderHome(data, origin));
  }));

  app.get('/img/:id', wrap(async (req, res) => {
    const row = await db.get('SELECT mime, data FROM images WHERE id = ?', [req.params.id]);
    if (!row) return res.status(404).end();
    res.set('Cache-Control', 'public, max-age=31536000, immutable');
    res.type(row.mime).send(Buffer.from(row.data));
  }));

  app.get('/robots.txt', (req, res) => res.type('text').send(`User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /api/\nSitemap: ${req.protocol}://${req.get('host')}/sitemap.xml\n`));
  app.get('/sitemap.xml', (req, res) => res.type('xml').send(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>${req.protocol}://${req.get('host')}/</loc><changefreq>daily</changefreq></url></urlset>`));
  app.get('/js/pricing.js', (req, res) => { res.set('Cache-Control', 'no-cache'); res.type('js').sendFile(path.join(__dirname, 'pricing.js')); });
  app.get('/healthz', (req, res) => res.send('ok'));

  const bookingLimiter = rateLimit({ windowMs: 10 * 60 * 1000, limit: 60, standardHeaders: true, legacyHeaders: false, message: { error: 'Too many requests. Please try again in a few minutes.' } });

  app.post('/api/bookings', bookingLimiter, wrap(async (req, res) => {
    const b = req.body || {};
    const name = String(b.name || '').replace(/\s+/g, ' ').trim();
    const mobileRaw = String(b.mobile || '').replace(/[\s-]/g, '');
    const message = String(b.message || '').trim().slice(0, 500);
    const errors = {};
    if (name.length < 2 || name.length > 80 || !/^[\p{L}\p{M} .'-]+$/u.test(name)) errors.name = 'Please enter your full name (letters only).';
    const m = mobileRaw.match(/^(?:\+?91|0)?([6-9]\d{9})$/);
    if (!m) errors.mobile = 'Please enter a valid 10-digit Indian mobile number.';
    if (b.website) errors.form = 'Invalid submission.'; // honeypot
    // Price is always recalculated on the server; anything the browser sends as a price is ignored.
    const prices = await store.getSetting(db, 'pricing');
    const calc = pricing.calculate({ category: b.category, participants: b.participants, males: b.males, females: b.females, couples: b.couples, members: b.members }, prices);
    Object.assign(errors, calc.errors);
    if (Object.keys(errors).length) return res.status(400).json({ errors });

    const id = store.uid();
    const ref = 'NY27-' + id.slice(0, 6).toUpperCase();
    await db.run(`INSERT INTO bookings (id, name, mobile, participants, message, status, created_at, category, males, females, couples, amount, breakdown, ref)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [id, name, m[1], calc.participants, message, 'Pending', store.now(), calc.category, calc.males, calc.females, calc.couples, calc.amount, calc.breakdown, ref]);
    const [whatsapp, event] = await Promise.all([store.getSetting(db, 'whatsapp'), store.getSetting(db, 'event')]);
    const tpl = calc.custom ? whatsapp.customTemplate : whatsapp.template;
    const text = buildWhatsAppText(tpl, {
      name, mobile: m[1], message: message || '-', ref, event: event.title, category: calc.label,
      males: calc.males, females: calc.females, participants: calc.participants, breakdown: calc.breakdown,
      total: calc.custom ? 'To be quoted by organiser' : pricing.inr(calc.amount),
    });
    const number = normaliseWaNumber(whatsapp.bookingNumber);
    res.json({ ok: true, ref, custom: calc.custom, amount: calc.amount, waUrl: `https://wa.me/${number}?text=${encodeURIComponent(text)}` });
  }));

  // ---------- admin ----------
  app.get(['/admin', '/admin/'], (req, res) => res.sendFile(path.join(__dirname, '..', 'public', 'admin.html')));

  const loginLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 10, standardHeaders: true, legacyHeaders: false, message: { error: 'Too many login attempts. Try again in 15 minutes.' } });
  app.post('/api/admin/login', loginLimiter, wrap(async (req, res) => {
    const email = String(req.body.email || '').trim().toLowerCase();
    const admin = await db.get('SELECT id, password_hash FROM admins WHERE email = ?', [email]);
    const ok = admin && await bcrypt.compare(String(req.body.password || ''), admin.password_hash);
    if (!ok) return res.status(401).json({ error: 'Wrong email or password' });
    const maxAge = 7 * 24 * 3600 * 1000;
    res.cookie(COOKIE, sign({ aid: admin.id, exp: Date.now() + maxAge }), { httpOnly: true, sameSite: 'strict', secure: PROD, maxAge, path: '/' });
    res.json({ ok: true });
  }));
  app.post('/api/admin/logout', (req, res) => { res.clearCookie(COOKIE, { path: '/' }); res.json({ ok: true }); });

  const api = express.Router();
  api.use(requireAdmin);

  api.get('/state', wrap(async (req, res) => {
    const data = await publicData();
    data.banners = await db.all('SELECT id, image_id, title, enabled, sort_order FROM banners ORDER BY sort_order, created_at');
    const counts = await db.all('SELECT status, COUNT(*) AS n, SUM(participants) AS p FROM bookings GROUP BY status');
    res.json({ ...data, admin: { email: req.admin.email }, counts, maxBanners: MAX_BANNERS });
  }));

  // Settings
  const clean = (v, max = 300) => String(v ?? '').trim().slice(0, max);
  api.put('/settings/:key', wrap(async (req, res) => {
    const key = req.params.key; const b = req.body || {};
    const cur = await store.getSetting(db, key);
    let next;
    if (key === 'event') {
      next = {
        ...cur,
        title: clean(b.title, 120), organiser: clean(b.organiser, 120), association: clean(b.association, 120), lineup: clean(b.lineup, 160),
        dateText: clean(b.dateText, 80), timeText: clean(b.timeText, 80), venue: clean(b.venue, 200), mapQuery: clean(b.mapQuery, 200),
        venueName: clean(b.venueName ?? cur.venueName, 120), venueArea: clean(b.venueArea ?? cur.venueArea, 120),
        price: clean(b.price, 80), priceValue: Number(b.priceValue) || 0, description: clean(b.description, 1500),
        startISO: clean(b.startISO, 40), endISO: clean(b.endISO, 40),
        activities: (Array.isArray(b.activities) ? b.activities : []).slice(0, 12)
          .map(a => ({ name: clean(a.name, 60), icon: clean(a.icon, 20) || 'star', text: clean(a.text, 160) })).filter(a => a.name),
      };
      if (!next.title) return res.status(400).json({ error: 'Event title is required' });
    } else if (key === 'whatsapp') {
      const num = normaliseWaNumber(b.bookingNumber);
      if (!/^\d{11,15}$/.test(num)) return res.status(400).json({ error: 'Enter a valid WhatsApp number with country code, e.g. 919296147869' });
      next = { ...cur, bookingNumber: num, template: clean(b.template, 2000) || cur.template, customTemplate: clean(b.customTemplate ?? cur.customTemplate, 2000) || cur.customTemplate,
        contacts: (Array.isArray(b.contacts) ? b.contacts : []).map(c => clean(c, 20)).filter(Boolean).slice(0, 6) };
    } else if (key === 'pricing') {
      const n = (v) => Math.round(Number(v));
      next = { ...cur, individual: n(b.individual), couple: n(b.couple), family: n(b.family) };
      if (['individual', 'couple', 'family'].some(k => !Number.isFinite(next[k]) || next[k] < 1 || next[k] > 100000)) return res.status(400).json({ error: 'Enter valid prices in rupees' });
    } else if (key === 'site') {
      const s = b.socials || {};
      const url = (u) => { u = clean(u, 300); return /^https:\/\//i.test(u) ? u : ''; };
      next = { ...cur, title: clean(b.title, 160) || cur.title, brandName: clean(b.brandName, 60), seoDescription: clean(b.seoDescription, 300),
        footerText: clean(b.footerText, 600), socials: { instagram: url(s.instagram), facebook: url(s.facebook), youtube: url(s.youtube), whatsapp: url(s.whatsapp) } };
    } else return res.status(404).json({ error: 'Unknown setting' });
    await store.setSetting(db, key, next);
    res.json({ ok: true, value: next });
  }));

  api.post('/logo', upload.single('image'), wrap(async (req, res) => {
    if (!req.file) return res.status(400).json({ error: 'No image' });
    const site = await store.getSetting(db, 'site');
    const id = await store.saveImage(db, req.file.buffer, { maxWidth: 600, kind: 'logo' });
    await store.deleteImage(db, site.logoImageId);
    site.logoImageId = id; await store.setSetting(db, 'site', site);
    res.json({ ok: true, id });
  }));
  api.delete('/logo', wrap(async (req, res) => {
    const site = await store.getSetting(db, 'site');
    await store.deleteImage(db, site.logoImageId); site.logoImageId = null; await store.setSetting(db, 'site', site);
    res.json({ ok: true });
  }));

  // Banners
  api.post('/banners', upload.single('image'), wrap(async (req, res) => {
    if (!req.file) return res.status(400).json({ error: 'No image' });
    const n = (await db.get('SELECT COUNT(*) AS n FROM banners')).n;
    if (Number(n) >= MAX_BANNERS) return res.status(400).json({ error: `Maximum ${MAX_BANNERS} banners. Delete or replace one first.` });
    const imageId = await store.saveImage(db, req.file.buffer, { maxWidth: 2400 });
    await db.run('INSERT INTO banners (id, image_id, title, sort_order, enabled, created_at) VALUES (?, ?, ?, ?, ?, ?)',
      [store.uid(), imageId, clean(req.body.title, 120), Number(n), 1, store.now()]);
    res.json({ ok: true });
  }));
  api.post('/banners/:id/image', upload.single('image'), wrap(async (req, res) => {
    const row = await db.get('SELECT image_id FROM banners WHERE id = ?', [req.params.id]);
    if (!row || !req.file) return res.status(400).json({ error: 'Not found' });
    const imageId = await store.saveImage(db, req.file.buffer, { maxWidth: 2400 });
    await db.run('UPDATE banners SET image_id = ? WHERE id = ?', [imageId, req.params.id]);
    await store.deleteImage(db, row.image_id);
    res.json({ ok: true });
  }));
  api.patch('/banners/:id', wrap(async (req, res) => {
    const b = req.body || {};
    if ('enabled' in b) await db.run('UPDATE banners SET enabled = ? WHERE id = ?', [b.enabled ? 1 : 0, req.params.id]);
    if ('title' in b) await db.run('UPDATE banners SET title = ? WHERE id = ?', [clean(b.title, 120), req.params.id]);
    res.json({ ok: true });
  }));
  api.delete('/banners/:id', wrap(async (req, res) => {
    const row = await db.get('SELECT image_id FROM banners WHERE id = ?', [req.params.id]);
    if (row) { await db.run('DELETE FROM banners WHERE id = ?', [req.params.id]); await store.deleteImage(db, row.image_id); }
    res.json({ ok: true });
  }));
  api.post('/banners/reorder', wrap(async (req, res) => {
    const ids = Array.isArray(req.body.ids) ? req.body.ids : [];
    for (let i = 0; i < ids.length; i++) await db.run('UPDATE banners SET sort_order = ? WHERE id = ?', [i, String(ids[i])]);
    res.json({ ok: true });
  }));

  // Sponsors
  api.post('/sponsors', upload.single('image'), wrap(async (req, res) => {
    if (!req.file) return res.status(400).json({ error: 'No image' });
    const name = clean(req.body.name, 80); const kind = req.body.kind === 'partner' ? 'partner' : 'sponsor';
    if (!name) return res.status(400).json({ error: 'Name is required' });
    const n = (await db.get('SELECT COUNT(*) AS n FROM sponsors')).n;
    const imageId = await store.saveImage(db, req.file.buffer, { maxWidth: 600, kind: 'logo' });
    await db.run('INSERT INTO sponsors (id, name, kind, image_id, sort_order, created_at) VALUES (?, ?, ?, ?, ?, ?)', [store.uid(), name, kind, imageId, Number(n), store.now()]);
    res.json({ ok: true });
  }));
  api.post('/sponsors/:id/image', upload.single('image'), wrap(async (req, res) => {
    const row = await db.get('SELECT image_id FROM sponsors WHERE id = ?', [req.params.id]);
    if (!row || !req.file) return res.status(400).json({ error: 'Not found' });
    const imageId = await store.saveImage(db, req.file.buffer, { maxWidth: 600, kind: 'logo' });
    await db.run('UPDATE sponsors SET image_id = ? WHERE id = ?', [imageId, req.params.id]);
    await store.deleteImage(db, row.image_id);
    res.json({ ok: true });
  }));
  api.patch('/sponsors/:id', wrap(async (req, res) => {
    const b = req.body || {};
    if ('name' in b && clean(b.name, 80)) await db.run('UPDATE sponsors SET name = ? WHERE id = ?', [clean(b.name, 80), req.params.id]);
    if ('kind' in b) await db.run('UPDATE sponsors SET kind = ? WHERE id = ?', [b.kind === 'partner' ? 'partner' : 'sponsor', req.params.id]);
    res.json({ ok: true });
  }));
  api.delete('/sponsors/:id', wrap(async (req, res) => {
    const row = await db.get('SELECT image_id FROM sponsors WHERE id = ?', [req.params.id]);
    if (row) { await db.run('DELETE FROM sponsors WHERE id = ?', [req.params.id]); await store.deleteImage(db, row.image_id); }
    res.json({ ok: true });
  }));

  // Bookings
  api.get('/bookings', wrap(async (req, res) => {
    res.json(await db.all('SELECT * FROM bookings ORDER BY created_at DESC LIMIT 5000'));
  }));
  api.patch('/bookings/:id', wrap(async (req, res) => {
    if (!STATUSES.includes(req.body.status)) return res.status(400).json({ error: 'Invalid status' });
    await db.run('UPDATE bookings SET status = ? WHERE id = ?', [req.body.status, req.params.id]);
    res.json({ ok: true });
  }));
  api.delete('/bookings/:id', wrap(async (req, res) => {
    await db.run('DELETE FROM bookings WHERE id = ?', [req.params.id]); res.json({ ok: true });
  }));
  api.get('/bookings.csv', wrap(async (req, res) => {
    const rows = await db.all('SELECT * FROM bookings ORDER BY created_at DESC');
    const esc = (v) => { v = String(v ?? ''); if (/^[=+\-@]/.test(v)) v = "'" + v; return '"' + v.replace(/"/g, '""') + '"'; };
    const label = (c) => pricing.LABELS[c] || pricing.LEGACY_LABELS[c] || 'General (old form)';
    const csv = ['Date,Ref,Name,Mobile,Category,Male,Female,Total Participants,Couples,Price Breakdown,Total Amount (INR),Message,Status', ...rows.map(r =>
      [new Date(r.created_at).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }), r.ref || '', r.name, r.mobile, label(r.category),
        r.males ?? '', r.females ?? '', r.participants, r.couples ?? '', r.breakdown || '',
        r.category === 'family_custom' ? 'Custom quote' : (r.amount ?? ''), r.message, r.status].map(esc).join(','))].join('\n');
    res.set('Content-Disposition', 'attachment; filename="bookings.csv"').type('text/csv').send('﻿' + csv);
  }));

  // Account
  api.post('/account', wrap(async (req, res) => {
    const { currentPassword, newEmail, newPassword } = req.body || {};
    const admin = await db.get('SELECT * FROM admins WHERE id = ?', [req.admin.id]);
    if (!await bcrypt.compare(String(currentPassword || ''), admin.password_hash)) return res.status(400).json({ error: 'Current password is wrong' });
    if (newEmail) {
      const e = String(newEmail).trim().toLowerCase();
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e)) return res.status(400).json({ error: 'Invalid email' });
      await db.run('UPDATE admins SET email = ? WHERE id = ?', [e, admin.id]);
    }
    if (newPassword) {
      if (String(newPassword).length < 8) return res.status(400).json({ error: 'New password must be at least 8 characters' });
      await db.run('UPDATE admins SET password_hash = ? WHERE id = ?', [await bcrypt.hash(String(newPassword), 12), admin.id]);
    }
    res.json({ ok: true });
  }));

  app.use('/api/admin', api);

  app.use(express.static(path.join(__dirname, '..', 'public'), { maxAge: PROD ? '1h' : 0, index: false }));
  app.use((req, res) => res.status(404).type('html').send('<h1 style="font-family:sans-serif">Page not found</h1><a href="/">Go to home</a>'));
  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    const msg = err instanceof multer.MulterError ? (err.code === 'LIMIT_FILE_SIZE' ? 'Image too large (max 10 MB)' : err.message)
      : /Only PNG|Invalid image|unsupported image|Input buffer/i.test(err.message) ? 'Please upload a valid image (PNG, JPG, WEBP).' : 'Something went wrong';
    if (!/valid image|Only PNG|too large/.test(msg)) console.error(err);
    res.status(err instanceof multer.MulterError || msg !== 'Something went wrong' ? 400 : 500).json({ error: msg });
  });

  return app;
}

// Reuse one initialized Express app for warm serverless invocations.
let appPromise;
function getApp() {
  if (!appPromise) appPromise = buildApp();
  return appPromise;
}

// Vercel invokes this exported request handler. Local/Render deployments can
// continue to run this file directly with `npm start`.
if (require.main === module) {
  getApp().then((app) => {
    const server = app.listen(PORT, '0.0.0.0', () => {
      console.log(`WAHH MEDIA New Year 2027 site running on 0.0.0.0:${PORT}`);
    });
    server.keepAliveTimeout = 65000;
    server.headersTimeout = 66000;
    server.requestTimeout = 120000;
  }).catch((e) => { console.error(e); process.exit(1); });
}

module.exports = async function handler(req, res) {
  const app = await getApp();
  return app(req, res);
};
