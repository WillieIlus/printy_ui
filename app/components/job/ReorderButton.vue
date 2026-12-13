<script setup lang="ts">
import UiButton from '~/components/UiButton.vue'
import { useClientJobsStore } from '~/stores/client-jobs'
import en from '../../../locales/en.json'
import sw from '../../../locales/sw.json'

const props = defineProps<{ jobId: number; list?: boolean }>()
const jobs = useClientJobsStore()
const { $locale } = useNuxtApp()
const label = computed(() => ($locale.value === 'sw' ? sw : en).common.reorderJob)
// The dashboard card and its matching row must share a single in-flight action.
const opening = useState('buyer-reorder-opening', () => false)
const error = ref('')

async function start() {
  if (opening.value || jobs.actingId !== null) return
  opening.value = true
  error.value = ''
  try {
    const result = await jobs.reorder(props.jobId)
    if (!result || result.specs_copied_from !== props.jobId || !result.draft_id) {
      // The orders list already renders the store error; detail needs it here.
      error.value = jobs.error || 'We could not open this quote.'
      return
    }
    await navigateTo({ path: '/app/buyer/new', query: { reorder: result.draft_id } })
  } catch {
    error.value = 'We could not open the new quote. Please try again.'
  } finally {
    opening.value = false
  }
}
</script>

<template>
  <div>
    <UiButton tone="outline" :disabled="opening || jobs.actingId !== null" :data-reorder="jobId" @click="start">
      {{ label }}
    </UiButton>
    <p v-if="error && (!list || error !== jobs.error)" role="alert" class="mt-2 text-sm text-ink-2">{{ error }}</p>
  </div>
</template>
