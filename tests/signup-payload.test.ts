import { beforeEach, describe, expect, it } from 'vitest'
import {
  buildSignUpPayload,
  clearSignupRole,
  peekSignupDetails,
  peekSignupRole,
  rememberSignupDetails,
  rememberSignupRole,
  signInHrefFor,
  signUpPath,
} from '~/shared/signup'
import { isValidKenyanPhone, normalizeKenyanPhone } from '~/shared/phone'

const fields = {
  name: '  Amina K. ',
  email: 'amina@example.com',
  password: 'supersecret',
  phone: '0712345678',
  organisation: ' Quick Prints ',
}

describe('buildSignUpPayload', () => {
  it('omits the role field for printer sign-up (backend /register/production/ rejects any role)', () => {
    const payload = buildSignUpPayload('printer', fields)
    expect(payload).not.toHaveProperty('role')
    expect(payload).toMatchObject({
      name: 'Amina K.',
      email: 'amina@example.com',
      phone: '254712345678',
      shop_name: 'Quick Prints',
    })
  })

  it('omits shop_name for printers who leave the organisation blank', () => {
    const payload = buildSignUpPayload('printer', { ...fields, organisation: '   ' })
    expect(payload).not.toHaveProperty('role')
    expect(payload).not.toHaveProperty('shop_name')
  })

  it('maps buyers to the client role', () => {
    expect(buildSignUpPayload('buyer', fields)).toMatchObject({ role: 'client' })
  })

  it('lower-cases the email so a case variant cannot create a duplicate', () => {
    expect(buildSignUpPayload('buyer', { ...fields, email: ' Amina@Example.COM ' }).email).toBe('amina@example.com')
  })

  it('maps managers to the partner role', () => {
    expect(buildSignUpPayload('manager', fields)).toMatchObject({ role: 'partner' })
  })
})

describe('Kenyan phone input', () => {
  it('accepts the formatted +254 number and normalizes it', () => {
    expect(normalizeKenyanPhone('+254 722 000 111')).toBe('254722000111')
    expect(normalizeKenyanPhone('0722 000 111')).toBe('254722000111')
    expect(normalizeKenyanPhone('0172 200 011')).toBe('254172200011')
    expect(isValidKenyanPhone('+254 722 000 111')).toBe(true)
    expect(isValidKenyanPhone('0722 000 111')).toBe(true)
  })
})

describe('signUpPath', () => {
  it('sends printers to the production registration endpoint', () => {
    expect(signUpPath('printer')).toBe('/auth/register/production/')
  })

  it('keeps buyers and managers on the generic endpoint', () => {
    expect(signUpPath('buyer')).toBe('/auth/register/')
    expect(signUpPath('manager')).toBe('/auth/register/')
  })
})

describe('signInHrefFor', () => {
  it('routes printers to shop setup after signing in', () => {
    expect(signInHrefFor('printer')).toBe('/sign-in?redirect=/app/printer/shop')
  })

  it('sends everyone else to plain sign-in', () => {
    expect(signInHrefFor('buyer')).toBe('/sign-in')
    expect(signInHrefFor('manager')).toBe('/sign-in')
  })
})

describe('signup role handoff (localStorage)', () => {
  beforeEach(() => clearSignupRole())

  it('remembers the printer role across the email-confirmation detour', () => {
    expect(peekSignupRole()).toBeNull()
    rememberSignupRole('printer')
    expect(peekSignupRole()).toBe('printer')
  })

  it('clears the flag once the shop exists', () => {
    rememberSignupRole('printer')
    clearSignupRole()
    expect(peekSignupRole()).toBeNull()
  })

  it('ignores unexpected stored values', () => {
    window.localStorage.setItem('printy_signup_role', 'nope')
    expect(peekSignupRole()).toBeNull()
  })

  it('remembers sign-up details to prefill the shop form, and clears them with the role', () => {
    expect(peekSignupDetails()).toBeNull()
    rememberSignupDetails({ organisation: 'Quick Prints', phone: '0712 345 678' })
    expect(peekSignupDetails()).toEqual({ organisation: 'Quick Prints', phone: '0712 345 678' })
    clearSignupRole()
    expect(peekSignupDetails()).toBeNull()
  })

  it('survives corrupted stored details', () => {
    window.localStorage.setItem('printy_signup_details', '{not json')
    expect(peekSignupDetails()).toBeNull()
  })
})
