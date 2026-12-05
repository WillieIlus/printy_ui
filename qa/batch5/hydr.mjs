import { ctxFor, signIn, settle, ACCOUNTS, BASE, done } from './h.mjs';
const res = {};
for (const who of ['out', 'buyer', 'manager', 'printer']) {
  const ctx = await ctxFor(1440); const p = await ctx.newPage();
  const warns = []; p.on('console', m => { if (/hydrat|mismatch/i.test(m.text())) warns.push(m.text().slice(0, 300)); });
  if (who !== 'out') await signIn(p, ...ACCOUNTS[who]);
  const paths = who === 'out' ? ['/', '/sign-in', '/sign-up', '/terms', '/help', '/track'] : who === 'buyer' ? ['/', '/app/buyer', '/app/buyer/new', '/app/buyer/orders/3', '/terms'] : who === 'manager' ? ['/app/manager', '/app/manager/quotes', '/app/manager/jobs/3', '/app/manager/setup'] : ['/app/printer', '/app/printer/jobs/3', '/app/printer/rates', '/app/printer/shop'];
  for (const path of paths) { warns.length = 0; await p.goto(BASE + path, { waitUntil: 'networkidle' }); await settle(p, 1200); res[who + ' ' + path] = [...warns]; }
  await ctx.close();
}
for (const [k, v] of Object.entries(res)) console.log(k, v.length ? v.join(' || ').slice(0, 600) : 'clean');
await done();
