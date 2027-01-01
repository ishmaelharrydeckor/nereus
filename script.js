const $=(s,r=document)=>r.querySelector(s), $$=(s,r=document)=>[...r.querySelectorAll(s)];

/* hero: fit the name, lay a white copy over him, and set one Braille cell under each letter */
const DOTS={a:'1',b:'12',c:'14',d:'145',e:'15',f:'124',g:'1245',h:'125',i:'24',j:'245',k:'13',l:'123',m:'134',n:'1345',o:'135',p:'1234',q:'12345',r:'1235',s:'234',t:'2345',u:'136',v:'1236',w:'2456',x:'1346',y:'13456',z:'1356'};
const cell=l=>{let c='';for(let d=1;d<=6;d++){const x=d<4?0:10,y=((d-1)%3)*10;c+=`<circle cx="${x+4}" cy="${y+4}" r="3.5" class="${DOTS[l].includes(d)?'':'off'}"/>`}return `<svg viewBox="0 0 18 28">${c}</svg>`};
const name=$('.name span'), photo=$('.him'), over=$('.over'), stand=$('.stand'), br=$('.braille');
function fit(){
  const box=name.parentElement;
  name.style.fontSize='100px';
  let s=100*box.clientWidth/name.getBoundingClientRect().width; name.style.fontSize=s+'px';
  s*=box.clientWidth/name.getBoundingClientRect().width; name.style.fontSize=s+'px';
  const o=stand.getBoundingClientRect(), p=photo.getBoundingClientRect(), b=box.getBoundingClientRect(), cs=getComputedStyle(name), c=over.firstElementChild;
  const url=`url("${photo.dataset.mask||photo.src}")`;
  Object.assign(over.style,{left:p.left-o.left+'px',top:p.top-o.top+'px',width:p.width+'px',height:p.height+'px',maskImage:url,webkitMaskImage:url});
  Object.assign(c.style,{left:b.left+name.offsetLeft-p.left+'px',top:b.top+name.offsetTop-p.top+'px',fontSize:cs.fontSize,fontWeight:cs.fontWeight,letterSpacing:cs.letterSpacing,lineHeight:cs.lineHeight});
  const t=name.firstChild, r=document.createRange(); br.innerHTML='';
  const bl=br.getBoundingClientRect().left;
  [...t.data].forEach((ch,i)=>{ if(!DOTS[ch.toLowerCase()])return; r.setStart(t,i); r.setEnd(t,i+1); const q=r.getBoundingClientRect(), x=(q.left+q.right)/2;
    br.insertAdjacentHTML('beforeend',cell(ch.toLowerCase())); const g=br.lastElementChild; g.style.left=x-bl+'px';
    /* his body is solid between these fractions of the photo at this height */
    if(x>p.left+p.width*.06&&x<p.left+p.width*.84) g.classList.add('over-him'); });
}
if(name){ fit(); document.fonts.ready.then(fit); addEventListener('load',fit); photo.addEventListener('load',fit); new ResizeObserver(fit).observe(stand); }

/* what I do: the picture follows the row */
const rows=$$('.rows li'), pics=$$('.stage img');
rows.forEach((li,i)=>['mouseenter','focusin'].forEach(e=>li.addEventListener(e,()=>{rows.forEach((x,n)=>x.classList.toggle('on',n===i));pics.forEach((x,n)=>x.classList.toggle('on',n===i))})));
const menu=$('.nav details');
addEventListener('keydown',e=>{ if(e.key==='Escape'&&menu.open){ menu.open=false; $('summary',menu).focus(); } });

/* enquiry form: the button a visitor came from picks the subject */
const form=$('#enquiry');
if(form){
  const type=form.elements.type, only=$$('[data-only]',form), status=$('.status',form), send=$('button',form);
  const show=()=>only.forEach(x=>x.hidden=x.dataset.only!==type.value);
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
        form.reset(); show(); status.textContent='Thank you for reaching out. Your enquiry has been received.';
      }catch{ status.classList.add('bad'); status.textContent='Your enquiry could not be sent. Please check your information and try again.'; }
      send.disabled=false; send.textContent='Send enquiry';
    }else{
      const body=`${d.get('message')}\n\n${d.get('event')?`Event: ${d.get('event')}\n`:''}From: ${d.get('name')}${d.get('organisation')?`, ${d.get('organisation')}`:''}\nEmail: ${d.get('email')}`;
      location.href=`mailto:${form.dataset.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
      status.textContent=`Your email app should open with your message ready to send. If it doesn’t, write to ${form.dataset.email}.`;
    }
  });
}

if(window.gsap&&window.ScrollTrigger&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
  document.documentElement.classList.add('js'); gsap.registerPlugin(ScrollTrigger);
  if(window.Lenis){const l=new Lenis({anchors:true}); l.on('scroll',ScrollTrigger.update); gsap.ticker.add(t=>l.raf(t*1000)); gsap.ticker.lagSmoothing(0)}
  /* his words light up as they are read */
  const q=$('.read'); if(q){ q.setAttribute('aria-label',q.textContent); q.innerHTML=q.textContent.split(' ').map(w=>`<span class="w" aria-hidden="true">${w}</span>`).join(' ');
  gsap.fromTo('.words .w',{opacity:.2},{opacity:1,stagger:.1,ease:'none',scrollTrigger:{trigger:q,start:'top 78%',end:'bottom 62%',scrub:true}}); }
  if($('.split')) gsap.matchMedia().add('(min-width:861px)',()=>{gsap.timeline({scrollTrigger:{trigger:'.split',start:'top top',end:'bottom bottom',scrub:true}}).fromTo('.window',{width:'0em'},{width:'3em',ease:'none'}).to({}, {duration:.25})});
}
