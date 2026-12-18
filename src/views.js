// Server-rendered public page (good for SEO and fast first paint).
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const normaliseWaNumber = (n) => {
  let d = String(n || '').replace(/\D/g, '');
  if (d.length === 10) d = '91' + d;
  if (d.length === 11 && d.startsWith('0')) d = '91' + d.slice(1);
  return d;
};

const buildWhatsAppText = (tpl, vals) =>
  String(tpl || '').replace(/\{(name|mobile|participants|message|ref|event|category|males|females|breakdown|total)\}/g, (_, k) => String(vals[k] ?? ''));

const ICON_PATHS = {
  calendar: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
  clock: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
  pin: '<path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/>',
  ticket: '<path d="M2 9a3 3 0 0 1 0 6v2a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-2a3 3 0 0 1 0-6V7a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2Z"/><path d="M13 5v2M13 17v2M13 11v2"/>',
  phone: '<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2Z"/>',
  users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8"/>',
  crown: '<path d="m2 4 3 12h14l3-12-6 7-4-7-4 7-6-7Z"/><path d="M5 20h14"/>',
  dance: '<circle cx="13" cy="4" r="2"/><path d="m9 22 3-8 3 3v5M6 12l3-4 4 1 3 3 3-1M12 14l-2-5"/>',
  dj: '<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="3"/><path d="M12 2a10 10 0 0 1 10 10"/>',
  mic: '<rect x="9" y="2" width="6" height="12" rx="3"/><path d="M19 10v1a7 7 0 0 1-14 0v-1M12 18v4M8 22h8"/>',
  game: '<path d="M6 11h4M8 9v4M15 12h.01M18 10h.01"/><path d="M17.3 5H6.7a4 4 0 0 0-4 3.6L2 14.5A3 3 0 0 0 7.2 17l1.2-1.3a2 2 0 0 1 1.5-.7h4.2a2 2 0 0 1 1.5.7l1.2 1.3a3 3 0 0 0 5.2-2.5l-.7-5.9A4 4 0 0 0 17.3 5Z"/>',
  music: '<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>',
  star: '<path d="m12 2 3.1 6.3 6.9 1-5 4.9 1.2 6.8L12 17.8 5.8 21l1.2-6.8-5-4.9 6.9-1Z"/>',
  food: '<path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2M7 2v20M21 15V2a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7"/>',
  camera: '<path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3Z"/><circle cx="12" cy="13" r="3"/>',
  gift: '<rect x="3" y="8" width="18" height="4" rx="1"/><path d="M12 8v13M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7M7.5 8a2.5 2.5 0 0 1 0-5C11 3 12 8 12 8s1-5 4.5-5a2.5 2.5 0 0 1 0 5"/>',
  sparkles: '<path d="m12 3-1.9 5.8L4 10.7l6.1 1.9L12 18.5l1.9-5.9 6.1-1.9-6.1-1.9Z"/><path d="M5 3v4M19 17v4M3 5h4M17 19h4"/>',
  whatsapp: '<path d="M3 21l1.65-3.8a9 9 0 1 1 3.4 2.9L3 21"/><path d="M9 10a.5.5 0 0 0 1 0V9a.5.5 0 0 0-1 0v1a5 5 0 0 0 5 5h1a.5.5 0 0 0 0-1h-1a.5.5 0 0 0 0 1"/>',
  instagram: '<rect x="2" y="2" width="20" height="20" rx="5"/><circle cx="12" cy="12" r="4"/><path d="M17.5 6.5h.01"/>',
  facebook: '<path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3Z"/>',
  youtube: '<path d="M2.5 17a24 24 0 0 1 0-10 2 2 0 0 1 1.4-1.4 49.6 49.6 0 0 1 16.2 0A2 2 0 0 1 21.5 7a24 24 0 0 1 0 10 2 2 0 0 1-1.4 1.4 49.6 49.6 0 0 1-16.2 0A2 2 0 0 1 2.5 17"/><path d="m10 15 5-3-5-3Z"/>',
  heart: '<path d="M19 14c1.5-1.5 3-3.2 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.8 0-3 .5-4.5 2-1.5-1.5-2.7-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4 3 5.5l7 7Z"/>',
  family: '<circle cx="7" cy="5" r="2.2"/><circle cx="17" cy="5" r="2.2"/><circle cx="12" cy="11" r="1.8"/><path d="M4 21v-6l-1-4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2l-1 4v6M14 21v-6l-1-4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2l-1 4v6M10.5 21v-4h3v4"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  arrowL: '<path d="m15 18-6-6 6-6"/>',
  arrowR: '<path d="m9 18 6-6-6-6"/>',
};
const icon = (name, cls = 'ico') =>
  `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON_PATHS[name] || ICON_PATHS.star}</svg>`;

