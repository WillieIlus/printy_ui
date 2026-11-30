<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import { Search, Bell } from 'lucide-vue-next'
import { useAuthStore } from '~/stores/auth'
import { useNotificationsStore } from '~/stores/notifications'
import { activeRoleLabel, activeWorkspaceLabel } from '~/shared/vocabulary'
import PrintyLogo from '~/components/branding/PrintyLogo.vue'
import AccountMenu from '~/components/layout/AccountMenu.vue'

type WorkspaceRole = 'buyer' | 'manager' | 'printer'
type Crumb = { label: string; href?: string }
type NavItem = { href: string; label: string; active: boolean; badge?: number }

const props = withDefaults(defineProps<{
  role: WorkspaceRole
  crumbs?: Crumb[]
  /** Live counts can be supplied by the page; no demo counts are invented. */
  navCounts?: Partial<Record<string, number>>
}>(), {
  crumbs: () => [],
  navCounts: () => ({}),
})

const route = useRoute()
const auth = useAuthStore()
const notifications = useNotificationsStore()
const code = ref('')
const codeError = ref('')

const dataRole = computed(() => props.role === 'buyer' ? 'client' : props.role === 'manager' ? 'partner' : 'production')
const displayRole = computed(() => activeRoleLabel(dataRole.value))
const displayName = computed(() => auth.user?.name || auth.user?.email?.split('@')[0] || 'Printy user')
const workspaceLabel = computed(() => activeWorkspaceLabel(dataRole.value))
const unread = computed(() => notifications.unreadCount)

const navItems = computed<NavItem[]>(() => {
  const active = (href: string) => route.path === href || route.path.startsWith(`${href}/`)
  if (props.role === 'buyer') {
    return [
      { href: '/app/buyer', label: 'Orders', active: active('/app/buyer'), badge: props.navCounts['buyer-orders'] },
      { href: '/app/buyer/new', label: 'New quote', active: active('/app/buyer/new') },
      { href: '/notifications', label: 'Notifications', active: active('/notifications') },
    ]
  }
  if (props.role === 'manager') {
    return [
      { href: '/app/manager', label: 'Calculator', active: active('/app/manager'), badge: props.navCounts['manager-calculator'] },
      { href: '/app/manager/quotes', label: 'Quotes', active: active('/app/manager/quotes'), badge: props.navCounts['manager-quotes'] },
      { href: '/app/manager/jobs', label: 'Jobs', active: active('/app/manager/jobs'), badge: props.navCounts['manager-jobs'] },
      { href: '/app/manager/clients', label: 'Clients', active: active('/app/manager/clients') },
      { href: '/app/manager/setup', label: 'Setup', active: active('/app/manager/setup') },
    ]
  }
  return [
    { href: '/app/printer', label: 'Jobs', active: active('/app/printer'), badge: props.navCounts['printer-jobs'] },
    { href: '/app/printer/setup', label: 'Setup', active: active('/app/printer/setup') },
  ]
})

function submitSearch() {
  const value = code.value.trim()
  if (!value) return
  // TODO: connect real per-role job lookup once the workspace job lists are mounted.
  codeError.value = ''
  navigateTo(`/track?code=${encodeURIComponent(value)}`)
}

onMounted(() => {
  notifications.fetch()
})
</script>

