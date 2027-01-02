// Generates the static site into dist/ from content/*.json.
// Run: node src/build.mjs
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { renderMarkdown } from './markdown.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(root, 'dist');

const read = (name, fallback = []) => {
  const file = path.join(root, 'content', `${name}.json`);
  if (!fs.existsSync(file)) return fallback;
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch (err) { throw new Error(`content/${name}.json is not valid JSON: ${err.message}`); }
};
const site = read('site', {});
const [work, services, topics, interests, initiatives, awards, books, videos, logos, moments, testimonials, questions] =
  ['work', 'services', 'topics', 'interests', 'initiatives', 'awards', 'books', 'videos', 'logos', 'moments', 'testimonials', 'questions'].map((n) => read(n));
const posts = read('posts').filter((p) => p?.title && !p.draft).sort((a, b) => String(b.date).localeCompare(String(a.date)));

// ---------- helpers ----------
const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const lines = (s) => String(s ?? '').split('\n').map((l) => l.trim()).filter(Boolean);
const paras = (s) => lines(s).map((p) => `<p>${esc(p)}</p>`).join('\n');
const isUrl = (u) => /^(https?:|mailto:)/.test(u || '');
const to = (p, base) => (!p ? '' : isUrl(p) || p.startsWith('#') ? p : base + p.replace(/^\//, ''));
const ext = (u) => (/^https?:/.test(u || '') ? ' target="_blank" rel="noopener"' : '');
const exists = (p) => p && !isUrl(p) && fs.existsSync(path.join(root, p));
function size(p) {
  try {
    const f = fs.readFileSync(path.join(root, p));
    if (f.readUInt32BE(0) === 0x89504e47) return [f.readUInt32BE(16), f.readUInt32BE(20)];
    if (f.toString('latin1', 8, 12) === 'WEBP') {
      const k = f.toString('latin1', 12, 16);
      if (k === 'VP8X') return [f.readUIntLE(24, 3) + 1, f.readUIntLE(27, 3) + 1];
      if (k === 'VP8 ') return [f.readUInt16LE(26) & 0x3fff, f.readUInt16LE(28) & 0x3fff];
      const n = f.readUInt32LE(21); return [(n & 0x3fff) + 1, ((n >> 14) & 0x3fff) + 1];
    }
    for (let i = 2; i < f.length - 9;) { // jpeg
      const m = f[i + 1];
      if (m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m)) return [f.readUInt16BE(i + 7), f.readUInt16BE(i + 5)];
      i += 2 + f.readUInt16BE(i + 2);
    }
  } catch { /* unknown format or remote file */ }
  return null;
}
const dims = (src) => { const d = src && !isUrl(src) ? size(src) : null; return d ? ` width="${d[0]}" height="${d[1]}"` : ''; };
// smaller WebP copies made by src/images.py; ignored when the original has changed since
const web = (() => { try { return JSON.parse(fs.readFileSync(path.join(root, 'assets/web/index.json'), 'utf8')); } catch { return {}; } })();
const copies = (src) => { const w = web[src]; return w && exists(src) && crypto.createHash('md5').update(fs.readFileSync(path.join(root, src))).digest('hex') === w.md5 ? w.files : []; };
// wide photos are often cropped to a tall frame on phones, so ask for enough width to stay sharp
const srcset = (src, base) => { const c = copies(src), d = c.length && size(src); return d ? ` srcset="${c.map(([f, w]) => `${esc(to(f, base))} ${w}w`).join(', ')}" sizes="(max-width:860px) ${Math.max(100, Math.round(110 * d[0] / d[1]))}vw, 100vw"` : ''; };
// where the face is in each photo, so cropping never cuts a head off (content/focus.json)
const focus = read('focus', {});
const img = (src, alt, base, attr = '') => {
  if (!src) return '';
  const at = focus[src.split('/').pop()];
  return `<img src="${esc(to(src, base))}" alt="${esc(alt)}" loading="lazy"${srcset(src, base)}${dims(src)}${at ? ` style="object-position:${esc(at)}"` : ''}${attr}>`;
};
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const fmtDate = (d = '') => { const m = String(d).match(/^(\d{4})-(\d{2})(?:-(\d{2}))?$/); return m ? `${m[3] ? `${+m[3]} ` : ''}${MONTHS[m[2] - 1]} ${m[1]}` : esc(d); };
const ver = crypto.createHash('md5').update(['styles.css', 'script.js'].map((f) => fs.readFileSync(path.join(root, f))).join('')).digest('hex').slice(0, 8);
const enquire = (base, type) => `${base}contact/${type ? `?type=${type}` : ''}`;
const youtube = (site.socials || []).find((s) => s.type === 'youtube')?.url;
const SOCIAL = { linkedin: 'LinkedIn', instagram: 'Instagram', youtube: 'YouTube', tiktok: 'TikTok', x: 'X', facebook: 'Facebook' };
const socialLinks = () => (site.socials || []).filter((s) => SOCIAL[s.type] && s.url).map((s) => `<a href="${esc(s.url)}" target="_blank" rel="noopener">${SOCIAL[s.type]}</a>`).join('');
const TYPES = [['speaking', 'Speaking & Training'], ['coaching', 'Coaching & Mentorship'], ['research', 'Research Collaboration'], ['partnership', 'Partnership'], ['media', 'Media & Interviews'], ['other', 'Other']];

// the heading font, marked in styles.css, fetched early so the big name never waits
const FONTS = [...fs.readFileSync(path.join(root, 'styles.css'), 'utf8').matchAll(/\/\* preload \*\/[^}]*?url\(([^)]+)\)/g)].map((m) => m[1]);

