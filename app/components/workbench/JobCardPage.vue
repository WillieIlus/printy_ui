<script setup lang="ts">
import { onMounted, ref, watch } from 'vue'
import DesignJobCard from '~/components/design/job/JobCard.vue'
import JobWorkspaceResources from '~/components/workbench/JobWorkspaceResources.vue'
import ManagerJobAdjustPanel from '~/components/workbench/ManagerJobAdjustPanel.vue'
import { API } from '~/shared/api-paths'
import { getApiErrorMessage, normalizeApiList } from '~/shared/api'
import type { JobCardEnvelope } from '~/shared/job-card'
import type { ViewerRole } from '~/shared/vocabulary'

const props = withDefaults(defineProps<{
  jobId: number
  viewerRole: ViewerRole
  backTo: string
  backLabel?: string
  fallbackTarget?: string
}>(), {
  backLabel: 'Back',
  fallbackTarget: '',
})

const { api } = useApi()
const card = ref<JobCardEnvelope | null>(null)
const shopOptions = ref<Array<{ id: number; name: string; location?: string }>>([])
const loading = ref(true)
const error = ref('')

let loadVersion = 0
async function loadShopOptions() {
  if (props.viewerRole !== 'manager') return []
  try {
    const payload = await api<{ results?: any[] } | any[]>(API.partner.productionShops)
    return (normalizeApiList(payload) as any[]).map(shop => ({
      id: Number(shop.id ?? shop.shop_id),
      name: String(shop.name ?? shop.shop_name ?? 'Printer'),
      location: String(shop.location ?? shop.city ?? ''),
    })).filter(shop => Number.isFinite(shop.id))
  } catch { return [] }
}

async function load() {
  const version = ++loadVersion
  const jobId = props.jobId
  card.value = null
  shopOptions.value = []
  error.value = ''
  if (!jobId) {
    error.value = 'That job card link is missing a valid job id.'
    loading.value = false
    return
  }
  loading.value = true
  try {
    const [payload, shops] = await Promise.all([
      api<JobCardEnvelope>(API.managedJobs.card(jobId)),
      loadShopOptions(),
    ])
    if (version !== loadVersion) return
    card.value = payload && Array.isArray(payload.jobs) && payload.jobs[0]?.id === jobId ? payload : null
    shopOptions.value = shops
    if (!card.value) error.value = 'This job card is not available.'
  } catch (caught) {
    if (version !== loadVersion) return
    error.value = getApiErrorMessage(caught) || "We couldn't load this job card."
  } finally {
    if (version === loadVersion) loading.value = false
  }
}

function onUpdated(next: JobCardEnvelope) {
  if (next?.jobs?.[0]?.id === props.jobId) card.value = next
}

onMounted(load)
watch(() => [props.jobId, props.viewerRole] as const, load)
</script>

<template>
  <div class="flex flex-col gap-5">
    <NuxtLink
      :to="props.backTo"
      class="inline-flex min-h-11 items-center gap-1.5 self-start font-mono text-[10.5px] font-semibold tracking-[0.14em] text-ink-3 uppercase transition-colors hover:text-brand"
    >
      {{ props.backLabel }}
    </NuxtLink>

    <DesignJobCard
      workspace
      :card="card"
      :viewer-role="props.viewerRole"
      :loading="loading"
      :error="error"
      :fallback-target="props.fallbackTarget"
      :shop-options="shopOptions"
      @updated="onUpdated"
      @note-added="load"
    >
      <template #workspace-details>
        <JobWorkspaceResources v-if="card?.jobs?.[0]" :job-id="props.jobId" :viewer-role="props.viewerRole" :action-code="card.jobs[0].next_action.code" @updated="load" />
      </template>
    </DesignJobCard>

    <ManagerJobAdjustPanel v-if="props.viewerRole === 'manager' && props.jobId" :job-id="props.jobId" />
  </div>
</template>
