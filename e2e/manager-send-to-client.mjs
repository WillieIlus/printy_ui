/**
 * Manager desk: "Send to your client" end to end (law 45-48).
 *
 *   1. A manager opens Calculator, picks Faster, taps "Send to your client".
 *   2. The sheet shows "Your client pays" = speed price + markup, and the
 *      ready-by prefilled from the printer's ready time.
 *   3. Submitting creates the quote, emails the client from Printy through the
 *      EmailOutbox, and shows "Open WhatsApp" and "Copy link".
 *   4. The quote is in the Quotes tab and the client is in the Clients tab.
 *   5. The client opens the link with no account and sees only the final price,
 *      the manager's name with the Verified badge, the spec and the ready-by.
 *
 * Requires the API on 127.0.0.1:8000 (DEBUG, file email backend, printy_e2e
 * database migrated) and Nuxt on localhost:3000. The seed creates a verified
 * manager and a priced printer in printy_e2e only:
 *
 *   node e2e/manager-send-to-client.mjs
 *   E2E_HEADED=1 node e2e/manager-send-to-client.mjs
 */
import { chromium, expect } from '@playwright/test'
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

const base = 'http://localhost:3000'
const apiDir = 'C:/Users/Admin/Projects/printy/printy_api'
const python = path.join(apiDir, 'env', 'Scripts', 'python.exe')
const emailDir = 'C:/Users/Admin/AppData/Local/Temp/opencode/printy_e2e/emails'
const shotDir = 'test-results/manager-send-to-client'
const logFile = path.join(shotDir, 'run.log')
const password = 'PrintyTest123!'
const stamp = String(Date.now())

const manager = { email: `e2e-manager-${stamp}@printy.test`, name: 'Sanaa Print Desk' }
const printer = { email: `e2e-printer-${stamp}@printy.test`, shop: 'Mwangaza Press' }
const client = {
  name: 'Zawadi Mwangi',
  email: `zawadi-${stamp}@printy.test`,
  phone: `0712${stamp.slice(-6)}`,
  note: 'Matt finish, please',
}

fs.mkdirSync(shotDir, { recursive: true })
fs.writeFileSync(logFile, '')
const results = []

function log(message) {
  console.log(message)
  fs.appendFileSync(logFile, `${message}\n`)
}

function check(label, ok, detail = '') {
  results.push({ label, ok })
  log(`${ok ? 'PASS' : 'FAIL'}  ${label}${detail ? ` - ${detail}` : ''}`)
  if (!ok) throw new Error(`Check failed: ${label}${detail ? ` (${detail})` : ''}`)
}

function fmt(value) {
  return Number(value).toLocaleString('en-US')
}

function kes(value) {
  return `KSh ${fmt(value)}`
}

const DJANGO_BOOT = [
  'import os, sys',
  `sys.path.insert(0, ${JSON.stringify(apiDir)})`,
  "os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'config.settings')",
  'import django',
  'django.setup()',
  '',
].join('\n')

/** Runs Django code against the printy_e2e database and returns its E2E_JSON line. */
function django(name, code, extraEnv = {}) {
  const script = path.resolve(shotDir, `django-${name}.py`)
  fs.writeFileSync(script, `${DJANGO_BOOT}\n${code}`)
  const result = spawnSync(python, [script], {
    cwd: apiDir,
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
    env: {
      ...process.env,
      DB_NAME: 'printy_e2e',
      DEBUG: 'true',
      APP_ENV: 'local',
      SECURE_SSL_REDIRECT: 'false',
      EMAIL_BACKEND: 'django.core.mail.backends.filebased.EmailBackend',
      EMAIL_FILE_PATH: emailDir,
      FRONTEND_URL: base,
      DJANGO_SETTINGS_MODULE: 'config.settings',
      ...extraEnv,
    },
  })
  const line = String(result.stdout || '')
    .split('\n')
    .reverse()
    .find(item => item.startsWith('E2E_JSON='))
  if (result.status !== 0 || !line) {
    throw new Error(`manage.py shell failed (${result.status}): ${result.stderr || result.stdout}`)
  }
  return JSON.parse(line.slice('E2E_JSON='.length))
}

