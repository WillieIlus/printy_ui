<script setup lang="ts">
import { ref } from 'vue'
import { Check } from 'lucide-vue-next'
import AuthFrame from '~/components/auth/AuthFrame.vue'
import AuthField from '~/components/auth/Field.vue'
import DesignAlert from '~/components/design/Alert.vue'
import DesignButton from '~/components/design/Button.vue'
import { authInputClass } from '~/utils/design/auth'
import { getApiErrorMessage } from '~/shared/api'
import { useAuthStore } from '~/stores/auth'

definePageMeta({ layout: false, middleware: 'guest' })
useHead({ title: 'Forgot Password' })

const auth = useAuthStore()
const email = ref('')
const error = ref('')
const done = ref(false)
const busy = ref(false)
const cooldown = ref(0)
let timer: ReturnType<typeof setInterval> | null = null

function startCooldown() {
  cooldown.value = 30
  if (timer) clearInterval(timer)
  timer = setInterval(() => {
    cooldown.value -= 1
    if (cooldown.value <= 0 && timer) {
      clearInterval(timer)
      timer = null
      cooldown.value = 0
    }
  }, 1000)
}

async function submit() {
  error.value = ''
  if (!email.value.trim()) { error.value = 'Enter the email on your account.'; return }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.value)) { error.value = 'Enter a valid email.'; return }
  busy.value = true
  try {
    await auth.forgotPassword(email.value.trim())
    done.value = true
  } catch (caught) {
    error.value = getApiErrorMessage(caught, 'We could not send the reset link. Try again.')
  } finally {
    busy.value = false
  }
}

async function resend() {
  if (cooldown.value > 0 || busy.value) return
  busy.value = true
  error.value = ''
  try {
    await auth.forgotPassword(email.value.trim())
    startCooldown()
  } catch (caught) {
    error.value = getApiErrorMessage(caught, 'We could not send the reset link. Try again.')
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <AuthFrame left-title="Reset your password." left-body="Enter the email on your account and we'll send you a link.">
    <p class="text-[11px] font-bold uppercase tracking-[0.18em] text-ink-2">Password</p>
    <h2 class="mt-1 text-2xl font-bold tracking-tight">Reset your password</h2>
    <template v-if="!done">
      <form class="mt-5 flex flex-col gap-4" @submit.prevent="submit">
        <p class="text-sm text-ink-2">Enter the email on your account and we'll send you a link.</p>
        <AuthField label="Email" :error="error">
          <input v-model="email" type="email" autocomplete="email" :class="authInputClass">
        </AuthField>
        <DesignButton tone="primary" size="lg" type="submit" :disabled="busy">{{ busy ? 'Sending…' : 'Send reset link' }}</DesignButton>
      </form>
    </template>
    <div v-else class="mt-5">
      <p class="flex items-center gap-2 font-bold"><Check class="h-5 w-5 text-delivered" aria-hidden="true" /> Check your inbox</p>
      <p class="mt-2 text-sm text-ink-2">If that email has an account, we've sent a reset link. It works for one hour.</p>
      <DesignAlert v-if="error" kind="error" class="mt-4">{{ error }}</DesignAlert>
      <div class="mt-5 flex flex-col gap-3">
        <DesignButton tone="primary" :disabled="cooldown > 0 || busy" @click="resend">{{ cooldown > 0 ? `Resend in ${cooldown}s` : 'Resend link' }}</DesignButton>
        <DesignButton href="/sign-in" tone="ghost">Back to sign in</DesignButton>
      </div>
    </div>
    <p class="mt-5 text-xs text-ink-2">Signed up through your manager with a phone number? Ask your manager to send you a new invite link.</p>
  </AuthFrame>
</template>
