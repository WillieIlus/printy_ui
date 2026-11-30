<script setup lang="ts">
import { computed } from 'vue'
import { useAuthStore } from '~/stores/auth'
import { activeRoleLabel } from '~/shared/vocabulary'
import { dashboardRouteForRole } from '~/shared/workspace'

withDefaults(defineProps<{ compact?: boolean }>(), { compact: false })

const auth = useAuthStore()
const role = computed(() => auth.dashboardRole)
const label = computed(() => activeRoleLabel(role.value))
const name = computed(() => auth.user?.name || auth.user?.email?.split('@')[0] || 'Printy user')
const initials = computed(() => {
  const parts = name.value.trim().split(/\s+/).filter(Boolean)
  const first = parts[0] ?? name.value
  const last = parts[parts.length - 1] ?? first
  return (parts.length > 1 ? `${first[0] ?? ''}${last[0] ?? ''}` : name.value.slice(0, 2)).toUpperCase()
})
const deskHref = computed(() => dashboardRouteForRole(role.value))

async function signOut() {
  auth.logout()
  await navigateTo('/')
}
</script>

<template>
  <details class="relative">
    <summary class="flex cursor-pointer list-none items-center gap-2 rounded-full border border-line bg-card px-3 py-1.5 text-sm font-semibold hover:bg-paper-2 [&::-webkit-details-marker]:hidden">
      <span class="flex h-7 w-7 items-center justify-center rounded-full bg-role-soft text-[11px] font-bold text-role-deep">{{ initials }}</span>
      <span class="hidden sm:inline">{{ compact ? name.split(' ')[0] : name }}</span>
    </summary>
    <div class="absolute right-0 z-50 mt-2 w-64 rounded-2xl border border-line bg-card p-3 shadow-card">
      <p class="text-sm font-bold">{{ name }}</p>
      <p class="text-xs text-ink-2">{{ label }}</p>
      <div class="ticket-divider my-3" />
      <nav class="flex flex-col gap-1 text-sm">
        <NuxtLink :to="deskHref" class="rounded-lg px-2 py-2 font-bold text-role hover:bg-paper-2">Open {{ label }}</NuxtLink>
        <NuxtLink to="/app/settings" class="rounded-lg px-2 py-2 hover:bg-paper-2">Settings</NuxtLink>
        <NuxtLink v-if="role === 'production'" to="/app/printer/setup" class="rounded-lg px-2 py-2 hover:bg-paper-2">Shop setup</NuxtLink>
        <NuxtLink to="/terms" class="rounded-lg px-2 py-2 hover:bg-paper-2">Terms</NuxtLink>
        <NuxtLink to="/privacy" class="rounded-lg px-2 py-2 hover:bg-paper-2">Privacy</NuxtLink>
        <NuxtLink to="/help" class="rounded-lg px-2 py-2 hover:bg-paper-2">Help</NuxtLink>
      </nav>
      <div class="ticket-divider my-3" />
      <button type="button" class="w-full rounded-lg px-2 py-2 text-left text-sm font-semibold text-red hover:bg-red-soft" @click="signOut">Sign out</button>
    </div>
  </details>
</template>
