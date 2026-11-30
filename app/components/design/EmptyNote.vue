<template>
  <div class="rounded-2xl border border-dashed border-line-strong bg-card/60 p-8 text-center">
    <p class="text-sm text-ink-2"><slot /></p>
    <div v-if="$slots.action" class="mt-4 flex justify-center">
      <slot name="action" />
    </div>
  </div>
</template>