<template>
  <div :data-role="dataRole" class="min-h-screen bg-paper paper-noise">
    <header class="sticky top-0 z-40 border-b border-line bg-paper/90 backdrop-blur">
      <div class="mx-auto flex h-14 max-w-6xl items-center gap-3 px-4">
        <NuxtLink to="/" aria-label="Printy home"><PrintyLogo variant="logo" :height="28" /></NuxtLink>
        <span class="hidden text-sm font-bold sm:inline">{{ displayRole }}</span>

        <form class="mx-auto hidden w-full max-w-md md:block" @submit.prevent="submitSearch">
          <div class="flex items-center gap-2 rounded-xl border border-line bg-card px-3 focus-within:border-role">
            <Search class="h-4 w-4 text-ink-3" aria-hidden="true" />
            <input v-model="code" type="search" placeholder="Find a job by code" aria-label="Find a job by code" class="h-10 w-full bg-transparent text-sm outline-none placeholder:text-ink-3">
          </div>
          <p v-if="codeError" role="alert" class="mt-1 text-xs text-red">{{ codeError }}</p>
        </form>

        <div class="ml-auto flex items-center gap-2 md:ml-0">
          <NuxtLink to="/notifications" :aria-label="`Notifications, ${unread} unread`" class="relative rounded-full border border-line bg-card p-2 hover:bg-paper-2">
            <Bell class="h-5 w-5" aria-hidden="true" />
            <span v-if="unread > 0" class="absolute -right-1 -top-1 flex h-5 w-5 items-center justify-center rounded-full bg-role text-[10px] font-bold text-white">{{ unread }}</span>
          </NuxtLink>
          <span class="hidden rounded-full bg-role-soft px-3 py-1.5 text-xs font-bold text-role-deep sm:inline">{{ displayName }}</span>
          <AccountMenu />
        </div>
      </div>

      <div class="flex gap-2 overflow-x-auto border-t border-line px-4 py-2 md:hidden">
        <NuxtLink
          v-for="item in navItems"
          :key="item.href"
          :to="item.href"
          :aria-current="item.active ? 'page' : undefined"
          class="flex min-h-11 shrink-0 items-center justify-between gap-2 rounded-xl border px-4 py-2.5 text-sm font-semibold"
          :class="item.active ? 'border-role bg-role-soft text-role-deep' : 'border-line bg-card text-ink'"
        >
          {{ item.label }}
          <span v-if="item.badge" class="rounded-full bg-amber px-2 py-0.5 text-[11px] font-bold text-white">{{ item.badge }}</span>
        </NuxtLink>
      </div>
    </header>

    <div class="mx-auto flex max-w-6xl gap-8 px-4">
      <aside class="sticky top-14 hidden h-[calc(100vh-3.5rem)] w-[220px] shrink-0 py-6 md:block">
        <p class="mb-1 text-[11px] font-bold uppercase tracking-[0.18em] text-ink-2">{{ displayRole }}</p>
        <p class="mb-4 text-xs text-ink-2">{{ displayName }} · {{ workspaceLabel }}</p>
        <nav aria-label="Desk" class="flex flex-col gap-1">
          <NuxtLink
            v-for="item in navItems"
            :key="item.href"
            :to="item.href"
            :aria-current="item.active ? 'page' : undefined"
            class="flex shrink-0 items-center justify-between gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition-colors"
            :class="item.active ? 'bg-role-soft text-role-deep' : 'text-ink hover:bg-paper-2'"
          >
            {{ item.label }}
            <span v-if="item.badge" class="rounded-full bg-amber px-2 py-0.5 text-[11px] font-bold text-white">{{ item.badge }}</span>
          </NuxtLink>
        </nav>
        <p class="stamp mt-6 text-ink-2">Escrow protected</p>
      </aside>

      <main class="min-w-0 flex-1 py-6 pb-32">
        <nav v-if="props.crumbs.length" aria-label="Breadcrumb" class="mb-2 flex flex-wrap items-center gap-1 text-xs text-ink-2">
          <span v-for="(crumb, index) in props.crumbs" :key="index" class="flex items-center gap-1">
            <span v-if="index > 0" aria-hidden="true">›</span>
            <NuxtLink v-if="crumb.href" :to="crumb.href" class="font-semibold hover:text-role">{{ crumb.label }}</NuxtLink>
            <span v-else aria-current="page" class="font-bold text-ink">{{ crumb.label }}</span>
          </span>
        </nav>
        <p class="mb-5 rounded-xl border border-line bg-card px-4 py-2 text-xs text-ink-2">
          A job action is only available to the role that owns it. When another role has the ball, the card says who it is waiting on.
        </p>
        <div class="mx-auto max-w-5xl"><slot /></div>
      </main>
    </div>
  </div>
</template>