const SEED = `
import json
import os
from decimal import Decimal

from allauth.account.models import EmailAddress
from django.db import transaction

from accounts.models import User, UserProfile
from inventory.models import Machine, Paper
from pricing.models import PlatformFeePolicy, PrintingRate, ShopSpeedTierOptIn, SpeedTier
from shops.models import Shop

stamp = os.environ["E2E_STAMP"]
password = os.environ["E2E_PASSWORD"]
manager_email = os.environ["E2E_MANAGER_EMAIL"]
printer_email = os.environ["E2E_PRINTER_EMAIL"]

with transaction.atomic():
    PlatformFeePolicy.objects.update(is_active=False)
    PlatformFeePolicy.objects.update_or_create(
        name="Default Printy Fee Policy",
        defaults={
            "is_active": True,
            "policy_version": "printy-fees-v1",
            "currency": "KES",
            "under_production_threshold": Decimal("1000.00"),
            "under_production_fee_rate": Decimal("0.3000"),
            "standard_production_fee_rate": Decimal("0.2000"),
            "standard_markup_fee_rate": Decimal("0.2000"),
            "high_markup_threshold": Decimal("0.8000"),
            "high_markup_fee_rate": Decimal("0.3000"),
            "high_production_threshold": Decimal("10000.00"),
            "high_production_fee_rate": Decimal("0.3000"),
            "high_production_markup_fee_rate": Decimal("0.4000"),
            "maximum_manager_markup_multiple": Decimal("2.00"),
        },
    )
    printer = User.objects.create_user(
        email=printer_email, password=password, role=User.Role.PRODUCTION, name="Mwangaza Press Owner"
    )
    EmailAddress.objects.update_or_create(user=printer, email=printer_email, defaults={"primary": True, "verified": True})
    shop = Shop.objects.create(
        owner=printer,
        name="Mwangaza Press",
        slug="mwangaza-press-" + stamp,
        is_active=True,
        is_public=True,
        city="Nairobi",
        service_area="Westlands",
    )
    machine = Machine.objects.create(
        shop=shop, name="Mwangaza Digital Press", max_width_mm=320, max_height_mm=450, is_active=True
    )
    Paper.objects.create(
        shop=shop,
        name="300gsm Gloss",
        sheet_size="SRA3",
        gsm=300,
        paper_type="GLOSS",
        category="gloss",
        buying_price=Decimal("1.00"),
        selling_price=Decimal("274.29"),
        width_mm=320,
        height_mm=450,
        is_active=True,
        is_default=True,
    )
    PrintingRate.objects.create(
        machine=machine,
        sheet_size="SRA3",
        color_mode="COLOR",
        single_price=Decimal("35.00"),
        double_price=Decimal("70.00"),
        is_active=True,
    )
    for key in ("faster", "fastest"):
        ShopSpeedTierOptIn.objects.create(shop=shop, tier=SpeedTier.objects.get(key=key), is_active=True)
    manager = User.objects.create_user(
        email=manager_email,
        password=password,
        role=User.Role.PARTNER,
        partner_profile_enabled=True,
        name="Sanaa Print Desk",
    )
    EmailAddress.objects.update_or_create(user=manager, email=manager_email, defaults={"primary": True, "verified": True})
    profile, _created = UserProfile.objects.get_or_create(user=manager)
    profile.manager_verified = True
    profile.broker_profile_active = True
    profile.accepts_new_jobs = True
    profile.public_display_name = "Sanaa Print Desk"
    profile.save()

print("E2E_JSON=" + json.dumps({"shop_id": shop.id, "manager_id": manager.id}))
`

