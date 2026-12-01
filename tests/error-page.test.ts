import { describe, expect, it } from 'vitest'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import type { NuxtError } from '#app'
import ErrorPage from '~/error.vue'

describe('error page', () => {
  it('shows the backend message for API 500s instead of 404 copy', async () => {
    const error = {
      statusCode: 500,
      message: 'An unexpected server error occurred.',
    } as NuxtError
    const wrapper = await mountSuspended(ErrorPage, { props: { error } })

    expect(wrapper.text()).toContain('Error 500')
    expect(wrapper.text()).toContain('Something went wrong.')
    expect(wrapper.text()).toContain('An unexpected server error occurred.')
    expect(wrapper.text()).not.toContain("We couldn't find that page.")
  })

  it('keeps the 404 wording for route errors', async () => {
    const error = {
      statusCode: 404,
      statusMessage: 'Page not found',
      message: 'Page not found',
    } as NuxtError
    const wrapper = await mountSuspended(ErrorPage, { props: { error } })

    expect(wrapper.text()).toContain('Error 404')
    expect(wrapper.text()).toContain("We couldn't find that page.")
    expect(wrapper.text()).toContain('Page not found')
  })
})
