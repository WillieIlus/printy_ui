import { ctxFor, signIn, settle, ACCOUNTS, BASE, done, SHOTS } from './h.mjs';
const out = {};
const pick = async (p, label) => {
  const opt = p.getByRole('button', { name: label, exact: false }).first();
  if (await opt.count()) { await opt.click(); await settle(p, 2500); return true } return false;
};
for (const width of [1440, 390]) {
  const s = width === 390 ? 'm' : 'd';
  const ctx = await ctxFor(width); const p = await ctx.newPage();
  const errs = []; p.on('console', m => { if (m.type() === 'error') errs.push(m.text().slice(0, 200)); });
  await p.goto(BASE + '/', { waitUntil: 'networkidle' }); await settle(p, 2500);
  await p.screenshot({ path: `${SHOTS}/sec-top-${s}.png` });
  out[s + ' header'] = await p.evaluate(() => document.querySelector('header').innerText.replace(/\s+/g, ' '));
  out[s + ' ticket'] = await p.evaluate(() => document.querySelector('[data-testid=hero-ticket]')?.innerText.replace(/\s+/g, ' '));
  out[s + ' overflow'] = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  const price = p.locator('#price'); await price.scrollIntoViewIfNeeded(); await settle(p, 2500);
  await price.screenshot({ path: `${SHOTS}/sec-price-${s}.png` });
  out[s + ' speeds'] = await p.evaluate(() => [...document.querySelectorAll('[data-testid^=speed-ready]')].map(x => x.textContent));
  out[s + ' panel'] = await p.evaluate(() => document.querySelector('[data-testid=price-speed]')?.textContent);
  const mg = p.locator('section', { hasText: 'Verified managers' }).last();
  await mg.scrollIntoViewIfNeeded(); await settle(p, 1500);
  await mg.screenshot({ path: `${SHOTS}/sec-managers-${s}.png` });
  out[s + ' lock'] = await p.evaluate(() => [...document.querySelectorAll('button')].map(b => b.textContent.trim()).filter(t => /lock|Choose this/.test(t)));
  // Large format: no instant price + empty managers
  await price.scrollIntoViewIfNeeded();
  if (await pick(p, 'Large Format')) {
    await price.screenshot({ path: `${SHOTS}/sec-price-lf-${s}.png` });
    out[s + ' lf panel'] = await p.evaluate(() => document.querySelector('[data-testid=price-unavailable]')?.innerText.replace(/\s+/g, ' ') || document.querySelector('#price')?.innerText.slice(0, 300));
    await mg.scrollIntoViewIfNeeded(); await settle(p, 1500);
    await mg.screenshot({ path: `${SHOTS}/sec-managers-lf-${s}.png` });
    out[s + ' lf managers'] = await p.evaluate(() => document.querySelector('[data-testid=managers-empty]')?.innerText.replace(/\s+/g, ' '));
  } else out[s + ' lf'] = 'no Large Format button';
  for (const path of ['/legal', '/nope-page']) {
    await p.goto(BASE + path, { waitUntil: 'networkidle' }); await settle(p, 1200);
    await p.screenshot({ path: `${SHOTS}/page${path.replace(/\//g, '-')}-${s}.png` });
    out[s + ' ' + path] = await p.evaluate(() => document.body.innerText.replace(/\s+/g, ' ').slice(0, 260));
  }
  await p.goto(BASE + '/sign-in', { waitUntil: 'networkidle' }); await settle(p, 1000);
  await p.locator('input[type=email]').fill('wanjiku.qa@example.com'); await p.locator('[data-testid=signin-password]').fill('wrong-pass-1');
  await p.getByRole('button', { name: 'Sign in', exact: true }).click(); await settle(p, 1500);
  await p.locator('form').first().screenshot({ path: `${SHOTS}/signin-wrong-${s}.png` });
  out[s + ' signin'] = await p.evaluate(() => [document.querySelector('[data-testid=signin-password]').getBoundingClientRect().width, document.querySelector('input[type=email]').getBoundingClientRect().width, document.querySelector('form').innerText.replace(/\s+/g, ' ')]);
  await p.goto(BASE + '/sign-up', { waitUntil: 'networkidle' }); await settle(p, 800);
  await p.getByText('I want to order printing').click(); await settle(p, 500);
  await p.locator('form input').first().fill('Dup Test');
  await p.locator('input[type=email]').fill('wanjiku.qa@example.com');
  await p.locator('input[type=tel]').fill('+254 722 000 111');
  await p.locator('input[type=password]').fill('Password#2026');
  await p.locator('input[type=checkbox]').check();
  await p.locator('form button[type=submit]').click(); await settle(p, 2500);
  await p.locator('form').first().screenshot({ path: `${SHOTS}/signup-dup-${s}.png` });
  out[s + ' signup'] = await p.evaluate(() => document.querySelector('form')?.innerText.replace(/\s+/g, ' '));
  out[s + ' console'] = errs;
  await ctx.close();
}
// Signed in buyer: lock label
const ctx = await ctxFor(1440); const p = await ctx.newPage();
await signIn(p, ...ACCOUNTS.buyer);
await p.goto(BASE + '/', { waitUntil: 'networkidle' }); await settle(p, 3000);
const mg = p.locator('section', { hasText: 'Verified managers' }).last(); await mg.scrollIntoViewIfNeeded(); await settle(p, 1500);
await mg.screenshot({ path: `${SHOTS}/sec-managers-buyer-d.png` });
out['buyer lock'] = await p.evaluate(() => [...document.querySelectorAll('button')].map(b => b.textContent.trim()).filter(t => /lock|Choose this/.test(t)));
for (const [k, v] of Object.entries(out)) console.log(k, '=>', JSON.stringify(v));
await done();
