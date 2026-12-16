<script setup lang="ts">
import { computed } from 'vue'
import { AlertTriangle, FileQuestion, Loader2, SearchX, ShieldAlert } from 'lucide-vue-next'

type StateKind = 'loading' | 'error' | 'empty' | 'forbidden' | 'not-found'

const props = withDefaults(defineProps<{
  kind: StateKind
  title?: string
  message?: string
}>(), {
  title: '',
  message: '',
})

defineEmits<{ retry: [] }>()

const defaults: Record<StateKind, { title: string; message: string }> = {
  loading: { title: 'Loading…', message: 'Fetching live records from Printy.' },
  error: { title: 'Something went wrong', message: "We couldn't load this data." },
  empty: { title: 'No records found', message: 'There is nothing to show here yet.' },
  forbidden: { title: 'Access denied', message: 'Your account does not have permission to view this.' },
  'not-found': { title: 'Not found', message: 'That record does not exist or has been removed.' },
}

const heading = computed(() => props.title || defaults[props.kind].title)
const body = computed(() => props.message || defaults[props.kind].message)
const icon = computed(() => {
  if (props.kind === 'forbidden') return ShieldAlert
  if (props.kind === 'not-found') return FileQuestion
  if (props.kind === 'empty') return SearchX
  return AlertTriangle
})
</script>

<template>
  <div
    class="rounded-2xl border border-dashed border-line-strong bg-card/70 px-5 py-9 text-center"
    :role="kind === 'error' || kind === 'forbidden' ? 'alert' : 'status'"
    :aria-live="kind === 'loading' ? 'polite' : undefined"
  >
    <div class="mx-auto flex h-10 w-10 items-center justify-center rounded-xl" :class="kind === 'error' || kind === 'forbidden' ? 'bg-red-soft text-red' : 'bg-paper-2 text-ink-2'">
      <Loader2 v-if="kind === 'loading'" class="h-5 w-5 animate-spin" aria-hidden="true" />
      <component :is="icon" v-else class="h-5 w-5" aria-hidden="true" />
    </div>
    <p class="mt-3 text-sm font-semibold text-ink">{{ heading }}</p>
    <p class="mx-auto mt-1 max-w-md text-[13px] text-ink-2">{{ body }}</p>
    <div v-if="$slots.action || kind === 'error'" class="mt-4 flex flex-wrap justify-center gap-2">
      <slot name="action">
        <button
          v-if="kind === 'error'"
          type="button"
          class="inline-flex h-9 items-center rounded-xl border border-line-strong bg-card px-4 text-[13px] font-semibold text-ink hover:bg-paper-2"
          @click="$emit('retry')"
        >
          Try again
        </button>
      </slot>
    </div>
  </div>
</template>
