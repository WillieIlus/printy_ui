<script setup lang="ts">
import { computed, ref } from 'vue'
import AdminConfirmModal from '~/components/admin/ConfirmModal.vue'
import DesignAlert from '~/components/design/Alert.vue'
import { API } from '~/shared/api-paths'
import { getApiErrorMessage } from '~/shared/api'

const props = defineProps<{
  kind: 'manager' | 'printer'
  targetId: number | string
  status?: string
}>()

const emit = defineEmits<{ updated: [payload: Record<string, any>] }>()

const { api } = useApi()

const decision = ref<'approve' | 'reject' | null>(null)
const reason = ref('')
const busy = ref(false)
const error = ref('')
const success = ref('')

const subject = computed(() => (props.kind === 'manager' ? 'manager' : 'shop'))
const modalTitle = computed(() => {
  if (decision.value === 'approve') return `Approve ${subject.value}?`
  return `Reject ${subject.value}?`
})
const modalDescription = computed(() => {
  if (decision.value === 'approve') {
    return props.kind === 'manager'
      ? 'Approving verifies this manager so they can carry client work. The decision is written to the admin audit log.'
      : 'Approving verifies this shop and makes it publicly available. The shop rate card must be complete and usable.'
  }
  return props.kind === 'manager'
    ? 'Rejecting removes verification and deactivates the broker profile. A reason is required and is written to the audit log.'
    : 'Rejecting deactivates the shop and removes it from public listing. A reason is required and is written to the audit log.'
})
const confirmLabel = computed(() => (decision.value === 'approve' ? 'Confirm approval' : 'Confirm rejection'))
const confirmDisabled = computed(() => decision.value === 'reject' && !reason.value.trim())

function open(next: 'approve' | 'reject') {
  success.value = ''
  error.value = ''
  reason.value = ''
  decision.value = next
}

function close() {
  if (busy.value) return
  decision.value = null
  error.value = ''
}

async function confirm() {
  if (busy.value || !decision.value) return
  if (decision.value === 'reject' && !reason.value.trim()) {
    error.value = 'A rejection reason is required.'
    return
  }
  busy.value = true
  error.value = ''
  success.value = ''
  const currentDecision = decision.value
  const payload = { decision: currentDecision, reason: reason.value.trim() }
  try {
    const updated = await api<Record<string, any>>(
      props.kind === 'manager' ? API.admin.managerDecision(props.targetId) : API.admin.printerDecision(props.targetId),
      { method: 'POST', body: payload },
    )
    decision.value = null
    reason.value = ''
    success.value = `${subject.value === 'manager' ? 'Manager' : 'Shop'} ${currentDecision === 'approve' ? 'approved' : 'rejected'}.`
    emit('updated', updated)
  } catch (err: unknown) {
    error.value = getApiErrorMessage(err, `That ${currentDecision === 'approve' ? 'approval' : 'rejection'} could not be saved.`)
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <div class="space-y-3">
    <div v-if="status" class="text-[13px] text-ink-2">
      Current verification status: <span class="font-semibold text-ink">{{ status }}</span>
    </div>
    <div class="flex flex-wrap gap-2">
      <button
        type="button"
        class="inline-flex h-10 items-center rounded-xl bg-ink px-4 text-sm font-semibold text-white hover:bg-ink-2 disabled:opacity-50"
        :disabled="busy"
        @click="open('approve')"
      >
        Approve {{ subject }}
      </button>
      <button
        type="button"
        class="inline-flex h-10 items-center rounded-xl border border-red/30 bg-red-soft px-4 text-sm font-semibold text-red hover:bg-red-soft/80 disabled:opacity-50"
        :disabled="busy"
        @click="open('reject')"
      >
        Reject {{ subject }}
      </button>
    </div>
    <DesignAlert v-if="success" kind="success">{{ success }}</DesignAlert>
    <DesignAlert v-if="error && !decision" kind="error">{{ error }}</DesignAlert>

    <AdminConfirmModal
      :open="decision !== null"
      :title="modalTitle"
      :description="modalDescription"
      :confirm-label="confirmLabel"
      :tone="decision === 'reject' ? 'danger' : 'primary'"
      :busy="busy"
      :error="error"
      :confirm-disabled="confirmDisabled"
      @confirm="confirm"
      @cancel="close"
    >
      <label class="block">
        <span class="font-mono text-[9.5px] font-medium uppercase tracking-[0.12em] text-ink-3">
          Reason <span v-if="decision === 'reject'">(required)</span><span v-else>(optional)</span>
        </span>
        <textarea
          v-model="reason"
          rows="3"
          maxlength="500"
          :disabled="busy"
          :placeholder="decision === 'reject' ? 'Explain why this application is being rejected' : 'Optional note for the audit log'"
          class="mt-1 w-full rounded-xl border border-line bg-card px-3 py-2 text-sm text-ink placeholder:text-ink-3 disabled:opacity-60"
        />
      </label>
    </AdminConfirmModal>
  </div>
</template>
