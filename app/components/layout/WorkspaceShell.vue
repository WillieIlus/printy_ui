<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import PrintyLogo from '~/components/branding/PrintyLogo.vue'
import { useAuthStore } from '~/stores/auth'
import { useNotificationsStore } from '~/stores/notifications'
import { usePrinterJobsStore } from '~/stores/printer-jobs'
import { activeRoleLabel, activeWorkspaceLabel } from '~/shared/vocabulary'
import { dashboardRouteForRole } from '~/shared/workspace'
import type { DashboardRole } from '~/shared/types'

type WorkspaceRole = 'buyer' | 'manager' | 'printer'
type Crumb = { label: string; href?: string }

const props = withDefaults(defineProps<{
  role: WorkspaceRole
  crumbs?: Crumb[]
  /** Kept for callers that already pass live counts; printy-nuxt's nav has no badges. */
  navCounts?: Partial<Record<string, number>>
}>(), {
  crumbs: () => [],
  navCounts: () => ({}),
})

const route = useRoute()
const auth = useAuthStore()
const notifications = useNotificationsStore()
const printerJobs = usePrinterJobsStore()

const code = ref('')
const codeError = ref('')

const dataRole = computed<DashboardRole>(() => {
  if (props.role === 'buyer') return 'client'
  if (props.role === 'manager') return 'partner'
  return 'production'
})
const displayRole = computed(() => activeRoleLabel(dataRole.value))
const displayName = computed(() => auth.user?.name || auth.user?.email?.split('@')[0] || 'Printy user')
const workspaceLabel = computed(() => activeWorkspaceLabel(dataRole.value))
const deskHref = computed(() => dashboardRouteForRole(dataRole.value))
const lastSegment = computed(() => route.path.split('/').filter(Boolean).slice(-1)[0] || '')
const showManagerBanner = computed(() => props.role === 'manager' && auth.user?.is_email_verified === false)
const pendingCount = computed(() => props.role === 'printer' ? printerJobs.pendingCount : 0)

const nav = computed<Array<{ label: string; to: string }>>(() => {
  if (props.role === 'buyer') {
    return [
      { label: 'Orders', to: '/app/buyer' },
      { label: 'New quote', to: '/app/buyer/new' },
      { label: 'Notifications', to: '/notifications' },
    ]
  }
  if (props.role === 'manager') {
    return [
      { label: 'Calculator', to: '/app/manager' },
      { label: 'Quotes', to: '/app/manager/quotes' },
      { label: 'Jobs', to: '/app/manager/jobs' },
      { label: 'Clients', to: '/app/manager/clients' },
      { label: 'Setup', to: '/app/manager/setup' },
    ]
  }
  return [
    { label: 'Jobs', to: '/app/printer' },
    { label: 'Prices', to: '/app/printer/rates' },
    { label: 'Setup', to: '/app/printer/shop' },
  ]
})

function find() {
  const value = code.value.trim()
  if (!value) {
    codeError.value = 'Enter a job code.'
    return
  }
  codeError.value = ''
  navigateTo(`/track?code=${encodeURIComponent(value)}`)
}

function signOut() {
  auth.logout()
}

onMounted(() => {
  notifications.fetch()
  if (props.role === 'printer') {
    printerJobs.hydrateQueue()
    printerJobs.load({ silent: true })
  }
})
</script>

<template>
  <div :data-role="dataRole" class="paper-noise min-h-screen pb-16">
    <a href="#content" class="sr-only focus:not-sr-only">Skip to content</a>

    <header class="sticky top-0 z-30 border-b border-line bg-paper/95 backdrop-blur">
      <div class="mx-auto flex max-w-7xl flex-wrap items-center gap-3 px-4 py-3">
        <NuxtLink :to="deskHref" aria-label="Printy home"><PrintyLogo variant="logo" :height="28" /></NuxtLink>
        <strong class="capitalize">{{ displayRole }} desk</strong>

        <form class="ml-auto hidden md:block" @submit.prevent="find">
          <input v-model="code" aria-label="Find a job by code" placeholder="Find a job by code, e.g. MJ-20261124-0001" class="w-72 text-sm">
          <p v-if="codeError" role="alert" class="text-xs text-red">{{ codeError }}</p>
        </form>

        <details class="relative">
          <summary class="cursor-pointer list-none rounded-full bg-role-soft px-4 py-2 text-sm font-bold capitalize [&::-webkit-details-marker]:hidden">{{ displayRole }} ⋯</summary>
          <div class="absolute right-0 z-40 mt-2 w-52 rounded-xl border border-line bg-card p-3 shadow-card">
            <p class="px-2 pb-1 text-sm font-bold">{{ displayName }}</p>
            <p class="px-2 pb-2 text-xs text-ink-2">{{ workspaceLabel }}</p>
            <NuxtLink to="/app/settings" class="block rounded-lg p-2 text-sm hover:bg-paper-2">Settings</NuxtLink>
            <NuxtLink to="/help" class="block rounded-lg p-2 text-sm hover:bg-paper-2">Help</NuxtLink>
            <button type="button" class="block w-full rounded-lg p-2 text-left text-sm text-red hover:bg-red-soft" @click="signOut">Sign out</button>
          </div>
        </details>
      </div>

      <nav class="mx-auto flex max-w-7xl gap-2 overflow-x-auto px-4 pb-2">
        <NuxtLink
          v-for="item in nav"
          :key="item.to"
          :to="item.to"
          class="whitespace-nowrap rounded-full px-4 py-2 text-sm font-semibold"
          :class="route.path === item.to ? 'bg-role text-white' : 'bg-paper-2'"
          :aria-current="route.path === item.to ? 'page' : undefined"
        >
          {{ item.label }}
        </NuxtLink>
      </nav>
    </header>

    <main id="content" class="mx-auto max-w-5xl px-4 py-8">
      <p class="mb-4 text-xs text-ink-2">
        <NuxtLink :to="deskHref" class="capitalize underline">{{ displayRole }} desk</NuxtLink>
        <span v-if="lastSegment"> · {{ lastSegment }}</span>
      </p>
      <p class="mb-6 text-xs text-ink-2">See what needs your attention and what happens next.</p>

      <div v-if="showManagerBanner" class="mb-4 rounded-xl bg-amber-soft p-4 text-sm">
        Your account is being verified. Clients can't see you until you're verified.
      </div>
      <div v-if="pendingCount" class="mb-4 rounded-xl bg-amber-soft p-4 text-sm">
        {{ pendingCount }} update{{ pendingCount === 1 ? '' : 's' }} waiting to send. Nothing was lost.
        <button type="button" class="underline" @click="printerJobs.syncQueue()">Retry now</button>
      </div>

      <slot />
    </main>
  </div>
</template>
