<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue'
import UiButton from '~/components/UiButton.vue'
import UiCard from '~/components/UiCard.vue'
import UiAlert from '~/components/UiAlert.vue'
import AuthField from '~/components/auth/Field.vue'
import { authInputClass } from '~/utils/design/auth'
import { getApiErrorMessage } from '~/shared/api'
import { friendlySignUpError, signUpPhoneError } from '~/shared/auth-errors'
import {
  buildSignUpPayload,
  rememberSignupDetails,
  rememberSignupRole,
  signInHrefFor,
  type SignUpRole,
} from '~/shared/signup'
import { useAuthStore } from '~/stores/auth'

definePageMeta({ layout: 'default', middleware: 'guest' })
usePageSeo({
  title: 'Sign Up',
  description: 'Create a Printy account as a buyer, print manager or print shop.',
  noindex: true,
})

type SignupRole = SignUpRole

const auth = useAuthStore()
const route = useRoute()
// Deep links like /sign-up?role=printer preselect a role and skip the chooser
// (used by the "start as a printer" calls to action).
const requestedRole = typeof route.query.role === 'string' ? route.query.role : ''
const startsAtDetails = requestedRole === 'printer' || requestedRole === 'manager'
const step = ref<1 | 2 | 3>(startsAtDetails ? 2 : 1)
const role = ref<SignupRole>(startsAtDetails ? (requestedRole as SignupRole) : 'buyer')
// The manager invite link (/join/manager) hands over the email already typed,
// so the form opens with one less field to fill.
const requestedEmail = typeof route.query.email === 'string' ? route.query.email : ''
const name = ref('')
const organisation = ref('')
const email = ref(requestedEmail)
const phone = ref('')
const password = ref('')
const agree = ref(false)
const showPassword = ref(false)
const error = ref('')
const fieldErrors = ref<Record<string, string>>({})
const busy = ref(false)
const sentTo = ref('')
const cooldown = ref(0)
let cooldownTimer: ReturnType<typeof setInterval> | null = null

const roleOptions = [
  { key: 'buyer', title: 'I want to order printing', desc: 'Find managers and follow every job' },
  { key: 'manager', title: 'I manage print jobs', desc: 'Quote clients and coordinate printers' },
  { key: 'printer', title: 'I run a print shop', desc: 'Get found by managers and set your prices' },
] as const

function chooseRole(next: SignupRole) {
  role.value = next
  fieldErrors.value = {}
  error.value = ''
  step.value = 2
}

const requestedRedirect = typeof route.query.redirect === 'string' && route.query.redirect.startsWith('/') && !route.query.redirect.startsWith('//')
  ? route.query.redirect
  : ''
const signInHref = computed(() => requestedRedirect
  ? `/sign-in?redirect=${encodeURIComponent(requestedRedirect)}`
  : signInHrefFor(role.value))
const passwordHint = computed(() => {
  if (!password.value) return 'At least 8 characters'
  const missing = 8 - password.value.length
  return missing <= 0 ? '✓ Good — at least 8 characters' : `${missing} more character${missing === 1 ? '' : 's'} to go`
})

function validate(): boolean {
  const errs: Record<string, string> = {}
  if (!name.value.trim()) errs.name = 'What should we call you?'
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.value.trim())) errs.email = "That email doesn't look right — check for typos."
  const phoneError = signUpPhoneError(phone.value)
  if (phoneError) errs.phone = phoneError
  if (password.value.length < 8) errs.password = 'Use at least 8 characters.'
  if (!agree.value) errs.agree = 'Tick the box so we can create your account.'
  fieldErrors.value = errs
  return Object.keys(errs).length === 0
}

async function submit() {
  error.value = ''
  if (!validate()) return

  busy.value = true
  try {
    rememberSignupRole(role.value)
    if (role.value === 'printer') {
      rememberSignupDetails({
        organisation: organisation.value.trim(),
        phone: phone.value.trim(),
      })
    }
    const payload = buildSignUpPayload(role.value, {
      name: name.value,
      email: email.value,
      password: password.value,
      phone: phone.value,
      organisation: organisation.value,
    })
    const result = await auth.signUp(payload, { production: role.value === 'printer' })
    sentTo.value = result.email || email.value.trim()
    step.value = 3
  } catch (caught) {
    // QA BUG-036: plain words, shown next to the field they are about.
    const view = friendlySignUpError(caught)
    fieldErrors.value = { ...fieldErrors.value, ...view.fieldErrors }
    error.value = view.message
  } finally {
    busy.value = false
  }
}

function startCooldown() {
  cooldown.value = 30
  if (cooldownTimer) clearInterval(cooldownTimer)
  cooldownTimer = setInterval(() => {
    cooldown.value -= 1
    if (cooldown.value <= 0 && cooldownTimer) {
      clearInterval(cooldownTimer)
      cooldownTimer = null
      cooldown.value = 0
    }
  }, 1000)
}

async function resend() {
  if (cooldown.value > 0 || busy.value) return
  busy.value = true
  error.value = ''
  try {
    await auth.resendConfirmation(sentTo.value)
    startCooldown()
  } catch (caught) {
    error.value = getApiErrorMessage(caught, 'We could not send a new activation email.')
  } finally {
    busy.value = false
  }
}

onBeforeUnmount(() => {
  if (cooldownTimer) clearInterval(cooldownTimer)
})
</script>

