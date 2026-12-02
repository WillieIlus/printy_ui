<script setup lang="ts">
// The old combined setup screen is now split into the shop page (profile,
// machines, checklist) and the price-list wizard. Keep the legacy URL alive.
definePageMeta({ layout: 'printer', middleware: 'proto-role' })

await navigateTo('/app/printer/rates', { redirectCode: 302 })
</script>

<template>
  <div />
</template>
