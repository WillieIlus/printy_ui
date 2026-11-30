<script setup lang="ts">
import WorkspaceShell from '~/components/layout/WorkspaceShell.vue'
</script>

<template>
  <WorkspaceShell role="printer" :crumbs="[{ label: 'Printer desk' }, { label: 'Jobs' }]">
    <slot />
  </WorkspaceShell>
</template>
