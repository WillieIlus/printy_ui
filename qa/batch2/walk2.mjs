// Batch-2 walkthrough: buyer request → manager prepare/send → revise → buyer ack/accept → artwork → pay (stub) → receipt.
// Screenshots at 1440 (-d) and 390 (-m) into printy_ui/qa/screenshots/batch2.
import { execFileSync } from 'node:child_process';
import { BASE, ctxFor, signIn, settle, shot, done, ACCOUNTS } from './h.mjs';

const log = (...a) => console.log('[walk]', ...a);
const py = (code) => execFileSync('python3', ['-c', 'import json\nfrom api import call, callback\n' + code], { cwd: '/home/user/qa/fix2' }).toString().trim();

const ctx = { bd: await ctxFor(1440), bm: await ctxFor(390), md: await ctxFor(1440), mm: await ctxFor(390) };
const pg = {};
for (const [k, c] of Object.entries(ctx)) { pg[k] = await c.newPage(); await signIn(pg[k], ...(k[0] === 'b' ? ACCOUNTS.buyer : ACCOUNTS.manager)); }
async function both(role, path, name, before) {
  for (const s of ['d', 'm']) {
    const p = pg[role + s];
    await p.goto(BASE + path, { waitUntil: 'networkidle' }); await settle(p, 1500);
    if (before) await before(p, s);
    await shot(p, `${name}-${s}`);
  }
}
const text = async (p, sel) => (await p.locator(sel).first().textContent().catch(() => null))?.replace(/\s+/g, ' ').trim();

