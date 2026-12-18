<script setup lang="ts">
import { computed, onMounted } from 'vue'
import { Bell } from 'lucide-vue-next'
import WorkspaceShell from '~/components/layout/WorkspaceShell.vue'
import DesignButton from '~/components/design/Button.vue'
import DesignChip from '~/components/design/Chip.vue'
import DesignEmptyNote from '~/components/design/EmptyNote.vue'
import DesignSectionLabel from '~/components/design/SectionLabel.vue'
import { useAuthStore } from '~/stores/auth'
import { useNotificationsStore, type NotificationFilter } from '~/stores/notifications'
import { protoRoleFor } from '~/shared/workspace'
import type { PrintyNotification } from '~/shared/types'

definePageMeta({ layout: false, middleware: 'auth' })
useHead({ title: 'Notifications' })

const auth = useAuthStore()
const notifications = useNotificationsStore()

const FILTERS: Array<{ key: NotificationFilter; label: string }> = [
  { key: 'all', label: 'All' },
  { key: 'unread', label: 'Unread' },
  { key: 'action_needed', label: 'Action needed' },
]

const role = computed(() => {
  const proto = protoRoleFor(auth.dashboardRole)
  return proto === 'admin' ? 'buyer' : proto
})

function dateLabel(value: string | null | undefined): string {
  if (!value) return ''
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString('en-KE', { dateStyle: 'medium', timeStyle: 'short' })
}

function textOf(item: PrintyNotification): string {
  if (item.message) return item.message
  if (Array.isArray(item.body) && item.body.length) return item.body.map(segment => segment.text).join('')
  return item.title
}

async function open(item: PrintyNotification) {
  const target = item.target_url || item.action_url
  // Mark read optimistically, then open the server's role detail route.
  void notifications.markRead(item)
  if (!target) return
  if (target.startsWith('/')) {
    await navigateTo(target)
  } else if (import.meta.client) {
    window.location.href = target
  }
}

function setFilter(filter: NotificationFilter) {
  notifications.fetchFeed(filter)
}

onMounted(() => { notifications.fetchFeed('all') })
</script>

<template>
  <WorkspaceShell :role="role" :crumbs="[{ label: 'Notifications' }]">
    <div class="flex flex-wrap items-start justify-between gap-3">
      <div>
        <DesignSectionLabel>Your workspace</DesignSectionLabel>
        <h1 class="mt-1 flex items-center gap-2 text-3xl font-bold tracking-tight"><Bell class="h-6 w-6 text-role" aria-hidden="true" /> Notifications</h1>
      </div>
      <DesignButton tone="outline" size="sm" :disabled="notifications.unreadCount === 0" @click="notifications.markAllRead()">Mark all read</DesignButton>
    </div>

    <div class="mt-5 flex flex-wrap gap-2">
      <DesignChip v-for="option in FILTERS" :key="option.key" :selected="notifications.filter === option.key" @click="setFilter(option.key)">{{ option.label }}</DesignChip>
    </div>

    <p v-if="notifications.error" role="alert" class="mt-5 rounded-xl border border-red/30 bg-red-soft px-4 py-3 text-sm text-red">{{ notifications.error }}</p>

    <div v-if="notifications.loading && !notifications.items.length" class="mt-6 flex flex-col gap-3">
      <div v-for="i in 3" :key="i" class="h-20 animate-pulse rounded-2xl border border-line bg-card" />
    </div>

    <div v-else class="mt-6 flex flex-col gap-3">
      <button
        v-for="item in notifications.items"
        :key="item.id"
        type="button"
        class="min-h-[44px] w-full cursor-pointer rounded-2xl border border-line bg-card p-5 text-left transition-colors hover:bg-paper-2"
        :class="!item.is_read && 'border-l-4 border-l-role'"
        data-testid="notification-item"
        @click="open(item)"
      >
        <span class="flex items-start gap-2">
          <span v-if="!item.is_read" class="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-role" aria-hidden="true" />
          <span class="min-w-0">
            <span class="block font-bold" :class="!item.is_read && 'text-ink'">{{ item.title }}</span>
            <span class="mt-0.5 block text-sm text-ink-2">{{ textOf(item) }}</span>
            <span class="mt-1 block text-xs text-ink-2">{{ dateLabel(item.created_at) }}</span>
          </span>
        </span>
      </button>
      <button
        v-if="notifications.hasMore"
        type="button"
        class="self-center rounded-full border border-line bg-card px-4 py-2 text-sm font-semibold hover:bg-paper-2"
        :disabled="notifications.loadingMore"
        @click="notifications.loadMore()"
      >
        {{ notifications.loadingMore ? 'Loading…' : 'Load more' }}
      </button>
      <DesignEmptyNote v-if="!notifications.items.length">No notifications yet.</DesignEmptyNote>
    </div>
  </WorkspaceShell>
</template>
