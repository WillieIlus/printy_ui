<script setup lang="ts">
import { computed, ref } from 'vue'
import { Check } from 'lucide-vue-next'
import AuthFrame from '~/components/auth/AuthFrame.vue'
import AuthField from '~/components/auth/Field.vue'
import DesignAlert from '~/components/design/Alert.vue'
import DesignButton from '~/components/design/Button.vue'
import { authInputClass } from '~/utils/design/auth'
import { getApiErrorMessage } from '~/shared/api'
import { useAuthStore } from '~/stores/auth'

definePageMeta({ layout: false })
useHead({ title: 'Client invite' })

const auth = useAuthStore()
const route = useRoute()
const token = computed(() => String(route.query.token || '').trim())
const password = ref('')
const confirm = ref('')
const error = ref('')
const busy = ref(false)
const claimed = ref(false)

async function submit() {
  error.value = ''
  if (!token.value) { error.value = 'This invite link is missing its token. Ask your manager for a new link.'; return }
  if (password.value.length < 8) { error.value = 'Choose a password with at least 8 characters.'; return }
  if (password.value !== confirm.value) { error.value = 'Those passwords do not match.'; return }
  busy.value = true
  try {
    await auth.claimClientInvite({ token: token.value, password: password.value })
    claimed.value = true
  } catch (caught) {
    error.value = getApiErrorMessage(caught, 'This invite has expired. Ask your manager to send you a new link.')
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <AuthFrame left-title="Your manager invited you to Printy." left-body="Track your print jobs and approve each step in one place.">
    <p class="text-[11px] font-bold uppercase tracking-[0.18em] text-ink-2">Client invite</p>
    <h2 class="mt-2 text-2xl font-bold tracking-tight">Claim your account</h2>

    <div v-if="claimed" class="mt-5">
      <p class="flex items-center gap-2 font-bold"><Check class="h-5 w-5 text-delivered" aria-hidden="true" /> Account claimed</p>
      <p class="mt-2 text-sm text-ink-2">Your Printy account is ready. Your manager's jobs are in your buyer desk.</p>
      <div class="mt-5"><DesignButton href="/app/buyer" tone="primary" size="lg" class="w-full">Open my orders</DesignButton></div>
    </div>

    <template v-else>
      <div v-if="!token" class="mt-5">
        <DesignAlert kind="error">This invite link is missing its token. Ask your manager for a new link.</DesignAlert>
      </div>
      <form v-else class="mt-5 flex flex-col gap-4" @submit.prevent="submit">
        <p class="rounded-xl bg-paper-2 p-4 text-sm">Set a password to open the account your manager created for you. Your jobs stay linked to your manager.</p>
        <AuthField label="Create a password" helper="At least 8 characters">
          <input v-model="password" type="password" autocomplete="new-password" :class="authInputClass">
        </AuthField>
        <AuthField label="Confirm password">
          <input v-model="confirm" type="password" autocomplete="new-password" :class="authInputClass">
        </AuthField>
        <DesignAlert v-if="error" kind="error">{{ error }}</DesignAlert>
        <DesignButton tone="primary" size="lg" type="submit" :disabled="busy">{{ busy ? 'Claiming…' : 'Claim my account' }}</DesignButton>
      </form>
    </template>
  </AuthFrame>
</template>
