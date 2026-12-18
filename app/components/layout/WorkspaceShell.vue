<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import PrintyLogo from '~/components/branding/PrintyLogo.vue'
import ManagerBanner from '~/components/layout/ManagerBanner.vue'
import AttentionDot from '~/components/AttentionDot.vue'
import { useLiveDesk } from '~/composables/useLiveDesk'
import { useAuthStore } from '~/stores/auth'
import { useAttentionStore } from '~/stores/attention'
import { useManagerStore } from '~/stores/manager'
import { usePrinterJobsStore } from '~/stores/printer-jobs'
import { activeRoleLabel, activeWorkspaceLabel } from '~/shared/vocabulary'
import { dashboardRouteForRole, isRoleAccessible } from '~/shared/workspace'
import { BREADCRUMB_LEAF_KEY } from '~/shared/breadcrumbs'
import { deskCrumbs, deskNav, isNavActive, type DeskNavItem } from '~/shared/desk-nav'
import { looksLikeJobCode, normalizeJobCode, trackHref } from '~/shared/job-status'
import type { DashboardRole } from '~/shared/types'

type WorkspaceRole = 'buyer' | 'manager' | 'printer'
type Crumb = { label: string; href?: string }

const props = withDefaults(defineProps<{
  role: WorkspaceRole
  crumbs?: Crumb[]
}>(), {
  crumbs: () => [],
})

const route = useRoute()
const auth = useAuthStore()
const attention = useAttentionStore()
const manager = useManagerStore()
const printerJobs = usePrinterJobsStore()
// 1.5: one live changes-feed poller per tab, owned by the persistent shell.
useLiveDesk(() => props.role)

const code = ref('')
const codeError = ref('')
const leaf = useState<string>(BREADCRUMB_LEAF_KEY, () => '')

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
const showManagerVerificationBanner = computed(() => props.role === 'manager' && manager.isUnverified)
const pendingCount = computed(() => props.role === 'printer' ? printerJobs.pendingCount : 0)

/* Batch 4 item 4: one nav model for the side nav, the mobile tabs and the crumbs. */
const nav = computed(() => deskNav(props.role))
const trail = computed(() => deskCrumbs(props.role, route.path, leaf.value))
function active(item: { label: string; to: string }) {
  return isNavActive(props.role, item, route.path)
}
function navAttention(item: DeskNavItem): number | null {
  return item.attention ? attention[item.attention] : null
}

/* Batch 4 item 4: the track-a-job box at the top of every desk. */
function find() {
  const value = normalizeJobCode(code.value)
  if (!value) {
    codeError.value = 'Enter a job code, e.g. QR-20261204-0001.'
    return
  }
  if (!looksLikeJobCode(value)) {
    codeError.value = 'That does not look like a job code. Job codes start with QR- (or MJ-), e.g. QR-20261204-0001.'
    return
  }
  codeError.value = ''
  code.value = ''
  navigateTo(trackHref(value))
}

function signOut() {
  auth.logout()
}

onMounted(() => {
  void attention.ensureLoaded()
  // Managers need their verification status on every desk page for the
  // pending-verification notice and disabled action states.
  if (props.role === 'manager' && !manager.profile) void manager.fetchProfile()
  // QA BUG-038: only a printer account may read the shop queue. A buyer or
  // manager opening /app/printer/shop (to open a shop) got a 403 from
  // GET /shop/assignments/ and a console error.
  if (props.role === 'printer' && isRoleAccessible(auth.user, 'production')) {
    printerJobs.hydrateQueue()
    printerJobs.load({ silent: true })
  }
})
</script>

