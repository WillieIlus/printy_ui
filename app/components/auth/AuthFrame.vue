<script setup lang="ts">
import PrintyLogo from '~/components/branding/PrintyLogo.vue'

defineProps<{
  leftTitle: string
  leftBody: string
  badge?: string
}>()
</script>

<template>
  <div class="min-h-screen bg-paper paper-noise">
    <header class="mx-auto flex max-w-6xl items-center justify-between px-4 py-5">
      <NuxtLink to="/" aria-label="Printy home"><PrintyLogo variant="logo" :height="32" /></NuxtLink>
      <NuxtLink to="/" class="text-sm font-semibold text-ink-2 hover:text-ink">Back to home</NuxtLink>
    </header>
    <div class="mx-auto grid max-w-[1080px] gap-10 px-4 pb-20 md:grid-cols-2">
      <div class="reveal-up order-2 md:order-1">
        <span v-if="badge" class="mb-4 inline-block rounded-full bg-mint px-3 py-1 text-[11px] font-bold uppercase tracking-[0.18em] text-brand-deep">{{ badge }}</span>
        <h1 class="text-balance text-4xl font-bold leading-[1.05] tracking-tight md:text-5xl">{{ leftTitle }}</h1>
        <p class="mt-4 max-w-md text-pretty text-base leading-relaxed text-ink-2">{{ leftBody }}</p>
      </div>
      <div class="reveal-up order-1 md:order-2">
        <div class="rounded-3xl border border-line bg-card p-6 shadow-card md:p-8"><slot /></div>
      </div>
    </div>
  </div>
</template>
