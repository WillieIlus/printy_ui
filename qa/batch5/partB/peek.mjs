import { ctx, page, settle, main, done, BASE } from './lib.mjs';
const [, , state, path, width = '1440'] = process.argv;
const c = await ctx('peek', state, { width: Number(width), state }); const p = await page(c);
await p.goto(BASE + path, { waitUntil: 'networkidle' }); await settle(p, 3000);
console.log(await p.evaluate(() => { const b = document.querySelector('[data-testid=advance]'); let el = b; for (let i = 0; i < 4 && el; i++) el = el.parentElement; return el ? el.innerText.replace(/\s+/g, ' ') + '\n---\n' + el.outerHTML.replace(/class="[^"]*"/g, '').slice(0, 2500) : 'no advance button'; }));
await c.close(); await done();
