<script setup lang="ts">
withDefaults(defineProps<{ show?: boolean }>(), { show: false })
</script>

<template>
  <p
    v-if="show"
    class="mt-2 text-xs font-semibold text-role-deep"
    role="status"
    aria-live="polite"
    data-testid="live-updated-note"
  >
    Updated just now
  </p>
</template>
