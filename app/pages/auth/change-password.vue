<script setup lang="ts">
import { ref } from 'vue'
import AuthFrame from '~/components/auth/AuthFrame.vue'
import AuthField from '~/components/auth/Field.vue'
import DesignAlert from '~/components/design/Alert.vue'
import DesignButton from '~/components/design/Button.vue'
import { authInputClass } from '~/utils/design/auth'
import { getApiErrorMessage } from '~/shared/api'
import { useAuthStore } from '~/stores/auth'

definePageMeta({ layout: false, middleware: 'auth' })
useHead({ title: 'Change Password' })

const auth = useAuthStore()
const current = ref('')
const password = ref('')
const confirm = ref('')
const error = ref('')
const done = ref(false)
const busy = ref(false)

async function submit() {
  error.value = ''
  if (!current.value) { error.value = 'Enter your current password.'; return }
  if (password.value.length < 8) { error.value = 'Choose a password with at least 8 characters.'; return }
  if (password.value !== confirm.value) { error.value = 'Those passwords do not match.'; return }
  busy.value = true
  try {
    await auth.changePassword(current.value, password.value)
    done.value = true
  } catch (caught) {
    error.value = getApiErrorMessage(caught, 'We could not change your password. Check your current password.')
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <AuthFrame left-title="Change your password." left-body="Keep your account safe. Use a password you have not used before.">
    <form class="flex flex-col gap-4" @submit.prevent="submit">
      <h2 class="text-2xl font-bold tracking-tight">Change password</h2>
      <AuthField label="Current password">
        <input v-model="current" type="password" autocomplete="current-password" :class="authInputClass">
      </AuthField>
      <AuthField label="New password" helper="At least 8 characters">
        <input v-model="password" type="password" autocomplete="new-password" :class="authInputClass">
      </AuthField>
      <AuthField label="Confirm new password">
        <input v-model="confirm" type="password" autocomplete="new-password" :class="authInputClass">
      </AuthField>
      <DesignAlert v-if="error" kind="error">{{ error }}</DesignAlert>
      <p v-if="done" role="status" class="text-sm font-semibold text-delivered">Password changed.</p>
      <DesignButton tone="primary" size="lg" type="submit" :disabled="busy">{{ busy ? 'Changing…' : 'Change password' }}</DesignButton>
    </form>
  </AuthFrame>
</template>