const EMAIL_CHECK = `
import json
import os
from quotes.models import EmailOutbox, ManagerCalculatorQuote

email = os.environ["E2E_CLIENT_EMAIL"]
row = EmailOutbox.objects.filter(recipient_email=email, context__kind="manager_calculator_quote").order_by("-id").first()
record = None
if row is not None:
    record = ManagerCalculatorQuote.objects.filter(id=(row.context or {}).get("quote_id")).first()
out = {
    "found": row is not None,
    "status": row.status if row is not None else "",
    "subject": row.subject if row is not None else "",
    "body": row.body if row is not None else "",
}
if record is not None:
    out.update({
        "record_id": record.id,
        "client_price": str(record.client_price),
        "printer_price": str(record.printer_price),
        "printy_fee": str(record.printy_fee),
        "fee_waived": bool(record.fee_waived),
        "markup_amount": str(record.markup_amount),
        "price_basis": (record.spec_snapshot or {}).get("price_basis", ""),
        "speed_tier": (record.spec_snapshot or {}).get("speed_tier", ""),
        "quote_request_speed_tier": record.quote_request.speed_tier if record.quote_request_id else "",
        "ready_by": record.ready_by.isoformat() if record.ready_by else "",
        "expires_at": record.expires_at.isoformat() if record.expires_at else "",
    })
print("E2E_JSON=" + json.dumps(out))
`

fs.mkdirSync(emailDir, { recursive: true })

const seeded = django('seed', SEED, {
  E2E_STAMP: stamp,
  E2E_PASSWORD: password,
  E2E_MANAGER_EMAIL: manager.email,
  E2E_PRINTER_EMAIL: printer.email,
})
log(`seeded printy_e2e: shop=${seeded.shop_id} manager=${seeded.manager_id}`)

const browser = await chromium.launch({ headless: process.env.E2E_HEADED !== '1' })
const managerContext = await browser.newContext({ viewport: { width: 1440, height: 1000 } })
const page = await managerContext.newPage()
page.on('console', (message) => {
  if (message.type() === 'error') log(`  [manager console] ${message.text().slice(0, 240)}`)
})
page.on('response', (response) => {
  if (response.status() >= 500) log(`  [api ${response.status()}] ${response.url()}`)
})

const shot = (name) => page.screenshot({ path: path.join(shotDir, `${name}.png`), fullPage: true }).catch(() => {})

