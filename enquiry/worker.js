// Receives the contact form on nereusmensahgyasi.com and emails it to the booking inbox. Nothing is stored.
const SITE = 'https://nereusmensahgyasi.com', FROM = 'website@nereusmensahgyasi.com';
// must match TYPES in ../src/build.mjs
const SUBJECTS = ['Speaking & Training', 'Coaching & Mentorship', 'Research Collaboration', 'Partnership', 'Media & Interviews', 'Other'];

const reply = (status, ok) => new Response(JSON.stringify({ ok }), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
const line = (v, max) => String(v ?? '').replace(/[\r\n\t\0]+/g, ' ').trim().slice(0, max);

export default {
  async fetch(request, env) {
    if (request.method !== 'POST') return reply(405, false);
    if (request.headers.get('origin') !== SITE) return reply(403, false);
    if (Number(request.headers.get('content-length') || 0) > 50000) return reply(413, false);
    const { success } = await env.LIMIT.limit({ key: request.headers.get('cf-connecting-ip') || 'unknown' });
    if (!success) return reply(429, false);

    let d;
    try { d = await request.formData(); } catch { return reply(400, false); }
    if (d.get('website')) return reply(200, true); // a robot filled the hidden box: say thanks, send nothing

    const name = line(d.get('name'), 120), email = line(d.get('email'), 200), type = line(d.get('type'), 80);
    const organisation = line(d.get('organisation'), 160), event = line(d.get('event'), 300), format = line(d.get('format'), 40);
    const message = String(d.get('message') ?? '').replace(/\r\n?/g, '\n').trim().slice(0, 8000);
    if (!name || !message || !SUBJECTS.includes(type) || !/^[^\s@<>,;"]+@[^\s@<>,;"]+\.[^\s@<>,;"]+$/.test(email)) return reply(400, false);

    const text = [`Name: ${name}`, `Email: ${email}`, organisation ? `Organisation: ${organisation}` : null, `About: ${type}`, format ? `In person or virtual: ${format}` : null, event ? `Event: ${event}` : null,
      '', message, '', '--', 'Sent from the contact form on nereusmensahgyasi.com. Press Reply to answer them.'].filter((x) => x !== null).join('\n');
    try {
      await env.EMAIL.send({ to: env.INBOX, from: { email: FROM, name: 'Nereus website' }, replyTo: { email, name }, subject: `${type}: ${name}`, text });
      return reply(200, true);
    } catch (e) {
      console.error('enquiry not sent', e.code, e.message);
      return reply(502, false);
    }
  },
};
