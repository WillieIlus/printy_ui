<script setup lang="ts">
import { computed } from 'vue'
import AdminStatusBadge from '~/components/admin/StatusBadge.vue'
import AdminJsonDetails from '~/components/admin/JsonDetails.vue'
import { formatAdminDateTime, humanizeKey, type AdminTimelineItem } from '~/shared/admin'

const props = withDefaults(defineProps<{
  items: AdminTimelineItem[]
  emptyText?: string
}>(), { emptyText: 'No history recorded yet.' })

function timeOf(item: AdminTimelineItem) {
  return item.at || item.created_at || ''
}

function titleOf(item: AdminTimelineItem) {
  if (item.title) return item.title
  if (item.event_type) return humanizeKey(item.event_type)
  if (item.action) return humanizeKey(item.action)
  if (item.event) return humanizeKey(String(item.event).replace(/->/g, ' → '))
  if (item.type) return humanizeKey(item.type)
  return 'Update'
}

function bodyOf(item: AdminTimelineItem) {
  return item.body || item.summary || item.reason || ''
}

function actorOf(item: AdminTimelineItem) {
  return item.actor?.name || item.actor_name || ''
}

function metaOf(item: AdminTimelineItem) {
  const metadata = item.metadata && typeof item.metadata === 'object' ? item.metadata : {}
  const { status: _status, ...rest } = metadata
  const hasRest = Object.keys(rest).length > 0
  return hasRest ? rest : null
}

function statusOf(item: AdminTimelineItem) {
  const meta = item.metadata
  if (meta && typeof meta === 'object' && typeof meta.status === 'string') return meta.status
  if (typeof item.status === 'string' && item.status) return item.status
  return ''
}

const rows = computed(() => props.items)
</script>

<template>
  <div v-if="rows.length" class="relative ml-1.5 border-l border-line pl-4">
    <ol class="space-y-4">
      <li v-for="(item, index) in rows" :key="item.id ?? `${index}-${timeOf(item)}`" class="relative">
        <span class="absolute -left-[21px] top-1.5 h-2 w-2 rounded-full border border-card bg-ink-3" aria-hidden="true" />
        <div class="flex flex-wrap items-center gap-x-2 gap-y-1">
          <p class="text-[13px] font-semibold text-ink">{{ titleOf(item) }}</p>
          <AdminStatusBadge v-if="statusOf(item)" :status="statusOf(item)" :label="String(statusOf(item))" />
        </div>
        <p v-if="bodyOf(item)" class="mt-1 whitespace-pre-wrap break-words text-[12.5px] text-ink-2">{{ bodyOf(item) }}</p>
        <p class="mt-1 font-mono text-[10px] text-ink-3">
          <span v-if="actorOf(item)">{{ actorOf(item) }} · </span>{{ formatAdminDateTime(timeOf(item)) }}
        </p>
        <AdminJsonDetails v-if="metaOf(item)" :value="metaOf(item)" summary="Details" class="mt-1.5" />
      </li>
    </ol>
  </div>
  <p v-else class="text-[13px] text-ink-2">{{ emptyText }}</p>
</template>
