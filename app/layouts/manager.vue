<script setup lang="ts">
import WorkspaceShell from '~/components/layout/WorkspaceShell.vue'
</script>

<template>
  <WorkspaceShell role="manager">
    <slot />
  </WorkspaceShell>
</template>