function renderHome({ site, event, whatsapp, pricing, banners, sponsors }, origin) {
  const inr = (n) => '₹' + Number(n).toLocaleString('en-IN');
  const ogImage = banners[0] ? `${origin}/img/${banners[0].image_id}` : '';
  const contacts = (whatsapp.contacts || []).filter(Boolean);
  const sponsorList = sponsors.filter(s => s.kind !== 'partner');
  const partnerList = sponsors.filter(s => s.kind === 'partner');
  const mapUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(event.mapQuery || event.venue)}`;
  const dirUrl = `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(event.mapQuery || event.venue)}`;
  const mapEmbed = `https://maps.google.com/maps?q=${encodeURIComponent(event.mapQuery || event.venue)}&output=embed`;

  const jsonLd = {
    '@context': 'https://schema.org', '@type': 'Event', name: event.title,
    startDate: event.startISO, endDate: event.endISO, eventStatus: 'https://schema.org/EventScheduled',
    eventAttendanceMode: 'https://schema.org/OfflineEventAttendanceMode',
    location: { '@type': 'Place', name: event.venue, address: event.venue },
    image: ogImage ? [ogImage] : undefined, description: event.description,
    organizer: { '@type': 'Organization', name: event.organiser, url: origin },
    offers: event.priceValue ? { '@type': 'Offer', price: String(event.priceValue), priceCurrency: 'INR', availability: 'https://schema.org/InStock', url: origin + '/#book' } : undefined,
  };

  const slides = banners.map((b, i) => `
      <div class="slide${i === 0 ? ' is-active' : ''}" role="group" aria-roledescription="slide" aria-label="${i + 1} of ${banners.length}">
        <div class="slide-bg" style="background-image:url('/img/${esc(b.image_id)}')"></div>
        <img class="slide-img" src="/img/${esc(b.image_id)}" alt="${esc(b.title || event.title)}" ${i === 0 ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async">
      </div>`).join('');

  const logoTile = (s) => `<figure class="logo-tile"><div class="logo-frame"><img src="/img/${esc(s.image_id)}" alt="${esc(s.name)} logo" loading="lazy" decoding="async"></div><figcaption>${esc(s.name)}</figcaption></figure>`;
  const socials = Object.entries(site.socials || {}).filter(([, u]) => /^https:\/\//.test(u));

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(site.title)}</title>
<meta name="description" content="${esc(site.seoDescription)}">
<meta name="theme-color" content="#0a0303">
<link rel="canonical" href="${esc(origin)}/">
<meta property="og:type" content="website">
<meta property="og:title" content="${esc(site.title)}">
<meta property="og:description" content="${esc(site.seoDescription)}">
<meta property="og:url" content="${esc(origin)}/">
${ogImage ? `<meta property="og:image" content="${esc(ogImage)}"><meta name="twitter:image" content="${esc(ogImage)}">` : ''}
<meta name="twitter:card" content="summary_large_image">
${site.logoImageId ? `<link rel="icon" href="/img/${esc(site.logoImageId)}">` : '<link rel="icon" href="/favicon.svg" type="image/svg+xml">'}
${banners[0] ? `<link rel="preload" as="image" href="/img/${esc(banners[0].image_id)}" fetchpriority="high">` : ''}
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Cinzel:wght@600;700;900&family=Great+Vibes&family=Outfit:wght@300;400;500;600;700&display=swap" rel="stylesheet">
<link rel="stylesheet" href="/css/site.css">
<script type="application/ld+json">${JSON.stringify(jsonLd).replace(/</g, '\\u003c')}</script>
</head>
<body>
<div class="fx" aria-hidden="true"><span class="beam b1"></span><span class="beam b2"></span><span class="beam b3"></span><span class="beam b4"></span><canvas id="sparks"></canvas></div>

