const $ = (s, root = document) => root.querySelector(s);
const $$ = (s, root = document) => [...root.querySelectorAll(s)];

/* size the big names to their container */
function fit() {
  $$('[data-fit]').forEach(box => {
    const span = box.firstElementChild;
    const style = getComputedStyle(box);
    const room = box.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
    span.style.fontSize = '100px';
    let size = 100 * room / span.getBoundingClientRect().width;
    span.style.fontSize = size + 'px';
    /* variable fonts don't scale perfectly linearly: correct once more at the real size */
    size *= room / span.getBoundingClientRect().width;
    span.style.fontSize = Math.floor(size * 100) / 100 + 'px';
  });
  /* hero: put the white copy of the name exactly over the dark one, inside a box shaped like his photo */
  const name = $('.hero .giant span'), photo = $('.hero-img'), mask = $('.hero-mask'), stage = $('.hero-stage');
  if (name && photo && mask && stage) {
    const s = stage.getBoundingClientRect(), p = photo.getBoundingClientRect(), g = name.parentElement.getBoundingClientRect();
    /* layout position of the name, ignoring its entrance animation */
    const n = { left: g.left + name.offsetLeft, top: g.top + name.offsetTop };
    Object.assign(mask.style, {
      left: p.left - s.left + 'px', top: p.top - s.top + 'px', width: p.width + 'px', height: p.height + 'px',
      webkitMaskImage: `url("${photo.dataset.mask || photo.currentSrc || photo.src}")`, maskImage: `url("${photo.dataset.mask || photo.currentSrc || photo.src}")`
    });
    const copy = mask.firstElementChild;
    const cs = getComputedStyle(name);
    Object.assign(copy.style, { fontSize: cs.fontSize, letterSpacing: cs.letterSpacing, fontWeight: cs.fontWeight, lineHeight: cs.lineHeight, fontVariationSettings: cs.fontVariationSettings });
    copy.style.left = n.left - p.left + 'px';
    copy.style.top = n.top - p.top + 'px';
  }
}
fit();
document.fonts.ready.then(fit);
document.fonts.addEventListener('loadingdone', fit);
addEventListener('load', fit);
/* refit whenever a name's box changes width (window resize, scrollbar appearing) */
if (window.ResizeObserver) {
  const widths = new WeakMap();
  const ro = new ResizeObserver(entries => {
    if (entries.some(e => widths.get(e.target) !== e.contentRect.width)) {
      entries.forEach(e => widths.set(e.target, e.contentRect.width));
      fit();
    }
  });
  $$('[data-fit]').forEach(box => ro.observe(box));
} else addEventListener('resize', fit);

/* menu */
const btn = $('.menu-btn'), menu = $('#menu');
let lenis;
function setMenu(open) {
  btn.setAttribute('aria-expanded', open);
  $('span', btn).textContent = open ? 'Close' : 'Menu';
  menu.classList.toggle('open', open);
  menu.inert = !open;
  document.documentElement.style.overflow = open ? 'hidden' : '';
  if (lenis) open ? lenis.stop() : lenis.start();
}
if (btn && menu) {
  btn.addEventListener('click', () => setMenu(!menu.classList.contains('open')));
  addEventListener('keydown', e => e.key === 'Escape' && setMenu(false));
  $$('a', menu).forEach(a => a.addEventListener('click', () => setMenu(false)));
}

/* contact form: no server, it opens the visitor's mail app.
   The address comes from the admin (Profile > Contact email). */
