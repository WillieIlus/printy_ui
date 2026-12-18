<script setup lang="ts">
import { ref, watch } from 'vue'
import AdminSheet from '~/components/admin/Sheet.vue'

const props = withDefaults(defineProps<{
  open: boolean
  recipientLabel?: string
  description?: string
  busy?: boolean
  error?: string
  sheetId?: string
}>(), {
  recipientLabel: '',
  description: '',
  busy: false,
  error: '',
  sheetId: 'payout-external-sheet',
})

const emit = defineEmits<{
  close: []
  submit: [reference: string]
}>()

const reference = ref('')
const localError = ref('')

watch(() => props.open, (open) => {
  if (open) {
    reference.value = ''
    localError.value = ''
  }
})

function submit() {
  if (props.busy) return
  const value = reference.value.trim()
  if (!value) {
    localError.value = 'Enter the payment reference.'
    return
  }
  localError.value = ''
  emit('submit', value)
}
</script>

<template>
  <AdminSheet
    :open="open"
    title="Mark paid externally"
    eyebrow="External payment"
    :description="description || (recipientLabel ? `Record a manual payment sent to ${recipientLabel}. No M-Pesa request is sent.` : 'Record a manual payment already sent outside Printy. No M-Pesa request is sent.')"
    :busy="busy"
    :error="error || localError"
    :sheet-id="sheetId"
    @close="emit('close')"
  >
    <form id="payout-external-form" class="space-y-3" novalidate @submit.prevent="submit">
      <label class="block">
        <span class="font-mono text-[9.5px] font-medium uppercase tracking-[0.12em] text-ink-3">Payment reference (required)</span>
        <input
          v-model="reference"
          type="text"
          name="reference"
          autocomplete="off"
          :disabled="busy"
          placeholder="e.g. BANK-REF-12345"
          aria-label="Payment reference"
          data-testid="payout-external-reference"
          class="mt-1 h-11 w-full min-w-0 rounded-xl border border-line bg-card px-3 text-base text-ink placeholder:text-ink-3 disabled:opacity-60"
        >
      </label>
      <p class="text-xs text-ink-2">The reference is written to the admin audit log. Status is updated from the server response.</p>
    </form>
    <template #footer>
      <button
        type="button"
        class="inline-flex min-h-11 items-center justify-center rounded-xl border border-line bg-card px-4 text-sm font-semibold text-ink hover:bg-paper-2 disabled:opacity-50"
        :disabled="busy"
        @click="emit('close')"
      >
        Cancel
      </button>
      <button
        type="submit"
        form="payout-external-form"
        class="inline-flex min-h-11 items-center justify-center rounded-xl bg-ink px-4 text-sm font-semibold text-white hover:bg-ink-2 disabled:cursor-not-allowed disabled:opacity-50"
        :disabled="busy || !reference.trim()"
        data-testid="payout-external-submit"
        @click.prevent="submit"
      >
        {{ busy ? 'Recording…' : 'Mark paid externally' }}
      </button>
    </template>
  </AdminSheet>
</template>
