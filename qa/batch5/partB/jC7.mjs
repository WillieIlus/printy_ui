import { ctx, page, step, result, settle, shot, text, main, done, save, overflow, BASE } from './lib.mjs';
const c = await ctx('C', 'buyer', { width: 390, state: 'buyer' }); const p = await page(c);
step(c, 'C10', 'buyer desk: job is out for delivery, open it');
await p.goto(BASE + '/app/buyer', { waitUntil: 'networkidle' }); await settle(p, 3000);
const desk = await main(p, 1200);
await p.locator('main a').filter({ hasText: /QR-20261205-0006|business card/i }).first().click(); await settle(p, 3500);
await shot(p, 'C10-job', true);
result(c, /handover|code|arriv|deliver/i.test(await main(p, 3000)), `desk: ${desk.slice(150, 700)} || ${p.url().replace(BASE, '')} overflow=${await overflow(p)} | ${await main(p, 2000)} | buttons=${JSON.stringify(await p.locator('main button').allInnerTexts())}`);
await c.close(); await done();
