<script setup lang="ts">
import { computed } from 'vue'
import { useAuthStore } from '~/stores/auth'
import { activeRoleLabel, activeWorkspaceLabel } from '~/shared/vocabulary'
import { dashboardRouteForRole } from '~/shared/workspace'
import PrintyLogo from '~/components/branding/PrintyLogo.vue'
import DesignButton from '~/components/design/Button.vue'
import AccountMenu from '~/components/layout/AccountMenu.vue'

const auth = useAuthStore()
const signedIn = computed(() => auth.isAuthenticated)
const roleLabel = computed(() => activeRoleLabel(auth.dashboardRole))
const workspaceLabel = computed(() => activeWorkspaceLabel(auth.dashboardRole))
const deskHref = computed(() => dashboardRouteForRole(auth.dashboardRole))
</script>

<template>
  <header class="sticky top-0 z-40 border-b border-line bg-paper/85 backdrop-blur">
    <div class="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4">
      <NuxtLink to="/" aria-label="Printy home" class="shrink-0">
        <PrintyLogo variant="logo" :height="32" />
      </NuxtLink>

      <nav class="hidden items-center gap-6 md:flex" aria-label="Public">
        <NuxtLink to="/track" class="text-sm font-semibold text-ink hover:text-role">Track a job</NuxtLink>
      </nav>

      <div class="flex items-center gap-2">
        <template v-if="signedIn">
          <DesignButton :href="deskHref" tone="outline" size="sm">Open desk</DesignButton>
          <AccountMenu compact />
        </template>
        <template v-else>
          <DesignButton href="/sign-in" tone="ghost" size="sm">Sign in</DesignButton>
          <DesignButton href="/#price" tone="primary" size="sm">Instant price →</DesignButton>
        </template>
      </div>
    </div>

    <div v-if="signedIn" class="border-t border-line bg-card/70">
      <div class="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-1.5 text-xs text-ink-2">
        <span>{{ auth.user?.name || 'Printy user' }} · {{ roleLabel }} · {{ workspaceLabel }}</span>
        <NuxtLink to="/" class="font-semibold text-role hover:underline">Open landing</NuxtLink>
      </div>
    </div>
  </header>
</template>
