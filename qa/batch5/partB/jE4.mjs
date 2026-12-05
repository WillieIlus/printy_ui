import { ctx, page, step, result, settle, shot, text, main, done, save, overflow, BASE } from './lib.mjs';
const c = await ctx('E', 'printer', { width: 1440, state: 'printer' }); const p = await page(c);
step(c, 'E7', 'printer desk shows the dispatched job');
await p.goto(BASE + '/app/printer', { waitUntil: 'networkidle' }); await settle(p, 3000);
const desk = await main(p, 1200);
const link = p.locator('main a').filter({ hasText: /QR-20261205-0006|business card/i }).first();
result(c, (await link.count()) > 0, desk);
if (await link.count()) { await link.click(); await settle(p, 3500); }
step(c, 'E8', 'printer job page');
await shot(p, 'E8-printer-job', true);
result(c, null, `${p.url().replace(BASE, '')} | ${await main(p, 3000)} | buttons=${JSON.stringify(await p.locator('main button').allInnerTexts())}`);
await c.close(); await done();
