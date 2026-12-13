<script setup lang="ts">
import { computed, ref } from 'vue'
import UiButton from '~/components/UiButton.vue'
import UiCard from '~/components/UiCard.vue'
import UiAlert from '~/components/UiAlert.vue'
import { getApiErrorMessage } from '~/shared/api'
import { friendlySignInError } from '~/shared/auth-errors'
import { resolvePostAuthRedirect } from '~/shared/buyer-entry'
import { peekSignupRole } from '~/shared/signup'
import { useAuthStore } from '~/stores/auth'

definePageMeta({ layout: 'default', middleware: 'guest' })
usePageSeo({ title: 'Sign In', description: 'Sign in to your Printy account.', noindex: true })

type Mode = 'email' | 'phone'

const auth = useAuthStore()
const route = useRoute()
const mode = ref<Mode>('email')
const email = ref('')
const phone = ref('')
const password = ref('')
const showPassword = ref(false)
const rememberMe = ref(true)
const error = ref('')
const busy = ref(false)

const redirect = computed(() => typeof route.query.redirect === 'string' ? route.query.redirect : null)
const canSubmit = computed(() => Boolean(password.value) && (mode.value === 'email' ? Boolean(email.value.trim()) : Boolean(phone.value.trim())))
// Sign-in is blocked until the activation email is confirmed — offer the
// resend right where the printer applicant is stuck.
const needsActivation = computed(() => /verif|activat/i.test(error.value))
const resending = ref(false)
const resendNote = ref('')

function switchMode(next: Mode) {
  mode.value = next
  error.value = ''
  resendNote.value = ''
}

async function resendActivation() {
  const target = email.value.trim()
  if (resending.value || !target) return
  resending.value = true
  resendNote.value = ''
  try {
    await auth.resendConfirmation(target)
    error.value = ''
    resendNote.value = 'Activation email sent — check your inbox (and spam folder).'
  } catch (caught) {
    error.value = getApiErrorMessage(caught, 'We could not resend the email. Try again.')
  } finally {
    resending.value = false
  }
}

async function submit() {
  if (!canSubmit.value || busy.value) return
  error.value = ''
  busy.value = true
  try {
    if (mode.value === 'phone') await auth.signInWithPhone(phone.value.trim(), password.value, rememberMe.value)
    else await auth.signIn(email.value.trim(), password.value, rememberMe.value)
    // Printer applicants who confirmed their email come back here without a
    // ?redirect= — send them straight to shop setup until their shop exists.
    const fallback = (!redirect.value && peekSignupRole() === 'printer' && auth.dashboardRole !== 'production')
      ? '/app/printer/shop'
      : null
    await navigateTo(resolvePostAuthRedirect({ redirect: redirect.value ?? fallback, dashboardRole: auth.dashboardRole }))
  } catch (caught) {
    // QA BUG-036: "No active account found with the given credentials." → plain words.
    error.value = friendlySignInError(caught, mode.value)
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <div class="mx-auto grid max-w-5xl gap-8 px-4 py-16 md:grid-cols-2">
    <div>
      <h1 class="text-4xl font-bold">Welcome back. Your jobs kept moving.</h1>
      <p class="mt-3 text-ink-2">Sign in to see price estimates, approve artwork, and see what is happening with every job.</p>
    </div>

    <UiCard>
      <p class="eyebrow">Sign in</p>
      <h2 class="mt-2 text-2xl font-bold">Your Printy account</h2>
      <p v-if="redirect" class="mt-3 rounded-xl bg-mint p-3 text-sm">Sign in to continue where you left off.</p>

      <div class="mt-4 flex gap-2">
        <button type="button" class="chip" :aria-pressed="mode === 'email'" @click="switchMode('email')">Email</button>
        <button type="button" class="chip" :aria-pressed="mode === 'phone'" @click="switchMode('phone')">Phone</button>
      </div>

      <form class="mt-4 space-y-4" @submit.prevent="submit">
        <label v-if="mode === 'email'" class="field">
          Email
          <input v-model="email" class="w-full" type="email" autocomplete="email" placeholder="you@company.co.ke">
        </label>
        <label v-else class="field">
          Phone
          <input v-model="phone" class="w-full" type="tel" autocomplete="tel" placeholder="07XX XXX XXX">
        </label>
        <label class="field">
          Password
          <span class="relative block">
            <input
              v-model="password"
              class="w-full"
              data-testid="signin-password"
              :type="showPassword ? 'text' : 'password'"
              :style="{ paddingRight: '3.5rem' }"
              autocomplete="current-password"
              placeholder="••••••••"
            >
            <button
              type="button"
              class="absolute inset-y-0 right-0 px-3 text-xs font-bold text-ink-2 hover:text-ink"
              :aria-label="showPassword ? 'Hide password' : 'Show password'"
              @click="showPassword = !showPassword"
            >{{ showPassword ? 'Hide' : 'Show' }}</button>
          </span>
        </label>

        <label class="flex items-center gap-2 text-sm">
          <input v-model="rememberMe" type="checkbox">
          Keep me signed in on this device
        </label>

        <UiAlert v-if="route.query.expired === '1' && !error">Your session expired. Sign in again to continue.</UiAlert>
        <UiAlert v-if="error">{{ error }}</UiAlert>
        <div v-if="needsActivation && mode === 'email'" class="rounded-xl border border-brand/30 bg-mint p-3 text-sm">
          <p>Confirm your email first — we can send the activation link again.</p>
          <UiButton class="mt-2" tone="outline" :disabled="resending || !email.trim()" @click="resendActivation">
            {{ resending ? 'Sending…' : 'Resend activation email' }}
          </UiButton>
        </div>
        <p v-if="resendNote" class="text-sm font-semibold text-brand">{{ resendNote }}</p>
        <UiButton type="submit" class="w-full" :disabled="busy || !canSubmit">{{ busy ? 'Signing in…' : 'Sign in' }}</UiButton>

        <NuxtLink to="/auth/forgot-password" class="block text-sm text-brand underline">Forgot password?</NuxtLink>
        <p class="text-sm">New to Printy? <NuxtLink to="/sign-up" class="text-brand underline">Create an account</NuxtLink></p>
      </form>
    </UiCard>
  </div>
</template>
