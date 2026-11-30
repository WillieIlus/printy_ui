<script setup lang="ts">
const props = withDefaults(defineProps<{
  name: string
  you?: boolean
  waiting?: boolean
}>(), {
  you: false,
  waiting: false,
})

const initials = computed(() =>
  props.name.split(' ').map(part => part[0]).slice(0, 2).join(''),
)
</script>

<template>
  <span class="inline-flex items-center gap-2 rounded-full border border-line bg-card px-3 py-1.5 text-xs font-semibold">
    <span class="flex h-6 w-6 items-center justify-center rounded-full bg-role-soft text-[10px] font-bold text-role-deep">
      {{ initials }}
    </span>
    {{ waiting ? `Waiting for ${name}` : you ? `${name} (you)` : name }}
  </span>
</template>
