<script setup lang="ts">
import { computed, ref } from 'vue'
import { Building, Eye, EyeOff, Lock, Mail, Phone, User } from 'lucide-vue-next'
import AuthFrame from '~/components/auth/AuthFrame.vue'
import AuthField from '~/components/auth/Field.vue'
import DesignAlert from '~/components/design/Alert.vue'
import DesignButton from '~/components/design/Button.vue'
import DesignChip from '~/components/design/Chip.vue'
import { authInputClass } from '~/utils/design/auth'
import { getApiErrorMessage } from '~/shared/api'
import { useAuthStore } from '~/stores/auth'

definePageMeta({ layout: false, middleware: 'guest' })
useHead({ title: 'Sign Up' })

type SignupRole = 'buyer' | 'manager' | 'printer'
const roles: Array<{ id: SignupRole; title: string; bullets: string[]; cta: string }> = [
  { id: 'buyer', title: 'I need printing', bullets: ['Instant exact quotes', 'Escrow protection', 'Live job tracking'], cta: 'Create buyer account' },
  { id: 'manager', title: 'I coordinate print jobs', bullets: ['Quote board and margin control', 'Printer matching', 'Dispute handling'], cta: 'Create manager account' },
  { id: 'printer', title: 'I own the presses', bullets: ['Matched job requests', 'Shop-floor controls', 'Guaranteed payout'], cta: 'Create printer account' },
]
const capabilities = ['Offset', 'Digital', 'Large format', 'Binding', 'Finishing', 'Foiling', 'Flexo', 'Packaging']

const auth = useAuthStore()
const step = ref<1 | 2 | 3>(1)
const role = ref<SignupRole>('buyer')
const name = ref('')
const organisation = ref('')
const email = ref('')
const phone = ref('')
const password = ref('')
const showPassword = ref(false)
const agree = ref(false)
const error = ref('')
const busy = ref(false)
const selectedCapabilities = ref<string[]>(['Offset'])
const sentTo = ref('')
const cooldown = ref(0)
let cooldownTimer: ReturnType<typeof setInterval> | null = null

const rolePayload = computed(() => role.value === 'buyer' ? 'client' : role.value === 'manager' ? 'partner' : 'production')

function chooseRole(next: SignupRole) {
  role.value = next
  step.value = 2
}