<header class="nav" id="top">
  <a class="brand" href="#top">${site.logoImageId ? `<img src="/img/${esc(site.logoImageId)}" alt="${esc(site.brandName)}">` : ''}<span>${esc(site.brandName)}</span></a>
  <nav class="nav-links" aria-label="Main">
    <a href="#highlights">Highlights</a><a href="#book">Book</a><a href="#details">Event</a><a href="#venue">Venue</a><a href="#sponsors">Sponsors</a><a href="#contact">Contact</a>
  </nav>
  <a class="btn btn-gold btn-sm" href="#book">Book Entry</a>
</header>

<main>
<section class="hero" aria-label="Event banners">
  <div class="slider" data-count="${banners.length}">
    ${slides || `<div class="slide is-active hero-fallback"><h1 class="gold-text">${esc(event.title)}</h1></div>`}
    ${banners.length > 1 ? `
    <button class="sl-arrow prev" aria-label="Previous banner">${icon('arrowL')}</button>
    <button class="sl-arrow next" aria-label="Next banner">${icon('arrowR')}</button>
    <div class="sl-dots" role="tablist">${banners.map((_, i) => `<button class="dot${i === 0 ? ' is-active' : ''}" aria-label="Show banner ${i + 1}" data-i="${i}"></button>`).join('')}</div>` : ''}
  </div>
</section>

<section class="cta-strip">
  <div class="wrap cta-inner">
    <div class="cta-text">
      <p class="cta-title"><span class="script">New Year</span> <span class="gold-text">${esc(event.title.replace(/^NEW YEAR\s*/i, '') || event.title)}</span></p>
      <p class="cta-meta"><span class="mi">${icon('calendar')} ${esc(event.dateText)}</span> <span class="sep">•</span> <span class="mi">${icon('clock')} ${esc(event.timeText)}</span> <span class="sep">•</span> <span class="mi">${icon('ticket')} ${esc(event.price)}</span></p>
    </div>
    <div class="countdown" id="countdown" data-start="${esc(event.startISO)}" aria-live="polite">
      <div><b data-u="d">--</b><span>Days</span></div><div><b data-u="h">--</b><span>Hrs</span></div><div><b data-u="m">--</b><span>Min</span></div><div><b data-u="s">--</b><span>Sec</span></div>
    </div>
    <a class="btn btn-gold btn-lg pulse" href="#book">BOOK YOUR ENTRY</a>
  </div>
</section>

<section class="section intro" id="about">
  <div class="wrap narrow-wrap center">
    <p class="eyebrow">${esc(event.organiser)} <span class="muted-x">in association with</span> ${esc(event.association)} <span class="muted-x">presents</span></p>
    <h1 class="h1"><span class="script">New Year</span> <span class="gold-text">${esc(event.title.replace(/^NEW YEAR\s*/i, '') || event.title)}</span></h1>
    ${event.description ? `<p class="lead">${esc(event.description)}</p>` : ''}
    ${event.lineup ? `<p class="lineup">${icon('music')} Featuring <strong>${esc(event.lineup)}</strong></p>` : ''}
    <div class="intro-chips">
      <span>${icon('calendar')} ${esc(event.dateText)}</span>
      <span>${icon('clock')} ${esc(event.timeText)}</span>
      <span>${icon('pin')} ${esc(event.venue)}</span>
    </div>
  </div>
