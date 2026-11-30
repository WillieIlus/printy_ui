<script setup lang="ts">
import WorkspaceShell from '~/components/layout/WorkspaceShell.vue'
</script>

<template>
  <WorkspaceShell role="buyer" :crumbs="[{ label: 'Buyer desk' }, { label: 'Orders' }]">
    <slot />
  </WorkspaceShell>
</template>
