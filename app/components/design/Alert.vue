<script setup lang="ts">
type Kind = 'info' | 'warning' | 'error' | 'success'
withDefaults(defineProps<{ kind?: Kind }>(), { kind: 'info' })

const styles: Record<Kind, string> = {
  info: 'border-brand/30 bg-mint text-ink',
  warning: 'border-amber/40 bg-amber-soft text-ink',
  error: 'border-red/30 bg-red-soft text-red',
  success: 'border-delivered/30 bg-delivered-soft text-ink',
}
</script>

<template>
  <div :role="kind === 'error' ? 'alert' : 'status'" class="rounded-xl border px-4 py-3 text-sm" :class="styles[kind]">
    <slot />
  </div>
</template>
