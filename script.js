const $=(s,r=document)=>r.querySelector(s), $$=(s,r=document)=>[...r.querySelectorAll(s)];

/* hero: fit the name, lay a white copy over him, and set one Braille cell under each letter */
const DOTS={'.':'256',a:'1',b:'12',c:'14',d:'145',e:'15',f:'124',g:'1245',h:'125',i:'24',j:'245',k:'13',l:'123',m:'134',n:'1345',o:'135',p:'1234',q:'12345',r:'1235',s:'234',t:'2345',u:'136',v:'1236',w:'2456',x:'1346',y:'13456',z:'1356'};
const cell=l=>{let c='';for(let d=1;d<=6;d++){const x=d<4?0:10,y=((d-1)%3)*10;c+=`<circle cx="${x+4}" cy="${y+4}" r="3.5" class="${DOTS[l].includes(d)?'':'off'}"/>`}return `<svg viewBox="0 0 18 28">${c}</svg>`};
const name=$('.name span'), photo=$('.him'), over=$('.over'), stand=$('.stand'), br=$('.braille');
function fit(){
  const box=name.parentElement;
  name.style.fontSize='100px';
  let s=100*box.clientWidth/name.getBoundingClientRect().width; name.style.fontSize=s+'px';
  s*=box.clientWidth/name.getBoundingClientRect().width; name.style.fontSize=s+'px';
  const o=stand.getBoundingClientRect(), w=photo.offsetWidth, p={left:o.left+photo.offsetLeft-w/2,top:o.top+photo.offsetTop,width:w,height:photo.offsetHeight}, b=box.getBoundingClientRect(), cs=getComputedStyle(name), c=over.firstElementChild;
  const url=`url("${photo.dataset.mask||photo.src}")`;
  Object.assign(over.style,{left:p.left-o.left+'px',top:p.top-o.top+'px',width:p.width+'px',height:p.height+'px',maskImage:url,webkitMaskImage:url});
  Object.assign(c.style,{left:b.left+name.offsetLeft-p.left+'px',top:b.top+name.offsetTop-p.top+'px',fontSize:cs.fontSize,fontWeight:cs.fontWeight,letterSpacing:cs.letterSpacing,lineHeight:cs.lineHeight});
  const t=name.firstChild, r=document.createRange(); br.innerHTML='';
  const bl=br.getBoundingClientRect().left;
  [...t.data].forEach((ch,i)=>{ if(!DOTS[ch.toLowerCase()])return; r.setStart(t,i); r.setEnd(t,i+1); const q=r.getBoundingClientRect(), x=(q.left+q.right)/2;
    br.insertAdjacentHTML('beforeend',cell(ch.toLowerCase())); const g=br.lastElementChild; g.style.left=x-bl+'px'; g.style.setProperty('--n',i);
    /* his body is solid between these fractions of the photo at this height */
    if(x>p.left+p.width*.06&&x<p.left+p.width*.84) g.classList.add('over-him'); });
}
if(name){ fit(); document.fonts.ready.then(fit); addEventListener('load',fit); photo.addEventListener('load',fit); new ResizeObserver(fit).observe(stand); }

/* what I do: the picture follows the row */
const rows=$$('.rows li'), pics=$$('.stage img');
let cur=0;
const pick=i=>{ if(i===cur||!rows[i])return; const old=cur; cur=i;
  rows.forEach((x,n)=>x.classList.toggle('on',n===i));
  /* the old picture stays put underneath while the new one wipes over it, so there is never a gap */
  pics.forEach((x,n)=>{ x.classList.toggle('on',n===i); x.classList.toggle('was',n===old); });
  if(pics[i]&&!matchMedia('(prefers-reduced-motion: reduce)').matches) pics[i].animate([{clipPath:'inset(0 0 100% 0)'},{clipPath:'inset(0)'}],{duration:320,easing:'cubic-bezier(.22,1,.36,1)'});
};
if(rows.length){
  /* mouse and scroll share one position. A mouse that really moved onto the list leads, and keeps leading as
     rows slide under it. Otherwise the scroll leads, and only ever moves the way the page is moving. */
  const deep=matchMedia('(min-width:861px)'), rowAt=y=>rows.findIndex(li=>{const b=li.getBoundingClientRect(); return y>=b.top&&y<b.bottom});
  let held=false, mx=-1, my=-1, last=scrollY, due=false;
  addEventListener('pointermove',e=>{ if(e.pointerType!=='mouse'||(e.clientX===mx&&e.clientY===my))return; mx=e.clientX; my=e.clientY;
    const li=e.target.closest?.('.rows li'); held=!!li; if(li) pick(rows.indexOf(li)); },{passive:true});
  document.documentElement.addEventListener('mouseleave',()=>held=false);
  rows.forEach((li,i)=>li.addEventListener('focusin',()=>{ held=false; pick(i); }));
  addEventListener('scroll',()=>{ if(due||!deep.matches)return; due=true; requestAnimationFrame(()=>{ due=false;
    const d=scrollY-last; last=scrollY; if(!d)return;
    if(held){ const i=rowAt(my); if(i>=0) return pick(i); held=false; }
    const i=rowAt(innerHeight*.58); if(i>=0&&(d>0?i>cur:i<cur)) pick(i); }); },{passive:true});
  /* fetch and decode the pictures early, so a change never waits for the network */
  const ready=()=>{ if(deep.matches) pics.forEach(p=>{ p.loading='eager'; p.decode().catch(()=>{}); }); };
  document.readyState==='complete'?ready():addEventListener('load',ready);
}
const menu=$('.nav details');
addEventListener('keydown',e=>{ if(e.key==='Escape'&&menu.open){ menu.open=false; $('summary',menu).focus(); } });

