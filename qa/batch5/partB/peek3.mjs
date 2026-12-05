import { ctx, page, settle, done, BASE } from './lib.mjs';
const c = await ctx('peek', 'buyer', { width: 390, state: 'buyer' }); const p = await page(c);
await p.goto(BASE + '/app/buyer/orders/5', { waitUntil: 'networkidle' }); await settle(p, 3000);
console.log(await p.evaluate(() => [...document.querySelectorAll('main input')].map(i => `${i.type}|${i.placeholder}|${i.getAttribute('data-testid')}|${i.getAttribute('aria-label')}|${i.offsetParent ? 'vis' : 'hid'}`).join('\n')));
await c.close(); await done();
