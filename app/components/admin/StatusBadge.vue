<script setup lang="ts">
import { computed } from 'vue'
import { humanizeKey } from '~/shared/admin'

const props = withDefaults(defineProps<{
  status?: string | null
  label?: string | null
}>(), {
  status: '',
  label: '',
})

type Tone = 'good' | 'warn' | 'bad' | 'neutral' | 'info'

const GOOD = new Set([
  'paid', 'completed', 'released', 'verified', 'active', 'accepted', 'approved',
  'sent', 'confirmed', 'success', 'ontrack', 'on_track', 'resolved', 'delivered',
  'credited', 'reconciled', 'ready_to_pay',
])
const BAD = new Set([
  'failed', 'rejected', 'cancelled', 'canceled', 'disputed', 'inactive', 'expired',
  'dispute_open', 'error', 'suspended', 'needs_attention', 'overdue', 'blocked',
])
const WARN = new Set([
  'pending', 'processing', 'needs_review', 'in_production', 'assigned', 'submitted',
  'viewed', 'quoted', 'revised', 'on_hold', 'payout_on_hold', 'confirmation_pending',
  'awaiting_payment', 'awaiting_shop_action', 'awaiting_client_reply', 'draft',
  'payment_confirmed', 'finishing', 'ready', 'modified', 'production_issue',
  'delivery_issue', 'ops_review', 'release_ready', 'held', 'awaiting',
  'waiting_on_buyer',
])

const normalized = computed(() => String(props.status || '').trim().toLowerCase())

const tone = computed<Tone>(() => {
  const value = normalized.value
  if (!value) return 'neutral'
  if (GOOD.has(value)) return 'good'
  if (BAD.has(value)) return 'bad'
  if (WARN.has(value)) return 'warn'
  if (value.includes('fail') || value.includes('reject') || value.includes('disput') || value.includes('cancel')) return 'bad'
  if (value.includes('pending') || value.includes('await') || value.includes('review') || value.includes('hold')) return 'warn'
  if (value.includes('paid') || value.includes('complete') || value.includes('verified') || value.includes('release')) return 'good'
  return 'info'
})

const toneClass: Record<Tone, string> = {
  good: 'border-delivered/25 bg-delivered-soft text-delivered',
  warn: 'border-amber/25 bg-amber-soft text-amber',
  bad: 'border-red/25 bg-red-soft text-red',
  neutral: 'border-line bg-paper-3 text-ink-2',
  info: 'border-role/20 bg-mint text-role-deep',
}

const text = computed(() => props.label || humanizeKey(props.status) || 'Unknown')
</script>

<template>
  <span class="inline-flex max-w-full items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold leading-none" :class="toneClass[tone]">
    <span class="h-1.5 w-1.5 shrink-0 rounded-full bg-current" aria-hidden="true" />
    <span class="truncate">{{ text }}</span>
  </span>
</template>