</section>

<section class="section vibes" id="highlights">
  <div class="wrap">
    <p class="eyebrow center">Party highlights</p>
    <h2 class="h2 center gold-text">WHAT'S WAITING FOR YOU?</h2>
    <div class="acts">
      ${(event.activities || []).map(a => `<article class="act reveal"><div class="act-ico">${icon(a.icon, 'ico big')}</div><h3>${esc(a.name)}</h3>${a.text ? `<p>${esc(a.text)}</p>` : ''}</article>`).join('')}
    </div>
  </div>
</section>

<section class="section book" id="book">
  <div class="wrap">
    <p class="eyebrow center">Smart booking · Limited entries</p>
    <h2 class="h2 center gold-text">BOOK YOUR ENTRY NOW</h2>
    <p class="lead center">Be Part of the Biggest New Year Celebration!</p>
    <div class="center"><div class="price-pill">${icon('ticket')} Entry ${esc(event.price)}</div></div>
    <p class="step-title"><b>1</b> Choose your booking category</p>
    <div class="cats" role="radiogroup" aria-label="Booking category">
      <button type="button" class="cat reveal" role="radio" aria-checked="false" data-cat="individual">
        <span class="cat-ico">${icon('users', 'ico big')}</span>
        <span class="cat-name">Individual / Group Entry</span>
        <span class="cat-price"><b>${inr(pricing.individual)}</b> per person</span>
        <span class="cat-list">
          <span>Single Boy <i>${inr(pricing.individual)} / person</i></span>
          <span>Single Girl <i>${inr(pricing.individual)} / person</i></span>
          <span>Only Boys Group (min. 2) <i>${inr(pricing.individual)} / person</i></span>
          <span>Only Girls Group (min. 2) <i>${inr(pricing.individual)} / person</i></span>
          <span class="note">Boys and girls cannot be mixed in one booking.</span>
        </span>
        <span class="cat-cta">Select</span>
      </button>
      <button type="button" class="cat cat-feat reveal" role="radio" aria-checked="false" data-cat="couple">
        <span class="cat-badge">Couples</span>
        <span class="cat-ico">${icon('heart', 'ico big')}</span>
        <span class="cat-name">Couple Entry</span>
        <span class="cat-price"><b>${inr(pricing.couple)}</b> per couple</span>
        <span class="cat-list">
          <span>1 Couple = 1 Male + 1 Female <i>2 people</i></span>
          <span>1 Couple <i>${inr(pricing.couple)}</i></span>
          <span>2 Couples <i>${inr(pricing.couple * 2)}</i></span>
          <span class="note">Not for 2 males or 2 females. Please use Individual / Group Entry.</span>
        </span>
        <span class="cat-cta">Select</span>
      </button>
      <button type="button" class="cat reveal" role="radio" aria-checked="false" data-cat="family">
        <span class="cat-ico">${icon('family', 'ico big')}</span>
        <span class="cat-name">Family Entry</span>
        <span class="cat-price"><b>${inr(pricing.family)}</b> for ${esc(pricing.familySize)} members</span>
        <span class="cat-list">
          <span>Exactly ${esc(pricing.familySize)} members <i>${inr(pricing.family)}</i></span>
          <span>At least 1 female member <i>required</i></span>
          <span>More than ${esc(pricing.familySize)} members <i>custom price</i></span>
          <span class="note">Bigger families: request a custom price on WhatsApp.</span>
        </span>
        <span class="cat-cta">Select</span>
      </button>
    </div>

    <form class="book-panel" id="bookingForm" novalidate hidden data-prices="${esc(JSON.stringify(pricing))}">
      <div class="card form">
        <p class="step-title"><b>2</b> Participants <button type="button" class="chip" id="changeCat">Change category</button></p>
        <div class="sel-cat" id="selCat"></div>

        <div class="ind-mode" role="radiogroup" aria-label="Booking option">
          <p class="opt-head">Individual / Group · ${inr(pricing.individual)} per person</p>
          <label><input type="radio" name="opt" value="single_boy"><span><b>Single Boy</b><small>${inr(pricing.individual)} per person · 1 boy</small></span></label>
          <label><input type="radio" name="opt" value="single_girl"><span><b>Single Girl</b><small>${inr(pricing.individual)} per person · 1 girl</small></span></label>
          <label><input type="radio" name="opt" value="boys_group"><span><b>Only Boys Group</b><small>${inr(pricing.individual)} per person · minimum 2 boys</small></span></label>
          <label><input type="radio" name="opt" value="girls_group"><span><b>Only Girls Group</b><small>${inr(pricing.individual)} per person · minimum 2 girls</small></span></label>
          <p class="opt-head">Couple &amp; Family</p>
          <label class="opt-couple"><input type="radio" name="opt" value="couple"><span><b>Couple Entry</b><small>${inr(pricing.couple)} per couple · 1 boy + 1 girl</small></span></label>
          <label class="opt-family"><input type="radio" name="opt" value="family"><span><b>Family Entry</b><small>${inr(pricing.family)} for ${esc(pricing.familySize)} members · min. 1 female</small></span></label>
        </div>
        <small class="err ind-err" data-for="category"></small>

        <div class="fam-mode" data-base="family" role="radiogroup" aria-label="Family size">
          <label><input type="radio" name="famMode" value="family" checked> Exactly ${esc(pricing.familySize)} members · ${inr(pricing.family)}</label>
          <label><input type="radio" name="famMode" value="family_custom"> More than ${esc(pricing.familySize)} members · Custom price</label>
        </div>

        <div class="counts">
          <div class="field" data-only="single_boy single_girl">
            <label>Number of Participants</label>
            <p class="fixed-count" id="singleCount">1 person</p>
          </div>
          <div class="field" data-only="boys_group girls_group">
            <label for="f-participants"><span id="grpLbl">Number of Participants</span> <em>*</em></label>
            <div class="stepper"><button type="button" data-step="-1" aria-label="Fewer people">−</button><input id="f-participants" name="participants" type="number" inputmode="numeric" min="2" max="50" value="2"><button type="button" data-step="1" aria-label="More people">+</button></div>
            <small class="err" data-for="participants"></small>
          </div>
          <div class="field" data-only="family_custom">
            <label for="f-members">Total Family Members <em>*</em></label>
            <div class="stepper"><button type="button" data-step="-1" aria-label="Fewer">−</button><input id="f-members" name="members" type="number" inputmode="numeric" min="6" max="50" value="6"><button type="button" data-step="1" aria-label="More">+</button></div>
            <small class="err" data-for="members"></small>
          </div>
          <div class="field" data-only="couple">
            <label for="f-couples">Number of Couples <em>*</em></label>
            <div class="stepper"><button type="button" data-step="-1" aria-label="Fewer couples">−</button><input id="f-couples" name="couples" type="number" inputmode="numeric" min="1" max="25" value="1"><button type="button" data-step="1" aria-label="More couples">+</button></div>
            <small class="hint" id="coupleHint"></small>
            <small class="err" data-for="couples"></small>
          </div>
          <div class="field" data-only="family family_custom">
            <label for="f-males">Male Members <em>*</em></label>
            <div class="stepper"><button type="button" data-step="-1" aria-label="Fewer males">−</button><input id="f-males" name="males" type="number" inputmode="numeric" min="0" max="50" value="0"><button type="button" data-step="1" aria-label="More males">+</button></div>
            <small class="err" data-for="males"></small>
          </div>
          <div class="field" data-only="family family_custom">
            <label for="f-females">Female Members <em>*</em></label>
            <div class="stepper"><button type="button" data-step="-1" aria-label="Fewer females">−</button><input id="f-females" name="females" type="number" inputmode="numeric" min="0" max="50" value="0"><button type="button" data-step="1" aria-label="More females">+</button></div>
            <small class="err" data-for="females"></small>
          </div>
        </div>

        <p class="step-title"><b>3</b> Your details</p>
        <div class="field">
          <label for="f-name">Full Name <em>*</em></label>
          <input id="f-name" name="name" autocomplete="name" required minlength="2" maxlength="80" placeholder="e.g. Rahul Kumar">
          <small class="err" data-for="name"></small>
        </div>
        <div class="field">
          <label for="f-mobile">Mobile Number <em>*</em></label>
          <div class="phone"><span>+91</span><input id="f-mobile" name="mobile" type="tel" inputmode="numeric" autocomplete="tel-national" required maxlength="14" placeholder="10-digit mobile no."></div>
          <small class="err" data-for="mobile"></small>
        </div>
        <div class="field">
          <label for="f-msg">Additional Message <span class="opt">(optional)</span></label>
          <textarea id="f-msg" name="message" rows="3" maxlength="500" placeholder="Any questions or special requests…"></textarea>
        </div>
        <input class="hp" name="website" tabindex="-1" autocomplete="off" aria-hidden="true">
      </div>

      <aside class="card summary" aria-live="polite">
        <p class="sum-head">Booking Summary</p>
        <dl class="sum-rows">
          <div><dt>Booking Category</dt><dd id="sCat">–</dd></div>
          <div><dt>Boys / Male</dt><dd id="sM">0</dd></div>
          <div><dt>Girls / Female</dt><dd id="sF">0</dd></div>
          <div><dt>Total Participants</dt><dd id="sT">0</dd></div>
          <div class="sum-break"><dt>Price Breakdown</dt><dd id="sB">–</dd></div>
        </dl>
        <div class="sum-total"><span>Final Total Amount</span><b id="sTotal">₹0</b></div>
        <p class="sum-err" id="sErr" role="alert"></p>
        <button class="btn btn-gold btn-block btn-lg" type="submit" id="bookBtn">${icon('whatsapp')} <span id="bookBtnText">CONFIRM YOUR BOOKING ON WHATSAPP</span></button>
        <p class="fine">Your booking is <strong>not confirmed</strong> until you send the WhatsApp message and the organisers confirm it.</p>
        <div class="form-msg" id="formMsg" role="status" aria-live="polite" hidden></div>
      </aside>
    </form>
  </div>
