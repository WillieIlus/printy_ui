<script setup lang="ts">
import TrackJob from '~/components/track/TrackJob.vue'

/* Batch 4 item 3: /track?code=QR-… (the desk "Track" box links here). */
definePageMeta({ layout: 'default' })
useHead({ title: 'Track a job' })

const route = useRoute()
const initialCode = computed(() => String(Array.isArray(route.query.code) ? route.query.code[0] ?? '' : route.query.code ?? ''))
</script>

<template>
  <TrackJob :key="initialCode" :initial-code="initialCode" />
</template>