// ---------- facts for search engines and AI tools (schema.org), all from content/*.json ----------
const SITE = String(site.url || '').replace(/\/?$/, '/');
const seo = site.seo || {};
const person = {
  '@type': 'Person', '@id': `${SITE}#person`, name: site.name, url: SITE, image: SITE + (seo.photo || seo.image), description: seo.description,
  jobTitle: seo.jobs, knowsAbout: seo.topics, email: site.email,
  address: { '@type': 'PostalAddress', addressLocality: 'Kumasi', addressCountry: 'GH' },
  alumniOf: { '@type': 'CollegeOrUniversity', name: 'Kwame Nkrumah University of Science and Technology (KNUST)', url: 'https://www.knust.edu.gh/' },
  award: awards.filter((a) => a.featured).map((a) => [a.title, a.org, a.year].filter(Boolean).join(', ')),
  sameAs: [...(site.socials || []).map((s) => s.url), ...(site.research?.orcid ? [`https://orcid.org/${site.research.orcid}`] : []), ...(seo.profiles || [])].filter(Boolean),
};
const website = { '@type': 'WebSite', '@id': `${SITE}#website`, url: SITE, name: site.name, inLanguage: 'en-GB', publisher: { '@id': person['@id'] } };
const offers = () => [...services.map((s) => ({ '@type': 'Service', name: s.title, description: s.text, serviceType: 'Coaching and mentorship', provider: { '@id': person['@id'] }, url: `${SITE}coaching-speaking/#coaching` })),
  { '@type': 'Service', name: 'Speaking and training', description: site.coaching.speakingIntro, serviceType: 'Public speaking', provider: { '@id': person['@id'] }, url: `${SITE}coaching-speaking/#speaking` }];
const answers = () => (asked.length ? [{ '@type': 'FAQPage', '@id': `${SITE}coaching-speaking/#questions`, mainEntity: asked.map((q) => ({ '@type': 'Question', name: q.question, acceptedAnswer: { '@type': 'Answer', text: q.answer } })) }] : []);
const bookData = () => books.map((b) => ({ '@type': 'Book', name: b.title, description: b.text, ...(b.isbn ? { isbn: b.isbn } : {}), ...(b.image ? { image: SITE + b.image } : {}), [/^co-author/i.test(b.credit || '') ? 'contributor' : 'author']: { '@id': person['@id'] }, inLanguage: 'en' }));
const crumbs = (slug, here) => ({ '@type': 'BreadcrumbList', itemListElement: [{ '@type': 'ListItem', position: 1, name: 'Home', item: SITE }, { '@type': 'ListItem', position: 2, name: NAV.find(([s]) => s === slug.split('/')[0])?.[1] || (slug === 'privacy' ? 'Privacy notice' : 'Writing'), item: slug.includes('/') ? `${SITE}${slug.split('/')[0]}/` : here }] });

