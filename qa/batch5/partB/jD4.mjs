import { ctx, page, step, result, settle, shot, text, main, done, save, overflow, BASE } from './lib.mjs';
const c = await ctx('D', 'manager', { width: 1440, state: 'manager' }); const p = await page(c);
step(c, 'D9', 'manager jobs list shows the paid job');
await p.goto(BASE + '/app/manager/jobs', { waitUntil: 'networkidle' }); await settle(p, 3000);
const list = await main(p, 1500);
const link = p.locator('main a').filter({ hasText: /QR-20261205-0006|Business card|Amani/i }).first();
const n = await link.count();
result(c, n > 0, list);
if (n) { await link.click(); await settle(p, 3500); }
step(c, 'D10', 'job card: stage, owner, actions');
await shot(p, 'D10-job', true);
result(c, null, `${p.url().replace(BASE, '')} | ${await main(p, 3000)} | buttons=${JSON.stringify(await p.locator('main button').allInnerTexts())}`);
await c.close(); await done();
