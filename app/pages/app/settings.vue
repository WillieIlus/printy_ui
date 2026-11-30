<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import WorkspaceShell from '~/components/layout/WorkspaceShell.vue'
import DesignAlert from '~/components/design/Alert.vue'
import DesignButton from '~/components/design/Button.vue'
import DesignCard from '~/components/design/Card.vue'
import DesignSectionLabel from '~/components/design/SectionLabel.vue'
import AuthField from '~/components/auth/Field.vue'
import { authInputClass } from '~/utils/design/auth'
import { getApiErrorMessage } from '~/shared/api'
import { useAuthStore } from '~/stores/auth'
import { useProfileStore } from '~/stores/profile'
import { protoRoleFor } from '~/shared/workspace'

definePageMeta({ layout: false, middleware: 'auth' })
useHead({ title: 'Settings' })

const auth = useAuthStore()
const profile = useProfileStore()

const form = reactive({ bio: '', phone: '', address: '', city: '', state: '', country: '', postal_code: '' })
const error = ref('')
const saved = ref('')

const role = computed(() => {
  const proto = protoRoleFor(auth.dashboardRole)
  return proto === 'admin' ? 'buyer' : proto
})
const initials = computed(() => {
  const name = auth.user?.name || ''
  const parts = name.trim().split(/\s+/).filter(Boolean)
  return (parts.length > 1 ? `${parts[0]?.[0] ?? ''}${parts[parts.length - 1]?.[0] ?? ''}` : name.slice(0, 2)).toUpperCase() || 'P'
})

function hydrate() {
  const row = profile.profile
  form.bio = row?.bio || ''
  form.phone = row?.phone || auth.user?.phone || ''
  form.address = row?.address || ''
  form.city = row?.city || ''
  form.state = row?.state || ''
  form.country = row?.country || ''
  form.postal_code = row?.postal_code || ''
}

async function save() {
  error.value = ''
  saved.value = ''
  try {
    await profile.update({ ...form })
    saved.value = 'Settings saved.'
  } catch (caught) {
    error.value = getApiErrorMessage(caught, 'We could not save your settings.')
  }
}

async function onAvatar(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  error.value = ''
  saved.value = ''
  try {
    await profile.uploadAvatar(file)
    saved.value = 'Photo updated.'
  } catch (caught) {
    error.value = getApiErrorMessage(caught, 'We could not upload that photo.')
  } finally {
    input.value = ''
  }
}

onMounted(async () => {
  await profile.fetch()
  hydrate()
})
</script>

<template>
  <WorkspaceShell :role="role" :crumbs="[{ label: 'Settings' }]">
    <DesignSectionLabel>Account</DesignSectionLabel>
    <h1 class="mt-1 text-3xl font-bold tracking-tight">Settings</h1>

    <div v-if="profile.loading && !profile.profile" class="mt-6 h-48 animate-pulse rounded-3xl border border-line bg-card" />

    <template v-else>
      <DesignCard class="mt-6 p-6">
        <div class="flex items-center gap-4">
          <span class="flex h-16 w-16 items-center justify-center overflow-hidden rounded-full bg-role text-lg font-bold text-white">
            <img v-if="profile.avatarUrl" :src="profile.avatarUrl" alt="Avatar" class="h-full w-full object-cover">
            <template v-else>{{ initials }}</template>
          </span>
          <div class="min-w-0 flex-1">
            <p class="font-bold">{{ auth.user?.name || 'Your account' }}</p>
            <p class="text-sm text-ink-2">{{ auth.user?.email }}</p>
          </div>
          <label class="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-line-strong bg-card px-4 py-2.5 text-[11px] font-bold uppercase tracking-wider text-ink-2 hover:border-role hover:text-role">
            {{ profile.uploading ? 'Uploading…' : 'Change photo' }}
            <input type="file" accept="image/*" class="hidden" @change="onAvatar">
          </label>
        </div>
      </DesignCard>

      <DesignCard class="mt-4 p-6">
        <form class="grid gap-4 sm:grid-cols-2" @submit.prevent="save">
          <AuthField label="About" class="sm:col-span-2">
            <textarea v-model="form.bio" rows="3" :class="authInputClass" placeholder="A short line about you or your business." />
          </AuthField>
          <AuthField label="Phone"><input v-model="form.phone" type="tel" :class="authInputClass"></AuthField>
          <AuthField label="Postal code"><input v-model="form.postal_code" :class="authInputClass"></AuthField>
          <AuthField label="Address" class="sm:col-span-2"><input v-model="form.address" :class="authInputClass"></AuthField>
          <AuthField label="City"><input v-model="form.city" :class="authInputClass"></AuthField>
          <AuthField label="State / county"><input v-model="form.state" :class="authInputClass"></AuthField>
          <AuthField label="Country"><input v-model="form.country" :class="authInputClass"></AuthField>
          <div class="flex flex-wrap items-center gap-3 sm:col-span-2">
            <DesignButton tone="primary" type="submit" :disabled="profile.saving">{{ profile.saving ? 'Saving…' : 'Save changes' }}</DesignButton>
            <NuxtLink to="/auth/change-password" class="text-xs font-bold uppercase tracking-wider text-role underline underline-offset-4">Change password</NuxtLink>
          </div>
          <DesignAlert v-if="error" kind="error" class="sm:col-span-2">{{ error }}</DesignAlert>
          <p v-if="saved" role="status" class="text-sm font-semibold text-delivered sm:col-span-2">{{ saved }}</p>
        </form>
      </DesignCard>
    </template>
  </WorkspaceShell>
</template>