// ---------- frame ----------
const NAV = [['', 'Home'], ['about', 'About'], ['coaching-speaking', 'Coaching & Speaking'], ['research', 'Research'], ['impact', 'Impact'], ['resources', 'Resources'], ['contact', 'Contact']];
const MARK = '<svg class="mark-n" viewBox="0 0 181 187" aria-hidden="true"><path fill="currentColor" d="M0 0H48.5L157 107V24H131.5V55L106 30.5V0H181V143.5H157.5L37 24.5H0ZM0 43.5H24.5L144.5 163H181V187H132L25 80.5V163.5H49.5V133L76 158V187H0Z"/></svg>';
function nav(base, here) {
  const link = ([slug, label]) => `<a href="${base}${slug ? `${slug}/` : './'}"${slug === here ? ' aria-current="page"' : ''}>${esc(label)}</a>`;
  return `<a class="skip" href="#main">Skip to content</a>
<header class="nav">
  <a class="me" href="${base || './'}">${MARK}${esc(site.name)}</a>
  <nav aria-label="Main">${NAV.slice(1).map(link).join('')}</nav>
  <a class="btn" href="${enquire(base, 'speaking')}">Book me</a>
  <details><summary>Menu</summary><nav aria-label="Menu">${NAV.map(link).join('')}<a class="btn gold" href="${enquire(base, 'speaking')}">Book me</a></nav></details>
</header>`;
}
// closing band: each page ends on its own invitation
function foot(base, { heading, text, label, type, big } = {}) {
  const ask = big
    ? `<div class="ask"><ul>${TYPES.slice(0, 5).map(([t, l]) => `<li><a href="${enquire(base, t)}">${esc(l)}</a></li>`).join('')}</ul><p>${esc(text)}</p></div>`
    : heading ? `<div class="invite"><p>${esc(text)}</p><a class="btn gold" href="${enquire(base, type)}">${esc(label)}</a></div>` : '';
  return `<footer class="close${heading ? '' : ' plain'}">
  <div class="wrap">
    ${heading ? `<h2${big ? ' class="big"' : ''}>${esc(heading)}</h2>` : ''}${ask}
    <div class="end">
      <p class="sig">${MARK}${esc(site.name)}</p>
      <nav aria-label="Footer">${NAV.map(([s, l]) => `<a href="${base}${s ? `${s}/` : './'}">${esc(l)}</a>`).join('')}<a href="${base}privacy/">Privacy notice</a></nav>
      <nav aria-label="Social">${socialLinks()}</nav>
    </div>
    <p class="care">${esc(site.care)} © ${new Date().getFullYear()} ${esc(site.name)}. All rights reserved.</p>
    <p class="credit">Website by <a href="https://ishmaelharrydeckor.work" target="_blank" rel="noopener">Ishmael Harry-Deckor</a></p>
  </div>
</footer>`;
}
function page({ slug, title, description, main, footer, hero = false, noindex = false, depth = 1, data = [] }) {
  const base = slug ? '../'.repeat(depth) : '';
  const here = SITE + (slug ? `${slug}/` : '');
  const ld = { '@context': 'https://schema.org', '@graph': [person, website, { '@type': slug === 'contact' ? 'ContactPage' : slug === 'about' ? 'ProfilePage' : 'WebPage', '@id': `${here}#page`, url: here, name: title, description, inLanguage: 'en-GB', isPartOf: { '@id': website['@id'] }, [slug === 'about' ? 'mainEntity' : 'about']: { '@id': person['@id'] } }, ...(slug ? [crumbs(slug, here)] : []), ...data] };
  const share = site.seo?.image && site.url ? `\n<meta property="og:image" content="${esc(site.url.replace(/\/?$/, '/') + site.seo.image)}">\n<meta name="twitter:card" content="summary_large_image">` : '';
  return `<!doctype html>
<html lang="en-GB">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="${esc(site.name)}">
<meta property="og:url" content="${esc(here)}">${share}
<link rel="canonical" href="${esc(here)}">
<meta name="theme-color" content="#132f2a">
${noindex || site.draft ? '<meta name="robots" content="noindex, nofollow">\n' : ''}<link rel="icon" href="${base}assets/favicon.svg" type="image/svg+xml">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
${FONTS.map((f) => `<link rel="preload" href="${f}" as="font" type="font/woff2" crossorigin>`).join('\n')}
<script>if(!matchMedia('(prefers-reduced-motion: reduce)').matches){document.documentElement.classList.add('anim');setTimeout(function(){window.motionReady||document.documentElement.classList.remove('anim')},3500)}</script>
<link rel="stylesheet" href="${base}styles.css?v=${ver}">
<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>
</head>
<body class="${slug ? `p-${slug.split('/')[0]}` : 'p-home'}">
${nav(base, slug.split('/')[0])}
<main id="main">
${main(base)}
</main>
${footer(base)}
<script src="https://cdnjs.cloudflare.com/ajax/libs/gsap/3.12.5/gsap.min.js" defer></script>
<script src="https://cdnjs.cloudflare.com/ajax/libs/gsap/3.12.5/ScrollTrigger.min.js" defer></script>
<script src="https://cdn.jsdelivr.net/npm/lenis@1.1.14/dist/lenis.min.js" defer></script>
<script src="${base}script.js?v=${ver}" defer></script>
</body>
</html>
`;
}

// ---------- shared pieces ----------
const bento = (base) => {
  const sizes = ['big', 'wide', 'tall'];
  return `<div class="bento">${moments.filter((m) => m?.image).map((m) => `<figure${sizes.includes(m.size) ? ` class="${m.size}"` : ''}>${img(m.image, m.alt || m.caption, base)}${m.caption ? `<figcaption>${esc(m.caption)}</figcaption>` : ''}</figure>`).join('')}</div>`;
};
const marquee = (base) => {
  const row = logos.filter((l) => l?.name).map((l) => `<span>${l.logo ? `<img src="${esc(to(copies(l.logo)[0]?.[0] || l.logo, base))}" alt="${esc(l.name)}"${dims(copies(l.logo)[0]?.[0] || l.logo)} fetchpriority="low" decoding="async">` : esc(l.name)}</span>`).join('');
  return row ? `<section class="with" aria-label="Organisations I have worked with"><div>${row}</div><div aria-hidden="true">${row}</div></section>` : '';
};
const voices = (base) => {
  const t = testimonials.filter((x) => x?.quote && x.name).slice(0, 3);
  return t.length ? `<section class="voices wrap">${t.map((x) => `<figure><blockquote>“${esc(x.quote)}”</blockquote><figcaption>${img(x.photo, '', base)}<span><b>${esc(x.name)}</b>${esc(x.role)}</span></figcaption></figure>`).join('')}</section>` : '';
};

