import { ctx, page, step, result, settle, shot, text, main, done, save, overflow, BASE } from './lib.mjs';
const c = await ctx('C', 'buyer', { width: 390, state: 'buyer' }); const p = await page(c);
step(c, 'C6', 'buyer desk lists the quote; open it');
await p.goto(BASE + '/app/buyer', { waitUntil: 'networkidle' }); await settle(p, 3000);
const desk = await main(p, 900);
await p.locator('main a').filter({ hasText: /QR-20261205-0006|Business card/i }).first().click(); await settle(p, 3500);
await shot(p, 'C6-order', true);
result(c, /4,627/.test(await main(p, 4000)), `desk: ${desk.slice(0, 300)} || ${p.url().replace(BASE, '')} | overflow=${await overflow(p)} | ${await main(p, 2500)} | buttons=${JSON.stringify(await p.locator('main button').allInnerTexts())}`);
await save(c, 'buyer'); await c.close(); await done();
