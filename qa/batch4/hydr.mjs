import { ctxFor, signIn, settle, ACCOUNTS, BASE, done } from './h.mjs';
const ctx = await ctxFor(1440); const p = await ctx.newPage();
const warns = [];
p.on('console', m => { if (/hydrat|mismatch/i.test(m.text())) warns.push(m.type() + ': ' + m.text().slice(0, 700)); });
await signIn(p, ...ACCOUNTS.buyer);
for (const path of ['/help', '/track', '/track?code=QR-20261204-0004']) {
  warns.length = 0;
  await p.goto(BASE + path, { waitUntil: 'networkidle' }); await settle(p, 1500);
  console.log('==', path); for (const w of warns) console.log(w);
}
await done();