// ---------- home ----------
function home(base) {
  const mask = String(site.portrait || '').replace(/\.(png|webp)$/i, '-mask.$1');
  const [lead, ...rest] = site.stats || [];
  return `<section class="hero">
  <div class="stand">
    <img class="him" src="${esc(to(site.portrait, base))}"${exists(mask) ? ` data-mask="${esc(to(mask, base))}"` : ''} alt="Portrait of ${esc(site.name)}"${dims(site.portrait)} fetchpriority="high">
    <p class="name" aria-hidden="true"><span>${esc(site.giantName)}</span></p>
    <div class="over" aria-hidden="true"><span>${esc(site.giantName)}</span></div>
    <div class="braille" aria-hidden="true"></div>
  </div>
  <div class="say"><h1>${lines(site.headline).map((l) => `<span>${esc(l)}</span>`).join(' ')}</h1></div>
  <div class="who">
    <p>${esc(site.intro)}</p>
    <div class="acts"><a class="btn" href="${enquire(base, 'speaking')}">${esc(site.heroButton)}</a>${site.coaching.callLink ? `<a class="btn line" href="${esc(site.coaching.callLink)}" target="_blank" rel="noopener">Book a free call</a>` : ''}</div>
    <a class="link" href="#work">${esc(site.heroLink)}</a>
  </div>
</section>

<section class="words" id="story">
  <div class="wrap">
    <blockquote class="read">“${esc(site.quote)}”</blockquote>
    <div class="after">
      <figure>${img(site.quoteImage, site.quoteSource, base)}<figcaption>${esc(site.quoteSource)}</figcaption></figure>
      <div>
        <ol class="years">${(site.years || []).map((y) => `<li><b>${esc(y.year)}</b><span>${esc(y.text)}</span></li>`).join('')}</ol>
        <a class="link" href="${base}about/#story">Read my full story</a>
      </div>
    </div>
    ${site.braille ? `<p class="dots">${esc(site.braille)}</p>` : ''}
  </div>
</section>

<section class="work wrap" id="work">
  <h2>What I do</h2>
  <ul class="rows">${work.map((w, i) => `<li${i ? '' : ' class="on"'}><a href="${esc(to(w.link, base))}">${img(w.image, '', base)}<h3>${esc(w.title)}</h3><p>${esc(w.text)}</p><span class="go">${esc(w.label || 'Find out more')}<svg viewBox="0 0 20 12" aria-hidden="true"><path d="M1 6h17M13 1l5 5-5 5" fill="none" stroke="currentColor" stroke-width="1.8"/></svg></span></a></li>`).join('')}</ul>
  <div class="stage" aria-hidden="true">${work.map((w, i) => img(w.image, '', base, i ? '' : ' class="on"')).join('')}</div>
</section>

${lead ? `<section class="reach">
  <div class="wrap">
    <div class="lead"><b>${esc(lead.value)}</b><p>${esc(lead.label)}</p></div>
    <ul>${rest.map((s) => `<li><b>${esc(s.value)}</b><span>${esc(s.label)}</span></li>`).join('')}</ul>
  </div>
</section>` : ''}

<section class="split"><div class="pin"><h2><span>${esc(site.splitLeft)}</span> <span class="window">${img(site.splitImage, '', base)}</span> <span>${esc(site.splitRight)}</span></h2></div></section>
${books[0] ? `<section class="book">
  ${img(books[0].image, `${books[0].title}, book cover`, base)}
  <div><p>${esc(books[0].text)}</p><a class="btn gold" href="${base}resources/">See my books</a></div>
</section>` : ''}

<section class="scholar wrap">
  <h2>${esc(site.research.heading)}</h2>
  <div><p>${esc(site.research.short)}</p><a class="link" href="${base}research/">See my research</a></div>
</section>

${marquee(base)}
${voices(base)}

<section class="moments wrap" id="moments">
  <h2>${esc(site.momentsHeading)}</h2>
  ${bento(base)}
</section>`;
}

