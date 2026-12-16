<script setup lang="ts">
import { computed } from 'vue'
import { ChevronLeft, ChevronRight } from 'lucide-vue-next'
import { listingRange } from '~/shared/admin'

const props = withDefaults(defineProps<{
  page: number
  pageSize: number
  total: number
  totalPages: number
  loading?: boolean
}>(), { loading: false })

const emit = defineEmits<{
  'update:page': [page: number]
  'update:pageSize': [size: number]
}>()

const range = computed(() => listingRange(props.page, props.pageSize, props.total))
const lastPage = computed(() => Math.max(1, props.totalPages || 1))
const sizeOptions = computed(() => {
  const base = [10, 20, 50, 100]
  return base.includes(props.pageSize) ? base : [...base, props.pageSize].sort((a, b) => a - b)
})

const pages = computed<Array<number | 'ellipsis'>>(() => {
  const total = lastPage.value
  const current = Math.min(Math.max(1, props.page), total)
  if (total <= 7) return Array.from({ length: total }, (_, index) => index + 1)
  if (current <= 4) return [1, 2, 3, 4, 5, 'ellipsis', total]
  if (current >= total - 3) return [1, 'ellipsis', total - 4, total - 3, total - 2, total - 1, total]
  return [1, 'ellipsis', current - 1, current, current + 1, 'ellipsis', total]
})

function go(next: number) {
  if (props.loading) return
  const clamped = Math.max(1, Math.min(lastPage.value, next))
  if (clamped !== props.page) emit('update:page', clamped)
}

function onSizeChange(event: Event) {
  const value = Number((event.target as HTMLSelectElement).value)
  if (Number.isFinite(value) && value !== props.pageSize) emit('update:pageSize', value)
}
</script>

<template>
  <div v-if="total > 0" class="mt-4 flex flex-col gap-3 rounded-2xl border border-line bg-card px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
    <p class="text-xs text-ink-2" aria-live="polite">
      Showing <span class="font-semibold text-ink">{{ range.from }}–{{ range.to }}</span> of
      <span class="font-semibold text-ink">{{ total }}</span>
    </p>
    <div class="flex flex-wrap items-center gap-3">
      <label class="flex items-center gap-2 text-xs text-ink-2">
        <span class="whitespace-nowrap">Rows per page</span>
        <select
          :value="pageSize"
          :disabled="loading"
          aria-label="Rows per page"
          class="h-9 rounded-lg border border-line bg-card px-2 text-xs font-semibold text-ink disabled:opacity-60"
          @change="onSizeChange"
        >
          <option v-for="size in sizeOptions" :key="size" :value="size">{{ size }}</option>
        </select>
      </label>
      <div class="flex items-center gap-1" role="navigation" aria-label="Pagination">
        <button
          type="button"
          class="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-line bg-card text-ink hover:bg-paper-2 disabled:cursor-not-allowed disabled:opacity-40"
          :disabled="loading || page <= 1"
          aria-label="Previous page"
          @click="go(page - 1)"
        >
          <ChevronLeft class="h-4 w-4" aria-hidden="true" />
        </button>
        <template v-for="(entry, index) in pages" :key="`${entry}-${index}`">
          <span v-if="entry === 'ellipsis'" class="px-1 text-xs text-ink-3" aria-hidden="true">…</span>
          <button
            v-else
            type="button"
            class="inline-flex h-9 min-w-9 items-center justify-center rounded-lg border px-2 font-mono text-xs font-semibold tabular-nums transition-colors"
            :class="entry === page ? 'border-ink bg-ink text-paper' : 'border-line bg-card text-ink hover:bg-paper-2'"
            :aria-label="`Page ${entry}`"
            :aria-current="entry === page ? 'page' : undefined"
            :disabled="loading"
            @click="go(entry)"
          >
            {{ entry }}
          </button>
        </template>
        <button
          type="button"
          class="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-line bg-card text-ink hover:bg-paper-2 disabled:cursor-not-allowed disabled:opacity-40"
          :disabled="loading || page >= lastPage"
          aria-label="Next page"
          @click="go(page + 1)"
        >
          <ChevronRight class="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  </div>
</template>
