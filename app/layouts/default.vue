<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import PrintyLogo from '~/components/branding/PrintyLogo.vue'
import UiButton from '~/components/UiButton.vue'
import { useAuthStore } from '~/stores/auth'
import { SITE_FOOTER_LINKS } from '~/utils/design/nav'
import { dashboardRouteForRole } from '~/shared/workspace'

const route = useRoute()
const auth = useAuthStore()

/* Batch 4 (QA BUG-017 follow-up): /track is prerendered, so the server HTML
 * is always signed out. Decide "Sign in" vs "Open desk" after mount, or the
 * signed-in hydration mismatched on every public page. */
const mounted = ref(false)
onMounted(() => { mounted.value = true })
const signedIn = computed(() => mounted.value && auth.isAuthenticated)
const deskHref = computed(() => dashboardRouteForRole(auth.dashboardRole))
</script>

<template>
  <div class="paper-noise min-h-screen pb-16" :class="{ 'homepage-theme': route.path === '/' }">
    <a href="#content" class="sr-only focus:not-sr-only">Skip to content</a>

    <header class="sticky top-0 z-30 border-b border-line bg-paper/95 backdrop-blur">
      <div class="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4">
        <NuxtLink to="/" aria-label="Printy home"><PrintyLogo variant="logo" :height="32" /></NuxtLink>
        <NuxtLink to="/track" class="hidden text-sm font-semibold md:block">Track a job</NuxtLink>
        <div class="flex items-center gap-1 sm:gap-2">
          <!-- QA BUG-042: the mobile header had no way to track a job. -->
          <NuxtLink to="/track" class="px-2 text-sm font-semibold md:hidden" data-testid="header-track">Track</NuxtLink>
          <UiButton v-if="!signedIn" to="/sign-in" tone="ghost" class="!px-3 sm:!px-5">Sign in</UiButton>
          <UiButton v-if="!signedIn" to="/sign-up" tone="outline" class="!px-3 sm:!px-5">Sign up</UiButton>
          <UiButton v-else :to="deskHref" tone="outline" class="!px-3 sm:!px-5">Open desk</UiButton>
          <UiButton to="/#price" class="!px-3 sm:!px-5"><span class="sm:hidden">Price →</span><span class="hidden sm:inline">Instant price →</span></UiButton>
        </div>
      </div>
    </header>

    <main id="content"><slot /></main>

    <footer class="mx-auto mt-12 flex max-w-6xl flex-wrap gap-4 border-t border-line px-4 py-6 text-xs text-ink-2">
      <NuxtLink v-for="link in SITE_FOOTER_LINKS" :key="link.href" :to="link.href">{{ link.label }}</NuxtLink>
      <span>© 2026 Printy Ltd · Nairobi</span>
    </footer>
  </div>
</template>