// ---------- about ----------
function about(base) {
  const a = site.about;
  const feat = awards.filter((x) => x.featured), more = awards.filter((x) => !x.featured);
  const row = (x) => `<li><span>${esc(x.year)}</span><b>${esc(x.title)}</b><i>${esc(x.org)}</i></li>`;
  const story = lines(a.story);
  const end = story.findIndex((p) => /still being written/i.test(p));
  return `<section class="top about-top wrap">
  <h1>${esc(a.heading)}</h1>
  <div class="intro">${paras(a.intro)}${exists(site.cv) ? `<a class="btn" href="${esc(to(site.cv, base))}" target="_blank" rel="noopener">Download CV</a>` : ''}</div>
  <figure>${img(a.image, 'Nereus receiving his award at the KNUST graduation ceremony', base)}</figure>
</section>

<section class="essay" id="story">
  <div class="wrap">
    <aside><h2>My story</h2><figure>${img(site.quoteImage, site.quoteSource, base)}<figcaption>${esc(site.quoteSource)}</figcaption></figure></aside>
    <div class="text">
      <p class="first">“${esc(site.quote)}”</p>
      ${story.map((p, i) => `<p${i === end ? ' class="mark"' : ''}>${esc(p)}</p>`).join('\n      ')}
    </div>
  </div>
</section>

<section class="awards wrap">
  <div><h2>Awards &amp; achievements</h2><p>${esc(a.awardsIntro)}</p></div>
  <div>
    <ol class="ledger">${feat.map(row).join('')}</ol>
    ${more.length ? `<details class="more"><summary>View all awards &amp; achievements</summary><ol class="ledger">${more.map(row).join('')}</ol></details>` : ''}
  </div>
  ${a.awardsImage ? `<figure class="proof${a.awardsImage2 ? '' : ' one'}">${img(a.awardsImage, 'Nereus, in a blue and white smock, receiving a framed certificate across a table', base)}${img(a.awardsImage2, 'Nereus smiling in a Kufuor Scholars Program graduate stole and medal', base)}${a.awardsCaption ? `<figcaption>${esc(a.awardsCaption)}</figcaption>` : ''}</figure>` : ''}
</section>

<section class="mission">
  <div class="wrap">
    <div><h2>Mission</h2><p class="large">${esc(a.mission)}</p></div>
    <div><h2>Vision</h2><p class="large">${esc(a.vision)}</p></div>
    <div class="vals"><h2>Values</h2><ul>${lines(a.values).map((v) => `<li>${esc(v)}</li>`).join('')}</ul></div>
  </div>
</section>`;
}

// ---------- coaching & speaking ----------
const asked = questions.filter((q) => q?.question && q.answer);
function coaching(base) {
  const c = site.coaching;
  return `<section class="top wide-top">
  ${img(c.image, 'Nereus on the TEDxKNUST stage', base)}
  <div><h1>${esc(c.heading)}</h1><p>${esc(c.intro)}</p></div>
</section>

<section class="coach wrap" id="coaching">
  <div class="side"><h2>Coaching &amp; mentorship</h2><p>${esc(c.coachingIntro)}</p>${c.callLink ? `<p>${esc(c.callText)}</p><a class="btn" href="${esc(c.callLink)}" target="_blank" rel="noopener">Book a free call</a><a class="link" href="${enquire(base, 'coaching')}">Or send an enquiry</a>` : `<a class="btn" href="${enquire(base, 'coaching')}">Request coaching</a>`}</div>
  <div class="folds">${services.map((s, i) => `<details${i ? '' : ' open'}><summary><span><b>${esc(s.title)}</b>${esc(s.line)}</span></summary><p>${esc(s.text)}</p></details>`).join('')}</div>
</section>

<section class="speak" id="speaking">
  <div class="wrap">
    <div class="head"><h2>Speaking &amp; training</h2><p>${esc(c.speakingIntro)}</p></div>
    <figure>${img(c.speakingImage, 'Nereus speaking to students', base)}</figure>
    <div>
      <ul>${topics.map((t) => `<li><h3>${esc(t.title)}</h3><p>${esc(t.text)}</p></li>`).join('')}</ul>
      <p class="formats">${esc(c.formats)}</p>
      <a class="btn gold" href="${enquire(base, 'speaking')}">Book me to speak</a>
    </div>
  </div>
</section>

<section class="bio wrap" id="profile">
  <h2>Speaker profile</h2>
  <div>
    ${paras(c.bio)}
    ${exists(site.speakerProfile) ? `<a class="btn" href="${esc(to(site.speakerProfile, base))}" target="_blank" rel="noopener">Download speaker profile (PDF)</a>` : ''}
  </div>
</section>${asked.length ? `

<section class="coach asked wrap" id="questions">
  <div class="side"><h2>Questions people ask</h2></div>
  <div class="folds">${asked.map((q) => `<details><summary><h3>${esc(q.question)}</h3></summary><p>${esc(q.answer)}</p></details>`).join('')}</div>
</section>` : ''}`;
}

