// node test.mjs
import assert from 'node:assert/strict';
import w from './worker.js';
let sent = [], ok = true, boom = false;
const env = { INBOX: 'in@box.test', LIMIT: { limit: async () => ({ success: ok }) }, EMAIL: { send: async (m) => { if (boom) throw Object.assign(new Error('x'), { code: 'E' }); sent.push(m); } } };
const good = { name: 'Ama Test', email: 'ama@example.com', organisation: '', type: 'Speaking & Training', event: '', message: 'Hello\nthere' };
const go = async (o = {}, origin = 'https://nereusmensahgyasi.com', method = 'POST') => { sent = []; const b = new FormData(); for (const [k, v] of Object.entries({ ...good, ...o })) b.set(k, v);
  return (await w.fetch(new Request('https://nereusmensahgyasi.com/api/enquiry', { method, headers: { origin }, ...(method === 'POST' ? { body: b } : {}) }), env)).status; };
assert.equal(await go(), 200); assert.equal(sent[0].to, 'in@box.test'); assert.deepEqual(sent[0].replyTo, { email: 'ama@example.com', name: 'Ama Test' }); assert.match(sent[0].text, /Hello\nthere/); assert.doesNotMatch(sent[0].text, /Organisation|Event|null|In person/);
assert.equal(await go({ format: 'Virtual' }), 200); assert.match(sent[0].text, /In person or virtual: Virtual/);
assert.equal(await go({ name: 'A\r\nBcc: x@y.z' }), 200); assert.doesNotMatch(sent[0].subject, /[\r\n]/);
for (const bad of [{ name: '' }, { message: ' ' }, { email: 'nope' }, { email: 'a@b.c,d@e.f' }, { type: 'Hacked' }]) { assert.equal(await go(bad), 400); assert.equal(sent.length, 0); }
assert.equal(await go({ website: 'spam' }), 200); assert.equal(sent.length, 0);
assert.equal(await go({}, 'https://evil.test'), 403); assert.equal(await go({}, undefined, 'GET'), 405);
ok = false; assert.equal(await go(), 429); ok = true; boom = true; console.error = () => {}; assert.equal(await go(), 502);
console.log('all form checks pass');
