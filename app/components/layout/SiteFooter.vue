<script setup lang="ts">
import { SITE_FOOTER_LINKS } from '~/utils/design/nav'
</script>

<template>
  <footer class="border-t border-line bg-paper">
    <div class="mx-auto flex max-w-6xl flex-wrap items-center gap-x-5 gap-y-2 px-4 py-5 text-xs text-ink-2">
      <NuxtLink v-for="link in SITE_FOOTER_LINKS" :key="link.href" :to="link.href" class="hover:text-ink">{{ link.label }}</NuxtLink>
      <span class="ml-auto">© 2026 Printy Ltd · Nairobi</span>
    </div>
  </footer>
</template>