<template>
  <div :data-role="dataRole" class="paper-noise min-h-screen overflow-x-clip pb-16">
    <a href="#content" class="sr-only focus:not-sr-only">Skip to content</a>

    <header class="sticky top-0 z-30 border-b border-line bg-paper/95 backdrop-blur">
      <div class="mx-auto flex max-w-7xl items-center gap-3 px-4 py-3">
        <NuxtLink :to="deskHref" aria-label="Printy home"><PrintyLogo variant="logo" :height="28" /></NuxtLink>
        <strong class="truncate capitalize">{{ displayRole }} desk</strong>

        <details class="relative ml-auto">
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

      <!-- Mobile: the same sections as a scrollable tab strip. -->
      <nav aria-label="Desk sections" class="mx-auto flex max-w-7xl gap-2 overflow-x-auto px-4 pb-2 lg:hidden" data-testid="desk-tabs">
        <NuxtLink
          v-for="item in nav"
          :key="item.to"
          :to="item.to"
          class="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-4 py-2 text-sm font-semibold"
          :class="active(item) ? 'bg-role text-white' : 'bg-paper-2'"
          :aria-current="active(item) ? 'page' : undefined"
        >
          <span>{{ item.label }}</span>
          <AttentionDot v-if="item.attention" :count="navAttention(item)" :label="item.label" />
        </NuxtLink>
      </nav>
    </header>

    <div class="mx-auto max-w-7xl px-4 py-6 lg:grid lg:grid-cols-[200px_minmax(0,1fr)] lg:gap-8">
      <!-- Desktop: side navigation. -->
      <aside class="hidden lg:block">
        <nav aria-label="Desk navigation" class="sticky top-24 flex flex-col gap-1" data-testid="desk-sidenav">
          <p class="px-3 pb-2 text-[11px] font-bold uppercase tracking-[0.18em] text-ink-2">{{ displayRole }} desk</p>
          <NuxtLink
            v-for="item in nav"
            :key="item.to"
            :to="item.to"
            class="inline-flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-sm font-semibold"
            :class="active(item) ? 'bg-role text-white' : 'hover:bg-paper-2'"
            :aria-current="active(item) ? 'page' : undefined"
          >
            <span>{{ item.label }}</span>
            <AttentionDot v-if="item.attention" :count="navAttention(item)" :label="item.label" />
          </NuxtLink>
        </nav>
      </aside>

      <main id="content" class="min-w-0">
        <div class="mb-6 flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
          <nav aria-label="Breadcrumb" data-testid="breadcrumbs" class="min-w-0 text-xs text-ink-2">
            <ol class="flex flex-wrap items-center gap-1">
              <li v-for="(crumb, index) in trail" :key="`${index}-${crumb.label}`" class="flex items-center gap-1">
                <span v-if="index > 0" aria-hidden="true">›</span>
                <NuxtLink v-if="crumb.to" :to="crumb.to" class="underline-offset-2 hover:underline">{{ crumb.label }}</NuxtLink>
                <span v-else class="font-semibold text-ink" aria-current="page">{{ crumb.label }}</span>
              </li>
            </ol>
          </nav>

          <form class="w-full md:w-80" data-testid="desk-track" novalidate @submit.prevent="find">
            <label class="sr-only" for="desk-track-code">Track a job by its code</label>
            <div class="flex gap-2">
              <input id="desk-track-code" v-model="code" placeholder="Track a job: QR-20261204-0001" autocomplete="off" class="min-w-0 flex-1 text-sm">
              <button type="submit" class="shrink-0 rounded-xl bg-ink px-4 text-sm font-bold text-paper">Track</button>
            </div>
            <p v-if="codeError" role="alert" class="mt-1 text-xs text-red">{{ codeError }}</p>
          </form>
        </div>

        <div v-if="showManagerBanner" class="mb-4 rounded-xl bg-amber-soft p-4 text-sm">
          Your account is being verified. Clients can't see you until you're verified.
        </div>
        <ManagerBanner :unverified="showManagerVerificationBanner" />
        <div v-if="pendingCount" class="mb-4 rounded-xl bg-amber-soft p-4 text-sm">
          {{ pendingCount }} update{{ pendingCount === 1 ? '' : 's' }} waiting to send. Nothing was lost.
          <button type="button" class="underline" @click="printerJobs.syncQueue()">Retry now</button>
        </div>

        <slot />
      </main>
    </div>
  </div>
</template>
