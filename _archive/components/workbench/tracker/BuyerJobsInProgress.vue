<template>
  <DesignBuyerSection
    v-if="visible"
    id="jobs-in-progress"
    index="00"
    title="Your jobs in progress"
    hint="Live"
    class="jobs-live"
  >
    <template #action>
      <span class="inline-flex items-center gap-1.5 rounded-full border border-line bg-card px-2.5 py-1 font-mono text-[9.5px] font-semibold uppercase tracking-[0.12em] text-ink-2">
        <span class="h-1.5 w-1.5 rounded-full bg-green" aria-hidden="true" />
        {{ activeJobs.length }} {{ activeJobs.length === 1 ? 'job' : 'jobs' }} live
      </span>
    </template>

    <DesignAlert v-if="store.error" tone="error" class="jobs-live__error">
      {{ store.error }}
      <template #actions>
        <button type="button" class="jobs-live__retry" @click="refresh">Retry</button>
      </template>
    </DesignAlert>

    <DesignLoading
      v-if="store.loading && !store.loaded"
      variant="skeleton"
      :rows="3"
      label="Loading your live jobs…"
    />

    <template v-else>
      <div class="jobs-live__list">
        <template v-for="job in activeJobs" :key="job.id">
          <DesignJobCard
            v-if="cards[job.id]"
            :card="cards[job.id]"
            viewer-role="buyer"
            overview
            :fallback-target="`/app/buyer/jobs/${job.id}`"
          />
          <TrackTicket
            v-else
            :job="job"
            :now="now"
            :changed="job.id === changedJobId"
          />
        </template>
      </div>

      <!-- Audit D: delivered work never competes with active work. It folds
           below the live list and stays one click away. -->
      <details v-if="deliveredJobs.length" class="jobs-live__done">
        <summary>
          {{ deliveredJobs.length }} {{ deliveredJobs.length === 1 ? 'job' : 'jobs' }} completed
          <ChevronDown :size="13" aria-hidden="true" />
        </summary>
        <ul class="jobs-live__done-list">
          <li v-for="job in deliveredJobs" :key="job.id">
            <NuxtLink :to="`/app/buyer/jobs/${job.id}`" class="jobs-live__done-row">
              <span class="jobs-live__done-code">{{ job.job_code }}</span>
              <span class="jobs-live__done-title">{{ job.title }}</span>
              <span class="jobs-live__done-when">Delivered</span>
            </NuxtLink>
          </li>
        </ul>
      </details>
    </template>
  </DesignBuyerSection>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { ChevronDown } from 'lucide-vue-next'
import TrackTicket from '~/components/workbench/tracker/TrackTicket.vue'
import DesignJobCard from '~/components/design/job/JobCard.vue'
import DesignBuyerSection from '~/components/design/buyer/BuyerSection.vue'
import DesignAlert from '~/components/design/ui/Alert.vue'
import DesignLoading from '~/components/design/ui/Loading.vue'
import { useTrackedJobsStore } from '~/stores/tracked-jobs'
import { API } from '~/shared/api-paths'
import type { JobCardEnvelope } from '~/shared/job-card'

const store = useTrackedJobsStore()
const { api } = useApi()
const cards = ref<Record<number, JobCardEnvelope>>({})
const now = ref(0)
const changedJobId = ref<number | null>(null)
let timer: ReturnType<typeof setInterval> | null = null
let changedTimer: ReturnType<typeof setTimeout> | null = null
let previousStages = new Map<number, string>()

function isDelivered(job: { current_stage_key?: string; state?: string }): boolean {
  const stage = String(job.current_stage_key || '').toLowerCase()
  const state = String(job.state || '').toLowerCase()
  return stage === 'delivered' || state === 'delivered'
}

/** Active work first; delivered jobs fold below (audit D). */
const activeJobs = computed(() => store.lateFirst.filter(job => !isDelivered(job)))
const deliveredJobs = computed(() => store.lateFirst.filter(job => isDelivered(job)))
const visible = computed(() => store.items.length > 0 || (store.loading && !store.loaded))