/* enquiry form: the button a visitor came from picks the subject */
const form=$('#enquiry');
if(form){
  const type=form.elements.type, only=$$('[data-only]',form), status=$('.status',form), send=$('button',form);
  const show=()=>only.forEach(x=>{ x.hidden=!x.dataset.only.split(' ').includes(type.value); $$('input,select',x).forEach(i=>i.disabled=x.hidden); });
  const want=new URLSearchParams(location.search).get('type'); if([...type.options].some(o=>o.value===want)) type.value=want;
  show(); type.addEventListener('change',show);
  form.addEventListener('submit',async e=>{
    e.preventDefault(); status.className='status'; status.textContent='';
    const d=new FormData(form); if(d.get('website')) return;
    const subject=type.options[type.selectedIndex].text;
    if(form.dataset.endpoint){
      send.disabled=true; send.textContent='Sending…';
      try{
        d.delete('website'); d.set('type',subject); d.set('_subject',`Website enquiry: ${subject}`);
        const r=await fetch(form.dataset.endpoint,{method:'POST',body:d,headers:{Accept:'application/json'}}); if(!r.ok) throw 0;
        const done=$('#sent').content.firstElementChild.cloneNode(true); $('b',done).textContent=d.get('email');
        $('button',done).onclick=()=>{ done.replaceWith(form); form.elements.name.focus(); };
        form.reset(); show(); form.replaceWith(done); done.focus({preventScroll:true}); done.scrollIntoView({block:'center'});
      }catch{ status.classList.add('bad'); status.textContent=`Your enquiry could not be sent. Please try again, or write to ${form.dataset.email}.`; }
      send.disabled=false; send.textContent='Send enquiry';
    }else{
      const body=`${d.get('message')}\n\n${d.get('format')?`In person or virtual: ${d.get('format')}\n`:''}${d.get('event')?`Event: ${d.get('event')}\n`:''}From: ${d.get('name')}${d.get('organisation')?`, ${d.get('organisation')}`:''}\nEmail: ${d.get('email')}`;
      location.href=`mailto:${form.dataset.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
      status.textContent=`Your email app should open with your message ready to send. If it doesn’t, write to ${form.dataset.email}.`;
    }
  });
}

/* ---------- motion ---------- */
const root=document.documentElement, moving=root.classList.contains('anim');
if(moving){
  /* headings: each word rises out of its own mask */
  $$('h1,h2').forEach(h=>{
    if(h.closest('.split')){ h.classList.add('cut'); return; }
    h.setAttribute('aria-label',h.textContent.trim()); let n=0;
    const walk=document.createTreeWalker(h,NodeFilter.SHOW_TEXT), nodes=[]; while(walk.nextNode()) nodes.push(walk.currentNode);
    nodes.forEach(t=>{ const f=document.createDocumentFragment();
      t.data.split(/(\s+)/).forEach(w=>{ if(!w.trim()){ f.append(w); return; }
        const m=document.createElement('span'), i=document.createElement('i'); m.className='m'; m.ariaHidden='true'; i.textContent=w; i.style.setProperty('--i',n++); m.append(i); f.append(m); });
      t.replaceWith(f); });
    h.classList.add('cut'); h.dataset.see='';
  });
  /* photos unveil, lists arrive one after another */
  $$('main img').forEach(i=>{ if(!i.matches('.him,.far img,.window img,.stage img,.with img')){ i.classList.add('ph'); i.dataset.see=''; } });
  $$('.years,.rows,.reach ul,.ledger,.folds,.speak ul,.vals ul,.ask ul,.vids').forEach(l=>[...l.children].forEach((x,n)=>{ x.classList.add('up'); x.style.setProperty('--i',n%8); x.dataset.see=''; }));
  $$('.after figcaption,.dots,.words .link,.work p,.reach .lead p,.book>div>*,.scholar>div>*,.about-top .intro>*,.mission .large,.wide-top p,.coach .side>:not(h2),.speak .head p,.formats,.speak .btn,.bio p,.bio .btn,.scholar-top .body p,.orcid>*,.impact-top p,.inits p,.others p,.others .btn,.res-top p,.shelf article>div>:not(h2),.watch p,.watch .btn,.moments .sub,.invite>*,.ask>p,form>:not(h2),.reachme>div>:not(h1)').forEach(x=>{ if(x.closest('.up')||x.classList.contains('trap')) return; x.classList.add('up'); x.style.setProperty('--i',0); x.dataset.see=''; });
  $$('.bento figure').forEach((f,n)=>$('img',f)?.style.setProperty('--i',n%3));
  /* numbers count up */
  const count=b=>{ const m=b.textContent.match(/^(\D*)([\d,]+)(.*)$/); if(!m) return; const end=+m[2].replace(/,/g,''), t0=performance.now(), d=1700; b.setAttribute('aria-label',b.textContent);
    b.style.minWidth=b.offsetWidth+'px';
    const step=t=>{ const k=Math.min(1,(t-t0)/d), e=1-Math.pow(1-k,4); b.textContent=m[1]+Math.round(end*e).toLocaleString('en-GB')+m[3]; if(k<1) requestAnimationFrame(step); }; requestAnimationFrame(step); };
  const seen=new IntersectionObserver(es=>es.forEach(e=>{ if(!e.isIntersecting) return; const x=e.target; seen.unobserve(x);
    (x._show||[x]).forEach(y=>y.classList.add('in')); if(x.matches('.reach b')) count(x); }),{rootMargin:'0px 0px -9% 0px',threshold:.01});
  $$('[data-see],.reach b').forEach(x=>{ if(x.classList.contains('ph')){ const p=x.parentElement; (p._show??=[]).push(x); seen.observe(p); } else seen.observe(x); });
}
window.motionReady=true;

if(moving&&window.gsap&&window.ScrollTrigger){
  root.classList.add('js'); gsap.registerPlugin(ScrollTrigger); ScrollTrigger.config({ignoreMobileResize:true});
  if(window.Lenis){const l=new Lenis({anchors:true}); l.on('scroll',ScrollTrigger.update); gsap.ticker.add(t=>l.raf(t*1000)); gsap.ticker.lagSmoothing(0)}
  const scrub=(t,start,end)=>({trigger:t,start,end,scrub:true});
  const wide=matchMedia('(min-width:861px)').matches;
  /* split text into words or letters that light up with the scroll */
  const cut=(el,by)=>{ const s=el.textContent; el.setAttribute('aria-label',s); el.innerHTML=s.split(' ').map(w=>`<span aria-hidden="true" style="display:inline-block">${by==='letters'?[...w].map(c=>`<span class="w">${c}</span>`).join(''):`<span class="w">${w}</span>`}</span>`).join(' '); return $$('.w',el); };

  /* home: he sinks behind the page as the next section climbs over him */
  if($('.hero')){ gsap.to('.stand',{y:()=>innerHeight*.16,ease:'none',scrollTrigger:scrub('.hero','top top','bottom top')}); if(wide) gsap.to('.say,.who',{y:-130,opacity:0,ease:'none',scrollTrigger:scrub('.hero','top top','70% top')}); }
  const q=$('.read'); if(q) gsap.fromTo(cut(q),{opacity:.16},{opacity:1,stagger:.1,ease:'none',scrollTrigger:scrub(q,'top 80%','bottom 58%')});
  /* scars to strength: the picture opens between the words */
  if($('.split')) wide
    ? gsap.timeline({scrollTrigger:scrub('.split','top top','bottom bottom')}).fromTo('.window',{width:'0em'},{width:'3em',ease:'none'}).to({}, {duration:.25})
    : gsap.fromTo('.window img',{clipPath:'inset(50% 50% 50% 50%)',scale:1.5},{clipPath:'inset(0% 0% 0% 0%)',scale:1,ease:'none',scrollTrigger:scrub('.window','top 92%','top 30%')});
  /* his story lights up paragraph by paragraph, and the last line writes itself */
  $$('.essay .text p:not(.mark):not(.first)').forEach(p=>gsap.fromTo(p,{opacity:.2},{opacity:1,ease:'none',scrollTrigger:scrub(p,'top 86%','top 56%')}));
  const first=$('.essay .first'); if(first) gsap.fromTo(cut(first),{opacity:.16},{opacity:1,stagger:.1,ease:'none',scrollTrigger:scrub(first,'top 82%','bottom 55%')});
  const mark=$('.mark'); if(mark) gsap.fromTo(cut(mark,'letters'),{opacity:0,x:-6},{opacity:1,x:0,stagger:.12,ease:'none',scrollTrigger:scrub(mark,'top 84%','top 44%')});
  /* research interests come into focus one by one */
  $$('.topics li').forEach(li=>gsap.fromTo(li,{opacity:.14,x:wide?46:20},{opacity:1,x:0,ease:'none',scrollTrigger:scrub(li,'top 90%','top 62%')}));
  /* impact: the Geneva photo opens out to the full width */
  if($('.far')) gsap.fromTo('.far img',{clipPath:`inset(12% ${wide?26:14}% 12% ${wide?26:14}% round 6px)`,scale:1.18},{clipPath:'inset(0% 0% 0% 0% round 0px)',scale:1,ease:'none',scrollTrigger:scrub('.far','top 88%','top 12%')});
  /* big photos drift slightly slower than the page */
  $$('.shelf article>img,.book>img').forEach(i=>gsap.fromTo(i,{y:-26},{y:26,ease:'none',scrollTrigger:scrub(i.parentElement,'top bottom','bottom top')}));
  addEventListener('load',()=>ScrollTrigger.refresh());
}