async function submit() {
  error.value = ''
  if (!name.value.trim()) { error.value = 'Enter your name.'; return }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.value)) { error.value = 'Enter a valid email.'; return }
  if (!phone.value.trim()) { error.value = 'Enter a phone number we can reach you on.'; return }
  if (password.value.length < 8) { error.value = 'Choose a password with at least 8 characters.'; return }
  if (!agree.value) { error.value = 'Agree to the Terms to continue.'; return }

  busy.value = true
  try {
    const result = await auth.signUp({
      name: name.value.trim(),
      email: email.value.trim(),
      password: password.value,
      role: rolePayload.value,
      phone: phone.value.trim(),
      ...(role.value === 'printer' && organisation.value ? { shop_name: organisation.value.trim() } : {}),
    })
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
</script>

<template>
  <AuthFrame left-title="One platform. Three ways in." left-body="Buyers, print managers and printers all work on the same job. Each sees only what matters to them." badge="Free to join · no card">
    <div class="flex gap-2" aria-hidden="true">
      <span class="h-1.5 flex-1 rounded-full" :class="step >= 1 ? 'bg-role' : 'bg-paper-3'" />
      <span class="h-1.5 flex-1 rounded-full" :class="step >= 2 ? 'bg-role' : 'bg-paper-3'" />
    </div>

    <div v-if="step === 1" class="mt-5">
      <p class="text-[11px] font-bold uppercase tracking-[0.18em] text-ink-2">Step 1 of 2</p>
      <h2 class="mt-1 text-2xl font-bold tracking-tight">Choose how you'll use Printy</h2>
      <div class="mt-5 flex flex-col gap-3">
        <div v-for="item in roles" :key="item.id" class="rounded-2xl border p-4" :class="role === item.id ? 'border-role bg-role-soft/40' : 'border-line bg-card'">
          <p class="font-bold">{{ item.title }}</p>
          <ul class="mt-1 text-sm text-ink-2">
            <li v-for="bullet in item.bullets" :key="bullet">· {{ bullet }}</li>
          </ul>
          <div class="mt-3">
            <DesignButton :tone="role === item.id ? 'primary' : 'outline'" size="sm" @click="chooseRole(item.id)">{{ item.cta }}</DesignButton>
          </div>
        </div>
      </div>
    </div>

    <form v-else-if="step === 2" class="mt-5 flex flex-col gap-4" @submit.prevent="submit">
      <p class="text-[11px] font-bold uppercase tracking-[0.18em] text-ink-2">Step 2 of 2 · {{ role }}</p>
      <h2 class="text-2xl font-bold tracking-tight">Your details</h2>
      <AuthField label="Full name">
        <span class="relative block"><User class="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-3" aria-hidden="true" /><input v-model="name" autocomplete="name" :class="[authInputClass, 'pl-10']"></span>
      </AuthField>
      <AuthField label="Organisation">
        <span class="relative block"><Building class="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-3" aria-hidden="true" /><input v-model="organisation" autocomplete="organization" :class="[authInputClass, 'pl-10']"></span>
      </AuthField>
      <AuthField label="Email">
        <span class="relative block"><Mail class="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-3" aria-hidden="true" /><input v-model="email" type="email" autocomplete="email" :class="[authInputClass, 'pl-10']"></span>
      </AuthField>
      <AuthField label="Phone">
        <span class="relative block"><Phone class="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-3" aria-hidden="true" /><input v-model="phone" type="tel" autocomplete="tel" :class="[authInputClass, 'pl-10']"></span>
      </AuthField>
      <AuthField label="Password" helper="At least 8 characters">
        <span class="relative block">
          <Lock class="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-3" aria-hidden="true" />
          <input v-model="password" :type="showPassword ? 'text' : 'password'" autocomplete="new-password" :class="[authInputClass, 'pl-10 pr-11']">
          <button type="button" class="absolute right-3 top-1/2 -translate-y-1/2 text-ink-3" :aria-label="showPassword ? 'Hide password' : 'Show password'" @click="showPassword = !showPassword">
            <EyeOff v-if="showPassword" class="h-4 w-4" aria-hidden="true" /><Eye v-else class="h-4 w-4" aria-hidden="true" />
          </button>
        </span>
      </AuthField>
      <AuthField v-if="role === 'printer'" label="What can your shop do?">
        <span class="flex flex-wrap gap-2">
          <DesignChip v-for="capability in capabilities" :key="capability" :selected="selectedCapabilities.includes(capability)" @click="selectedCapabilities = selectedCapabilities.includes(capability) ? selectedCapabilities.filter(item => item !== capability) : [...selectedCapabilities, capability]">{{ capability }}</DesignChip>
        </span>
      </AuthField>
      <p v-if="role === 'manager'" class="text-xs text-ink-2">Printy verifies every manager by hand before clients can see you.</p>
      <label class="flex items-start gap-2 text-sm">
        <input v-model="agree" type="checkbox" class="mt-1">
        <span>I agree to the <NuxtLink to="/terms" class="font-semibold text-role underline">Terms</NuxtLink> and <NuxtLink to="/privacy" class="font-semibold text-role underline">Privacy notice</NuxtLink>.</span>
      </label>
      <DesignAlert v-if="error" kind="error">{{ error }}</DesignAlert>
      <div class="flex gap-3">
        <DesignButton tone="ghost" type="button" @click="step = 1">Back</DesignButton>
        <DesignButton tone="primary" type="submit" class="flex-1" :disabled="busy">
          {{ busy ? 'Creating account…' : 'Create account' }}
        </DesignButton>
      </div>
    </form>

    <div v-else class="mt-5">
      <h2 class="text-2xl font-bold tracking-tight">Check your inbox.</h2>
      <p class="mt-2 text-sm text-ink-2">We sent an activation link to <strong>{{ sentTo }}</strong>. Confirm your email to activate your Printy account, then sign in.</p>
      <DesignAlert v-if="error" kind="error" class="mt-4">{{ error }}</DesignAlert>
      <div class="mt-5 flex flex-col gap-3">
        <DesignButton tone="primary" :disabled="cooldown > 0 || busy" @click="resend">
          {{ cooldown > 0 ? `Resend in ${cooldown}s` : 'Resend activation email' }}
        </DesignButton>
        <DesignButton href="/sign-in" tone="ghost">Go to sign in</DesignButton>
      </div>
    </div>
  </AuthFrame>
</template>
