import { ctx, page, step, result, settle, shot, text, main, done, save, overflow, BASE } from './lib.mjs';
const c = await ctx('E', 'printer', { width: 1440, state: 'printer' }); const p = await page(c);
step(c, 'E4', 'rates: one side 20, Next day, Save & go live (double-click)');
await p.goto(BASE + '/app/printer/rates', { waitUntil: 'networkidle' }); await settle(p, 3000);
const one = p.locator('label', { hasText: /ONE SIDE/i }).locator('input').first();
await one.fill(''); await one.pressSequentially('20', { delay: 50 }); await settle(p, 800);
await p.getByRole('button', { name: /Next day/ }).click(); await settle(p, 500);
const posts = []; p.on('request', r => { if (['POST', 'PUT', 'PATCH'].includes(r.method()) && r.url().includes('/api/')) posts.push(r.method() + ' ' + r.url().replace(/^https?:\/\/[^/]+/, '')); });
await p.getByRole('button', { name: /Save & go live/ }).last().dblclick(); await settle(p, 4000);
await shot(p, 'E4-after-golive', true);
const t = await main(p, 1500);
result(c, /live|visible/i.test(t) && !/isn't visible/i.test(t), `writes=${posts.length}: ${posts.join(', ')} | ${t.slice(0, 600)}`);
step(c, 'E5', 'printer dashboard after go-live');
await p.goto(BASE + '/app/printer', { waitUntil: 'networkidle' }); await settle(p, 2500);
await shot(p, 'E5-printer-home', true);
result(c, null, `${p.url().replace(BASE, '')} | ${await main(p, 700)}`);
await save(c, 'printer');
await c.close();
for (const path of ['/app/printer', '/app/printer/rates', '/app/printer/shop']) {
  const m = await ctx('E', 'printer', { width: 390, state: 'printer' }); const q = await page(m);
  step(m, 'E6', `mobile ${path}`); await q.goto(BASE + path, { waitUntil: 'networkidle' }); await settle(q, 2500);
  await shot(q, `E6-${path.replace(/\//g, '_')}`, false);
  result(m, (await overflow(q)) <= 0, `overflow=${await overflow(q)}`); await m.close();
}
await done();
