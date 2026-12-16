<script setup lang="ts">
import { onBeforeUnmount, onMounted } from 'vue'
import { Loader2, X } from 'lucide-vue-next'

const props = withDefaults(defineProps<{
  open: boolean
  title: string
  description?: string
  confirmLabel?: string
  cancelLabel?: string
  tone?: 'primary' | 'danger'
  busy?: boolean
  error?: string
  confirmDisabled?: boolean
}>(), {
  description: '',
  confirmLabel: 'Confirm',
  cancelLabel: 'Cancel',
  tone: 'primary',
  busy: false,
  error: '',
  confirmDisabled: false,
})

const emit = defineEmits<{ confirm: []; cancel: [] }>()

function onKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape' && props.open && !props.busy) emit('cancel')
}

onMounted(() => window.addEventListener('keydown', onKeydown))
onBeforeUnmount(() => window.removeEventListener('keydown', onKeydown))
</script>

<template>
  <div
    v-if="open"
    class="fixed inset-0 z-50 flex items-end justify-center bg-ink/45 p-4 backdrop-blur-sm sm:items-center"
    role="presentation"
    @click.self="!busy && emit('cancel')"
  >
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="admin-confirm-title"
      class="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-line bg-card p-5 shadow-card"
    >
      <div class="flex items-start justify-between gap-3">
        <h2 id="admin-confirm-title" class="text-lg font-bold tracking-tight text-ink">{{ title }}</h2>
        <button
          type="button"
          class="rounded-lg p-1 text-ink-3 hover:bg-paper-2 hover:text-ink disabled:opacity-50"
          :disabled="busy"
          aria-label="Close dialog"
          @click="emit('cancel')"
        >
          <X class="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
      <p v-if="description" class="mt-1.5 text-sm text-ink-2">{{ description }}</p>
      <div v-if="$slots.default" class="mt-4">
        <slot />
      </div>
      <div v-if="error" role="alert" class="mt-4 rounded-xl border border-red/30 bg-red-soft px-3 py-2 text-[13px] text-red">
        {{ error }}
      </div>
      <div class="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <button
          type="button"
          class="inline-flex h-10 items-center justify-center rounded-xl border border-line bg-card px-4 text-sm font-semibold text-ink hover:bg-paper-2 disabled:cursor-not-allowed disabled:opacity-50"
          :disabled="busy"
          @click="emit('cancel')"
        >
          {{ cancelLabel }}
        </button>
        <button
          type="button"
          class="inline-flex h-10 items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50"
          :class="tone === 'danger' ? 'bg-red hover:bg-red/90' : 'bg-ink hover:bg-ink-2'"
          :disabled="busy || confirmDisabled"
          :aria-busy="busy ? 'true' : undefined"
          @click="emit('confirm')"
        >
          <Loader2 v-if="busy" class="h-4 w-4 animate-spin" aria-hidden="true" />
          {{ busy ? 'Working…' : confirmLabel }}
        </button>
      </div>
    </div>
  </div>
</template>
