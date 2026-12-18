<script setup lang="ts">
import { computed } from 'vue'
import { BadgeCheck } from 'lucide-vue-next'
import { safeTrim } from '~/shared/text'
import { quoteManagerName } from '~/shared/quote-flow'
import type { ManagerTrustFields } from '~/shared/types'
import ManagerTrust from '~/components/manager/ManagerTrust.vue'

const props = withDefaults(defineProps<{
  manager: (ManagerTrustFields & {
    id?: number
    name?: string | null
    display_name?: string | null
    verified?: boolean | null
    is_verified?: boolean | null
  }) | null
  escrowProtected?: boolean
  autoChosen?: boolean
}>(), {
  escrowProtected: true,
  autoChosen: false,
})

const name = computed(() => (
  quoteManagerName(props.manager?.display_name)
  || quoteManagerName(props.manager?.name)
  || ''
))
const hasAnyData = computed(() => Boolean(
  name.value
  || safeTrim(props.manager?.trust_signal?.text)
  || (Array.isArray(props.manager?.trust_extras) && props.manager!.trust_extras!.length)
))
const verified = computed(() => (
  props.manager?.verified === true
  || props.manager?.is_verified === true
  || Boolean(safeTrim(props.manager?.verification_detail))
))
</script>

<template>
  <section v-if="manager && hasAnyData" class="rounded-2xl border border-line bg-card p-4 shadow-card sm:p-5" data-testid="assigned-manager-panel">
    <p class="text-[11px] font-bold uppercase tracking-[0.18em] text-ink-2">Your manager</p>
    <div class="mt-2 flex min-w-0 items-center gap-2">
      <p class="min-w-0 truncate text-lg font-bold" :title="name">{{ name || 'Your manager' }}</p>
      <span v-if="verified" class="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-delivered">
        <BadgeCheck class="h-3.5 w-3.5" aria-hidden="true" /> Verified
      </span>
    </div>
    <p v-if="autoChosen" class="mt-0.5 text-xs text-ink-2">Chosen by Printy for this job.</p>
    <div class="mt-1 min-w-0">
      <ManagerTrust :manager="manager" :escrow-protected="escrowProtected" />
    </div>
  </section>
</template>