// ---------- research ----------
function research(base) {
  const r = site.research;
  return `<section class="top scholar-top">
  <div class="wrap"><h1>${esc(r.heading)}</h1><div class="cols"><div class="body">${paras(r.intro)}</div><figure>${img(r.image, 'Nereus presenting a research poster, microphone in hand', base)}</figure></div></div>
</section>

<section class="topics wrap">
  <h2>Research interests</h2>
  <ul>${interests.map((t) => `<li>${esc(t.title)}</li>`).join('')}</ul>
</section>

${r.orcid ? `<section class="orcid wrap">
  <svg viewBox="0 0 64 64" role="img" aria-label="ORCID"><circle cx="32" cy="32" r="32" fill="#A6CE39"/><path fill="#fff" d="M20.9 46.5h-3.8V19.8h3.8zM21.5 15.2a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0zM26.4 19.8h10.4c9.9 0 14.2 7.1 14.2 13.4 0 6.8-5.3 13.4-14.2 13.4H26.4zm3.8 23.3h6.1c8.7 0 10.7-6.6 10.7-9.9 0-5.4-3.4-9.9-11-9.9h-5.8z"/></svg>
  <div><h2>${esc(site.name)}</h2><p>ORCID ${esc(r.orcid)}</p></div>
  <a class="btn" href="https://orcid.org/${esc(r.orcid)}" target="_blank" rel="noopener">View researcher profile</a>
</section>` : ''}`;
}

// ---------- impact ----------
function impact(base) {
  const p = site.impact;
  const [first, ...rest] = lines(p.intro);
  return `<section class="top impact-top wrap"><h1>${esc(p.heading)}</h1><p class="creed">${esc(first)}</p>${rest.map((x) => `<p>${esc(x)}</p>`).join('')}</section>
${p.image ? `<figure class="far">${img(p.image, 'Nereus at the avenue of flags outside the Palais des Nations, Geneva', base)}</figure>` : ''}

<section class="inits">${initiatives.map((n) => `
  <article class="wrap${n.image ? ' pic' : ''}">
    <h2>${esc(n.name)}</h2>
    <div>${n.logo ? img(copies(n.logo)[0]?.[0] || n.logo, `${n.name} logo`, base).replace('<img', '<img class="logo"') : ''}<p class="role">${esc(n.role)}</p><p>${esc(n.text)}</p></div>
    ${n.image ? `<figure${n.whole ? ` class="whole${(size(n.image) || [1, 0])[1] > (size(n.image) || [1, 0])[0] ? ' upright' : ''}"` : ''}>${img(n.image, n.alt, base)}</figure>` : ''}
  </article>`).join('')}
</section>

<section class="others wrap">
  <h2>Other leadership experience</h2>
  <div><p>${esc(p.other)}</p>${exists(site.cv) ? `<a class="btn" href="${esc(to(site.cv, base))}" target="_blank" rel="noopener">View leadership experience (CV)</a>` : ''}</div>
</section>`;
}

// ---------- resources ----------
const ytId = (u) => String(u || '').match(/(?:youtu\.be\/|v=|embed\/|shorts\/|live\/)([\w-]{11})/)?.[1];
function resources(base) {
  const r = site.resources;
  const vids = videos.filter((v) => ytId(v?.url)).slice(0, 3);
  return `<section class="top res-top wrap"><h1>${esc(r.heading)}</h1><p>${esc(r.intro)}</p></section>

<section class="shelf" id="books">${books.map((b) => `
  <article${b.image ? '' : ' class="plain"'}>
    ${b.image ? img(b.image, `${b.title}, book cover`, base) : `<p class="spine" aria-hidden="true">${esc(b.title)}</p>`}
    <div><h2>${esc(b.title)}</h2><p class="credit">${esc(b.credit)}</p><p>${esc(b.text)}</p>${b.isbn ? `<p class="credit">ISBN ${esc(b.isbn)}</p>` : ''}
    ${b.url ? `<a class="btn gold" href="${esc(b.url)}"${ext(b.url)}>Get your copy</a>` : `<a class="btn gold" href="${enquire(base, 'other')}">Ask for a copy</a>`}</div>
  </article>`).join('')}
</section>

<section class="watch" id="videos">
  <div class="wrap">
    <div><h2>Watch &amp; learn</h2><p>${esc(r.youtube)}</p>${youtube ? `<a class="btn" href="${esc(youtube)}" target="_blank" rel="noopener">Visit my YouTube channel</a>` : ''}</div>
    ${vids.length ? `<ul class="vids">${vids.map((v) => `<li><a href="${esc(v.url)}" target="_blank" rel="noopener"><img src="https://i.ytimg.com/vi/${ytId(v.url)}/hqdefault.jpg" alt="" loading="lazy"><b>${esc(v.title)}</b></a></li>`).join('')}</ul>` : `<figure>${img(r.youtubeImage, 'Nereus giving his TEDxKNUST talk', base)}</figure>`}
  </div>
</section>

<section class="moments wrap" id="gallery">
  <h2>Media &amp; gallery</h2><p class="sub">${esc(r.gallery)}</p>
  ${bento(base)}
</section>`;
}

