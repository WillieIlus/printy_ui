import { ctx, page, step, result, settle, shot, text, main, done, save, overflow, BASE } from './lib.mjs';
const c = await ctx('C', 'buyer', { width: 390, state: 'buyer' }); const p = await page(c);
step(c, 'C3', 'new quote page: manager section + request button');
await p.goto(BASE + '/app/buyer/new', { waitUntil: 'networkidle' }); await settle(p, 3500);
const t = await main(p, 4000);
result(c, null, `overflow=${await overflow(p)} | ${t.slice(t.indexOf('Choose your manager'), t.indexOf('Choose your manager') + 900)} | buttons=${JSON.stringify((await p.locator('main button').allInnerTexts()).filter(b => !/^\d|Standard|Premium|Executive|sided|lamination|Square|Round|x 55|Business|Flyers|Label|Letter|Booklets|Large/.test(b)).slice(0, 20))}`);
await shot(p, 'C3-new', true);
await c.close(); await done();
