import { ctxFor, signIn, settle, shot, ACCOUNTS, BASE, done } from './h.mjs';
const out = {};
const T = (p, id) => p.locator(`[data-testid=${id}]`);
async function as(role, width, fn) {
  const ctx = await ctxFor(width); const p = await ctx.newPage();
  await signIn(p, ...ACCOUNTS[role]);
  try { await fn(p, width < 600 ? 'm' : 'd'); } finally { out[`errors-${role}-${width}`] = ctx.__errors; await ctx.close(); }
}
// 1. printer passes QC + last step in the UI
await as('printer', 1440, async (p, s) => {
  await p.goto(BASE + '/app/printer/jobs/2', { waitUntil: 'networkidle' }); await settle(p);
  await T(p, 'printer-resources').scrollIntoViewIfNeeded();
  await shot(p, `04-printer-resources-readable-${s}`);
  const boxes = p.locator('[data-testid=qc-checklist] input[type=checkbox]');
  for (let i = 0; i < 5; i++) await boxes.nth(i).check();
  await T(p, 'advance').click(); await settle(p, 2500);
  out.afterQc = await T(p, 'advance').textContent().catch(() => 'none');
  await T(p, 'advance').click(); await settle(p, 2500);
  out.dispatchFormShown = await T(p, 'printer-dispatch').count();
  out.totalAfterSteps = await T(p, 'printer-total').textContent();
  await shot(p, `05-printer-ready-dispatch-form-${s}`);
});
await as('printer', 390, async (p, s) => {
  await p.goto(BASE + '/app/printer/jobs/2', { waitUntil: 'networkidle' }); await settle(p);
  await shot(p, `05-printer-ready-dispatch-form-${s}`);
});
// 2/3. buyer + manager before dispatch
for (const w of [1440, 390]) {
  await as('buyer', w, async (p, s) => {
    await p.goto(BASE + '/app/buyer/orders/4', { waitUntil: 'networkidle' }); await settle(p);
    out[`buyerTimeline-${s}`] = await T(p, 'buyer-timeline').count();
    out[`buyerTotal-${s}`] = await T(p, 'buyer-total').textContent().catch(() => null);
    out[`buyerReceiptBeforeDispatch-${s}`] = await T(p, 'buyer-receipt').count();
    await shot(p, `06-buyer-7-stages-times-${s}`);
  });
  await as('manager', w, async (p, s) => {
    await p.goto(BASE + '/app/manager/jobs/4', { waitUntil: 'networkidle' }); await settle(p);
    out[`mgrTitle-${s}`] = await p.locator('h1').first().textContent();
    out[`mgrHandoverForm-${s}`] = await T(p, 'handover-dispatch').count();
    out[`mgrArtworkActions-${s}`] = await T(p, 'artwork-actions').count();
    await shot(p, `07-manager-job-ready-handover-${s}`);
    await p.goto(BASE + '/app/manager/jobs', { waitUntil: 'networkidle' }); await settle(p);
    out[`mgrListBoilerplate-${s}`] = (await p.content()).includes('has done the pricing for you');
    await shot(p, `08-manager-list-sections-${s}`);
  });
}
// 4. printer dispatches with a code
await as('printer', 1440, async (p, s) => {
  await p.goto(BASE + '/app/printer/jobs/2', { waitUntil: 'networkidle' }); await settle(p);
  await T(p, 'handover-input').fill('AB'); await T(p, 'handover-submit').click(); await settle(p, 500);
  out.shortCodeError = await T(p, 'handover-error').textContent();
  await T(p, 'printer-dispatch').screenshot({ path: '/home/user/printy_ui/qa/screenshots/batch3/09a-printer-code-too-short-d.png' });
  await T(p, 'handover-input').fill('K7Q-2MX'); await T(p, 'handover-submit').click(); await settle(p, 2500);
  out.dispatched = await T(p, 'printer-dispatched').textContent().catch(() => null);
  await shot(p, `09-printer-dispatched-${s}`);
});
// 5. buyer wrong then right code
await as('buyer', 390, async (p, s) => {
  await p.goto(BASE + '/app/buyer/orders/4', { waitUntil: 'networkidle' }); await settle(p);
  out.receiptShownM = await T(p, 'buyer-receipt').count();
  await shot(p, `10-buyer-received-form-${s}`);
});
await as('buyer', 1440, async (p, s) => {
  await p.goto(BASE + '/app/buyer/orders/4', { waitUntil: 'networkidle' }); await settle(p);
  await T(p, 'handover-input').fill('WRONG1'); await T(p, 'handover-submit').click(); await settle(p, 2000);
  out.wrongCode = await T(p, 'handover-error').textContent().catch(() => null);
  await shot(p, `11-buyer-wrong-code-${s}`);
  await T(p, 'handover-input').fill('k7q2mx'); await T(p, 'handover-submit').click(); await settle(p, 3000);
  out.receiptDone = await T(p, 'receipt-done').textContent().catch(() => null);
  out.buyerTotalDone = await T(p, 'buyer-total').textContent().catch(() => null);
  await shot(p, `12-buyer-job-complete-${s}`);
});
// 6. payouts + lists after completion
for (const w of [1440, 390]) {
  await as('printer', w, async (p, s) => {
    await p.goto(BASE + '/app/printer/jobs/2', { waitUntil: 'networkidle' }); await settle(p, 2000);
    out[`printerPayout-${s}`] = await T(p, 'payout-card').textContent().catch(() => null);
    await shot(p, `13-printer-payout-after-complete-${s}`);
  });
  await as('manager', w, async (p, s) => {
    await p.goto(BASE + '/app/manager/jobs/4', { waitUntil: 'networkidle' }); await settle(p, 2000);
    out[`mgrPayout-${s}`] = await T(p, 'payout-card').textContent().catch(() => null);
    await shot(p, `14-manager-payout-split-${s}`);
  });
  await as('buyer', w, async (p, s) => {
    await p.goto(BASE + '/app/buyer', { waitUntil: 'networkidle' }); await settle(p);
    await shot(p, `15-buyer-list-sections-${s}`);
  });
}
// 7. rates
for (const w of [1440, 390]) await as('printer', w, async (p, s) => {
  await p.goto(BASE + '/app/printer/rates', { waitUntil: 'networkidle' }); await settle(p, 2000);
  const single = T(p, 'rate-single');
  out[`rateStart-${s}`] = [await single.inputValue(), await T(p, 'example-total').textContent()];
  await single.fill('1e3'); await settle(p, 600);
  out[`rateBad-${s}`] = await T(p, 'example-status').textContent();
  await single.scrollIntoViewIfNeeded();
  await shot(p, `16-rates-invalid-price-${s}`);
  await single.fill('15'); await settle(p, 1500);
  out[`rate15-${s}`] = [await T(p, 'example-status').textContent(), await T(p, 'example-total').textContent()];
  await T(p, 'example-total').scrollIntoViewIfNeeded();
  await shot(p, `17-rates-live-example-${s}`);
  if (s === 'd') {
    const save = p.getByRole('button', { name: /Save/ });
    await save.click(); await settle(p, 2000);
    out.save1 = await p.getByText('Your prices are saved.').count();
    await single.fill('20'); await settle(p, 1000);
    await save.click(); await settle(p, 2000);
    out.save2 = await p.getByText('Your prices are saved.').count();
    out.conflict = await p.getByText('changed somewhere else').count();
    out.rateEnd = await T(p, 'example-total').textContent();
  }
});
console.log(JSON.stringify(out, null, 1));
await done();
