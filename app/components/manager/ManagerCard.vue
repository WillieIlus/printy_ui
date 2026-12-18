<script setup lang="ts">
import { computed } from 'vue'
import { BadgeCheck } from 'lucide-vue-next'
import { PENDING_READY } from '~/shared/calculator-speed-pricing'
import { quoteManagerName } from '~/shared/quote-flow'
import { safeTrim } from '~/shared/text'
import type { ManagerAvailability, ManagerTrustFields } from '~/shared/types'
import ManagerTrust from './ManagerTrust.vue'

interface ManagerCardData extends ManagerTrustFields {
  public_id?: string
  id?: number
  display_name?: string | null
  name?: string | null
  photo_url?: string | null
  photo?: string | null
  verified?: boolean | null
  is_verified?: boolean | null
  recommended?: boolean | null
  availability?: ManagerAvailability | null
  ready_by?: string | null
  ready_label?: string | null
  price?: { total?: string | number | null; currency?: string | null } | null
  estimated_buyer_price?: string | number | null
  buyer_price?: string | number | null
  prefer_short_name?: boolean
}

const props = withDefaults(defineProps<{
  manager: ManagerCardData
  nameOverride?: string
  selected?: boolean
  recommended?: boolean
  showChoose?: boolean
  selectable?: boolean
  showPrice?: boolean
  showAvailability?: boolean
  showReady?: boolean
  showBadge?: boolean
  badgeText?: string
  subtitle?: string
  chooseLabel?: string
  escrowProtected?: boolean
}>(), {
  selected: false,
  recommended: false,
  showChoose: true,
  selectable: false,
  showPrice: true,
  showAvailability: true,
  showReady: true,
  showBadge: true,
  badgeText: '',
  subtitle: '',
  chooseLabel: 'Choose this manager',
  escrowProtected: true,
})

const emit = defineEmits<{ choose: [manager: ManagerCardData] }>()

const rawName = computed(() => (
  quoteManagerName(props.nameOverride)
  || quoteManagerName(props.manager.display_name)
  || quoteManagerName(props.manager.name)
  || 'Verified manager'
))
const displayName = computed(() => rawName.value)
const initials = computed(() => {
  const parts = rawName.value.split(/\s+/).filter(Boolean)
  const first = parts[0] ?? '?'
  const last = parts[parts.length - 1] ?? first
  return `${first.charAt(0)}${last.charAt(0)}`.toUpperCase()
})
const isVerified = computed(() => props.manager.verified === true || props.manager.is_verified === true)
const verifiedLabel = computed(() => isVerified.value ? 'Verified' : 'Verification pending')
const isRecommended = computed(() => props.recommended || Boolean(props.manager.recommended))
const availabilityLabel = computed(() => safeTrim(props.manager.availability?.label))
const readyLabel = computed(() => {
  const explicit = safeTrim(props.manager.ready_label)
  if (explicit) return explicit.startsWith('Ready by') ? explicit : `Ready by ${explicit}`
  return PENDING_READY
})
const priceLabel = computed(() => {
  const price = props.manager.price
  const total = price?.total ?? props.manager.estimated_buyer_price ?? props.manager.buyer_price
  if (total === null || total === undefined || total === '') return 'Price with quote'
  const currency = price?.currency ? String(price.currency) : 'KES'
  const numeric = Number(total)
  if (!Number.isFinite(numeric)) return `${currency} ${total}`
  return `${currency} ${numeric.toLocaleString('en-KE')}`
})
const resolvedBadge = computed(() => props.badgeText || (isRecommended.value ? 'Recommended' : ''))
const rootClasses = computed(() => {
  if (props.selected) return 'border-role bg-role-soft'
  if (props.recommended) return 'border-role ring-2 ring-role/20'
  return 'border-line'
})
const choose = () => emit('choose', props.manager)
</script>

<template>
  <component
    :is="selectable ? 'button' : 'article'"
    :type="selectable ? 'button' : undefined"
    :aria-pressed="selectable ? selected : undefined"
    class="flex h-full w-full flex-col rounded-2xl border bg-card p-5 text-left shadow-card transition-colors"
    :class="[rootClasses, selectable ? 'min-h-[15rem] hover:border-role/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-role focus-visible:ring-offset-2' : 'min-h-[20.25rem]']"
    data-testid="manager-card"
    @click="selectable ? choose() : undefined"
  >
    <div class="flex min-w-0 items-center gap-3">
      <span class="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-role-soft text-sm font-bold text-role-deep">{{ initials }}</span>
      <div class="min-w-0 flex-1">
        <p class="truncate font-bold" :title="displayName" data-testid="manager-card-name">{{ displayName }}</p>
        <p class="flex items-center gap-1 text-xs font-semibold" :class="isVerified ? 'text-delivered' : 'text-ink-2'">
          <BadgeCheck class="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span class="truncate">{{ verifiedLabel }}</span>
        </p>
      </div>
      <span
        v-if="showBadge && resolvedBadge"
        class="ml-auto shrink-0 rounded-full bg-role px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-white"
      >{{ resolvedBadge }}</span>
    </div>

    <div class="mt-2 h-[4.25rem] min-w-0">
      <ManagerTrust :manager="manager" :escrow-protected="escrowProtected" />
    </div>

    <p v-if="subtitle" class="mt-1 truncate text-xs text-ink-2" :title="subtitle">{{ subtitle }}</p>
    <p v-if="showAvailability && availabilityLabel" class="mt-2 truncate text-sm text-ink-2">{{ availabilityLabel }}</p>
    <p v-if="showReady" class="mt-1 truncate text-sm">{{ readyLabel }}</p>
    <template v-if="showPrice">
      <p class="mt-2 truncate text-2xl font-bold tabular-nums">{{ priceLabel }}</p>
      <p class="truncate text-xs text-ink-2">Estimated buyer price for this job</p>
    </template>

    <div v-if="!selectable && showChoose" class="mt-auto pt-4">
      <button
        type="button"
        class="h-9 w-full rounded-[var(--radius-btn)] bg-role px-4 text-[13px] font-semibold text-white transition-colors hover:bg-role-deep"
        data-testid="manager-choose"
        @click="choose"
      >
        {{ chooseLabel }}
      </button>
    </div>
  </component>
</template>
