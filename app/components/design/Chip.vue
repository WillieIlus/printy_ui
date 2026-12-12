<script setup lang="ts">
withDefaults(defineProps<{
  selected?: boolean
  amber?: boolean
  red?: boolean
  delivered?: boolean
}>(), {
  selected: false,
  amber: false,
  red: false,
  delivered: false,
})
</script>

<template>
  <button
    type="button"
    :aria-pressed="selected"
    class="min-h-11 rounded-full border px-4 py-2 text-sm font-semibold transition-all duration-300 active:scale-[0.98] md:min-h-0"
    :class="[
      selected ? 'border-role-deep bg-role-deep text-white' : 'border-line bg-card text-ink hover:bg-paper-2',
      amber && !selected && 'bg-amber-soft text-amber border-amber/30',
      red && !selected && 'bg-red-soft text-red border-red/30',
      delivered && !selected && 'bg-delivered-soft text-delivered border-delivered/30',
    ]"
  >
    <slot />
  </button>
</template>
