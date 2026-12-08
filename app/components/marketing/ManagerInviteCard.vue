<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { Check, Copy, MessageCircle, Share2 } from 'lucide-vue-next'
import PrintyLogo from '~/components/branding/PrintyLogo.vue'
import {
  MANAGER_SHARE_MESSAGE,
  managerJoinDisplayUrl,
  managerJoinUrl,
  managerWhatsAppShareUrl,
} from '~/shared/manager-invite'

/**
 * The shareable manager invite card: a branded card with the join link and
 * one-tap actions for WhatsApp, copying the link, and the OS share sheet.
 * `url` is injectable so tests and previews never depend on the environment.
 */
const props = withDefaults(defineProps<{ url?: string }>(), { url: '' })

const config = useRuntimeConfig()
const joinUrl = computed(() => props.url || managerJoinUrl(String(config.public.siteUrl || 'https://printy.ke')))
const displayUrl = computed(() => managerJoinDisplayUrl(joinUrl.value))
const whatsappHref = computed(() => managerWhatsAppShareUrl(joinUrl.value))

const copied = ref(false)
const canNativeShare = ref(false)
let copyTimer: ReturnType<typeof setTimeout> | null = null

onMounted(() => {
  canNativeShare.value = typeof navigator !== 'undefined' && typeof navigator.share === 'function'
})

onBeforeUnmount(() => {
  if (copyTimer) clearTimeout(copyTimer)
})

async function copyLink() {
  if (typeof navigator === 'undefined' || !navigator.clipboard) return
  try {
    await navigator.clipboard.writeText(joinUrl.value)
    copied.value = true
    if (copyTimer) clearTimeout(copyTimer)
    copyTimer = setTimeout(() => {
      copied.value = false
      copyTimer = null
    }, 2000)
  } catch {
    // Clipboard blocked (insecure context or denied): the URL is on the card.
  }
}

async function share() {
  if (typeof navigator === 'undefined' || typeof navigator.share !== 'function') return
  try {
    await navigator.share({
      title: 'Become a Printy manager',
      text: MANAGER_SHARE_MESSAGE,
      url: joinUrl.value,
    })
  } catch {
    // The person dismissed the share sheet.
  }
}
</script>

<template>
  <div>
    <div class="relative overflow-hidden rounded-3xl bg-ink p-6 text-paper shadow-card sm:p-7" data-testid="manager-invite-card">
      <span class="pointer-events-none absolute -right-12 -top-14 h-52 w-52 rounded-full bg-role/25 blur-3xl" aria-hidden="true" />
      <span class="pointer-events-none absolute -bottom-16 -left-10 h-44 w-44 rounded-full bg-brand-bright/10 blur-3xl" aria-hidden="true" />

      <div class="relative flex items-center justify-between gap-3">
        <PrintyLogo variant="logo" tone="on-dark" :height="26" decorative />
        <span class="rounded-full border border-paper/25 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.18em] text-paper/70">
          Manager invite
        </span>
      </div>

      <p class="relative mt-8 text-[11px] font-bold uppercase tracking-[0.18em] text-paper/55">Printy managers</p>
      <p class="relative mt-1 text-3xl font-bold leading-[1.04] tracking-tight sm:text-[2rem]">
        We give you clients.<br>You send the quote.
      </p>
      <p class="relative mt-3 max-w-xs text-sm leading-relaxed text-paper/70">
        Quote, coordinate production, get paid. Free to join with your email.
      </p>

      <div class="relative mt-7 flex items-center justify-between gap-3 border-t border-dashed border-paper/25 pt-4">
        <p class="min-w-0 truncate text-sm font-bold tabular-nums" data-testid="manager-card-url">{{ displayUrl }}</p>
        <span class="shrink-0 rounded-full bg-role px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-white">Sign up free</span>
      </div>
    </div>

    <div class="mt-3 flex flex-wrap gap-2">
      <a
        :href="whatsappHref"
        target="_blank"
        rel="noopener noreferrer"
        class="inline-flex min-h-11 items-center justify-center gap-2 rounded-[var(--radius-btn)] bg-[#25D366] px-5 py-2 text-sm font-semibold tracking-tight text-[#062E16] transition active:scale-[0.98]"
        data-testid="manager-whatsapp"
      >
        <MessageCircle class="h-4 w-4" aria-hidden="true" /> Send on WhatsApp
      </a>
      <button
        type="button"
        class="inline-flex min-h-11 items-center justify-center gap-2 rounded-[var(--radius-btn)] border border-line-strong bg-card px-5 py-2 text-sm font-semibold tracking-tight transition hover:bg-paper-2 active:scale-[0.98]"
        data-testid="manager-copy"
        @click="copyLink"
      >
        <Check v-if="copied" class="h-4 w-4 text-delivered" aria-hidden="true" />
        <Copy v-else class="h-4 w-4" aria-hidden="true" />
        {{ copied ? 'Link copied' : 'Copy link' }}
      </button>
      <button
        v-if="canNativeShare"
        type="button"
        class="inline-flex min-h-11 items-center justify-center gap-2 rounded-[var(--radius-btn)] px-5 py-2 text-sm font-semibold tracking-tight text-ink-2 transition hover:bg-paper-2 active:scale-[0.98]"
        data-testid="manager-share"
        @click="share"
      >
        <Share2 class="h-4 w-4" aria-hidden="true" /> Share
      </button>
    </div>
  </div>
</template>