const form = $('#contact-form');
if (form) {
  const status = $('.form__status', form);
  form.addEventListener('submit', event => {
    event.preventDefault();
    const to = form.dataset.email;
    if (!to) {
      const fb = form.dataset.fallback;
      status.innerHTML = fb
        ? `The form isn’t connected yet. Please reach Nereus <a href="${fb}" target="_blank" rel="noopener">on LinkedIn</a> for now.`
        : 'The form isn’t connected yet.';
      return;
    }
    const data = new FormData(form);
    const subject = `Message from ${data.get('name')}`;
    const body = `${data.get('message')}\n\n— ${data.get('name')} (${data.get('email')})`;
    location.href = `mailto:${to}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  });
}

/* motion is an enhancement: without it the page is already complete */
if (window.gsap && window.ScrollTrigger && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
  document.documentElement.classList.add('js');
  gsap.registerPlugin(ScrollTrigger);
  const has = s => !!$(s);

  if (window.Lenis) {
    lenis = new Lenis();
    lenis.on('scroll', ScrollTrigger.update);
    gsap.ticker.add(t => lenis.raf(t * 1000));
    gsap.ticker.lagSmoothing(0);
  }

  /* hero: entrance, then parallax */
  if (has('.hero')) {
    gsap.timeline({ defaults: { ease: 'power4.out' } })
      .from('.hero .giant span, .hero-mask span', { yPercent: 105, duration: 1.3 })
      .from('.hero-img, .hero-mask', { opacity: 0, duration: 1.6 }, 0)
      .from('.hero-copy > *, .hero-side > *', { y: 34, opacity: 0, stagger: .1, duration: .9 }, .35);
    /* parallax only on wide screens: on phones the copy sits below the photo and must stay readable */
    gsap.matchMedia().add('(min-width: 861px)', () => {
      const heroScroll = { trigger: '.hero', start: 'top top', end: 'bottom top', scrub: true };
      
      gsap.to('.hero-copy, .hero-side', { y: -110, opacity: 0, ease: 'none', scrollTrigger: heroScroll });
    });
  }

  /* letter by letter reading reveal; words stay unbroken */
  $$('.scrub').forEach(el => {
    const text = el.textContent.trim();
    el.setAttribute('aria-label', text);
    el.innerHTML = text.split(' ').map(word =>
      `<span aria-hidden="true" style="display:inline-block">${[...word].map(c => `<span class="ch">${c}</span>`).join('')}</span>`
    ).join(' ');
    gsap.fromTo($$('.ch', el), { opacity: .13 }, {
      opacity: 1, stagger: .05, ease: 'none',
      scrollTrigger: { trigger: el, start: 'top 85%', end: 'bottom 50%', scrub: true }
    });
  });

  /* headings rise out of a mask */
  $$('.rise').forEach(el => gsap.fromTo(el,
    { clipPath: 'inset(0 0 100% 0)', y: 60 },
    { clipPath: 'inset(0 0 -20% 0)', y: 0, duration: 1.2, ease: 'power4.out', scrollTrigger: { trigger: el, start: 'top 88%' } }));

  /* column curtain over pictures */
  $$('.curtain').forEach(el => {
    for (let n = 0; n < 5; n++) {
      const col = document.createElement('i');
      col.style.left = n * 20 + '%';
      el.append(col);
    }
    gsap.to($$('i', el), { scaleY: 0, duration: 1, stagger: .09, ease: 'power3.inOut', scrollTrigger: { trigger: el, start: 'top 72%' } });
  });

  /* journey line and steps */
  if (has('.track')) {
    gsap.fromTo('.track', { '--p': 0 }, { '--p': 1, ease: 'none', scrollTrigger: { trigger: '.track', start: 'top 65%', end: 'bottom 65%', scrub: true } });
    $$('.track li').forEach(li => ScrollTrigger.create({
      trigger: li, start: 'top 65%',
      onEnter: () => li.classList.add('on'),
      onLeaveBack: () => li.classList.remove('on')
    }));
  }

  /* photo grid: tiles rise in as the grid comes into view */
  if (has('.bento')) {
    gsap.from('.bento-item', { y: 50, opacity: 0, duration: .9, stagger: .07, ease: 'power3.out', scrollTrigger: { trigger: '.bento', start: 'top 80%' } });
  }

  /* coaching offers */
  $$('.phases li').forEach(li => ScrollTrigger.create({ trigger: li, start: 'top 60%', end: 'bottom 40%', toggleClass: 'on' }));

  /* counters */
  $$('[data-count]').forEach(el => {
    const n = { v: 0 };
    gsap.to(n, {
      v: +el.dataset.count, duration: 1.6, ease: 'power2.out',
      onUpdate: () => el.textContent = Math.round(n.v).toLocaleString('en-GB'),
      scrollTrigger: { trigger: el, start: 'top 90%' }
    });
  });

  const mm = gsap.matchMedia();
  mm.add('(min-width: 861px)', () => {
    /* picture opens between the words */
    if (has('.split .window')) {
      gsap.timeline({ scrollTrigger: { trigger: '.split', start: 'top top', end: 'bottom bottom', scrub: true } })
        .fromTo('.window', { width: '0em', height: '.8em' }, { width: '3.2em', height: '2em', ease: 'none' })
        .to({}, { duration: .25 });
    }

    /* photos fan out from a stack */
    if (has('.rooms:not(.rooms--bare) .shot')) {
      const toCentre = axis => (i, el) => axis === 'x'
        ? innerWidth / 2 - (el.offsetLeft + el.offsetWidth / 2)
        : innerHeight / 2 - (el.offsetTop + el.offsetHeight / 2);
      gsap.timeline({ scrollTrigger: { trigger: '.rooms', start: 'top top', end: 'bottom bottom', scrub: true, invalidateOnRefresh: true } })
        .fromTo('.shot', { x: toCentre('x'), y: toCentre('y'), rotation: i => (i - 2) * 5 }, { x: 0, y: 0, rotation: 0, ease: 'power1.inOut', duration: 1 })
        .fromTo('.rooms-copy', { autoAlpha: 0, scale: .86 }, { autoAlpha: 1, scale: 1, duration: .45 }, .55)
        .to({}, { duration: .35 });
    }

    /* testimonial cards land on the big word */
    if (has('.voices .card')) {
      const tilt = [-6, 4, -2];
      gsap.timeline({ scrollTrigger: { trigger: '.voices', start: 'top top', end: 'bottom bottom', scrub: true } })
        .fromTo('.card', { y: () => innerHeight, rotation: i => tilt[i] * 3 }, { y: i => i * 18, rotation: i => tilt[i], stagger: .8, duration: 1, ease: 'power2.out' })
        .to({}, { duration: .4 });
    }
  });

  addEventListener('load', () => ScrollTrigger.refresh());
}
