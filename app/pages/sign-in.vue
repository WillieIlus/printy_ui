<script setup lang="ts">
import { computed, ref } from 'vue'
import UiButton from '~/components/UiButton.vue'
import UiCard from '~/components/UiCard.vue'
import UiAlert from '~/components/UiAlert.vue'
import { getApiErrorMessage } from '~/shared/api'
import { resolvePostAuthRedirect } from '~/shared/buyer-entry'
import { useAuthStore } from '~/stores/auth'

definePageMeta({ layout: 'default', middleware: 'guest' })
useHead({ title: 'Sign In' })

type Mode = 'email' | 'phone'

const auth = useAuthStore()
const route = useRoute()
const mode = ref<Mode>('email')
const email = ref('')
const phone = ref('')
const password = ref('')
const error = ref('')
const busy = ref(false)

const redirect = computed(() => typeof route.query.redirect === 'string' ? route.query.redirect : null)
const canSubmit = computed(() => Boolean(password.value) && (mode.value === 'email' ? Boolean(email.value.trim()) : Boolean(phone.value.trim())))

function switchMode(next: Mode) {
  mode.value = next
  error.value = ''
}

async function submit() {
  if (!canSubmit.value || busy.value) return
  error.value = ''
  busy.value = true
  try {
    if (mode.value === 'phone') await auth.signInWithPhone(phone.value.trim(), password.value)
    else await auth.signIn(email.value.trim(), password.value)
    await navigateTo(resolvePostAuthRedirect({ redirect: redirect.value, dashboardRole: auth.dashboardRole }))
  } catch (caught) {
    error.value = getApiErrorMessage(caught, 'Could not sign in. Check your details and try again.')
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
          <input v-model="email" type="email" autocomplete="email" placeholder="you@company.co.ke">
        </label>
        <label v-else class="field">
          Phone
          <input v-model="phone" type="tel" autocomplete="tel" placeholder="07XX XXX XXX">
        </label>
        <label class="field">
          Password
          <input v-model="password" type="password" autocomplete="current-password" placeholder="••••••••">
        </label>

        <UiAlert v-if="error">{{ error }}</UiAlert>
        <UiButton type="submit" class="w-full" :disabled="busy || !canSubmit">{{ busy ? 'Signing in…' : 'Sign in' }}</UiButton>

        <NuxtLink to="/auth/forgot-password" class="block text-sm text-brand underline">Forgot password?</NuxtLink>
        <p class="text-sm">New to Printy? <NuxtLink to="/sign-up" class="text-brand underline">Create an account</NuxtLink></p>
      </form>
    </UiCard>
  </div>
</template>
