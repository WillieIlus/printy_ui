import { ctx, page, step, result, settle, shot, text, main, done, save, overflow, BASE } from './lib.mjs';
const c = await ctx('D', 'manager', { width: 1440, state: 'manager' }); const p = await page(c);
await p.goto(BASE + '/app/manager/jobs/5', { waitUntil: 'networkidle' }); await settle(p, 3500);
step(c, 'D11', 'dispatch to Mwangi Print Hub (double-click)');
const shopSel = p.locator('main select').first();
if (await shopSel.count()) { const opts = await shopSel.locator('option').allInnerTexts(); await shopSel.selectOption({ label: opts.find(o => /Mwangi/.test(o)) }); }
else await p.locator('main').getByText('Mwangi Print Hub', { exact: true }).first().click();
const posts = []; p.on('request', r => { if (r.method() === 'POST' && r.url().includes('/api/')) posts.push(r.url().replace(/^https?:\/\/[^/]+/, '')); });
await p.getByRole('button', { name: 'Dispatch job' }).dblclick(); await settle(p, 4500);
await shot(p, 'D11-dispatched', true);
const t = await main(p, 2500);
result(c, posts.length === 1 && /Mwangi/.test(t), `POSTs=${JSON.stringify(posts)} | ${t.slice(0, 900)} | buttons=${JSON.stringify(await p.locator('main button').allInnerTexts())}`);
await c.close(); await done();
