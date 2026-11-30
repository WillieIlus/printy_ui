<script setup lang="ts">
import { computed } from 'vue'
import WorkspaceShell from '~/components/layout/WorkspaceShell.vue'
import ManagerBanner from '~/components/layout/ManagerBanner.vue'
import { useAuthStore } from '~/stores/auth'

const auth = useAuthStore()
const unverified = computed(() => auth.user?.is_email_verified === false)
</script>

<template>
  <WorkspaceShell role="manager" :crumbs="[{ label: 'Manager desk' }, { label: 'Calculator' }]">
    <ManagerBanner :unverified="unverified" />
    <slot />
  </WorkspaceShell>
</template>
