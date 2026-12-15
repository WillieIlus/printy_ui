<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import type { NuxtError } from '#app'
import { PackageSearch } from 'lucide-vue-next'
import PrintyLogo from '~/components/branding/PrintyLogo.vue'
import DesignButton from '~/components/design/Button.vue'
import { safeTrim } from '~/shared/text'
import { SITE_FOOTER_LINKS } from '~/utils/design/nav'
import { useAuthStore } from '~/stores/auth'

const props = defineProps<{ error: NuxtError }>()
const route = useRoute()
const auth = useAuthStore()
const mounted = ref(false)
const signedIn = computed(() => mounted.value && auth.isAuthenticated)
const homeHref = computed(() => (signedIn.value ? auth.homeRoute : '/'))

const code = computed(() => String(props.error?.statusCode || 404))
// API failures are thrown as createError({ statusCode, message }) — only
// `message` is set there, while Nuxt's own route errors use `statusMessage`.
const message = computed(() => {
  const statusMessage = safeTrim(props.error?.statusMessage)
  if (statusMessage) return statusMessage
  return safeTrim(props.error?.message)
})
const notFound = computed(() => code.value === '404')
const heading = computed(() => (notFound.value ? "We couldn't find that page." : 'Something went wrong.'))
const path = computed(() => route.path || '/')
/* QA BUG-039: "workspace" is not a word visitors know; only desk links can be
 * about a job that is not on the account. */
const support = computed(() => {
  if (!notFound.value) return 'Please try again in a moment. If it keeps happening, let our team know.'
  return path.value.startsWith('/app')
    ? 'The link may be wrong, or this job is not on your account.'
    : 'The link may be wrong, or the page may have moved.'
})

/**
 * Static hosting fallback: the App Platform static site serves the generated
 * 404 document for unknown paths. When that path is actually a dynamic app
 * route, clear the error once so the client router renders the matched page.
 * The session guard prevents a recovery loop on genuinely missing pages.
 */
const DYNAMIC_ROUTES = [
  /^\/app\/buyer\/orders\/[^/]+$/,
  /^\/app\/manager\/quotes\/[^/]+$/,
  /^\/app\/manager\/jobs\/[^/]+$/,
  /^\/app\/manager\/clients\/[^/]+$/,
  /^\/app\/printer\/jobs\/[^/]+$/,
  /^\/client\/[^/]+$/,
]

onMounted(() => {
  mounted.value = true
  void auth.initialize().catch(() => {})
  if (Number(props.error?.statusCode) !== 404) return
  const current = route.path
  if (!DYNAMIC_ROUTES.some(pattern => pattern.test(current))) return
  const key = `printy:recover:${current}`
  try {
    if (window.sessionStorage.getItem(key)) return
    window.sessionStorage.setItem(key, '1')
  } catch {
    return
  }
  clearError()
})

function retry() { window.location.reload() }

function go(redirect: string) {
  return clearError({ redirect })
}

async function signOut() {
  await auth.logout()
}
</script>

<template>
  <div class="min-h-screen bg-paper paper-noise">
    <header class="mx-auto flex max-w-6xl items-center justify-between px-4 py-5">
      <NuxtLink :to="homeHref" aria-label="Printy home"><PrintyLogo variant="logo" :height="32" /></NuxtLink>
      <DesignButton v-if="signedIn" tone="outline" size="sm" data-testid="error-sign-out" @click="signOut">Sign out</DesignButton>
    </header>

    <main class="mx-auto max-w-xl px-4 py-20 text-center">
      <span class="stamp text-ink-2">Error {{ code }}</span>
      <h1 class="mt-5 text-4xl font-bold tracking-tight">{{ heading }}</h1>
      <p class="mt-3 text-pretty text-ink-2">{{ support }}</p>
      <p class="mt-2 text-xs text-ink-3 tabular-nums">{{ path }}<template v-if="message"> · {{ message }}</template></p>

      <div class="mt-7 flex flex-wrap justify-center gap-3">
        <DesignButton v-if="code === '503'" @click="retry">Retry</DesignButton>
        <DesignButton tone="primary" size="lg" data-testid="error-home" @click="go(homeHref)">Back to home</DesignButton>
        <DesignButton tone="outline" size="lg" @click="go('/track')"><PackageSearch class="h-4 w-4" aria-hidden="true" /> Track a job</DesignButton>
      </div>
    </main>

    <footer class="mx-auto flex max-w-6xl flex-wrap justify-center gap-4 border-t border-line px-4 py-6 text-xs text-ink-2" data-testid="error-footer">
      <NuxtLink v-for="link in SITE_FOOTER_LINKS" :key="link.href" :to="link.href">{{ link.label }}</NuxtLink>
    </footer>
  </div>
</template>
