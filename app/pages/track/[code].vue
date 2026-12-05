<script setup lang="ts">
import TrackJob from '~/components/track/TrackJob.vue'

/*
 * Batch 4 item 3: the share link the API issues is /track/<code>
 * (jobs/job_codes.py tracking_url, law 7.7 / 10.1). It used to 404 here.
 */
definePageMeta({ layout: 'default' })
useHead({ title: 'Track a job' })

const route = useRoute()
const initialCode = computed(() => String(Array.isArray(route.params.code) ? route.params.code[0] ?? '' : route.params.code ?? ''))
</script>

<template>
  <TrackJob :key="initialCode" :initial-code="initialCode" />
</template>