try {
  // Sign in as the verified manager.
  await page.goto(`${base}/sign-in`, { waitUntil: 'domcontentloaded' })
  await page.getByRole('button', { name: 'Sign in', exact: true }).waitFor({ state: 'visible', timeout: 120000 })
  await page.waitForTimeout(3000)
  await page.getByRole('button', { name: 'Email', exact: true }).click()
  await page.getByPlaceholder('you@company.co.ke').fill(manager.email)
  await page.getByTestId('signin-password').fill(password)
  await expect(page.getByRole('button', { name: 'Sign in', exact: true })).toBeEnabled({ timeout: 30000 })
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await page.waitForURL('**/app/manager**', { timeout: 90000 })
  check('manager signs in and lands on the calculator', page.url().includes('/app/manager'), page.url())

  // Calculator: the old quote-board button is gone, the new one is in its place.
  await page.goto(`${base}/app/manager`, { waitUntil: 'domcontentloaded' })
  await page.locator('[data-speed="faster"]').waitFor({ state: 'visible', timeout: 120000 })
  await page.getByTestId('price-speed').waitFor({ timeout: 120000 })
  check('the old "Open the quote board" button is gone', (await page.getByText('Open the quote board').count()) === 0)

  // Pick the Faster speed card.
  await page.locator('[data-speed="faster"]').click()
  await page.locator('[data-speed="faster"][aria-pressed="true"]').waitFor({ timeout: 30000 })
  await page.getByTestId('price-speed').waitFor({ timeout: 60000 })
  const cardText = (await page.locator('[data-speed="faster"]').innerText()).replace(/\s+/g, ' ')
  const cardMatch = cardText.match(/KSh\s?([\d,]+)/)
  check('the Faster card shows a server price', Boolean(cardMatch), cardText)
  const base1 = Number(cardMatch[1].replace(/,/g, ''))
  await shot('01-faster-selected')

  // Tap "Send to your client".
  const sendButton = page.getByTestId('send-to-client-open')
  await expect(sendButton).toHaveText(/Send to your client/)
  await sendButton.click()
  await page.getByTestId('send-sheet').waitFor({ timeout: 60000 })
  await expect(page.getByTestId('send-sheet-ready-by')).not.toHaveValue('', { timeout: 60000 })
  check('the sheet opens for the Faster speed', (await page.getByTestId('send-sheet-speed').innerText()).includes('Faster'))
  await expect(page.getByTestId('send-sheet-pays')).toHaveText(`Your client pays: ${kes(base1)}`)
  check('with no markup the client pays the speed price', true, kes(base1))
  const readyByPrefill = await page.getByTestId('send-sheet-ready-by').inputValue()
  check('ready-by is prefilled from the printer ready time', /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(readyByPrefill), readyByPrefill)
  await shot('02-sheet-open')

  // Fill the form: name, email, phone, a 10% markup and a note.
  await page.getByTestId('send-sheet-name').fill(client.name)
  await page.getByTestId('send-sheet-email').fill(client.email)
  await page.getByTestId('send-sheet-phone').fill(client.phone)
  await page.getByTestId('send-sheet-markup').fill('10')
  await page.getByTestId('send-sheet-note').fill(client.note)
  const markup = Math.round((base1 * 10) / 100)
  const expectedTotal = base1 + markup
  await expect(page.getByTestId('send-sheet-pays')).toHaveText(`Your client pays: ${kes(expectedTotal)}`)
  check('a 10% markup adds to the speed price in the live line', true, `${kes(base1)} + ${kes(markup)} = ${kes(expectedTotal)}`)
  await shot('03-sheet-filled')

  // Submit.
  await page.getByTestId('send-sheet-submit').click()
  await page.getByTestId('send-sheet-success').waitFor({ timeout: 90000 })
  const link = await page.getByTestId('send-sheet-link').inputValue()
  const whatsappHref = await page.getByTestId('send-sheet-whatsapp').getAttribute('href')
  const sentPrice = (await page.getByTestId('send-sheet-sent-price').innerText()).trim()
  check('the success state shows the secure link', link.startsWith(`${base}/q/`) && link.length > `${base}/q/`.length, link)
  check('the success state shows the client total', sentPrice === kes(expectedTotal), sentPrice)
  check('Open WhatsApp is prefilled with the message and the link', Boolean(whatsappHref) && whatsappHref.startsWith('https://wa.me/254') && decodeURIComponent(whatsappHref).includes(link), whatsappHref)
  check('Copy link is offered', (await page.getByTestId('send-sheet-copy').count()) === 1)
  check('the success state says Printy emailed the client', (await page.getByTestId('send-sheet-email-note').innerText()).includes(client.email))
  await shot('04-sent')

  // The email is in the EmailOutbox and was handed to the mail backend.
  const mail = django('email-check', EMAIL_CHECK, { E2E_CLIENT_EMAIL: client.email })
  check('an email for the client is in the EmailOutbox', mail.found, mail.subject)
  check('the EmailOutbox email was sent', mail.status === 'sent', mail.status)
  check('the email carries the secure link', mail.body.includes(link))
  check('the email shows the final price', mail.body.includes(`KES ${fmt(expectedTotal)}`))
  check('the email says when the link expires', mail.body.includes('expires on'))
  check('the email shows no printer price, markup or fee', !mail.body.includes(fmt(mail.printer_price)) && !/markup|printer|printy fee/i.test(mail.body))
  check('the speed price is the quote base, markup on top', mail.price_basis === 'speed_card' && mail.speed_tier === 'faster' && mail.quote_request_speed_tier === 'faster')
  check('the printer receives its speed-adjusted cost', Number(mail.printer_price) > 0 && Number(mail.printer_price) < base1, `printer ${mail.printer_price} < client ${base1}`)
  check('a manager-added client carries no Printy fee', mail.fee_waived === true && Number(mail.printy_fee) === 0, `fee ${mail.printy_fee}`)
  check('the client total is the speed price plus the markup', Number(mail.client_price) === expectedTotal, mail.client_price)
  check('printer price plus stored markup equals the client price', Number(mail.printer_price) + Number(mail.markup_amount) === Number(mail.client_price), `${mail.printer_price} + ${mail.markup_amount} = ${mail.client_price}`)
  const delivered = fs.readdirSync(emailDir).some(file => {
    const content = fs.readFileSync(path.join(emailDir, file), 'utf8')
    return content.includes(client.email) && content.includes(link)
  })
  check('the mail backend received the email with the link', delivered)

  // Done closes the sheet; the quote is in the Quotes tab.
  await page.getByTestId('send-sheet-done').click()
  await expect(page.getByTestId('send-sheet')).toHaveCount(0)

  await page.goto(`${base}/app/manager/quotes`, { waitUntil: 'domcontentloaded' })
  const quoteRow = page.getByTestId('calc-quote-row').filter({ hasText: client.name })
  await expect(quoteRow).toHaveCount(1, { timeout: 60000 })
  await expect(quoteRow).toContainText(kes(expectedTotal))
  check('the quote shows in the Quotes tab with the client and total', true, kes(expectedTotal))
  await shot('05-quotes-tab')

  // The client is in the Clients tab.
  await page.goto(`${base}/app/manager/clients`, { waitUntil: 'domcontentloaded' })
  await expect(page.getByText(client.name, { exact: true }).first()).toBeVisible({ timeout: 60000 })
  check('the client shows in the Clients tab', true, client.name)
  await shot('06-clients-tab')

  // The client opens the link with no account and sees only the final price.
  const buyerContext = await browser.newContext({ viewport: { width: 390, height: 844 } })
  const buyer = await buyerContext.newPage()
  await buyer.goto(link, { waitUntil: 'domcontentloaded' })
  await expect(buyer.getByTestId('q-quote-card')).toBeVisible({ timeout: 90000 })
  const priceText = (await buyer.getByTestId('q-price').innerText()).trim()
  check('the link page shows the final price', priceText === kes(expectedTotal), priceText)
  const managerLine = (await buyer.getByTestId('q-manager').innerText()).replace(/\s+/g, ' ')
  check('the link page shows the manager name with the Verified badge', managerLine.includes(manager.name) && managerLine.includes('Verified'), managerLine)
  check('the link page shows the ready-by time', (await buyer.getByTestId('q-ready').count()) === 1)
  check('the link page offers Accept and pay securely', (await buyer.getByTestId('q-accept-off').innerText()).includes('Accept and pay securely'))
  const pageText = (await buyer.locator('main').innerText()).replace(/\s+/g, ' ')
  const amounts = pageText.match(/KSh\s?[\d,]+/g) || []
  check(
    'the link page shows only the final price in money',
    amounts.length >= 1 && amounts.every(text => text.replace(/\s/g, '') === kes(expectedTotal).replace(/\s/g, '')),
    amounts.join(' | '),
  )
  const hidden = ['Mwangaza', printer.shop, 'markup', 'printy fee', 'breakdown', 'printer', manager.email, printer.email, fmt(mail.printer_price)]
  const leaked = hidden.filter(text => text && pageText.toLowerCase().includes(String(text).toLowerCase()))
  check('the link page shows no printer price, markup, fee or contact', leaked.length === 0, leaked.join(', '))
  await buyer.screenshot({ path: path.join(shotDir, '07-link-page.png'), fullPage: true }).catch(() => {})
  await buyerContext.close()
} finally {
  await browser.close()
}

const passed = results.filter(item => item.ok).length
log(`\n${passed}/${results.length} checks passed`)
log('MANAGER SEND-TO-CLIENT E2E: PASSED')
