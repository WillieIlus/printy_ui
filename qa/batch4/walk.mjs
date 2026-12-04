// Batch 4 walk: every desk screen at 1440 and 390 for the same job, with
// overflow + console checks and the status/owner/code text each desk shows.
import { ctxFor, signIn, settle, shot, ACCOUNTS, BASE, done } from './h.mjs';
import fs from 'node:fs';
const PREFIX = process.env.PREFIX || 'before';
const JOB = process.env.JOB || '3';          // managed job id (mid-production)
const ASSIGN = process.env.ASSIGN || '3';    // printer assignment id for JOB
const DONE_JOB = '4';
const CODE = process.env.CODE || 'QR-20261204-0004';
const DONE_CODE = 'QR-20261204-0005';
const report = [];
const PAGES = {
  buyer: ['/app/buyer', `/app/buyer/orders/${JOB}`, `/app/buyer/orders/${DONE_JOB}`, `/track?code=${CODE}`, `/track/${DONE_CODE}`, '/app', '/app/printer/shop', '/notifications'],
  manager: ['/app/manager', '/app/manager/jobs', `/app/manager/jobs/${JOB}`, `/app/manager/jobs/${DONE_JOB}`, '/app/manager/quotes', '/app/manager/clients', '/app/manager/clients/6', '/app/manager/setup', `/track?code=${CODE}`, '/app'],
  printer: ['/app/printer', `/app/printer/jobs/${ASSIGN}`, '/app/printer/rates', '/app/printer/shop', `/track?code=${CODE}`, '/app'],
};
const slug = p => p.replace(/^\//, '').replace(/[/?=&]+/g, '_') || 'root';
async function measure(p) {
  return p.evaluate(() => {
    const d = document.documentElement;
    const wide = [...document.querySelectorAll('body *')].filter(e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.right > d.clientWidth + 1; }).slice(0, 4).map(e => `${e.tagName.toLowerCase()}.${String(e.className).slice(0, 50)}`);
    const t = s => [...document.querySelectorAll(s)].map(e => e.textContent.replace(/\s+/g, ' ').trim()).filter(Boolean);
    return { scrollWidth: d.scrollWidth, clientWidth: d.clientWidth, wide, status: t('[data-testid="job-status"]'), owner: t('[data-testid="job-owner"]'), code: t('[data-testid="job-code"]'), crumbs: t('[data-testid="breadcrumbs"]'), h1: t('h1').slice(0, 2), body: document.body.innerText.replace(/\s+/g, ' ').slice(0, 260) };
  });
}
for (const width of [1440, 390]) {
  for (const role of ['buyer', 'manager', 'printer']) {
    const ctx = await ctxFor(width); const p = await ctx.newPage();
    await signIn(p, ...ACCOUNTS[role]);
    for (const path of PAGES[role]) {
      ctx.__errors.length = 0;
      const resp = await p.goto(BASE + path, { waitUntil: 'networkidle' }).catch(e => null);
      await settle(p, 1500);
      const m = await measure(p);
      const name = `${PREFIX}-${role}-${slug(path)}-${width === 390 ? 'm' : 'd'}`;
      await shot(p, name);
      report.push({ role, width, path, http: resp?.status(), url: p.url().replace(BASE, ''), overflow: m.scrollWidth > m.clientWidth, ...m, errors: [...ctx.__errors] });
    }
    // BUG-008 re-check: an expired/invalid access token with a valid refresh
    // token must keep the session on a hard reload (no bounce to /sign-in).
    if (width === 1440) {
      const home = { buyer: '/app/buyer', manager: '/app/manager', printer: '/app/printer' }[role];
      const cookies = await ctx.cookies();
      const access = cookies.find(c => c.name === 'printy_access_token');
      if (access) await ctx.addCookies([{ ...access, value: 'expired.' + access.value.split('.').slice(1).join('.') + 'x' }]);
      ctx.__errors.length = 0;
      await p.goto(BASE + home, { waitUntil: 'networkidle' }); await settle(p, 1500);
      report.push({ role, width, path: `${home} (BUG-008 bad access token)`, url: p.url().replace(BASE, ''), overflow: false, scrollWidth: 0, clientWidth: 0, wide: [], status: [], owner: [], code: [], crumbs: [], h1: [], body: (await p.evaluate(() => document.body.innerText.slice(0, 120))).replace(/\s+/g, ' '), errors: [...ctx.__errors], bug008: { hadAccessCookie: Boolean(access), stayed: !p.url().includes('/sign-in') } });
    }
    await ctx.close();
  }
  // Signed out /track
  const ctx = await ctxFor(width); const p = await ctx.newPage();
  for (const [label, code, phone] of [['done', DONE_CODE, '0712345678'], ['wrongphone', DONE_CODE, '0700000000'], ['unknown', 'QR-19990101-0001', '0712345678'], ['mid', CODE, '0712345678']]) {
    ctx.__errors.length = 0;
    await p.goto(BASE + '/track', { waitUntil: 'networkidle' }); await settle(p, 800);
    const inputs = p.locator('main input, form input');
    await inputs.nth(0).fill(code); await inputs.nth(1).fill(phone).catch(() => {});
    await p.locator('form button[type=submit]').first().click(); await settle(p, 1500);
    const m = await measure(p);
    await shot(p, `${PREFIX}-signedout-track-${label}-${width === 390 ? 'm' : 'd'}`);
    report.push({ role: 'signed-out', width, path: `/track (${label})`, url: p.url().replace(BASE, ''), overflow: m.scrollWidth > m.clientWidth, ...m, errors: [...ctx.__errors] });
  }
  await ctx.close();
}
fs.writeFileSync(new URL(`./${PREFIX}-report.json`, import.meta.url), JSON.stringify(report, null, 1));
for (const r of report) console.log(`${r.width} ${r.role.padEnd(10)} ${r.path.padEnd(28)} -> ${String(r.url).padEnd(28)} http=${r.http ?? ''} overflow=${r.overflow ? `YES(${r.scrollWidth}>${r.clientWidth}) ${r.wide.join(',')}` : 'no'} errors=${r.errors.length}${r.errors.length ? ' ' + r.errors[0].slice(0, 120) : ''}`);
await done();