// ---------- contact ----------
function contact(base) {
  const c = site.contact;
  return `<section class="top reachme wrap">
  <div>
    <h1>${esc(c.heading)}</h1><p>${esc(c.intro)}</p>
    <p class="direct"><a class="link" href="mailto:${esc(site.email)}">${esc(site.email)}</a></p>
    <nav class="soc" aria-label="Social profiles">${socialLinks()}</nav>
    <p class="note">${esc(site.care)}</p>
  </div>
  <form id="enquiry" data-endpoint="${esc(c.endpoint)}" data-email="${esc(site.email)}">
    <h2>Send an enquiry</h2>
    <label>Full name<input name="name" autocomplete="name" required></label>
    <label>Organisation (optional)<input name="organisation" autocomplete="organization"></label>
    <label class="full">Email address<input name="email" type="email" autocomplete="email" required></label>
    <label class="full">How can I help?<select name="type" required><option value="">Choose one</option>${TYPES.map(([v, l]) => `<option value="${v}">${esc(l)}</option>`).join('')}</select></label>
    <label class="full" data-only="speaking coaching" hidden>In person or virtual?<select name="format" required disabled><option value="">Choose one</option><option>In person</option><option>Virtual</option><option>Not sure yet</option></select></label>
    <label class="full" data-only="speaking" hidden>Event, date and audience (optional)<input name="event"></label>
    <label class="full">Message<textarea name="message" rows="6" required aria-describedby="care"></textarea></label>
    <p class="full hint" id="care">Please leave out sensitive personal or medical details.</p>
    <label class="full agree"><input type="checkbox" name="consent" required><span>I agree that my information may be used to respond to this enquiry, as described in the <a href="${base}privacy/">privacy notice</a>.</span></label>
    <label class="trap" aria-hidden="true">Leave this empty<input name="website" tabindex="-1" autocomplete="off"></label>
    <div class="full"><button class="btn" type="submit">Send enquiry</button><p class="status" role="status"></p></div>
    <p class="full hint">Your enquiry will be reviewed before any appointment or booking is confirmed.</p>
  </form>
  <template id="sent"><div class="sent" role="status" tabindex="-1">
    <svg viewBox="0 0 48 48" width="56" height="56" aria-hidden="true"><circle cx="24" cy="24" r="24" fill="#132f2a"/><path d="M14 25l7 7 13-15" fill="none" stroke="#fff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/></svg>
    <h2 class="cut">Message sent</h2>
    <p>${esc(c.sentText)}</p>
    <p>We’ll reply to <b></b>. If you don’t see it, please check your spam folder.</p>
    <button class="btn" type="button">Send another message</button>
  </div></template>
</section>`;
}

// wording approved by Nereus on 1 January 2027; change the date below whenever the text changes
function privacy() {
  const mail = `<a href="mailto:${esc(site.email)}">${esc(site.email)}</a>`;
  return `<section class="top legal wrap"><h1>Privacy notice</h1><div class="text">
<h2>What I collect</h2><p>When you send the enquiry form: your name, email address, organisation if you give one, and your message and choices. It is emailed to my booking inbox, which I and the person who manages this website can read. The website does not keep a copy.</p>
<p>When you book a free call: the booking page is run by Calendly. It collects what you enter there, such as your name, email address and chosen time, and shares it with me.</p>
<h2>How I use it</h2><p>Only to answer you and to arrange calls, coaching or events. I do not sell it or add you to a mailing list.</p>
<h2>What to leave out</h2><p>Please do not send medical details or other sensitive information. ${esc(site.care)}</p>
<h2>Other services</h2><ul><li>Calendly handles call bookings.</li><li>Brevo sends my email replies, and can record whether an email was delivered or opened.</li><li>Google provides my email inbox and the fonts on this website.</li><li>Cloudflare runs this website, delivers the form, and counts visits and page speed.</li></ul>
<p>These services, and the ones that supply parts of the page design, can see your internet (IP) address when you use them. They may handle information outside your country, under their own privacy policies.</p>
<h2>Cookies</h2><p>This website does not set cookies, and has no advertising. If you follow a link to another site, such as Calendly or YouTube, that site may use its own cookies.</p>
<h2>How long I keep it</h2><p>I keep enquiries and booking details for up to 12 months after our last contact, then delete them.</p>
<h2>Your choices</h2><p>To see, correct or delete what you sent me, email ${mail}.</p>
<p class="hint">Last updated: 1 January 2027</p>
</div></section>`;
}

// ---------- blog (appears only when there are published posts) ----------
const postLink = (p, base) => (p.kind === 'link' ? p.url : `${base}blog/${p.slug}/`);
const blog = (base) => `<section class="top legal wrap"><h1>Writing</h1><ul class="posts">${posts.map((p) => `<li><a href="${esc(postLink(p, base))}"${p.kind === 'link' ? ext(p.url) : ''}><time>${fmtDate(p.date)}</time><b>${esc(p.title)}</b></a></li>`).join('')}</ul></section>`;
const post = (p) => (base) => `<article class="top legal wrap"><h1>${esc(p.title)}</h1><div class="text"><p class="hint">${fmtDate(p.date)}</p>${p.cover ? img(p.cover, '', base) : ''}${renderMarkdown(p.body, { base })}</div></article>`;

