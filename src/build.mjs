// Generates the static site into dist/ from content/*.json.
// Run: node src/build.mjs
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { renderMarkdown } from './markdown.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(root, 'dist');

const readJson = (name, fallback) => {
  const file = path.join(root, 'content', name);
  if (!fs.existsSync(file)) return fallback;
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (err) {
    throw new Error(`content/${name} is not valid JSON: ${err.message}`);
  }
};

const site = readJson('site.json', {});
const journey = readJson('journey.json', []);
const offers = readJson('offers.json', []);
const talks = readJson('talks.json', []);
const gallery = readJson('gallery.json', []).filter((g) => g && g.image);
const paths = readJson('paths.json', []);
const moments = readJson('moments.json', []).filter((m) => m && m.image);
const logos = readJson('logos.json', []).filter((l) => l && (l.name || l.logo));
const testimonials = readJson('testimonials.json', []);
const allPosts = readJson('posts.json', []);

// ---------- helpers ----------
const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
// *words* in the admin becomes an accent (italic serif) on the page
const rich = (s) => esc(s).replace(/\*([^*]+)\*/g, '<em>$1</em>');
const plain = (s) => String(s ?? '').replace(/\*/g, '');
const lines = (s) => String(s ?? '').split('\n').map((l) => l.trim()).filter(Boolean);
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const fmtDate = (d = '') => {
  const m = String(d).match(/^(\d{4})-(\d{2})(?:-(\d{2}))?$/);
  if (!m) return esc(d);
  const mon = MONTHS[+m[2] - 1] || '';
  return m[3] ? `${mon} ${+m[3]}, ${m[1]}` : `${mon} ${m[1]}`;
};
const asset = (p, base) => (!p ? '' : /^(https?:|data:|#|mailto:)/.test(p) ? p : base + p.replace(/^\//, ''));
const ext = (url) => (/^https?:/.test(url || '') ? ' target="_blank" rel="noopener"' : '');
const hash = (files) => {
  const h = crypto.createHash('md5');
  files.forEach((f) => h.update(fs.readFileSync(path.join(root, f))));
  return h.digest('hex').slice(0, 8);
};
const ver = hash(['styles.css', 'script.js']);
const arrow = '<b aria-hidden="true">↗</b>';
const btn = (href, label, cls = 'btn-dark') => (label ? `<a class="btn ${cls}" href="${esc(href || '#contact')}"${ext(href)}>${esc(label)} ${arrow}</a>` : '');

const SOCIAL = { linkedin: 'LinkedIn', facebook: 'Facebook', x: 'X', instagram: 'Instagram', youtube: 'YouTube' };
const socials = (site.socials || []).filter((s) => SOCIAL[s.type] && s.url);

const posts = allPosts
  .filter((p) => p && p.title && !p.draft)
  .sort((a, b) => String(b.date).localeCompare(String(a.date)));
const postHref = (p, base) => (p.kind === 'link' ? p.url || '#' : `${base}blog/${p.slug}/`);

// ---------- shared chrome ----------
function header(base) {
  const links = [
    ['coaching', 'Coaching'], ['journey', 'Story'], ['speaking', 'Speaking'], ['book', 'The book'],
    ...(posts.length ? [['blog', 'Blog']] : []), ['contact', 'Contact'],
  ];
  return `<header class="nav">
  <a class="mark" href="${base || '#top'}" aria-label="${esc(site.name)}, home">${esc(site.shortName || site.name)}</a>
  <p class="roles">${lines(site.roles).map(esc).join('<br>')}</p>
  <div class="nav-actions">
    <a class="btn btn-lime nav-cta" href="${base}#contact">${esc(site.ctaLabel || 'Get in touch')}</a>
    <button class="menu-btn" aria-expanded="false" aria-controls="menu"><i></i><span>Menu</span></button>
  </div>
</header>

<nav class="menu" id="menu" inert>
${links.map(([id, label]) => `  <a href="${base}#${id}">${label}</a>`).join('\n')}
</nav>`;
}

function shell({ title, description, base, body, ogImage, noindex, motion = true }) {
  const og = ogImage ? `\n<meta property="og:image" content="${esc(ogImage)}">` : '';
  const scripts = motion
    ? `<script src="https://cdnjs.cloudflare.com/ajax/libs/gsap/3.12.5/gsap.min.js"></script>
<script src="https://cdnjs.cloudflare.com/ajax/libs/gsap/3.12.5/ScrollTrigger.min.js"></script>
<script src="https://cdn.jsdelivr.net/npm/lenis@1.1.14/dist/lenis.min.js"></script>
`
    : '';
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">${og}
${noindex || site.draft ? '<meta name="robots" content="noindex, nofollow">\n' : ''}<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,400..800&display=swap" rel="stylesheet">
<link rel="stylesheet" href="${base}styles.css?v=${ver}">
</head>
<body>
${body}
${scripts}<script src="${base}script.js?v=${ver}"></script>
</body>
</html>
`;
}

// ---------- home sections ----------
// a cutout portrait can have a matching *-mask.png (gaps filled) so the white name stays solid over him
function heroMask(base) {
  const p = String(site.portrait || '');
  if (!/\.png$/i.test(p)) return '';
  const m = p.replace(/\.png$/i, '-mask.png');
  return fs.existsSync(path.join(root, m)) ? ` data-mask="${esc(asset(m, base))}"` : '';
}

function hero(base) {
  const side = lines(site.credentials).slice(0, 3);
  return `<section class="hero">
  <div class="hero-stage">
    <img class="hero-img" src="${esc(asset(site.portrait, base))}"${heroMask(base)} alt="Portrait of ${esc(site.name)}" fetchpriority="high">
    <h1 class="giant" data-fit><span>${esc(site.giantName || site.name)}</span></h1>
    <div class="hero-mask" aria-hidden="true"><span>${esc(site.giantName || site.name)}</span></div>
  </div>
  <div class="hero-copy">
    <p class="tag">[${esc(site.heroTag)}]</p>
    <p class="hero-line">${rich(site.heroLine)}</p>
    ${btn(site.ctaUrl, site.ctaLabel)}
  </div>
  ${side.length ? `<div class="hero-side">
    ${site.location ? `<p class="tag">[based in ${esc(site.location)}]</p>` : ''}
    <ul>${side.map((c) => `<li>${esc(c)}</li>`).join('')}</ul>
  </div>` : ''}
</section>`;
}

function credentials() {
  const items = lines(site.credentials);
  if (!items.length) return '';
  return `<ul class="creds wrap" aria-label="Credentials">
${items.map((c) => `  <li>${esc(c)}</li>`).join('\n')}
</ul>`;
}

function problem(base) {
  const ls = lines(site.problemLines);
  if (!ls.length) return '';
  const img = site.problemImage
    ? `<figure class="offset curtain"><img src="${esc(asset(site.problemImage, base))}" alt="${esc(site.name)}" width="926" height="1280" loading="lazy"></figure>`
    : '';
  return `<section class="problem wrap">
  <div>
    <p class="tag">[${esc(site.problemTag)}]</p>
${ls.map((l) => `    <p class="scrub">${esc(l)}</p>`).join('\n')}
    ${site.problemLinkLabel ? `<a class="line-link" href="${esc(site.problemLinkUrl || '#coaching')}">${esc(site.problemLinkLabel)}</a>` : ''}
  </div>
  ${img}
</section>`;
}

function journeySection(base) {
  if (!journey.length) return '';
  return `<section class="layers wrap" id="journey">
  <div class="layers-head">
    <p class="tag">[${esc(site.journeyTag)}]</p>
    <h2 class="rise">${rich(site.journeyHeading)}</h2>
  </div>
  <ol class="track">
${journey.map((j) => `    <li><small>${esc(j.year)}</small><strong>${esc(j.title)}</strong><span>${esc(j.text)}</span>${j.image ? `<img class="track-img" src="${esc(asset(j.image, base))}" alt="${esc(j.imageAlt || '')}" loading="lazy">` : ''}</li>`).join('\n')}
  </ol>
</section>`;
}

function split(base) {
  if (!site.splitLeft && !site.splitRight) return '';
  return `<section class="split">
  <div class="split-stick">
    <p class="split-over">${esc(site.splitOver)}</p>
    <h2 class="split-name">
      <span class="w-left">${esc(site.splitLeft)}</span>
      <span class="window">${site.splitImage ? `<img src="${esc(asset(site.splitImage, base))}" alt="" loading="lazy">` : ''}</span>
      <span class="w-right">${esc(site.splitRight)}</span>
    </h2>
  </div>
</section>`;
}

function stats() {
  const s = (site.stats || []).filter((x) => x.value);
  if (!s.length) return '';
  return `<section class="stats wrap">
${s.map((x) => `  <div><b data-count="${esc(String(x.value).replace(/\D/g, ''))}">${esc(Number(String(x.value).replace(/\D/g, '')).toLocaleString('en-GB'))}</b><i>${esc(x.suffix)}</i><span>${esc(x.label)}</span></div>`).join('\n')}
</section>`;
}

function speaking(base) {
  const shots = gallery.slice(0, 4).map((g, i) =>
    `    <img class="shot s${i + 1}" src="${esc(asset(g.image, base))}" alt="${esc(g.alt || '')}" loading="lazy">`).join('\n');
  const list = talks.length
    ? `<div class="talks wrap">
  <p class="tag">[selected talks]</p>
  <ul>
${talks.map((t) => {
    const inner = `<time>${fmtDate(t.date)}</time><strong>${esc(t.title)}</strong><span>${esc(t.where)}</span>`;
    return t.link ? `    <li><a href="${esc(t.link)}"${ext(t.link)}>${inner}${arrow}</a></li>` : `    <li><div>${inner}</div></li>`;
  }).join('\n')}
  </ul>
</div>`
    : '';
  return `<section class="rooms${shots ? '' : ' rooms--bare'}" id="speaking">
  <div class="rooms-stick">
    <div class="rooms-copy">
      <p class="tag">[${esc(site.speakingTag)}]</p>
      <h2>${rich(site.speakingHeading)}</h2>
      <p class="rooms-actions">${btn('#contact', site.speakingCtaLabel)}</p>
    </div>
${shots}
  </div>
</section>
${list}`;
}

function momentsSection(base) {
  if (!moments.length) return '';
  const sizes = ['big', 'wide', 'tall'];
  return `<section class="moments wrap" id="moments">
  <p class="tag">[${esc(site.momentsTag || 'moments')}]</p>
  <h2 class="rise">${rich(site.momentsHeading || 'Moments from the journey.')}</h2>
  <div class="bento">
${moments.map((m) => `    <figure class="bento-item${sizes.includes(m.size) ? ` is-${m.size}` : ''}"><img src="${esc(asset(m.image, base))}" alt="${esc(m.alt || m.caption || '')}" loading="lazy">${m.caption ? `<figcaption>${esc(m.caption)}</figcaption>` : ''}</figure>`).join('\n')}
  </div>
</section>`;
}

function manifesto() {
  if (!site.manifesto) return '';
  return `<section class="pull wrap">
  <p class="scrub">${esc(site.manifesto)}</p>
</section>`;
}

function coaching() {
  if (!offers.length) return '';
  return `<section class="csot" id="coaching">
  <div class="wrap csot-grid">
    <div class="csot-side">
      <p class="tag">[${esc(site.coachingTag)}]</p>
      <h2 class="rise">${rich(site.coachingHeading)}</h2>
      <p class="muted">${esc(site.coachingText)}</p>
      ${btn('#contact', site.coachingCtaLabel, 'btn-lime')}
    </div>
    <ol class="phases">
${offers.map((o, i) => `      <li><span>(${String(i + 1).padStart(2, '0')})</span><h3>${esc(o.title)}</h3><p>${esc(o.text)}</p></li>`).join('\n')}
    </ol>
  </div>
</section>`;
}

function voices(base) {
  const t = testimonials.filter((x) => x && x.quote && x.name).slice(0, 3);
  if (!t.length) return '';
  return `<section class="voices">
  <div class="voices-stick">
    <h2 class="voices-word" data-fit><span>Voices</span></h2>
    <div class="deck">
${t.map((x, i) => `      <article class="card c${i + 1}">
        <blockquote>“${esc(x.quote)}”</blockquote>
        <footer>${x.photo ? `<img src="${esc(asset(x.photo, base))}" alt="" loading="lazy">` : `<span class="initial">${esc(x.name.charAt(0))}</span>`}<span>${esc(x.name)}<small>${esc(x.role)}</small></span></footer>
      </article>`).join('\n')}
    </div>
  </div>
</section>`;
}

function trusted(base) {
  if (!logos.length) return '';
  const item = (l) => {
    const mark = l.logo
      ? `<img src="${esc(asset(l.logo, base))}" alt="${esc(l.name)}" loading="lazy">`
      : `<span class="wordmark">${esc(l.name)}</span>`;
    return l.url ? `<a href="${esc(l.url)}" target="_blank" rel="noopener">${mark}</a>` : `<span>${mark}</span>`;
  };
  const row = logos.map(item).join('');
  return `<section class="trusted" aria-label="${esc(site.logosTag || 'Trusted by')}">
  <p class="trusted-tag wrap">${esc(site.logosTag || 'Trusted by')}</p>
  <div class="logo-marquee">
    <div class="logo-track">${row}</div>
    <div class="logo-track" aria-hidden="true">${row}</div>
  </div>
</section>`;
}

function book(base) {
  if (!site.bookTitle) return '';
  const cover = site.bookCover
    ? `<img src="${esc(asset(site.bookCover, base))}" alt="${esc(plain(site.bookTitle))}, book cover" loading="lazy">`
    : `<div class="cover-ph" role="img" aria-label="${esc(plain(site.bookTitle))}"><span>${rich(site.bookTitle)}</span><small>${esc(site.name)}</small></div>`;
  return `<section class="book wrap" id="book">
  <figure class="curtain book-cover">${cover}</figure>
  <div>
    <p class="tag">[${esc(site.bookTag)}]</p>
    <h2 class="rise">${rich(site.bookTitle)}</h2>
    <p class="muted book-sub">${esc(site.bookSubtitle)}</p>
    ${btn(site.bookCtaUrl, site.bookCtaLabel)}
  </div>
</section>`;
}

function blog(base) {
  if (!posts.length) return '';
  return `<section class="blog wrap" id="blog">
  <p class="tag">[blog]</p>
  <h2 class="rise">${esc(site.blogIntro || 'Notes')}</h2>
  <ul class="posts">
${posts.slice(0, 4).map((p) => postItem(p, base)).join('\n')}
  </ul>
  ${posts.length > 4 ? `<a class="line-link" href="${base}blog/">All posts</a>` : ''}
</section>`;
}

function postItem(p, base) {
  const img = p.cover ? `<img src="${esc(asset(p.cover, base))}" alt="" loading="lazy">` : '<span class="posts__noimg"></span>';
  return `    <li><a href="${esc(postHref(p, base))}"${p.kind === 'link' ? ' target="_blank" rel="noopener"' : ''}>${img}<span><time>${fmtDate(p.date)}</time><b>${esc(p.title)}</b></span>${arrow}</a></li>`;
}

function start() {
  if (!paths.length) return '';
  return `<section class="start wrap">
  <p class="tag">[${esc(site.startTag)}]</p>
  <h2 class="rise">${rich(site.startHeading)}</h2>
${paths.map((p) => `  <a class="path" href="${esc(p.url || '#contact')}"${ext(p.url)}>
    <small>${esc(p.label)}</small><strong>${esc(p.title)}</strong>
    <span>${esc(p.text)}</span>${arrow}
  </a>`).join('\n')}
</section>`;
}

function close() {
  if (!site.closeLine) return '';
  return `<section class="close">
  <div class="wrap">
    <p class="scrub">${esc(site.closeLine)}</p>
    ${btn(site.closeCtaUrl, site.closeCtaLabel, 'btn-lime')}
  </div>
</section>`;
}

function contactFooter(base, full = true) {
  const first = socials[0];
  const socialLinks = socials.map((s) => `<a href="${esc(s.url)}" target="_blank" rel="noopener">${SOCIAL[s.type]}</a>`).join('');
  const contact = full
    ? `<div class="wrap contact" id="contact">
    <div>
      <p class="tag">[contact]</p>
      <h2>${rich(site.contactHeading)}</h2>
      <p class="muted">${esc(site.contactText)}</p>
      ${site.email ? `<a class="line-link" href="mailto:${esc(site.email)}">${esc(site.email)}</a>` : ''}
    </div>
    <form class="form" id="contact-form" data-email="${esc(site.email || '')}"${first ? ` data-fallback="${esc(first.url)}"` : ''}>
      <label><span>Name</span><input name="name" type="text" autocomplete="name" required></label>
      <label><span>Email</span><input name="email" type="email" autocomplete="email" required></label>
      <label><span>What can Nereus help with?</span><textarea name="message" rows="4" required></textarea></label>
      <button class="btn btn-dark" type="submit">Send message ${arrow}</button>
      <p class="form__status" role="status"></p>
    </form>
  </div>`
    : '';
  return `<footer class="foot">
  ${contact}
  <div class="wrap foot-links">
    ${socialLinks}
    <a href="${base}admin/" rel="nofollow">Admin</a>
  </div>
  <p class="wrap muted foot-copy">© ${new Date().getFullYear()} ${esc(site.name)}</p>
  <p class="giant foot-name" data-fit aria-hidden="true"><span>${esc(site.giantName || site.name)}</span></p>
</footer>`;
}

// ---------- pages ----------
function homePage() {
  const base = '';
  const body = `${header(base)}

<main id="top">
${[hero(base), trusted(base), problem(base), journeySection(base), split(base), stats(), speaking(base), momentsSection(base), manifesto(),
    coaching(), voices(base), book(base), start(), blog(base), close()].filter(Boolean).join('\n\n')}
</main>

${contactFooter(base)}`;
  return shell({
    title: site.seo?.title || site.name,
    description: site.seo?.description || plain(site.heroLine),
    base,
    body,
    ogImage: site.seo?.image ? asset(site.seo.image, base) : '',
  });
}

function postPage(p) {
  const base = '../../';
  const html = renderMarkdown(p.body, { base });
  const body = `${header(base)}

<main id="top" class="post-page">
  <article class="wrap post">
    <a class="line-link" href="${base}blog/">← All posts</a>
    <time class="post__date">${fmtDate(p.date)}</time>
    <h1 class="post__title">${esc(p.title)}</h1>
    ${p.summary ? `<p class="post__summary">${esc(p.summary)}</p>` : ''}
    ${p.cover ? `<img class="post__cover" src="${esc(asset(p.cover, base))}" alt="">` : ''}
    <div class="prose">
${html}
    </div>
  </article>
</main>

${contactFooter(base, false)}`;
  return shell({ title: `${p.title} | ${site.name}`, description: p.summary || site.seo?.description || '', base, body, ogImage: p.cover ? asset(p.cover, base) : '', motion: false });
}

function blogIndexPage() {
  const base = '../';
  const body = `${header(base)}

<main id="top" class="post-page">
  <div class="wrap post">
    <a class="line-link" href="${base}">← Home</a>
    <h1 class="post__title">Blog</h1>
    <ul class="posts">
${posts.map((p) => postItem(p, base)).join('\n')}
    </ul>
  </div>
</main>

${contactFooter(base, false)}`;
  return shell({ title: `Blog | ${site.name}`, description: site.blogIntro || '', base, body, motion: false });
}

function questionsPage() {
  const file = path.join(root, 'docs', 'copy-questionnaire.md');
  if (!fs.existsSync(file)) return '';
  const base = '../';
  const body = `${header(base)}

<main id="top" class="post-page questions">
  <article class="wrap post">
    <div class="prose">
${renderMarkdown(fs.readFileSync(file, 'utf8'), { base })}
    </div>
  </article>
</main>

${contactFooter(base, false)}`;
  return shell({ title: `Questions | ${site.name}`, description: '', base, body, noindex: true, motion: false });
}

// ---------- write output ----------
function copyDir(from, to) {
  if (!fs.existsSync(from)) return;
  fs.mkdirSync(to, { recursive: true });
  for (const entry of fs.readdirSync(from, { withFileTypes: true })) {
    const s = path.join(from, entry.name);
    const d = path.join(to, entry.name);
    if (entry.isDirectory()) copyDir(s, d);
    else fs.copyFileSync(s, d);
  }
}

fs.rmSync(dist, { recursive: true, force: true });
fs.mkdirSync(dist, { recursive: true });
fs.writeFileSync(path.join(dist, 'index.html'), homePage());
const qp = questionsPage();
if (qp) { fs.mkdirSync(path.join(dist, 'questions'), { recursive: true }); fs.writeFileSync(path.join(dist, 'questions', 'index.html'), qp); }

const slugs = new Set();
for (const p of posts.filter((x) => x.kind !== 'link')) {
  if (!p.slug || slugs.has(p.slug)) throw new Error(`Post "${p.title}" needs a unique slug`);
  slugs.add(p.slug);
  const dir = path.join(dist, 'blog', p.slug);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'index.html'), postPage(p));
}
if (posts.length) {
  fs.mkdirSync(path.join(dist, 'blog'), { recursive: true });
  fs.writeFileSync(path.join(dist, 'blog', 'index.html'), blogIndexPage());
}

for (const f of ['styles.css', 'script.js']) fs.copyFileSync(path.join(root, f), path.join(dist, f));
copyDir(path.join(root, 'assets'), path.join(dist, 'assets'));
copyDir(path.join(root, 'uploads'), path.join(dist, 'uploads'));
copyDir(path.join(root, 'admin'), path.join(dist, 'admin'));
copyDir(path.join(root, 'content'), path.join(dist, 'content')); // only used by the admin's local demo mode
fs.copyFileSync(path.join(root, 'src', 'markdown.mjs'), path.join(dist, 'admin', 'markdown.mjs'));
// design review pages (font options etc.), served at the site root while we decide
if (fs.existsSync(path.join(root, 'design'))) for (const f of fs.readdirSync(path.join(root, 'design'))) if (f.endsWith('.html')) fs.copyFileSync(path.join(root, 'design', f), path.join(dist, f));
fs.writeFileSync(path.join(dist, '.nojekyll'), '');
fs.writeFileSync(path.join(dist, 'robots.txt'), site.draft ? 'User-agent: *\nDisallow: /\n' : 'User-agent: *\nDisallow: /admin/\nDisallow: /questions/\n');

console.log(`Built ${1 + slugs.size + (posts.length ? 1 : 0)} pages into dist/ (assets v${ver})`);
