<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { Check } from 'lucide-vue-next'
import AuthFrame from '~/components/auth/AuthFrame.vue'
import DesignAlert from '~/components/design/Alert.vue'
import DesignButton from '~/components/design/Button.vue'
import { getApiErrorMessage } from '~/shared/api'
import { useAuthStore } from '~/stores/auth'

definePageMeta({ layout: false, middleware: 'guest' })
useHead({ title: 'Confirm Email' })

const auth = useAuthStore()
const route = useRoute()
const state = ref<'loading' | 'ok' | 'error'>('loading')
const error = ref('')
const key = computed(() => String(route.query.key || route.query.token || '').trim())

onMounted(async () => {
  if (!key.value) {
    state.value = 'error'
    error.value = 'This confirmation link is missing its key. Open the link from the email again.'
    return
  }
  try {
    await auth.confirmEmail(key.value)
    state.value = 'ok'
  } catch (caught) {
    state.value = 'error'
    error.value = getApiErrorMessage(caught, 'This link has expired or was already used.')
  }
})
</script>

<template>
  <AuthFrame left-title="Confirm your email." left-body="One click and your workspace is ready.">
    <div v-if="state === 'loading'">
      <div class="h-4 w-3/4 animate-pulse rounded bg-paper-3" />
      <div class="mt-2 h-4 w-1/2 animate-pulse rounded bg-paper-3" />
      <p class="mt-4 text-sm text-ink-2">Confirming your email…</p>
    </div>
    <div v-else-if="state === 'ok'">
      <p class="flex items-center gap-2 font-bold"><Check class="h-5 w-5 text-delivered" aria-hidden="true" /> Email confirmed</p>
      <div class="mt-5"><DesignButton href="/sign-in" tone="primary" size="lg" class="w-full">Enter Printy</DesignButton></div>
    </div>
    <div v-else>
      <DesignAlert kind="error">{{ error }}</DesignAlert>
      <div class="mt-5"><DesignButton href="/sign-up" tone="primary" size="lg" class="w-full">Resend confirmation email</DesignButton></div>
    </div>
  </AuthFrame>
</template>
