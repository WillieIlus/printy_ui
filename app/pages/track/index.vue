<script setup lang="ts">
import TrackJob from '~/components/track/TrackJob.vue'

/* Batch 4 item 3: /track?code=QR-… (the desk "Track" box links here). */
definePageMeta({ layout: 'default' })
usePageSeo({
  title: 'Track a job',
  description: 'Follow a Printy job by job code: stages, timestamps and who has the next action.',
  noindex: true,
})

const route = useRoute()
const initialCode = computed(() => String(Array.isArray(route.query.code) ? route.query.code[0] ?? '' : route.query.code ?? ''))
</script>

<template>
  <TrackJob :key="initialCode" :initial-code="initialCode" />
</template>
