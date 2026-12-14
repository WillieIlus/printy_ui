/**
 * Offline P08 contract check. Run with the paired API virtualenv active:
 * node e2e/session-cookie-contract.mjs ../printy_api
 * Only Django's cookie helpers are used. No account, JWT, login or network.
 */
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { chromium } from '@playwright/test'

const api = process.argv[2]
if (!api) throw new Error('Pass the path to the paired Django source directory.')
const cookieHeaders = execFileSync(process.env.PYTHON || 'python', ['-c', `
import json, os, django
os.environ['DJANGO_SETTINGS_MODULE'] = 'config.test_settings'
django.setup()
from django.http import HttpResponse
from accounts.browser_session import set_session, clear_session
markers = {'access': 'inert-a', 'refresh': 'inert-r'}
responses = [set_session(HttpResponse(), markers, True), clear_session(HttpResponse())]
print(json.dumps([[m.OutputString() for m in r.cookies.values()] for r in responses]))
`], { cwd: api, encoding: 'utf8' })
const [issue, clear] = JSON.parse(cookieHeaders.trim().split('\n').at(-1))
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE || undefined })
try {
  const context = await browser.newContext({ serviceWorkers: 'block' })
  const origin = 'https://printy.test'
  const names = ['__Host-printy-access', '__Secure-printy-refresh']
  await context.route('**/*', route => {
    const url = new URL(route.request().url())
    if (url.origin !== origin) return route.abort()
    const cookies = url.pathname === '/issue' ? issue : url.pathname === '/clear' ? clear : null
    return route.fulfill({
      status: 200,
      contentType: 'text/html',
      headers: cookies ? { 'set-cookie': cookies.join('\n') } : {},
      body: '<!doctype html><title>Cookie contract</title>',
    })
  })
  const pages = await Promise.all([context.newPage(), context.newPage()])
  await pages[0].goto(`${origin}/issue`)
  const scoped = await context.cookies(`${origin}/api/auth/`)
  for (const [index, name] of names.entries()) {
    const cookie = scoped.find(item => item.name === name)
    assert.ok(cookie?.secure && cookie.httpOnly && cookie.sameSite === 'Lax')
    assert.equal(cookie.domain, 'printy.test')
    assert.equal(cookie.path, index ? '/api/auth/' : '/')
  }
  assert.ok(!(await context.cookies(`${origin}/app/`)).some(item => item.name === names[1]))
  for (const page of pages) {
    for (const path of ['/', '/api/auth/']) {
      await page.goto(origin + path)
      // A readable presence hint rules out a false pass caused by disabled cookies.
      assert.ok(await page.evaluate(keys => document.cookie.includes('__Secure-printy-session=')
        && !keys.some(key => document.cookie.includes(`${key}=`)), names))
    }
  }
  await pages[1].goto(`${origin}/clear`)
  assert.equal((await context.cookies()).length, 0)
  console.log('PASS: secure cookie attributes, path isolation, two-tab JS invisibility and deletion.')
} finally {
  await browser.close()
}

