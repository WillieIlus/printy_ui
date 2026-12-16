<script setup lang="ts">
import { computed } from 'vue'
import { ChevronRight, Loader2, RefreshCw } from 'lucide-vue-next'
import PrintyLogo from '~/components/branding/PrintyLogo.vue'
import AccountMenu from '~/components/layout/AccountMenu.vue'
import DesignButton from '~/components/design/Button.vue'
import { ADMIN_NAV_LINKS, ADMIN_ROOT, isAdminNavActive, type AdminCrumb } from '~/shared/admin'
import { useAdminStore } from '~/stores/admin'
import { useAuthStore } from '~/stores/auth'
import { activeRoleLabel } from '~/shared/vocabulary'

const props = withDefaults(defineProps<{
  crumbs?: AdminCrumb[]
  busy?: boolean
  title?: string
}>(), {
  crumbs: () => [],
  busy: false,
  title: '',
})

const emit = defineEmits<{ refresh: [] }>()

const route = useRoute()
const admin = useAdminStore()
const auth = useAuthStore()

const roleLabel = computed(() => activeRoleLabel('super_admin'))
const busy = computed(() => admin.busy || props.busy)

const trail = computed<AdminCrumb[]>(() => {
  if (props.crumbs.length) return props.crumbs
  return [{ label: 'Admin desk', to: ADMIN_ROOT }]
})

async function refresh() {
  await Promise.allSettled([admin.fetchHome(), admin.fetchReporting()])
  emit('refresh')
}
</script>

<template>
  <div class="homepage-theme paper-noise min-h-screen pb-16">
    <a href="#content" class="sr-only focus:not-sr-only focus:absolute focus:left-3 focus:top-3 focus:z-50 focus:rounded-lg focus:bg-card focus:px-3 focus:py-2 focus:text-sm focus:font-semibold">
      Skip to content
    </a>
    <header class="sticky top-0 z-30 border-b border-line bg-paper/95 backdrop-blur">
      <div class="mx-auto flex max-w-6xl items-center gap-3 px-4 py-3">
        <NuxtLink to="/app/admin" aria-label="Admin desk home" class="shrink-0 rounded-md">
          <PrintyLogo variant="logo" :height="28" />
        </NuxtLink>
        <strong class="truncate text-sm capitalize">{{ roleLabel }} desk</strong>
        <div class="ml-auto flex items-center gap-2">
          <DesignButton
            tone="outline"
            size="sm"
            :disabled="busy"
            data-testid="admin-refresh"
            aria-label="Refresh admin data"
            @click="refresh"
          >
            <Loader2 v-if="busy" class="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            <RefreshCw v-else class="h-3.5 w-3.5" aria-hidden="true" />
            <span class="hidden sm:inline">Refresh</span>
          </DesignButton>
          <AccountMenu compact />
        </div>
      </div>
      <nav aria-label="Admin sections" class="mx-auto max-w-6xl overflow-x-auto px-4 pb-2.5">
        <ul class="flex w-max items-center gap-1.5">
          <li v-for="link in ADMIN_NAV_LINKS" :key="link.to">
            <NuxtLink
              :to="link.to"
              :aria-current="isAdminNavActive(route.path, link) ? 'page' : undefined"
              class="inline-flex h-8 items-center whitespace-nowrap rounded-full border px-3 text-[11.5px] font-semibold tracking-tight transition-colors"
              :class="isAdminNavActive(route.path, link)
                ? 'border-ink bg-ink text-paper'
                : 'border-line bg-card text-ink-2 hover:border-line-strong hover:text-ink'"
            >
              {{ link.label }}
            </NuxtLink>
          </li>
        </ul>
      </nav>
    </header>

    <main id="content" class="mx-auto max-w-6xl px-4 py-5 sm:py-7">
      <nav aria-label="Breadcrumb" class="mb-5">
        <ol class="flex flex-wrap items-center gap-1.5 text-xs text-ink-3">
          <li v-for="(crumb, index) in trail" :key="`${crumb.label}-${index}`" class="flex items-center gap-1.5">
            <NuxtLink
              v-if="crumb.to && index < trail.length - 1"
              :to="crumb.to"
              class="rounded-sm text-ink-2 underline-offset-2 hover:text-ink hover:underline"
            >
              {{ crumb.label }}
            </NuxtLink>
            <span v-else :aria-current="index === trail.length - 1 ? 'page' : undefined" :class="index === trail.length - 1 ? 'font-semibold text-ink' : ''">
              {{ crumb.label }}
            </span>
            <ChevronRight v-if="index < trail.length - 1" class="h-3 w-3 shrink-0 text-ink-3" aria-hidden="true" />
          </li>
        </ol>
      </nav>
      <slot />
    </main>
  </div>
</template>
