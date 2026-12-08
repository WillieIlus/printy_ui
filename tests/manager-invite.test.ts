/**
 * Manager recruitment link: the shareable /join/manager URL, the email-first
 * handoff into sign-up, the WhatsApp share text and the invite card.
 */
import { describe, expect, it } from 'vitest'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import { flushPromises } from '@vue/test-utils'
import {
  MANAGER_JOIN_PATH,
  MANAGER_SHARE_MESSAGE,
  isValidEmail,
  managerJoinDisplayUrl,
  managerJoinUrl,
  managerSignupHref,
  managerWhatsAppShareUrl,
} from '~/shared/manager-invite'
import ManagerInviteCard from '~/components/marketing/ManagerInviteCard.vue'

describe('manager invite helpers', () => {
  it('builds one canonical join URL, with or without a trailing slash', () => {
    expect(MANAGER_JOIN_PATH).toBe('/join/manager')
    expect(managerJoinUrl('https://printy.ke')).toBe('https://printy.ke/join/manager')
    expect(managerJoinUrl('https://printy.ke/')).toBe('https://printy.ke/join/manager')
    expect(managerJoinDisplayUrl('https://printy.ke/join/manager')).toBe('printy.ke/join/manager')
  })

  it('hands the email to the existing manager sign-up', () => {
    expect(managerSignupHref()).toBe('/sign-up?role=manager')
    expect(managerSignupHref('  amina@example.com ')).toBe('/sign-up?role=manager&email=amina%40example.com')
  })

  it('builds a WhatsApp share link carrying the invite message and URL', () => {
    const href = managerWhatsAppShareUrl('https://printy.ke/join/manager')
    expect(href.startsWith('https://wa.me/?text=')).toBe(true)
    const text = decodeURIComponent(href.slice('https://wa.me/?text='.length))
    expect(text).toContain(MANAGER_SHARE_MESSAGE)
    expect(text).toContain('https://printy.ke/join/manager')
  })

  it('leads with "We give you clients", never "bring your own"', async () => {
    expect(MANAGER_SHARE_MESSAGE).toContain('We give you clients')
    expect(MANAGER_SHARE_MESSAGE.toLowerCase()).not.toContain('bring')

    const Join = (await import('~/pages/join/manager.vue')).default
    const page = await mountSuspended(Join, { route: '/join/manager' })
    expect(page.text()).toContain('We give you clients.')
    expect(page.text()).not.toContain('Bring your own clients')
  })

  it('accepts a real email and rejects junk', () => {
    expect(isValidEmail('amina@example.com')).toBe(true)
    expect(isValidEmail(' amina+print@example.co.ke ')).toBe(true)
    expect(isValidEmail('amina')).toBe(false)
    expect(isValidEmail('amina@')).toBe(false)
    expect(isValidEmail('@example.com')).toBe(false)
    expect(isValidEmail('')).toBe(false)
  })
})

describe('ManagerInviteCard', () => {
  it('shows the join link and offers WhatsApp sharing', async () => {
    const card = await mountSuspended(ManagerInviteCard, { props: { url: 'https://printy.ke/join/manager' } })
    expect(card.find('[data-testid="manager-card-url"]').text()).toBe('printy.ke/join/manager')
    const whatsapp = card.find('[data-testid="manager-whatsapp"]')
    expect(whatsapp.attributes('href')).toContain('https://wa.me/?text=')
    expect(decodeURIComponent(whatsapp.attributes('href') ?? '')).toContain('https://printy.ke/join/manager')
  })
})

describe('manager sign-up handoff', () => {
  it('prefills the email from the invite and hides the optional phone field', async () => {
    const SignUp = (await import('~/pages/sign-up.vue')).default
    const page = await mountSuspended(SignUp, { route: '/sign-up?role=manager&email=amina%40example.com' })
    const email = page.find('input[type="email"]').element as HTMLInputElement
    expect(email.value).toBe('amina@example.com')
    expect(page.find('input[type="tel"]').exists()).toBe(false)
    expect(page.text()).toContain('Manager sign-up')
  })

  it('still asks buyers for their phone number', async () => {
    const SignUp = (await import('~/pages/sign-up.vue')).default
    const page = await mountSuspended(SignUp, { route: '/sign-up' })
    await page.findAll('button').find(button => button.text().includes('I want to order printing'))!.trigger('click')
    await flushPromises()
    expect(page.find('input[type="tel"]').exists()).toBe(true)
  })
})

describe('join manager page', () => {
  it('renders the email-first form and the share card, and catches a bad email', async () => {
    const Join = (await import('~/pages/join/manager.vue')).default
    const page = await mountSuspended(Join, { route: '/join/manager' })
    expect(page.find('[data-testid="manager-email"]').exists()).toBe(true)
    expect(page.find('[data-testid="manager-invite-card"]').exists()).toBe(true)

    await page.find('[data-testid="manager-email"]').setValue('not-an-email')
    await page.find('form').trigger('submit')
    await flushPromises()
    expect(page.text()).toContain("That email doesn't look right")
  })
})