</section>

<section class="section" id="details">
  <div class="wrap">
    <p class="eyebrow center">Save the date</p>
    <h2 class="h2 center gold-text">EVENT DATE, TIME &amp; VENUE</h2>
    <div class="cards">
      <article class="card info reveal">${icon('calendar', 'ico big')}<h3>Date</h3><p>${esc(event.dateText)}</p></article>
      <article class="card info reveal">${icon('clock', 'ico big')}<h3>Time</h3><p>${esc(event.timeText)}</p></article>
      <article class="card info reveal">${icon('pin', 'ico big')}<h3>Venue</h3><p>${esc(event.venue)}</p><a class="link" href="#venue">See location →</a></article>
      <article class="card info reveal hl">${icon('ticket', 'ico big')}<h3>Entry</h3><p class="price">${esc(event.price)}</p><a class="link" href="#book">Book now →</a></article>
      <article class="card info reveal">${icon('crown', 'ico big')}<h3>Organiser</h3><p>${esc(event.organiser)}</p><small>In association with ${esc(event.association)}</small></article>
    </div>
  </div>
</section>

<section class="section" id="venue">
  <div class="wrap venue-grid">
    <div class="card venue-card reveal">
      <p class="eyebrow">Location</p>
      <h2 class="h2 gold-text">THE VENUE</h2>
      <dl class="venue-dl">
        <div><dt>${icon('crown')} Venue</dt><dd>${esc(event.venueName || event.venue)}</dd></div>
        <div><dt>${icon('pin')} Location</dt><dd>${esc(event.venueArea || '')}</dd></div>
        <div><dt>${icon('calendar')} Date</dt><dd>${esc(event.dateText)}</dd></div>
        <div><dt>${icon('clock')} Time</dt><dd>${esc(event.timeText)}</dd></div>
      </dl>
      <div class="venue-actions">
        <a class="btn btn-gold" href="${esc(dirUrl)}" target="_blank" rel="noopener">${icon('pin')} Get Directions</a>
        <a class="btn btn-outline" href="${esc(mapUrl)}" target="_blank" rel="noopener">Open in Google Maps</a>
      </div>
    </div>
    <div class="map reveal"><iframe title="Venue map: ${esc(event.venueName || event.venue)}" src="${esc(mapEmbed)}" loading="lazy" referrerpolicy="no-referrer-when-downgrade"></iframe></div>
  </div>
