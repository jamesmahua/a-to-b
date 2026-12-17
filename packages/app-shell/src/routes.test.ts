import { describe, expect, it } from 'vitest'
import { afterSignUpPath, canSelfSignUp, safeNextPath, signUpCopy, signedOutRoute, withNext } from './routes'

describe('safeNextPath', () => {
  it('keeps paths inside the app', () => {
    expect(safeNextPath('/apply')).toBe('/apply')
    expect(safeNextPath('/track/abc?x=1')).toBe('/track/abc?x=1')
    expect(safeNextPath(['/checkout', '/other'])).toBe('/checkout')
  })

  it('refuses anything that could leave the app', () => {
    expect(safeNextPath('https://evil.example')).toBe('/')
    expect(safeNextPath('//evil.example')).toBe('/')
    expect(safeNextPath('/\\evil.example')).toBe('/')
    expect(safeNextPath('apply')).toBe('/')
    expect(safeNextPath(undefined)).toBe('/')
    expect(safeNextPath('')).toBe('/')
  })
})

describe('withNext', () => {
  it('adds next only when it is not the home page', () => {
    expect(withNext('/login', '/')).toBe('/login')
    expect(withNext('/register', '/apply')).toBe('/register?next=%2Fapply')
    expect(withNext('/login', '/track/a b')).toBe('/login?next=%2Ftrack%2Fa%20b')
  })
})

describe('signedOutRoute', () => {
  it('sends "Apply to drive" visitors to sign-up first, then back to the form', () => {
    expect(signedOutRoute('driver', '/apply')).toBe('/register?next=%2Fapply')
  })

  it('sends returning drivers to log in', () => {
    expect(signedOutRoute('driver', '/')).toBe('/login')
    expect(signedOutRoute('driver', '/apply/extra')).toBe('/login?next=%2Fapply%2Fextra')
  })

  it('keeps log in first in the other apps', () => {
    expect(signedOutRoute('customer', '/checkout')).toBe('/login?next=%2Fcheckout')
    expect(signedOutRoute('customer', '/apply')).toBe('/login?next=%2Fapply')
    expect(signedOutRoute('store_admin', '/products')).toBe('/login?next=%2Fproducts')
    expect(signedOutRoute('super_admin', '/drivers')).toBe('/login?next=%2Fdrivers')
  })

  it('never trusts the path it is given', () => {
    expect(signedOutRoute('driver', '//evil.example')).toBe('/login')
  })
})

describe('sign-up per app', () => {
  it('lets everyone but super admins sign up', () => {
    expect(canSelfSignUp('customer')).toBe(true)
    expect(canSelfSignUp('store_admin')).toBe(true)
    expect(canSelfSignUp('driver')).toBe(true)
    expect(canSelfSignUp('super_admin')).toBe(false)
  })

  it('names the account being created', () => {
    expect(signUpCopy('driver').heading).toBe('Create your driver account')
    expect(signUpCopy('store_admin').heading).toBe('Create your store account')
    expect(signUpCopy('customer').heading).toBe('Create your account')
  })
})

describe('store registration entry points (v0.12.0)', () => {
  it('sends logged-out visitors to /setup to sign up first, and back again', () => {
    expect(signedOutRoute('store_admin', '/setup')).toBe('/register?next=%2Fsetup')
    // Other store pages still open on log in
    expect(signedOutRoute('store_admin', '/products')).toBe('/login?next=%2Fproducts')
  })

  it('sends new store accounts to the registration form after sign-up', () => {
    expect(afterSignUpPath('store_admin', '/')).toBe('/setup')
    expect(afterSignUpPath('store_admin', '/brand')).toBe('/brand')
    expect(afterSignUpPath('driver', '/')).toBe('/')
    expect(afterSignUpPath('driver', '/apply')).toBe('/apply')
    expect(afterSignUpPath('customer', '/')).toBe('/')
  })
})
