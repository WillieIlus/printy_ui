import { ctxFor, settle, BASE, done, SHOTS } from './h.mjs';
for (const width of [1440, 390]) {
  const ctx = await ctxFor(width); const p = await ctx.newPage();
  await p.goto(BASE + '/', { waitUntil: 'networkidle' }); await settle(p, 2000);
  const s = width === 390 ? 'm' : 'd';
  await p.screenshot({ path: `${SHOTS}/sec-top-${s}.png` });
  const price = p.locator('#price'); if (await price.count()) { await price.scrollIntoViewIfNeeded(); await price.screenshot({ path: `${SHOTS}/sec-price-${s}.png` }); }
  const mg = p.locator('section', { hasText: 'Verified managers' }).last(); if (await mg.count()) await mg.screenshot({ path: `${SHOTS}/sec-managers-${s}.png` });
  console.log(s, await p.evaluate(() => [...document.querySelectorAll('section')].map(x => (x.id || '') + ':' + x.innerText.replace(/\s+/g, ' ').slice(0, 300))));
  await ctx.close();
}
await done();
