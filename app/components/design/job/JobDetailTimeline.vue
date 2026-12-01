<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { Check, Lock } from 'lucide-vue-next'
import { jobRelativeTime } from '~/shared/job-time'
import type { ViewerRole } from '~/shared/vocabulary'

export interface DetailStage {
  key: string
  label: string
  state?: string | null
  status?: string | null
  is_current?: boolean
  is_done?: boolean
  started_at?: string | null
  completed_at?: string | null
}
const props = withDefaults(defineProps<{
  stages: DetailStage[]
  currentKey?: string
  completed?: boolean
  viewerRole: ViewerRole
  note?: string
  owner?: string
}>(), { currentKey: '', completed: false, note: '', owner: '' })
const rail = ref<HTMLOListElement | null>(null)
const accent = computed(() => props.viewerRole === 'printer' ? '#2563EB' : props.viewerRole === 'manager' || props.viewerRole === 'admin' ? '#0B7A52' : '#C93F20')
// The server owns ordering and legal transitions. Never invent a stage or
// mark stages complete from an optimistic client-side counter.
const activeKey = computed(() => {
  if (props.completed) return ''
  const current = props.stages.find(s => s.key === props.currentKey)
  return current?.key || props.stages.find(s => s.is_current || ['current', 'active', 'in_progress', 'overdue'].includes(s.state || s.status || ''))?.key || ''
})
function stateOf(stage: DetailStage) {
  if (stage.key === activeKey.value) return 'active'
  if (stage.is_done || ['done', 'complete', 'completed'].includes(stage.state || stage.status || '')) return 'done'
  return 'upcoming'
}
function timestamp(stage: DetailStage) {
  const state = stateOf(stage)
  const value = state === 'done' ? stage.completed_at : state === 'active' ? stage.started_at : null
  const relative = value ? jobRelativeTime(value) : ''
  return relative ? `${state === 'done' ? 'Done' : 'Started'} ${relative}` : ''
}
watch(activeKey, async (key, old) => {
  if (!key || !old || key === old) return
  await nextTick()
  const row = rail.value?.querySelector<HTMLElement>('[aria-current="step"]')
  row?.scrollIntoView?.({ block: 'nearest', behavior: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
})
</script>

<template>
  <ol ref="rail" class="detail-timeline" :style="{ '--workflow-accent': accent }" aria-label="Job workflow">
    <li v-for="(stage, index) in stages" :key="stage.key" :aria-current="stateOf(stage) === 'active' ? 'step' : undefined" class="detail-step" :data-state="stateOf(stage)">
      <span class="detail-time">{{ timestamp(stage) }}</span>
      <div class="detail-rail" aria-hidden="true"><span class="detail-node"><Check v-if="stateOf(stage) === 'done'" :size="17" /><span v-else-if="stateOf(stage) === 'active'" class="detail-live" /><span v-else>{{ index + 1 }}</span></span></div>
      <div class="detail-card">
        <div v-if="stateOf(stage) !== 'active'" class="detail-summary">
          <Check v-if="stateOf(stage) === 'done'" :size="18" aria-hidden="true" /><Lock v-else :size="15" aria-hidden="true" />
          <span class="font-semibold">{{ stage.label }}</span><span class="text-xs">{{ index + 1 }} of {{ stages.length }} · {{ stateOf(stage) === 'done' ? 'Done' : 'Not started' }}</span>
        </div>
        <div class="detail-expansion" :class="{ 'is-open': stateOf(stage) === 'active' }" :inert="stateOf(stage) !== 'active'" :aria-hidden="stateOf(stage) !== 'active'">
          <div class="detail-inner">
            <div class="detail-status"><span class="detail-badge">{{ note || 'In progress' }}</span><span class="text-xs opacity-75">{{ index + 1 }} of {{ stages.length }}</span></div>
            <h3 class="mt-3 text-xl font-bold">{{ stage.label }}</h3>
            <p v-if="owner" class="mt-1 text-sm opacity-80">{{ owner }}</p>
            <span class="detail-mobile-time">{{ timestamp(stage) }}</span>
            <div class="mt-4"><slot v-if="stateOf(stage) === 'active'" :stage="stage" /></div>
          </div>
        </div>
      </div>
    </li>
  </ol>
</template>

<style scoped>
.detail-timeline{display:flex;flex-direction:column;gap:16px;list-style:none;padding:0;margin:0}.detail-step{display:grid;grid-template-columns:36px minmax(0,1fr);gap:12px;align-items:stretch}.detail-time{display:none;font-size:12px;line-height:1.5;padding-top:24px;text-align:right;color:#625b51}.detail-rail{position:relative;display:flex;justify-content:center}.detail-rail:before{content:'';position:absolute;top:0;bottom:-16px;left:50%;width:2px;background:#c7c0b5;transform:translateX(-50%)}.detail-step:first-child .detail-rail:before{top:32px}.detail-step:last-child .detail-rail:before{bottom:calc(100% - 32px)}.detail-node{position:relative;z-index:1;display:grid;place-items:center;flex-shrink:0;margin-top:16px;width:34px;height:34px;border:2px solid #201c18;border-radius:50%;background:#f6f4ee;font-size:12px;font-weight:600}.detail-step[data-state=upcoming] .detail-node{border-style:dashed;border-color:#aaa397;color:#756d60}.detail-step[data-state=active] .detail-node{background:#201c18;box-shadow:0 0 0 5px color-mix(in srgb,var(--workflow-accent) 24%,transparent)}.detail-live{width:9px;height:9px;border-radius:50%;background:var(--workflow-accent)}.detail-card{min-width:0;border-radius:18px;background:#ece8de;color:#635c52;transition:background-color .3s ease-out,box-shadow .3s ease-out}.detail-summary{display:flex;flex-wrap:wrap;align-items:center;gap:10px;padding:20px}.detail-step[data-state=upcoming] .detail-card{border:1px dashed #c8c1b5;background:#efede7;color:#756e62}.detail-step[data-state=active] .detail-card{background:#201c18;color:#faf7f2;box-shadow:0 18px 40px -22px #201c1888}.detail-expansion{display:grid;grid-template-rows:0fr;transition:grid-template-rows .3s ease-out}.detail-expansion.is-open{grid-template-rows:1fr}.detail-inner{min-height:0;overflow:hidden}.is-open>.detail-inner{padding:22px}.detail-status{display:flex;flex-wrap:wrap;align-items:center;gap:10px}.detail-badge{border-radius:99px;background:#ffffff18;padding:4px 10px;font-size:11px;font-weight:600}.detail-mobile-time{display:block;margin-top:8px;font-size:11px;opacity:.8}.detail-inner :deep([data-test=job-card-primary]){padding:0;margin:0;border:0;box-shadow:none;background:none}.detail-inner :deep([data-job-card-primary-action=true]){background:var(--workflow-accent);color:white;min-height:44px}.detail-inner :deep(button:focus-visible),.detail-inner :deep(a:focus-visible),.detail-inner :deep(input:focus-visible),.detail-inner :deep(select:focus-visible){outline:2px solid #93c5fd;outline-offset:3px}.detail-inner :deep([data-test=job-card-waiting]){background:#ffffff0b;color:#faf7f2;border-color:#ffffff25}.detail-inner :deep([data-test=job-card-waiting] span){color:inherit}.detail-inner :deep([data-test=buyer-artwork-step]){color:#201c18;background:#faf7f2;border-color:#ffffff30}.detail-inner :deep([data-test=buyer-artwork-step] button.bg-brand){background:var(--workflow-accent)}@media(min-width:768px){.detail-step{grid-template-columns:100px 38px minmax(0,1fr);gap:18px}.detail-time{display:block}.detail-mobile-time{display:none}}@media(prefers-reduced-motion:reduce){.detail-expansion,.detail-card{transition:none}}
</style>
