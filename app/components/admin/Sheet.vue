<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted } from 'vue'
import { X } from 'lucide-vue-next'

const props = withDefaults(defineProps<{
  open: boolean
  title: string
  eyebrow?: string
  description?: string
  busy?: boolean
  error?: string
  sheetId?: string
  closeLabel?: string
}>(), {
  eyebrow: '',
  description: '',
  busy: false,
  error: '',
  sheetId: 'admin-sheet',
  closeLabel: 'Close',
})

const emit = defineEmits<{ close: [] }>()

const titleId = computed(() => `${props.sheetId}-title`)

function close() {
  if (props.busy) return
  emit('close')
}

function onKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape' && props.open && !props.busy) close()
}

onMounted(() => window.addEventListener('keydown', onKeydown))
onBeforeUnmount(() => window.removeEventListener('keydown', onKeydown))
</script>

<template>
  <Teleport to="body">
    <div
      v-if="open"
      class="fixed inset-0 z-[90] flex items-end justify-center sm:items-center"
      role="presentation"
      :data-testid="sheetId"
    >
      <button
        type="button"
        class="absolute inset-0 bg-ink/50 backdrop-blur-sm"
        :aria-label="closeLabel"
        :disabled="busy"
        @click="close"
      />
      <section
        role="dialog"
        aria-modal="true"
        :aria-labelledby="titleId"
        class="relative z-10 max-h-[92vh] w-full max-w-lg overflow-y-auto overflow-x-hidden rounded-t-3xl border border-line bg-card p-5 shadow-card sm:mx-4 sm:rounded-3xl sm:p-6"
      >
        <div class="mx-auto mb-4 h-1.5 w-12 rounded-full bg-line-strong sm:hidden" aria-hidden="true" />
        <div class="flex items-start justify-between gap-3">
          <div class="min-w-0">
            <p v-if="eyebrow" class="font-mono text-[9.5px] font-semibold uppercase tracking-[0.14em] text-ink-3">{{ eyebrow }}</p>
            <h2 :id="titleId" class="mt-1 break-words text-lg font-bold tracking-tight text-ink sm:text-xl">{{ title }}</h2>
            <p v-if="description" class="mt-1.5 break-words text-sm text-ink-2">{{ description }}</p>
          </div>
          <button
            type="button"
            class="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-ink-3 hover:bg-paper-2 hover:text-ink disabled:opacity-50"
            :disabled="busy"
            aria-label="Close sheet"
            @click="close"
          >
            <X class="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div v-if="error" role="alert" class="mt-4 break-words rounded-xl border border-red/30 bg-red-soft px-3 py-2 text-[13px] text-red">
          {{ error }}
        </div>

        <div class="mt-4 min-w-0">
          <slot />
        </div>

        <div v-if="$slots.footer" class="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <slot name="footer" />
        </div>
      </section>
    </div>
  </Teleport>
</template>
