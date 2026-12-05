<script setup lang="ts">
const props = withDefaults(defineProps<{
  name: string
  you?: boolean
  waiting?: boolean
}>(), {
  you: false,
  waiting: false,
})

/* QA BUG-041: "Your manager" gave "Ym". Skip filler words, upper-case. */
const FILLER = new Set(['your', 'the', 'a', 'an'])
const initials = computed(() => {
  const words = String(props.name || '').split(/\s+/).filter(Boolean)
  const meaningful = words.filter(word => !FILLER.has(word.toLowerCase()))
  return (meaningful.length ? meaningful : words).map(part => part.charAt(0)).slice(0, 2).join('').toUpperCase() || '?'
})
</script>

<template>
  <span class="inline-flex items-center gap-2 rounded-full border border-line bg-card px-3 py-1.5 text-xs font-semibold">
    <span class="flex h-6 w-6 items-center justify-center rounded-full bg-role-soft text-[10px] font-bold text-role-deep">
      {{ initials }}
    </span>
    {{ waiting ? `Waiting for ${name}` : you ? `${name} (you)` : name }}
  </span>
</template>
