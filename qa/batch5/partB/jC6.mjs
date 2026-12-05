import { ctx, page, step, result, settle, shot, text, main, done, save, overflow, BASE } from './lib.mjs';
import { execSync } from 'node:child_process';
const c = await ctx('C', 'buyer', { width: 390, state: 'buyer' }); const p = await page(c);
await p.goto(BASE + '/app/buyer/orders/6?type=request', { waitUntil: 'networkidle' }); await settle(p, 3000);
step(c, 'C9', 'stub M-Pesa success callback; buyer page updates by itself');
const before = (await main(p, 3000)).match(/(Waiting for your PIN|Pay with M-Pesa|Paid|payment)[^.]{0,80}/i)?.[0];
const cb = execSync(`cd /home/user/qa/fix2 && python3 -c "from api import callback; print(callback('TEST-CR-10', 0, 4627, 'B5QA4627'))"`).toString().trim();
let after = ''; for (let i = 0; i < 12; i++) { await p.waitForTimeout(2500); after = await main(p, 3000); if (/paid|payment received|confirmed/i.test(after) && !/Waiting for your PIN/.test(after)) break; }
await shot(p, 'C9-paid', true);
result(c, /paid|received|confirmed/i.test(after) && !/Waiting for your PIN/.test(after), `before="${before}" callback=${cb} | after(no reload): ${after.slice(0, 1200)}`);
await save(c, 'buyer'); await c.close(); await done();
