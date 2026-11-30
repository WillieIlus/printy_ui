<script setup lang="ts">
import { ref } from 'vue'
import { Check } from 'lucide-vue-next'
import AuthFrame from '~/components/auth/AuthFrame.vue'
import AuthField from '~/components/auth/Field.vue'
import DesignAlert from '~/components/design/Alert.vue'
import DesignButton from '~/components/design/Button.vue'
import { authInputClass } from '~/utils/design/auth'
import { getApiErrorMessage } from '~/shared/api'
import { useOfflineClaimStore } from '~/stores/offline-claim'

definePageMeta({ layout: false, middleware: 'auth' })
useHead({ title: 'Claim a quote' })

const offline = useOfflineClaimStore()
const token = ref('')
const error = ref('')
const done = ref(false)

async function submit() {
  error.value = ''
  if (!token.value.trim()) { error.value = 'Enter the claim token from your quote.'; return }
  offline.reset()
  try {
    await offline.claim(token.value.trim())
    if (offline.claimed) done.value = true
    else error.value = 'That token is not valid or was already claimed.'
  } catch (caught) {
    error.value = getApiErrorMessage(caught, "That token isn't valid or was already claimed.")
  }
}
</script>

<template>
  <AuthFrame left-title="Bring your jobs into Printy." left-body="Claim the quote your manager created for you.">
    <h2 class="text-2xl font-bold tracking-tight">Claim a quote</h2>

    <div v-if="done" class="mt-5 flex flex-col gap-4">
      <p class="flex items-center gap-2 font-bold"><Check class="h-5 w-5 text-delivered" aria-hidden="true" /> Claimed</p>
      <p class="text-sm text-ink-2">The quote is on your account. Find it under Quotes awaiting a reply.</p>
      <DesignButton href="/app/buyer" tone="primary" size="lg">Open orders</DesignButton>
    </div>

    <form v-else class="mt-5 flex flex-col gap-4" @submit.prevent="submit">
      <AuthField label="Quote token" :error="error">
        <input v-model="token" :class="authInputClass" placeholder="Enter your token">
      </AuthField>
      <DesignButton tone="primary" size="lg" type="submit" :disabled="offline.claiming">{{ offline.claiming ? 'Claiming…' : 'Claim quote' }}</DesignButton>
      <p class="text-xs text-ink-2">The token is on the quote your manager sent you. It can be claimed once.</p>
    </form>
  </AuthFrame>
</template>
