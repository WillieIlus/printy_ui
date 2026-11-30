<script setup lang="ts">
withDefaults(defineProps<{ crop?: boolean }>(), { crop: false })
</script>

<template>
  <div class="rounded-2xl border border-line bg-card shadow-card" :class="crop && 'crop-marks'">
    <slot />
  </div>
</template>
