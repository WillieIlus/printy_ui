<script setup lang="ts">
import { onMounted, ref } from 'vue'
import DesignAlert from '~/components/design/Alert.vue'
import DesignButton from '~/components/design/Button.vue'
import DesignCard from '~/components/design/Card.vue'
import DesignEmptyNote from '~/components/design/EmptyNote.vue'
import DesignSectionLabel from '~/components/design/SectionLabel.vue'
import DesignStatusPill from '~/components/design/StatusPill.vue'
import AuthField from '~/components/auth/Field.vue'
import { authInputClass } from '~/utils/design/auth'
import { partnerClientKey } from '~/utils/partner-clients'
import { useManagerStore } from '~/stores/manager'
import type { PartnerClientRow } from '~/shared/types'
import { isValidKenyanPhone, normalizeKenyanPhone } from '~/shared/phone'

definePageMeta({ layout: 'manager', middleware: 'proto-role' })
useHead({ title: 'Clients' })

const manager = useManagerStore()
const formOpen = ref(false)
const name = ref('')
const phone = ref('')
const email = ref('')
const permission = ref(false)
const error = ref('')
const busy = ref(false)

function key(client: PartnerClientRow, index: number): string {
  return partnerClientKey(client, index)
}

async function save() {
  error.value = ''
  if (!name.value.trim()) { error.value = "Enter the client's name."; return }
  if (!phone.value.trim()) { error.value = "Enter the client's phone number."; return }
  if (!isValidKenyanPhone(phone.value)) { error.value = 'Enter a valid Kenyan phone number, for example 07XX XXX XXX.'; return }
  if (!permission.value) { error.value = "Confirm you have the client's permission to contact them."; return }
  busy.value = true
  try {
    const created = await manager.createClient({
      name: name.value.trim(),
      phone: normalizeKenyanPhone(phone.value),
      ...(email.value.trim() ? { email: email.value.trim().toLowerCase() } : {}),
    })
    if (!created) {
      error.value = manager.error
      return
    }
    name.value = ''
    phone.value = ''
    email.value = ''
    permission.value = false
    formOpen.value = false
  } finally {
    busy.value = false
  }
}

onMounted(() => { manager.fetchClients() })
</script>

<template>
  <div>
    <div class="flex flex-wrap items-start justify-between gap-4">
      <div>
        <DesignSectionLabel>Manager desk</DesignSectionLabel>
        <h1 class="mt-1 text-3xl font-bold tracking-tight md:text-4xl">Clients</h1>
      </div>
      <DesignButton tone="primary" @click="formOpen = !formOpen">{{ formOpen ? 'Close' : 'Add client' }}</DesignButton>
    </div>

    <DesignCard v-if="formOpen" class="mt-6 p-6">
      <form class="flex flex-col gap-4" @submit.prevent="save">
        <AuthField label="Name" :error="error && !name ? error : undefined">
          <input v-model="name" :class="authInputClass">
        </AuthField>
        <AuthField label="Phone or WhatsApp" :error="error && name && !phone ? error : undefined">
          <input v-model="phone" type="tel" :class="authInputClass">
        </AuthField>
        <AuthField label="Email (optional)">
          <input v-model="email" type="email" :class="authInputClass">
        </AuthField>
        <label class="flex items-start gap-2 text-sm">
          <input v-model="permission" type="checkbox" class="mt-1">
          <span>I have the client's permission to contact them.</span>
        </label>
        <DesignAlert v-if="error" kind="error">{{ error }}</DesignAlert>
        <div><DesignButton tone="primary" type="submit" :disabled="busy">{{ busy ? 'Saving…' : 'Save client' }}</DesignButton></div>
      </form>
    </DesignCard>

    <div v-if="manager.loading && !manager.clients.length" class="mt-6 flex flex-col gap-3">
      <div v-for="i in 3" :key="i" class="h-20 animate-pulse rounded-2xl border border-line bg-card" />
    </div>

    <div v-else class="mt-6 flex flex-col gap-3">
      <NuxtLink
        v-for="(client, index) in manager.clients"
        :key="key(client, index)"
        :to="`/app/manager/clients/${key(client, index)}`"
        class="rounded-2xl border border-line bg-card p-4 shadow-card transition-all hover:-translate-y-0.5"
      >
        <div class="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p class="font-bold">{{ client.name }}</p>
            <p class="text-sm text-ink-2">{{ client.phone || 'No phone' }}{{ client.email ? ` · ${client.email}` : ' · No email' }}</p>
            <p class="mt-1 text-xs text-ink-2">{{ client.status || client.company || 'Client' }}</p>
          </div>
          <DesignStatusPill :kind="client.is_offline ? 'amber' : 'gray'">
            {{ client.is_offline ? 'Added by you · no Printy fee' : 'Printy client' }}
          </DesignStatusPill>
        </div>
      </NuxtLink>
      <DesignEmptyNote v-if="!manager.clients.length">No clients yet. Add one to start a quote for them.</DesignEmptyNote>
    </div>
  </div>
</template>
