<script setup lang="ts">
import { computed, ref } from 'vue'
import { ArrowRight, Eye, EyeOff, Loader2, Lock, Mail, Smartphone } from 'lucide-vue-next'
import AuthFrame from '~/components/auth/AuthFrame.vue'
import AuthField from '~/components/auth/Field.vue'
import DesignAlert from '~/components/design/Alert.vue'
import DesignButton from '~/components/design/Button.vue'
import { authInputClass } from '~/utils/design/auth'
import { getApiErrorMessage } from '~/shared/api'
import { resolvePostAuthRedirect } from '~/shared/buyer-entry'
import { useAuthStore } from '~/stores/auth'

definePageMeta({ layout: false, middleware: 'guest' })
useHead({ title: 'Sign In' })

type Mode = 'email' | 'phone'
const modes: Array<{ value: Mode; label: string }> = [
  { value: 'email', label: 'Email' },
  { value: 'phone', label: 'Phone' },
]

const auth = useAuthStore()
const route = useRoute()
const mode = ref<Mode>('email')
const email = ref('')
const phone = ref('')
const password = ref('')
const showPassword = ref(false)
const busy = ref(false)
const error = ref('')

const redirect = computed(() => typeof route.query.redirect === 'string' ? route.query.redirect : null)
const canSubmit = computed(() => Boolean(password.value) && (mode.value === 'email' ? Boolean(email.value) : Boolean(phone.value.trim())))

function switchMode(next: Mode) {
  mode.value = next
  error.value = ''
}

async function submit() {
  if (!canSubmit.value || busy.value) return
  error.value = ''
  busy.value = true
  try {
    if (mode.value === 'phone') {
      await auth.signInWithPhone(phone.value.trim(), password.value)
    } else {
      await auth.signIn(email.value.trim(), password.value)
    }
    await navigateTo(resolvePostAuthRedirect({ redirect: redirect.value, dashboardRole: auth.dashboardRole }))
  } catch (caught) {
    error.value = getApiErrorMessage(caught, 'Could not sign in. Check your details and try again.')
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <AuthFrame left-title="Welcome back. Your jobs kept moving." left-body="Sign in to unlock live pricing, approve artwork, and see exactly who has the ball on every job.">
    <p class="text-[11px] font-bold uppercase tracking-[0.18em] text-ink-2">Sign in</p>
    <h2 class="mt-1 text-2xl font-bold tracking-tight">Your Printy account</h2>

    <div class="mt-5 flex rounded-full border border-line bg-paper-2 p-1" role="group" aria-label="Sign in mode">
      <button v-for="option in modes" :key="option.value" type="button" :aria-pressed="mode === option.value" class="flex-1 rounded-full py-2 text-sm font-bold capitalize" :class="mode === option.value ? 'bg-role text-white' : 'text-ink-2'" @click="switchMode(option.value)">
        {{ option.label }}
      </button>
    </div>

    <form class="mt-5 flex flex-col gap-4" @submit.prevent="submit">
      <AuthField v-if="mode === 'email'" label="Email">
        <span class="relative block">
          <Mail class="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-3" aria-hidden="true" />
          <input v-model="email" type="email" autocomplete="email" placeholder="you@company.co.ke" :class="[authInputClass, 'pl-10']">
        </span>
      </AuthField>
      <AuthField v-else label="Phone" helper="Onboarded by your print manager? Sign in with the phone number they used. No email needed.">
        <span class="relative block">
          <Smartphone class="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-3" aria-hidden="true" />
          <input v-model="phone" type="tel" autocomplete="tel" placeholder="07XX XXX XXX" :class="[authInputClass, 'pl-10']">
        </span>
      </AuthField>
      <AuthField label="Password">
        <span class="relative block">
          <Lock class="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-3" aria-hidden="true" />
          <input v-model="password" :type="showPassword ? 'text' : 'password'" autocomplete="current-password" placeholder="••••••••" :class="[authInputClass, 'pl-10 pr-11']">
          <button type="button" class="absolute right-3 top-1/2 -translate-y-1/2 text-ink-3" :aria-label="showPassword ? 'Hide password' : 'Show password'" @click="showPassword = !showPassword">
            <EyeOff v-if="showPassword" class="h-4 w-4" aria-hidden="true" />
            <Eye v-else class="h-4 w-4" aria-hidden="true" />
          </button>
        </span>
      </AuthField>

      <div class="flex justify-end">
        <NuxtLink to="/auth/forgot-password" class="text-[10px] font-semibold uppercase tracking-[0.14em] text-ink-2 hover:text-role">Forgot password?</NuxtLink>
      </div>

      <DesignAlert v-if="error" kind="error">{{ error }}</DesignAlert>

      <DesignButton type="submit" tone="primary" size="lg" :disabled="busy || !canSubmit" class="w-full">
        <Loader2 v-if="busy" class="h-4 w-4 animate-spin" aria-hidden="true" />
        <template v-else>Sign in <ArrowRight class="h-4 w-4" aria-hidden="true" /></template>
      </DesignButton>
    </form>

    <div class="mt-4 text-center text-[12.5px] text-ink-2">
      New to Printy? <NuxtLink to="/sign-up" class="font-semibold text-role underline underline-offset-4">Create an account</NuxtLink>
    </div>
  </AuthFrame>
</template>