</section>

${sponsors.length ? `
<section class="section" id="sponsors">
  <div class="wrap">
    <h2 class="h2 center gold-text">SPONSORS &amp; PARTNERS</h2>
    <div class="spons">
      ${sponsorList.length ? `<div class="spons-group"><p class="eyebrow center">Our Sponsors</p><div class="logos">${sponsorList.map(logoTile).join('')}</div></div>` : ''}
      ${partnerList.length ? `<div class="spons-group"><p class="eyebrow center">Creative Partner${partnerList.length > 1 ? 's' : ''}</p><div class="logos">${partnerList.map(logoTile).join('')}</div></div>` : ''}
    </div>
  </div>
</section>` : ''}

${contacts.length ? `
<section class="section contact" id="contact">
  <div class="wrap">
    <h2 class="h2 center gold-text">CONTACT US</h2>
    <p class="lead center">Questions about entry, groups or families? Call or WhatsApp us.</p>
    <div class="contact-row">
      ${contacts.map(c => { const d = c.replace(/\D/g, ''); return `<div class="card contact-card reveal">${icon('phone', 'ico big')}<p class="num">${esc(c)}</p><div class="row-btns"><a class="btn btn-outline btn-sm" href="tel:${esc(d)}">Call</a><a class="btn btn-outline btn-sm" href="https://wa.me/${esc(normaliseWaNumber(d))}" target="_blank" rel="noopener">WhatsApp</a></div></div>`; }).join('')}
    </div>
  </div>
</section>` : ''}
</main>