function rememberStages() {
  const next = new Map<number, string>()
  for (const job of store.items) next.set(job.id, job.current_stage_key)
  return next
}

function detectStageChange() {
  if (previousStages.size) {
    const changed = store.items.find((job) => {
      const before = previousStages.get(job.id)
      return before && before !== job.current_stage_key
    })
    if (changed) {
      changedJobId.value = changed.id
      if (changedTimer) clearTimeout(changedTimer)
      changedTimer = setTimeout(() => {
        changedJobId.value = null
        changedTimer = null
      }, 1600)
    }
  }
  previousStages = rememberStages()
}

async function refreshCards() {
  const jobs = activeJobs.value
  if (!jobs.length) {
    cards.value = {}
    return
  }
  const entries = await Promise.all(jobs.map(async (job) => {
    try {
      const card = await api<JobCardEnvelope>(API.managedJobs.card(job.id))
      return card && Array.isArray(card.jobs) ? [job.id, card] as const : null
    } catch {
      return null
    }
  }))
  cards.value = Object.fromEntries(entries.filter((entry): entry is readonly [number, JobCardEnvelope] => Boolean(entry)))
}

async function refresh() {
  await store.fetch({ silent: store.loaded })
  now.value = Date.now()
  detectStageChange()
  await refreshCards()
}

function onVisibility() {
  if (document.visibilityState === 'visible') void refresh()
}

onMounted(async () => {
  now.value = Date.now()
  await refresh()
  rememberStages()
  timer = setInterval(() => {
    now.value = Date.now()
    void refresh()
  }, 30_000)
  document.addEventListener('visibilitychange', onVisibility)
  window.addEventListener('focus', onVisibility)
})

onBeforeUnmount(() => {
  if (timer) clearInterval(timer)
  if (changedTimer) clearTimeout(changedTimer)
  document.removeEventListener('visibilitychange', onVisibility)
  window.removeEventListener('focus', onVisibility)
})

watch(
  () => store.items.map((job) => `${job.id}:${job.current_stage_key}`).join('|'),
  () => detectStageChange(),
)
</script>

<style scoped>
.jobs-live__list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.jobs-live__error {
  margin-bottom: 10px;
}

.jobs-live__retry {
  font-weight: 700;
  text-decoration: underline;
  text-underline-offset: 2px;
}

/* Folded completed jobs: quiet, out of the way, still one click each. */
.jobs-live__done {
  margin-top: 4px;
  border: 1px solid var(--line);
  border-radius: 14px;
  background: var(--panel);
}

.jobs-live__done summary {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 10px 14px;
  font-family: var(--font-mono2, ui-monospace, monospace);
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: var(--ink-3, var(--sub, #726A5E));
  cursor: pointer;
}

.jobs-live__done-list {
  margin: 0;
  padding: 0 6px 8px;
  list-style: none;
}

.jobs-live__done-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
  padding: 8px;
  border-radius: 10px;
  color: var(--ink-2, var(--sub, #524B40));
}

.jobs-live__done-row:hover {
  background: var(--paper-2, rgba(32, 28, 24, 0.04));
}

.jobs-live__done-code {
  font-family: var(--font-mono2, ui-monospace, monospace);
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.08em;
}

.jobs-live__done-title {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 12.5px;
  font-weight: 600;
  color: var(--ink, #201C18);
}

.jobs-live__done-when {
  font-family: var(--font-mono2, ui-monospace, monospace);
  font-size: 9px;
  letter-spacing: 0.1em;
  text-transform: uppercase;
}

.jobs-live__more {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  margin-top: 12px;
  font-family: var(--font-mono2, ui-monospace, monospace);
  font-size: 9.5px;
  font-weight: 700;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: var(--accent);
}
</style>
