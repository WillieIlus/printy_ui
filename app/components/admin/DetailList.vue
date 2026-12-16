<script setup lang="ts">
import AdminStatusBadge from '~/components/admin/StatusBadge.vue'
import type { AdminDetailItem } from '~/shared/admin'

withDefaults(defineProps<{
  items: AdminDetailItem[]
  columns?: 2 | 3
}>(), { columns: 2 })

function display(value: AdminDetailItem['value']): string {
  if (value === null || value === undefined || value === '') return '—'
  if (typeof value === 'boolean') return value ? 'Yes' : 'No'
  return String(value)
}
</script>

<template>
  <dl class="grid grid-cols-1 gap-x-6 gap-y-4" :class="columns === 3 ? 'sm:grid-cols-2 lg:grid-cols-3' : 'sm:grid-cols-2'">
    <div v-for="item in items" :key="item.label" :class="[item.wide ? 'sm:col-span-2' : '', columns === 3 && item.wide ? 'lg:col-span-3' : '']">
      <dt class="font-mono text-[9.5px] font-medium uppercase tracking-[0.12em] text-ink-3">{{ item.label }}</dt>
      <dd class="mt-1 break-words text-[13px] leading-relaxed text-ink" :class="item.mono ? 'font-mono tabular-nums' : ''">
        <AdminStatusBadge v-if="item.badge" :status="item.badge" :label="item.badgeLabel" />
        <NuxtLink v-else-if="item.href" :to="item.href" class="font-semibold text-role-deep underline-offset-2 hover:underline">
          {{ display(item.value) }}
        </NuxtLink>
        <span v-else>{{ display(item.value) }}</span>
      </dd>
    </div>
  </dl>
</template>
