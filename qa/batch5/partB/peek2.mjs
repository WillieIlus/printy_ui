import { ctx, page, settle, main, done, BASE } from './lib.mjs';
const [, , state, path, width = '1440'] = process.argv;
const c = await ctx('peek', state, { width: Number(width), state }); const p = await page(c);
await p.goto(BASE + path, { waitUntil: 'networkidle' }); await settle(p, 3000);
console.log((await main(p, 3500))); console.log(JSON.stringify(await p.locator('main button').allInnerTexts()));
await c.close(); await done();
