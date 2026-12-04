import { ctxFor, signIn, settle, shot, ACCOUNTS, BASE, done } from './h.mjs';
const log = (...a) => console.log(...a);
const out = {};
for (const width of [1440, 390]) {
  const sfx = width < 600 ? 'm' : 'd';
  const ctx = await ctxFor(width); const p = await ctx.newPage();
  await signIn(p, ...ACCOUNTS.printer);
  await p.goto(BASE + '/app/printer', { waitUntil: 'networkidle' }); await settle(p);
  out[`sections-${sfx}`] = await p.locator('section[data-section]').evaluateAll(els => els.map(e => e.getAttribute('data-section')));
  out[`rowtitles-${sfx}`] = await p.locator('[data-testid=job-row-title]').allTextContents();
  await shot(p, `01-printer-list-sections-${sfx}`);
  await p.goto(BASE + '/app/printer/jobs/2', { waitUntil: 'networkidle' }); await settle(p);
  out[`title-${sfx}`] = await p.locator('[data-testid=job-title]').textContent();
  out[`qcproof-${sfx}`] = await p.locator('[data-testid=qc-proof]').textContent();
  out[`advanceDisabled-${sfx}`] = await p.locator('[data-testid=advance]').isDisabled();
  out[`dispatchVisible-${sfx}`] = await p.locator('[data-testid=printer-dispatch]').count();
  if (sfx === 'd') {
    // tick all five, reload: ticks must survive
    const boxes = p.locator('[data-testid=qc-checklist] input[type=checkbox]');
    for (let i = 0; i < 5; i++) await boxes.nth(i).check();
    await p.reload({ waitUntil: 'networkidle' }); await settle(p);
    out.ticksAfterReload = await p.locator('[data-testid=qc-checklist] input[type=checkbox]').evaluateAll(els => els.map(e => e.checked));
    out.advanceDisabledNoProof = await p.locator('[data-testid=advance]').isDisabled();
    out.reasonNoProof = await p.getByText('Upload a production proof before passing QC.').count();
    await shot(p, `02-printer-qc-ticked-no-proof-${sfx}`);
    // upload a proof in the UI
    await p.locator('input[type=file]').last().setInputFiles('/home/user/qa/fix3/proof.png');
    await p.getByRole('button', { name: 'Upload proof' }).click();
    await settle(p, 2500);
    out.proofAfterUpload = await p.locator('[data-testid=proof-status]').textContent();
    out.advanceDisabledWithProof = await p.locator('[data-testid=advance]').isDisabled();
    await shot(p, `03-printer-qc-proof-uploaded-${sfx}`);
  } else {
    await shot(p, `02-printer-qc-ticked-no-proof-${sfx}`);
  }
  out[`errors-${sfx}`] = ctx.__errors;
  await ctx.close();
}
log(JSON.stringify(out, null, 1));
await done();
