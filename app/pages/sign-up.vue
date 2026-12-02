<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue'
import UiButton from '~/components/UiButton.vue'
import UiCard from '~/components/UiCard.vue'
import UiAlert from '~/components/UiAlert.vue'
import { getApiErrorMessage } from '~/shared/api'
import { buildSignUpPayload, rememberSignupRole, signInHrefFor, type SignUpRole } from '~/shared/signup'
import { useAuthStore } from '~/stores/auth'

definePageMeta({ layout: 'default', middleware: 'guest' })
useHead({ title: 'Sign Up' })

type SignupRole = SignUpRole

const auth = useAuthStore()
const route = useRoute()
// Deep links like /sign-up?role=printer preselect a role and skip the chooser
// (used by the "start as a printer" calls to action).
const requestedRole = typeof route.query.role === 'string' ? route.query.role : ''
const startsAtDetails = requestedRole === 'printer' || requestedRole === 'manager'
const step = ref<1 | 2 | 3>(startsAtDetails ? 2 : 1)
const role = ref<SignupRole>(startsAtDetails ? (requestedRole as SignupRole) : 'buyer')
const name = ref('')
const organisation = ref('')
const email = ref('')
const phone = ref('')
const password = ref('')
const agree = ref(false)
const error = ref('')
const busy = ref(false)
const sentTo = ref('')
const cooldown = ref(0)
let cooldownTimer: ReturnType<typeof setInterval> | null = null

function chooseRole(next: SignupRole) {
  role.value = next
  step.value = 2
}

const organisationLabel = computed(() => (role.value === 'printer' ? 'Shop name (optional)' : 'Organisation'))
const signInHref = computed(() => signInHrefFor(role.value))

async function submit() {
  error.value = ''
  if (!name.value.trim()) { error.value = 'Enter your name.'; return }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.value)) { error.value = 'Enter a valid email.'; return }
  if (!phone.value.trim()) { error.value = 'Enter a phone number we can reach you on.'; return }
  if (password.value.length < 8) { error.value = 'Choose a password with at least 8 characters.'; return }
  if (!agree.value) { error.value = 'Agree to the Terms to continue.'; return }

  busy.value = true
  try {
    rememberSignupRole(role.value)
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
    error.value = getApiErrorMessage(caught, 'We could not create your account. Check your details and try again.')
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
        <h2 class="text-2xl font-bold">Choose how you'll use Printy</h2>
        <button v-for="r in (['buyer', 'manager', 'printer'] as SignupRole[])" :key="r" type="button" class="mt-3 block w-full rounded-xl border border-line p-4 text-left font-bold capitalize" @click="chooseRole(r)">
          Create {{ r }} account →
        </button>
      </template>

      <template v-else-if="step === 2">
        <h2 class="text-2xl font-bold">Your details</h2>
        <form class="mt-4 space-y-3" @submit.prevent="submit">
          <label class="field">Full name<input v-model="name" autocomplete="name"></label>
          <label class="field">{{ organisationLabel }}<input v-model="organisation" :placeholder="role === 'printer' ? 'e.g. Quick Prints' : ''" autocomplete="organization"></label>
          <label class="field">Email<input v-model="email" type="email" autocomplete="email"></label>
          <label class="field">Phone<input v-model="phone" type="tel" autocomplete="tel"></label>
          <label class="field">Password<input v-model="password" type="password" autocomplete="new-password"></label>
          <label class="flex gap-2 text-sm">
            <input v-model="agree" type="checkbox">
            I agree to the <NuxtLink to="/terms" class="text-brand underline">Terms</NuxtLink> and <NuxtLink to="/privacy" class="text-brand underline">Privacy notice</NuxtLink>
          </label>
          <UiAlert v-if="error">{{ error }}</UiAlert>
          <div class="flex gap-2">
            <UiButton tone="outline" type="button" @click="step = 1">Back</UiButton>
            <UiButton type="submit" :disabled="busy">{{ busy ? 'Creating account…' : 'Create account' }}</UiButton>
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
