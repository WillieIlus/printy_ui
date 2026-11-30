<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import UiButton from '~/components/UiButton.vue'
import UiCard from '~/components/UiCard.vue'
import UiAlert from '~/components/UiAlert.vue'
import { getApiErrorMessage } from '~/shared/api'
import { useAuthStore } from '~/stores/auth'

definePageMeta({ layout: 'default' })
useHead({ title: 'Account' })

const route = useRoute()
const auth = useAuthStore()

const KINDS = ['forgot-password', 'reset-password', 'confirm-email', 'change-password'] as const
type Kind = (typeof KINDS)[number]

const kind = computed<Kind>(() => {
  const value = String(route.params.page || '')
  if (!KINDS.includes(value as Kind)) throw createError({ statusCode: 404, statusMessage: 'Page not found' })
  return value as Kind
})

const email = ref('')
const current = ref('')
const password = ref('')
const confirm = ref('')
const error = ref('')
const status = ref('')
const busy = ref(false)
const confirmState = ref<'loading' | 'ok' | 'error'>('loading')
const confirmError = ref('')

const key = computed(() => String(route.query.key || route.query.token || '').trim())
const title = computed(() => {
  if (kind.value === 'forgot-password') return 'Reset your password'
  if (kind.value === 'confirm-email') return 'Confirm your email'
  if (kind.value === 'change-password') return 'Change your password'
  return 'Choose a new password'
})
const isForgot = computed(() => kind.value === 'forgot-password')
const isChange = computed(() => kind.value === 'change-password')
const isReset = computed(() => kind.value === 'reset-password')

async function submit() {
  error.value = ''
  status.value = ''
  if (isForgot.value) {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.value)) { error.value = 'Enter a valid email.'; return }
    busy.value = true
    try {
      await auth.forgotPassword(email.value.trim())
      status.value = 'Check your inbox'
    } catch (caught) {
      error.value = getApiErrorMessage(caught, 'We could not send the reset link.')
    } finally {
      busy.value = false
    }
    return
  }

  if (isChange.value && !current.value) { error.value = 'Enter your current password.'; return }
  if (isReset.value && !key.value) { error.value = 'This reset link is missing its key. Request a new one.'; return }
  if (password.value.length < 8) { error.value = 'Choose a password with at least 8 characters.'; return }
  if (password.value !== confirm.value) { error.value = 'Those passwords do not match.'; return }

  busy.value = true
  try {
    if (isChange.value) await auth.changePassword(current.value, password.value)
    else await auth.resetPassword({ key: key.value, password: password.value })
    status.value = isChange.value ? 'Password changed.' : 'Password updated'
  } catch (caught) {
    error.value = getApiErrorMessage(caught, 'We could not update your password.')
  } finally {
    busy.value = false
  }
}

onMounted(async () => {
  await auth.initialize(true)
  if (isChange.value && !auth.isAuthenticated) {
    await navigateTo('/sign-in?redirect=/auth/change-password')
    return
  }
  if (kind.value === 'confirm-email') {
    if (!key.value) {
      confirmState.value = 'error'
      confirmError.value = 'This confirmation link is missing its key. Open the link from the email again.'
      return
    }
    try {
      await auth.confirmEmail(key.value)
      confirmState.value = 'ok'
    } catch (caught) {
      confirmState.value = 'error'
      confirmError.value = getApiErrorMessage(caught, 'This link has expired or was already used.')
    }
  }
})
</script>

<template>
  <div class="mx-auto max-w-xl px-4 py-16">
    <UiCard>
      <h1 class="text-2xl font-bold">{{ title }}</h1>

      <template v-if="kind === 'confirm-email'">
        <div v-if="confirmState === 'loading'" class="mt-4">
          <p class="text-sm text-ink-2">Confirming your email…</p>
        </div>
        <template v-else-if="confirmState === 'ok'">
          <p class="my-4">Email confirmed.</p>
          <UiButton to="/sign-in">Sign in</UiButton>
        </template>
        <template v-else>
          <UiAlert class="mt-4">{{ confirmError }}</UiAlert>
          <div class="mt-4"><UiButton to="/sign-up">Resend confirmation email</UiButton></div>
        </template>
      </template>

      <template v-else-if="status">
        <p class="my-4 font-bold">{{ status }}</p>
        <p class="my-2 text-sm text-ink-2">{{ isForgot ? 'If that email has an account, we have sent a reset link.' : 'You can sign in with your new password.' }}</p>
        <div class="flex flex-wrap gap-2">
          <UiButton v-if="isForgot" to="/auth/forgot-password" tone="outline">Send another link</UiButton>
          <UiButton to="/sign-in">Sign in</UiButton>
        </div>
      </template>

      <form v-else class="mt-4 space-y-4" @submit.prevent="submit">
        <label v-if="isForgot" class="field">Email<input v-model="email" type="email" autocomplete="email"></label>
        <template v-else>
          <label v-if="isChange" class="field">Current password<input v-model="current" type="password" autocomplete="current-password"></label>
          <label class="field">New password<input v-model="password" type="password" autocomplete="new-password"></label>
          <label class="field">Confirm new password<input v-model="confirm" type="password" autocomplete="new-password"></label>
        </template>
        <UiAlert v-if="error">{{ error }}</UiAlert>
        <UiButton type="submit" :disabled="busy">{{ busy ? 'Saving…' : (isForgot ? 'Send reset link' : 'Update password') }}</UiButton>
      </form>

      <NuxtLink to="/sign-in" class="mt-4 block text-sm text-brand underline">Back to sign in</NuxtLink>
    </UiCard>
  </div>
</template>
