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

definePageMeta({ layout: false, middleware: 'guest' })
useHead({ title: 'Reset Password' })

const auth = useAuthStore()
const route = useRoute()
const key = computed(() => String(route.query.key || route.query.token || '').trim())
const password = ref('')
const confirm = ref('')
const error = ref('')
const done = ref(false)
const busy = ref(false)

async function submit() {
  error.value = ''
  if (!key.value) { error.value = 'This reset link is missing its key. Request a new one.'; return }
  if (password.value.length < 8) { error.value = 'Choose a password with at least 8 characters.'; return }
  if (password.value !== confirm.value) { error.value = 'Those passwords do not match.'; return }
  busy.value = true
  try {
    await auth.resetPassword({ key: key.value, password: password.value })
    done.value = true
  } catch (caught) {
    error.value = getApiErrorMessage(caught, 'Printy could not reset your password. The link may have expired.')
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <AuthFrame left-title="Choose a new password." left-body="Pick a strong password you have not used before.">
    <template v-if="!key">
      <DesignAlert kind="error">Printy could not reset your password. The link may have expired. Request a new one.</DesignAlert>
      <div class="mt-5"><DesignButton href="/auth/forgot-password" tone="primary" size="lg" class="w-full">Request a new link</DesignButton></div>
    </template>
    <template v-else-if="!done">
      <form class="flex flex-col gap-4" @submit.prevent="submit">
        <h2 class="text-2xl font-bold tracking-tight">Choose a new password</h2>
        <AuthField label="New password" helper="At least 8 characters">
          <input v-model="password" type="password" autocomplete="new-password" :class="authInputClass">
        </AuthField>
        <AuthField label="Confirm new password">
          <input v-model="confirm" type="password" autocomplete="new-password" :class="authInputClass">
        </AuthField>
        <DesignAlert v-if="error" kind="error">{{ error }}</DesignAlert>
        <DesignButton tone="primary" size="lg" type="submit" :disabled="busy">{{ busy ? 'Updating…' : 'Update password' }}</DesignButton>
      </form>
    </template>
    <div v-else>
      <p class="flex items-center gap-2 font-bold"><Check class="h-5 w-5 text-delivered" aria-hidden="true" /> Password updated</p>
      <div class="mt-5"><DesignButton href="/sign-in" tone="primary" size="lg" class="w-full">Sign in</DesignButton></div>
    </div>
  </AuthFrame>
</template>
