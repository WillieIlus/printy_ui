<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import PrintyLogo from '~/components/branding/PrintyLogo.vue'
import UiButton from '~/components/UiButton.vue'
import { useAuthStore } from '~/stores/auth'
import { dashboardRouteForRole } from '~/shared/workspace'

const route = useRoute()
const auth = useAuthStore()

const signedIn = computed(() => auth.isAuthenticated)
const deskHref = computed(() => dashboardRouteForRole(auth.dashboardRole))
</script>

<template>
  <div class="paper-noise min-h-screen pb-16" :class="{ 'homepage-theme': route.path === '/' }">
    <a href="#content" class="sr-only focus:not-sr-only">Skip to content</a>

    <header class="sticky top-0 z-30 border-b border-line bg-paper/95 backdrop-blur">
      <div class="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4">
        <NuxtLink to="/" aria-label="Printy home"><PrintyLogo variant="logo" :height="32" /></NuxtLink>
        <NuxtLink to="/track" class="hidden text-sm font-semibold md:block">Track a job</NuxtLink>
        <div class="flex gap-2">
          <UiButton v-if="!signedIn" to="/sign-in" tone="ghost">Sign in</UiButton>
          <UiButton v-else :to="deskHref" tone="outline">Open desk</UiButton>
          <UiButton to="/#price">Instant price →</UiButton>
        </div>
      </div>
    </header>

    <main id="content"><slot /></main>

    <footer class="mx-auto mt-12 flex max-w-6xl flex-wrap gap-4 border-t border-line px-4 py-6 text-xs text-ink-2">
      <NuxtLink to="/terms">Terms</NuxtLink>
      <NuxtLink to="/privacy">Privacy</NuxtLink>
      <NuxtLink to="/help">Help</NuxtLink>
      <NuxtLink to="/track">Track a job</NuxtLink>
      <span>© 2026 Printy Ltd · Nairobi</span>
    </footer>
  </div>
</template>
