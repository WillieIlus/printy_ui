import { ctxFor, signIn, settle, shot, ACCOUNTS, BASE, done } from './h.mjs';
const out = {};
for (const w of [1440, 390]) {
  const s = w < 600 ? 'm' : 'd';
  for (const [role, url, name] of [['buyer', '/app/buyer', '15-buyer-list-sections'], ['buyer', '/app/buyer/orders/4', '12-buyer-job-complete'], ['manager', '/app/manager/jobs/4', '14-manager-payout-split']]) {
    const ctx = await ctxFor(w); const p = await ctx.newPage();
    await signIn(p, ...ACCOUNTS[role]);
    await p.goto(BASE + url, { waitUntil: 'networkidle' }); await settle(p, 1800);
    out[`${name}-${s}`] = { boiler: (await p.locator('main, body').first().innerText()).includes('has done the pricing'), titles: await p.locator('[data-testid=job-row-title], h1').allTextContents(), errors: ctx.__errors };
    await shot(p, `${name}-${s}`); await ctx.close();
  }
}
console.log(JSON.stringify(out, null, 1)); await done();
