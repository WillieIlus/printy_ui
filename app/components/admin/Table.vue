<script setup lang="ts" generic="T extends Record<string, any>">
import { computed } from 'vue'
import type { RouteLocationRaw } from 'vue-router'
import { ChevronRight } from 'lucide-vue-next'
import type { AdminColumn } from '~/shared/admin'

const props = withDefaults(defineProps<{
  columns: AdminColumn<T>[]
  rows: T[]
  rowKey: (row: T) => string | number
  rowTo?: (row: T) => string | RouteLocationRaw | null | undefined
  dimmed?: boolean
}>(), {
  rowTo: undefined,
  dimmed: false,
})

const primaryColumn = computed<AdminColumn<T>>(() => props.columns.find((column) => column.primary) ?? props.columns[0]!)
const mobileColumns = computed(() => props.columns.filter((column) => !column.hideOnMobile && column.key !== primaryColumn.value.key))

function rawValue(row: T, column: AdminColumn<T>): unknown {
  if (column.format) return column.format(row)
  const value = row[column.key]
  if (value && typeof value === 'object' && !Array.isArray(value)) return JSON.stringify(value)
  return value
}

function displayValue(row: T, column: AdminColumn<T>): string {
  const value = rawValue(row, column)
  if (value === null || value === undefined || value === '') return '—'
  if (typeof value === 'boolean') return value ? 'Yes' : 'No'
  return String(value)
}

function linkFor(row: T): string | RouteLocationRaw | null {
  if (!props.rowTo) return null
  const target = props.rowTo(row)
  return target ?? null
}

function onRowClick(event: MouseEvent, row: T) {
  if (!props.rowTo) return
  const target = event.target as HTMLElement | null
  if (target?.closest('a,button,input,select,textarea,label')) return
  const link = linkFor(row)
  if (link) void navigateTo(link)
}

function alignClass(column: AdminColumn<T>) {
  if (column.align === 'right') return 'text-right'
  if (column.align === 'center') return 'text-center'
  return 'text-left'
}
</script>

<template>
  <div :class="dimmed ? 'opacity-60 transition-opacity' : 'transition-opacity'">
    <!-- Desktop table -->
    <div class="hidden overflow-x-auto rounded-2xl border border-line bg-card shadow-card md:block">
      <table class="min-w-full border-collapse text-sm">
        <thead>
          <tr class="border-b border-line bg-paper-2/60">
            <th
              v-for="column in columns"
              :key="column.key"
              scope="col"
              class="whitespace-nowrap px-4 py-3 font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-ink-3"
              :class="[alignClass(column), column.className]"
            >
              {{ column.label }}
            </th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="row in rows"
            :key="rowKey(row)"
            class="border-b border-line/60 last:border-b-0"
            :class="rowTo ? 'cursor-pointer hover:bg-paper-2/45' : ''"
            @click="onRowClick($event, row)"
          >
            <td
              v-for="(column, columnIndex) in columns"
              :key="column.key"
              class="px-4 py-3 align-top text-[13px] text-ink-2"
              :class="[alignClass(column), column.className]"
            >
              <NuxtLink
                v-if="column.key === primaryColumn.key && linkFor(row)"
                :to="linkFor(row)!"
                class="font-semibold text-ink underline-offset-2 hover:text-role hover:underline"
                @click.stop
              >
                <slot :name="`cell-${column.key}`" :row="row" :value="rawValue(row, column)">
                  {{ displayValue(row, column) }}
                </slot>
              </NuxtLink>
              <slot v-else :name="`cell-${column.key}`" :row="row" :value="rawValue(row, column)">
                <span :class="columnIndex === 0 ? 'font-semibold text-ink' : ''">{{ displayValue(row, column) }}</span>
              </slot>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <!-- Mobile record cards -->
    <ul class="space-y-3 md:hidden">
      <li v-for="row in rows" :key="rowKey(row)">
        <component
          :is="linkFor(row) ? 'NuxtLink' : 'div'"
          v-bind="linkFor(row) ? { to: linkFor(row)! } : {}"
          class="block rounded-2xl border border-line bg-card p-4 shadow-card transition-colors"
          :class="linkFor(row) ? 'hover:border-line-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-role active:bg-paper-2/40' : ''"
        >
          <div class="flex items-start justify-between gap-3">
            <div class="min-w-0 flex-1 text-sm font-semibold leading-snug text-ink">
              <slot :name="`cell-${primaryColumn.key}`" :row="row" :value="rawValue(row, primaryColumn)">
                {{ displayValue(row, primaryColumn) }}
              </slot>
            </div>
            <ChevronRight v-if="linkFor(row)" class="mt-0.5 h-4 w-4 shrink-0 text-ink-3" aria-hidden="true" />
          </div>
          <dl v-if="mobileColumns.length" class="mt-3 grid grid-cols-2 gap-x-4 gap-y-2.5">
            <div v-for="column in mobileColumns" :key="column.key" class="min-w-0">
              <dt class="font-mono text-[9.5px] font-medium uppercase tracking-[0.1em] text-ink-3">{{ column.label }}</dt>
              <dd class="mt-0.5 break-words text-[12.5px] text-ink-2">
                <slot :name="`cell-${column.key}`" :row="row" :value="rawValue(row, column)">
                  {{ displayValue(row, column) }}
                </slot>
              </dd>
            </div>
          </dl>
        </component>
      </li>
    </ul>
  </div>
</template>
