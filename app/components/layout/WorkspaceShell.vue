<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import PrintyLogo from '~/components/branding/PrintyLogo.vue'
import { useAuthStore } from '~/stores/auth'
import { useNotificationsStore } from '~/stores/notifications'
import { usePrinterJobsStore } from '~/stores/printer-jobs'
import { activeRoleLabel, activeWorkspaceLabel } from '~/shared/vocabulary'
import { BREADCRUMB_LEAF_KEY, buildBreadcrumbs } from '~/shared/breadcrumbs'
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
const breadcrumbLeaf = useState<string | null>(BREADCRUMB_LEAF_KEY, () => null)

const dataRole = computed<DashboardRole>(() => {
  if (props.role === 'buyer') return 'client'
  if (props.role === 'manager') return 'partner'
  return 'production'
})
const displayRole = computed(() => activeRoleLabel(dataRole.value))
const displayName = computed(() => auth.user?.name || auth.user?.email?.split('@')[0] || 'Printy user')
const workspaceLabel = computed(() => activeWorkspaceLabel(dataRole.value))
const deskHref = computed(() => dashboardRouteForRole(dataRole.value))
const showManagerBanner = computed(() => props.role === 'manager' && auth.user?.is_email_verified === false)
const crumbs = computed(() => buildBreadcrumbs({
  home: deskHref.value,
  homeLabel: `${displayRole.value} desk`,
  path: route.path,
  meta: route.meta as Record<string, unknown>,
  leaf: breadcrumbLeaf.value,
}))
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

function isActive(to: string) {
  if (route.path === to) return true
  return to !== deskHref.value && route.path.startsWith(`${to}/`)
}

watch(() => route.path, () => {
  // A detail page replaces this with its job/quote code after loading.
  breadcrumbLeaf.value = null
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
  <div :data-role="dataRole" class="paper-noise min-h-screen overflow-x-hidden pb-16">
    <a href="#content" class="sr-only focus:not-sr-only">Skip to content</a>

    <header class="sticky top-0 z-30 border-b border-line bg-paper/95 backdrop-blur">
      <div class="mx-auto flex max-w-7xl flex-wrap items-center gap-3 px-4 py-3">
        <NuxtLink :to="deskHref" aria-label="Printy home"><PrintyLogo variant="logo" :height="28" /></NuxtLink>
        <strong class="capitalize">{{ displayRole }} desk</strong>

        <form class="order-last w-full min-w-0 sm:order-none sm:ml-auto sm:w-auto" @submit.prevent="find">
          <input v-model="code" aria-label="Find a job by code" placeholder="Find a job by code, e.g. MJ-20261124-0001" class="h-10 w-full text-sm sm:w-72">
          <p v-if="codeError" role="alert" class="text-xs text-red">{{ codeError }}</p>
        </form>

        <details class="relative ml-auto sm:ml-0">
          <summary class="cursor-pointer list-none rounded-full bg-role-soft px-4 py-2 text-sm font-bold capitalize [&::-webkit-details-marker]:hidden">{{ displayRole }} ▾</summary>
          <div class="absolute right-0 z-40 mt-2 w-52 rounded-xl border border-line bg-card p-3 shadow-card">
            <p class="px-2 pb-1 text-sm font-bold">{{ displayName }}</p>
            <p class="px-2 pb-2 text-xs text-ink-2">{{ workspaceLabel }}</p>
            <NuxtLink to="/app/settings" class="block rounded-lg p-2 text-sm hover:bg-paper-2">Settings</NuxtLink>
            <NuxtLink to="/help" class="block rounded-lg p-2 text-sm hover:bg-paper-2">Help</NuxtLink>
            <button type="button" class="block w-full rounded-lg p-2 text-left text-sm text-red hover:bg-red-soft" @click="signOut">Sign out</button>
          </div>
        </details>
      </div>

      <nav aria-label="Desk sections" class="mx-auto flex max-w-7xl gap-2 overflow-x-auto px-4 pb-2 lg:hidden">
        <NuxtLink
          v-for="item in nav"
          :key="item.to"
          :to="item.to"
          class="whitespace-nowrap rounded-full px-4 py-2 text-sm font-semibold"
          :class="isActive(item.to) ? 'bg-role text-white' : 'bg-paper-2'"
          :aria-current="isActive(item.to) ? 'page' : undefined"
        >
          {{ item.label }}
        </NuxtLink>
      </nav>
    </header>

    <div class="mx-auto max-w-7xl gap-8 px-4 py-6 lg:grid lg:grid-cols-[13rem_minmax(0,1fr)] lg:py-8">
      <aside class="hidden lg:block">
        <nav aria-label="Desk sections" class="sticky top-24 flex flex-col gap-1">
          <p class="px-3 pb-2 text-[11px] font-bold uppercase tracking-[0.18em] text-ink-2">{{ workspaceLabel }}</p>
          <NuxtLink
            v-for="item in nav"
            :key="`side-${item.to}`"
            :to="item.to"
            class="rounded-xl px-3 py-2 text-sm font-semibold"
            :class="isActive(item.to) ? 'bg-role text-white' : 'hover:bg-paper-2'"
            :aria-current="isActive(item.to) ? 'page' : undefined"
          >
            {{ item.label }}
          </NuxtLink>
          <NuxtLink to="/app/settings" class="mt-4 rounded-xl px-3 py-2 text-sm font-semibold hover:bg-paper-2">Settings</NuxtLink>
          <NuxtLink to="/help" class="rounded-xl px-3 py-2 text-sm font-semibold hover:bg-paper-2">Help</NuxtLink>
        </nav>
      </aside>

      <div class="min-w-0">
        <nav aria-label="Breadcrumb" class="mb-3 min-w-0">
          <ol class="flex min-w-0 flex-wrap items-center gap-1 text-xs text-ink-2">
            <li v-for="(crumb, index) in crumbs" :key="`${crumb.label}-${index}`" class="flex min-w-0 items-center gap-1">
              <NuxtLink v-if="crumb.to" :to="crumb.to" class="max-w-[14rem] truncate underline hover:text-role">{{ crumb.label }}</NuxtLink>
              <span v-else class="max-w-[16rem] break-words">{{ crumb.label }}</span>
              <span v-if="index < crumbs.length - 1" aria-hidden="true">/</span>
            </li>
          </ol>
        </nav>
        <p class="mb-6 text-xs text-ink-2">See what needs your attention and what happens next.</p>

        <div v-if="showManagerBanner" class="mb-4 rounded-xl bg-amber-soft p-4 text-sm">
          Your account is being verified. Clients can't see you until you're verified.
        </div>
        <div v-if="pendingCount" class="mb-4 rounded-xl bg-amber-soft p-4 text-sm">
          {{ pendingCount }} update{{ pendingCount === 1 ? '' : 's' }} waiting to send. Nothing was lost.
          <button type="button" class="underline" @click="printerJobs.syncQueue()">Retry now</button>
        </div>

        <main id="content" class="min-w-0">
          <slot />
        </main>
      </div>
    </div>
  </div>
</template>