try {
  const RESUME = Number(process.env.RID || 0);
  const b = pg.bd, m = pg.md;
  let rid = RESUME;
  if (!RESUME) {
  // ---- 1. Buyer: request form (speed picker, artwork, deliver to) ----
  await b.goto(BASE + '/app/buyer/new', { waitUntil: 'networkidle' }); await settle(b, 2500);
  const speed = b.locator('[aria-labelledby="calculator-speed-heading"] button');
  log('speed buttons', await speed.allTextContents().then(t => t.map(x => x.replace(/\s+/g, ' ').trim())));
  if (await speed.count()) {
    await speed.last().click(); await settle(b, 1500); const fastest = await text(b, '[data-testid="price-speed"]');
    await speed.first().click(); await settle(b, 1500); const standard = await text(b, '[data-testid="price-speed"]');
    log('BUG-012 live: fastest', fastest, '| back to standard', standard);
  }
  await b.locator('[data-testid="deliver-to"]').fill('Westlands, Sarit Centre gate B, 0712345678');
  const otieno = b.locator('button:has-text("Otieno")').first();
  if (await otieno.count()) await otieno.click(); else log('Otieno not listed; Printy assigns');
  // BUG-024: a wrong file type is refused before upload
  await b.locator('[data-testid="artwork-file"]').setInputFiles('/home/user/qa/files/notes.txt');
  log('BUG-024 live:', await text(b, 'p[role="alert"]'));
  await shot(b, '01-buyer-request-form-d');
  await pg.bm.goto(BASE + '/app/buyer/new', { waitUntil: 'networkidle' }); await settle(pg.bm, 2500);
  await pg.bm.locator('[data-testid="deliver-to"]').fill('Westlands, Sarit Centre gate B, 0712345678');
  await shot(pg.bm, '01-buyer-request-form-m');
  await b.getByRole('button', { name: 'Request quote' }).click();
  await b.getByText('Quotation requested.').waitFor({ timeout: 30000 });
  const href = await b.getByRole('link', { name: 'Open this quote' }).getAttribute('href');
  rid = Number(href.match(/orders\/(\d+)/)[1]);
  log('request', rid, await text(b, 'p.tabular-nums'));

  }
  const buyerPath = `/app/buyer/orders/${rid}?type=request`, mgrPath = `/app/manager/quotes/${rid}`;
  if (!RESUME) {
  // ---- 2. Buyer waits for a price ----
  await both('b', buyerPath, '02-buyer-awaiting-quote');
  log('buyer delivery shown:', await text(pg.bd, 'text=Westlands'));

  // ---- 3. Manager prepares with the mini calculator, sends (double-click) ----
  await m.goto(BASE + mgrPath, { waitUntil: 'networkidle' }); await settle(m, 2000);
  log('manager send reason before prep:', await text(m, '[data-testid="send-reason"]'));
  log('manager deliver-to:', await text(m, '[data-testid="manager-deliver-to"]'));
  await m.getByRole('button', { name: 'Find printer options' }).click(); await settle(m, 2500);
  await m.locator('button:has-text("Kamau")').first().click(); await settle(m, 2500);
  await m.locator('[data-testid="margin-input"]').fill('50'); await settle(m, 2500);
  log('math 50%:', await text(m, '[data-testid="quote-math"]'));
  await shot(m, '03-manager-mini-calculator-d');
  await m.locator('[data-testid="prepare-quote"]').click(); await settle(m, 2500);
  const sendReqs = []; m.on('request', r => { if (r.url().includes('send-to-client') || r.url().includes('send-quote') || r.url().includes('/send/')) sendReqs.push(r.url()); });
  await m.locator('[data-testid="send-quote"]').dblclick(); await settle(m, 3000);
  log('send requests after double-click:', sendReqs.length);
  log('sent card:', await text(m, '[data-testid="sent-quote"]'));
  await both('m', mgrPath, '04-manager-sent-locked');

  // ---- 4. Buyer sees the quote, artwork step, accept gate ----
  await both('b', buyerPath, '05-buyer-quote-received');
  log('accept reason:', await text(pg.bd, '[data-testid="accept-reason"]'), '| artwork:', await text(pg.bd, '[data-testid="artwork-status"]'));
  await b.goto(BASE + buyerPath, { waitUntil: 'networkidle' }); await settle(b, 1500);
  await b.locator('[data-testid="quote-artwork-file"]').setInputFiles('/home/user/qa/files/business-card-front.pdf');
  await b.locator('[data-testid="quote-artwork-upload"]').click(); await settle(b, 3000);
  log('artwork after upload:', await text(b, '[data-testid="artwork-status"]'));
  await shot(b, '06-buyer-artwork-uploaded-d');

  // ---- 5. Manager revises to 60% and approves the artwork ----
  await m.goto(BASE + mgrPath, { waitUntil: 'networkidle' }); await settle(m, 2000);
  await m.locator('[data-testid="artwork-approve"]').first().click(); await settle(m, 2500);
  log('manager artwork:', await text(m, '[data-testid="artwork-approved"]'));
  await m.locator('[data-testid="revise-quote"]').click(); await settle(m, 1500);
  if (!(await m.locator('[data-testid="quote-math"]').count())) { await m.getByRole('button', { name: 'Find printer options' }).click(); await settle(m, 2500); await m.locator('button:has-text("Kamau")').first().click(); await settle(m, 2000); }
  await m.locator('[data-testid="margin-input"]').fill('60'); await settle(m, 2500);
  await shot(m, '07-manager-revising-d');
  await m.locator('[data-testid="prepare-quote"]').click(); await settle(m, 2500);
  await m.locator('[data-testid="send-quote"]').click(); await settle(m, 3000);
  log('after resend:', await text(m, 'main'));

  // ---- 6. Buyer: price updated → acknowledge → accept ----
  await both('b', buyerPath, '08-buyer-price-updated');
  log('price-updated:', await text(pg.bd, '[data-testid="price-updated"]'), '| accept reason:', await text(pg.bd, '[data-testid="accept-reason"]'));
  await b.goto(BASE + buyerPath, { waitUntil: 'networkidle' }); await settle(b, 1500);
  await b.locator('[data-testid="ack-price"]').click(); await settle(b, 2500);
  await b.locator('[data-testid="accept-quote"]').click();
  await shot(b, '09-buyer-confirm-accept-d');
  await b.locator('[data-testid="confirm-accept"]').click(); await settle(b, 3000);

  }
  // ---- 7. Pay: gate reason, cancelled, then paid → receipt ----
  await both('b', buyerPath, '10-buyer-pay-panel', async (p) => { await p.locator('[data-testid="pay-phone"]').fill('07123'); await p.locator('[data-testid="pay-phone"]').blur(); await settle(p, 300); });
  log('pay reason (bad phone):', await text(pg.bd, '[data-testid="pay-reason"]'));
  await b.goto(BASE + buyerPath, { waitUntil: 'networkidle' }); await settle(b, 1500);
  const stk = [];
  b.on('response', async r => { if (r.url().includes('stk-push') && r.request().method() === 'POST') stk.push(await r.json().catch(() => ({}))); });
  await b.locator('[data-testid="pay-phone"]').fill('0712 345 678');
  await b.locator('[data-testid="pay-button"]').dblclick(); await settle(b, 2000);
  log('stk calls after double-click:', stk.length, JSON.stringify(stk[0]));
  await shot(b, '11-buyer-waiting-for-pin-d');
  log(py(`print(callback(${JSON.stringify(stk[0].checkout_request_id)}, 1032))`));
  await b.locator('[data-testid="pay-status"][data-phase="cancelled"]').waitFor({ timeout: 20000 });
  log('cancelled:', await text(b, '[data-testid="pay-status"]'));
  await shot(b, '12-buyer-pay-cancelled-d');
  await b.locator('[data-testid="pay-button"]').click(); await settle(b, 2000);
  const pid = stk.at(-1).payment_id;
  log(py(`c,p=call('GET','/payments/${pid}/',who='buyer'); print(callback(${JSON.stringify(stk.at(-1).checkout_request_id)}, 0, p['amount'], 'QJK7WALK02'))`));
  await b.locator('[data-testid="receipt"]').waitFor({ timeout: 20000 });
  log('receipt:', await text(b, '[data-testid="receipt"]'));
  await both('b', buyerPath, '13-buyer-receipt');

  // ---- 8. After payment: manager locked + deliver to; buyer list ----
  await both('m', mgrPath, '14-manager-paid-locked');
  log('manager after pay:', await text(pg.md, '[data-testid="sent-quote"]'), '| deliver:', await text(pg.md, '[data-testid="manager-deliver-to"]'));
  await both('b', '/app/buyer', '15-buyer-orders');
  for (const [k, c] of Object.entries(ctx)) if (c.__errors.length) log('errors', k, c.__errors.slice(0, 5));
} catch (e) {
  log('FAILED', e.message.split('\n')[0]);
  for (const [k, p] of Object.entries(pg)) await p.screenshot({ path: `/tmp/fail-${k}.png`, fullPage: true }).catch(() => {});
} finally { await done(); }