<template>
  <div class="mx-auto grid max-w-5xl gap-8 px-4 py-16 md:grid-cols-2">
    <div>
      <h1 class="text-4xl font-bold">One platform. Three ways in.</h1>
      <p class="mt-3">Buyers, print managers and printers all work on the same job. Each sees only what matters to them.</p>
    </div>

    <UiCard>
      <template v-if="step === 1">
        <p class="eyebrow">Step 1 of 2</p>
        <h2 class="mt-1 text-2xl font-bold">What brings you here?</h2>
        <p class="mt-1 text-sm text-ink-2">Pick one — you can always do more later.</p>
        <button v-for="r in roleOptions" :key="r.key" type="button" class="mt-3 block w-full rounded-xl border border-line p-4 text-left transition hover:border-brand/50 hover:bg-mint/40" @click="chooseRole(r.key)">
          <span class="block font-bold">{{ r.title }} →</span>
          <span class="mt-0.5 block text-xs font-normal text-ink-2">{{ r.desc }}</span>
        </button>
      </template>

      <template v-else-if="step === 2">
        <p class="eyebrow">Step 2 of 2</p>
        <h2 class="mt-1 text-2xl font-bold">Your details</h2>
        <p v-if="role === 'printer'" class="mt-2 rounded-xl bg-mint p-3 text-sm">
          Nice — right after this you'll open your shop and set your prices. About two minutes total.
        </p>
        <p v-else-if="role === 'manager'" class="mt-2 rounded-xl bg-mint p-3 text-sm">
          Manager sign-up: your name, email and a password. We'll send one activation link to your inbox.
        </p>
        <form class="mt-4 space-y-3" @submit.prevent="submit">
          <AuthField label="What should we call you?" :error="fieldErrors.name">
            <input v-model="name" :class="authInputClass" autocomplete="name" placeholder="Amina" autofocus @input="fieldErrors.name = ''">
          </AuthField>
          <AuthField v-if="role === 'printer'" label="Shop name (optional)" :error="fieldErrors.organisation">
            <input v-model="organisation" :class="authInputClass" placeholder="e.g. Quick Prints" autocomplete="organization" @input="fieldErrors.organisation = ''">
          </AuthField>
          <AuthField label="Email" helper="You'll tap a link here to confirm — check for typos" :error="fieldErrors.email">
            <input v-model="email" type="email" :class="authInputClass" autocomplete="email" placeholder="you@example.com" @input="fieldErrors.email = ''">
          </AuthField>
          <AuthField v-if="role !== 'manager'" label="Phone (optional)" helper="So managers can reach you" :error="fieldErrors.phone">
            <input v-model="phone" type="tel" :class="authInputClass" autocomplete="tel" placeholder="07XX XXX XXX" @input="fieldErrors.phone = ''">
          </AuthField>
          <AuthField label="Password" :helper="passwordHint" :error="fieldErrors.password">
            <span class="relative block">
              <input
                v-model="password"
                :type="showPassword ? 'text' : 'password'"
                :class="`${authInputClass} pr-16`"
                autocomplete="new-password"
                @input="fieldErrors.password = ''"
              >
              <button
                type="button"
                class="absolute inset-y-0 right-0 px-3 text-xs font-bold text-ink-2 hover:text-ink"
                :aria-label="showPassword ? 'Hide password' : 'Show password'"
                @click="showPassword = !showPassword"
              >{{ showPassword ? 'Hide' : 'Show' }}</button>
            </span>
          </AuthField>
          <label class="flex gap-2 text-sm">
            <input v-model="agree" type="checkbox" @change="fieldErrors.agree = ''">
            I agree to the <NuxtLink to="/terms" class="text-brand underline">Terms</NuxtLink> and <NuxtLink to="/privacy" class="text-brand underline">Privacy notice</NuxtLink>
          </label>
          <p v-if="fieldErrors.agree" role="alert" class="text-xs font-semibold text-red">{{ fieldErrors.agree }}</p>
          <UiAlert v-if="error">{{ error }}</UiAlert>
          <div class="flex gap-2">
            <UiButton tone="outline" type="button" @click="step = 1">Back</UiButton>
            <UiButton type="submit" :disabled="busy">{{ busy ? 'Creating account…' : role === 'printer' ? 'Create my account →' : 'Create account' }}</UiButton>
          </div>
        </form>
      </template>

      <template v-else>
        <h2 class="text-2xl font-bold">Check your inbox.</h2>
        <p class="my-4">We sent an activation link to <strong>{{ sentTo }}</strong>. Confirm your email to activate your Printy account, then sign in.</p>
        <p v-if="role === 'printer'" class="mb-4 rounded-xl border border-brand/30 bg-mint p-3 text-sm">After you sign in we'll walk you through opening your shop and setting your prices — it takes about two minutes.</p>
        <UiAlert v-if="error" class="mb-4">{{ error }}</UiAlert>
        <div class="flex flex-wrap gap-2">
          <UiButton tone="outline" :disabled="cooldown > 0 || busy" @click="resend">{{ cooldown > 0 ? `Resend in ${cooldown}s` : 'Resend activation email' }}</UiButton>
          <UiButton :to="signInHref">Go to sign in</UiButton>
        </div>
      </template>
    </UiCard>
  </div>
</template>