// ---------- write ----------
fs.rmSync(dist, { recursive: true, force: true });
fs.mkdirSync(dist, { recursive: true });
let count = 0;
const write = (slug, opt) => {
  const dir = path.join(dist, slug);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'index.html'), page({ slug, ...opt }));
  count++;
};
const t = (x) => `${x} | ${site.name}`;
const plain = (base) => foot(base);
// search title and description per page (content/site.json, seo.pages)
const meta = (slug, title, description) => ({ title: seo.pages?.[slug]?.title || title, description: seo.pages?.[slug]?.description || description });
write('', { title: site.seo.title, description: site.seo.description, main: home, footer: (b) => foot(b, { heading: site.closeHeading, text: site.closeText, big: true }) });
write('about', { ...meta('about', t('About'), lines(site.about.intro)[0]), main: about, footer: (b) => foot(b, { heading: 'Want to work together?', text: site.closeText, label: 'Work with me' }) });
write('coaching-speaking', { ...meta('coaching-speaking', t('Coaching & Speaking'), site.coaching.intro), data: [...offers(), ...answers()], main: coaching, footer: (b) => foot(b, { heading: 'Planning an event?', text: 'Tell me the date, the audience and what you want people to leave with.', label: 'Book me to speak', type: 'speaking' }) });
write('research', { ...meta('research', t('Research'), site.research.short), main: research, footer: (b) => foot(b, { heading: 'Research collaboration', text: site.research.collab, label: 'Let’s collaborate', type: 'research' }) });
write('impact', { ...meta('impact', t('Leadership & Impact'), lines(site.impact.intro)[1] || site.impact.heading), main: impact, footer: (b) => foot(b, { heading: 'Let’s create impact together', text: site.impact.partner, label: 'Partner with me', type: 'partnership' }) });
write('resources', { ...meta('resources', t('Resources'), site.resources.intro), data: bookData(), main: resources, footer: (b) => foot(b, { heading: 'Media enquiries', text: 'For interviews, features and photographs.', label: 'Get in touch', type: 'media' }) });
write('contact', { ...meta('contact', t('Contact'), site.contact.intro), main: contact, footer: plain });
write('privacy', { title: t('Privacy notice'), description: 'How Nereus Mensah Gyasi handles enquiries, call bookings and visits on this website: what is collected, who can see it and how long it is kept.', main: privacy, footer: plain });
if (posts.length) {
  write('blog', { title: t('Writing'), description: 'Articles and posts.', main: blog, footer: plain });
  const slugs = new Set();
  for (const p of posts.filter((x) => x.kind !== 'link')) {
    if (!p.slug || slugs.has(p.slug)) throw new Error(`Post "${p.title}" needs a unique slug`);
    slugs.add(p.slug);
    write(`blog/${p.slug}`, { title: t(p.title), description: p.summary || '', main: post(p), footer: plain, depth: 2 });
  }
}

for (const f of ['styles.css', 'script.js']) fs.copyFileSync(path.join(root, f), path.join(dist, f));
for (const d of ['assets', 'uploads', 'admin', 'content']) if (fs.existsSync(path.join(root, d))) fs.cpSync(path.join(root, d), path.join(dist, d), { recursive: true });
fs.copyFileSync(path.join(root, 'src', 'markdown.mjs'), path.join(dist, 'admin', 'markdown.mjs'));
fs.writeFileSync(path.join(dist, '.nojekyll'), '');
const listed = ['', ...NAV.slice(1).map(([s]) => s), ...(posts.length ? ['blog', ...posts.filter((p) => p.kind !== 'link').map((p) => `blog/${p.slug}`)] : [])];
const at = (slug) => SITE + (slug ? `${slug}/` : '');
fs.writeFileSync(path.join(dist, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${listed.map((s) => `  <url><loc>${esc(at(s))}</loc></url>`).join('\n')}\n</urlset>\n`);
fs.writeFileSync(path.join(dist, 'robots.txt'), site.draft ? 'User-agent: *\nDisallow: /\n' : `User-agent: *\nDisallow: /admin/\nDisallow: /content/\n\nSitemap: ${SITE}sitemap.xml\n`);
fs.writeFileSync(path.join(dist, 'llms.txt'), `# ${site.name}

> ${seo.description}

${lines(site.coaching.bio).join('\n\n')}

## Pages

${NAV.map(([s, l]) => `- [${l}](${at(s)}): ${s ? seo.pages?.[s]?.description || '' : seo.description}`).join('\n')}

## Coaching and speaking

${[...services.map((s) => `- ${s.title}: ${s.text}`), `- Speaking: ${site.coaching.formats} Topics: ${topics.map((x) => x.title).join('; ')}.`].join('\n')}

## Contact

- Email: ${site.email}
- Enquiries: ${at('contact')}${site.coaching.callLink ? `\n- Free 15-minute call: ${site.coaching.callLink}` : ''}

${site.care}
`);
console.log(`Built ${count} pages into dist/ (assets v${ver})`);