<footer class="footer">
  <div class="wrap foot">
    <div>
      <p class="foot-brand gold-text">${esc(site.brandName)}</p>
      <p class="muted">${esc(site.footerText)}</p>
    </div>
    <div class="foot-right">
      ${socials.length ? `<div class="socials">${socials.map(([k, u]) => `<a href="${esc(u)}" target="_blank" rel="noopener" aria-label="${esc(k)}">${icon(k)}</a>`).join('')}</div>` : ''}
      ${contacts.length ? `<p class="muted">Contact: ${contacts.map(c => `<a href="tel:${esc(c.replace(/[^\d+]/g, ''))}">${esc(c)}</a>`).join(', ')}</p>` : ''}
      <p class="muted">${esc(event.venueName || event.venue)}${event.venueArea ? ', ' + esc(event.venueArea) : ''}</p>
      <p class="muted small">© ${new Date().getFullYear()} ${esc(event.organiser)}. All rights reserved.</p>
    </div>
  </div>
</footer>

<a class="sticky-book btn btn-gold" href="#book">${icon('ticket')} BOOK YOUR ENTRY · ${esc(event.price.replace(/^starting\s*/i, ''))}</a>
<script src="/js/pricing.js" defer></script>
<script src="/js/site.js" defer></script>
</body>
</html>`;
}

module.exports = { renderHome, buildWhatsAppText, normaliseWaNumber, esc };
