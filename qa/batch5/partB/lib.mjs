// Batch 5 Part B harness — UI-only re-verification on the :3010 dev server.
import sparticuz from '@sparticuz/chromium';
import { chromium } from 'playwright-core';
import fs from 'node:fs';
export const BASE = process.env.BASE || 'http://127.0.0.1:3010';
export const SHOTS = '/home/user/qa/b5/shots';
export const STATE = '/home/user/qa/b5/state';
export const LOG = '/home/user/qa/b5/log.jsonl';
export const MAILDIR = '/home/user/qa/sent_emails';
let browser;
export async function launch() {
  browser ||= await chromium.launch({ executablePath: await sparticuz.executablePath(), args: sparticuz.args.filter(a => !a.startsWith('--headless') && a !== '--single-process'), headless: true, env: { ...process.env, LD_LIBRARY_PATH: '/tmp/al/lib:/tmp', FONTCONFIG_PATH: '/tmp/fonts' } });
  return browser;
}
const IGNORE = [/_nuxt\/.*\.(map)$/, /favicon/, /__nuxt_devtools__/, /_vercel/];
export async function ctx(journey, who, { width = 1440, state } = {}) {
  const b = await launch();
  const mobile = width < 600;
  const statePath = state ? `${STATE}/${state}.json` : null;
  const c = await b.newContext({ ...(mobile ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: 1440, height: 900 } }), locale: 'en-KE', timezoneId: 'Africa/Nairobi', ...(statePath && fs.existsSync(statePath) ? { storageState: statePath } : {}) });
  c.meta = { journey, who, width, step: '-', console: [], failed: [] };
  c.on('page', p => wire(c, p));
  return c;
}
function wire(c, p) {
  p.on('pageerror', e => c.meta.console.push({ step: c.meta.step, type: 'pageerror', text: e.message.slice(0, 300) }));
  p.on('console', m => { if (m.type() === 'error' || /hydration/i.test(m.text())) c.meta.console.push({ step: c.meta.step, type: m.type(), text: m.text().slice(0, 300) }); });
  p.on('response', r => { if (r.status() >= 400 && !IGNORE.some(x => x.test(r.url()))) c.meta.failed.push({ step: c.meta.step, status: r.status(), method: r.request().method(), url: r.url().replace(/^https?:\/\/[^/]+/, '') }); });
  p.on('requestfailed', r => { const f = r.failure()?.errorText || ''; if (!/ERR_ABORTED/.test(f) && !IGNORE.some(x => x.test(r.url()))) c.meta.failed.push({ step: c.meta.step, status: 'failed', method: r.method(), url: r.url().replace(/^https?:\/\/[^/]+/, ''), err: f }); });
}
export async function page(c) { const p = await c.newPage(); return p; }
/** Record a step result. ok: true/false; note: what happened. */
export function step(c, id, title) { c.meta.step = id; c.meta.title = title; console.log(`\n[${c.meta.journey}/${c.meta.who}/${c.meta.width}] ${id} ${title}`); }
export function result(c, ok, note, extra = {}) {
  const row = { t: new Date().toISOString(), journey: c.meta.journey, who: c.meta.who, width: c.meta.width, step: c.meta.step, title: c.meta.title, ok, note, ...extra,
    console: c.meta.console.filter(x => x.step === c.meta.step), failed: c.meta.failed.filter(x => x.step === c.meta.step) };
  fs.appendFileSync(LOG, JSON.stringify(row) + '\n');
  console.log(`  ${ok === true ? 'PASS' : ok === false ? 'FAIL' : 'INFO'} ${note}${row.console.length ? ` | console:${row.console.length}` : ''}${row.failed.length ? ` | failed:${row.failed.map(f => f.status + ' ' + f.method + ' ' + f.url).join(', ')}` : ''}`);
  return ok;
}
export async function settle(p, ms = 1200) { await p.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => {}); await p.waitForTimeout(ms); }
export async function shot(p, name, full = false) { const w = p.viewportSize()?.width < 600 ? 'm' : 'd'; const f = `${SHOTS}/${name}-${w}.png`; await p.screenshot({ path: f, fullPage: full }); return f; }
export async function text(p, n = 600) { return (await p.locator('body').innerText().catch(() => '')).replace(/\s+/g, ' ').slice(0, n); }
export async function main(p, n = 900) { return (await p.locator('main').first().innerText().catch(() => text(p, n))).replace(/\s+/g, ' ').slice(0, n); }
export async function overflow(p) { return p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth); }
export async function save(c, name) { await c.storageState({ path: `${STATE}/${name}.json` }); }
export async function signIn(p, email, password) {
  await p.goto(BASE + '/sign-in', { waitUntil: 'networkidle' });
  await p.locator('input[type=email]').fill(email);
  await p.locator('input[autocomplete=current-password]').fill(password);
  await p.getByRole('button', { name: 'Sign in', exact: true }).click();
  await p.waitForURL(u => !String(u).includes('/sign-in'), { timeout: 30000 }).catch(() => {});
  await settle(p, 1500);
}
export function findMail(email, re = /https?:\/\/[^\s"'<>]*(confirm|verify|activate|key=)[^\s"'<>]*/i, since = 0) {
  if (!fs.existsSync(MAILDIR)) return null;
  const files = fs.readdirSync(MAILDIR).map(f => MAILDIR + '/' + f).filter(f => fs.statSync(f).mtimeMs >= since).sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs);
  for (const f of files) {
    const s = fs.readFileSync(f, 'utf8').replace(/=\r?\n/g, '').replace(/=3D/g, '=');
    for (const chunk of s.split(/\n-{20,}\n/)) {
      if (!chunk.toLowerCase().includes(email.toLowerCase())) continue;
      const m = chunk.match(re); if (m) return { link: m[0], file: f };
    }
  }
  return null;
}
export const toLocal = link => link.replace(/^https?:\/\/(localhost:3000|printy\.ke|www\.printy\.ke|127\.0\.0\.1:3000)/, BASE);
export async function done() { await browser?.close(); }
export const ACC = {
  buyer: ['amani.b5@example.com', 'Amani#2026b5'],
  manager: ['njeri.mgr.b5@example.com', 'Njeri#2026b5'],
  printer: ['mwangi.print.b5@example.com', 'Mwangi#2026b5'],
  oldManager: ['otieno.mgr.qa@example.com', 'Otieno#2026'],
  oldPrinter: ['kamau.print.qa@example.com', 'Kamau#2026x'],
  admin: ['admin@printy.ke', 'printy'],
};
