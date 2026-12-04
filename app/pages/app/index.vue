<script setup lang="ts">
/* QA BUG-037: /app is a real route; middleware/desk-home sends each account to its desk. */
definePageMeta({ layout: false, middleware: 'desk-home' })
</script>

<template>
  <div class="p-8 text-sm text-ink-2">Opening your desk…</div>
</template>
