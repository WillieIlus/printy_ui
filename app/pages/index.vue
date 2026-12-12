<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { ArrowRight, Check, Clock, Gauge, TriangleAlert } from 'lucide-vue-next'
import DesignButton from '~/components/design/Button.vue'
import DesignCard from '~/components/design/Card.vue'
import DesignSectionLabel from '~/components/design/SectionLabel.vue'
import DesignOwnerChip from '~/components/design/OwnerChip.vue'
import CalculatorFields from '~/components/calculator/CalculatorFields.vue'
import PricePanel from '~/components/calculator/PricePanel.vue'
import SpeedOptions from '~/components/calculator/SpeedOptions.vue'
import ManagerCards from '~/components/marketing/ManagerCards.vue'
import { usePublicCalculator } from '~/composables/usePublicCalculator'
import { useAuthStore } from '~/stores/auth'
import { useCalculatorStore } from '~/stores/calculator'

definePageMeta({ layout: 'default', middleware: 'buyer-entry' })
usePageSeo({
  title: "Where's my job? Never call again.",
  description: 'Estimate your print job, compare live prices from verified print managers, pay securely and follow every stage from artwork to delivery on Printy.',
})

const stages = [
  { name: 'Quote', desc: 'You describe the job. Your manager sends one clear price.', role: 'Manager' },
  { name: 'Artwork', desc: 'Upload your design. Your manager checks it.', role: 'Buyer' },
  { name: 'Payment', desc: 'Pay with M-Pesa. Printy holds the money in escrow.', role: 'Buyer' },
  { name: 'Production', desc: 'A verified printer prints your job.', role: 'Printer' },
  { name: 'Finishing', desc: 'Cutting, lamination, binding.', role: 'Printer' },
  { name: 'Quality check', desc: 'The printer checks quality before it leaves.', role: 'Printer' },
  { name: 'Delivery', desc: 'You confirm you received it. Then everyone gets paid.', role: 'Buyer' },
] as const

/** QA BUG-041: the hero ticket is a clearly labelled example, not blanks. */
const HERO_EXAMPLE = {
  code: 'QR-20261204-0001',
  title: '500 business cards',
  detail: '90 x 55 mm · double-sided · matt lamination',
} as const
const HERO_OWNER: Record<string, string> = { Manager: 'your manager', Buyer: 'you', Printer: 'the printer' }

const calc = usePublicCalculator()
const auth = useAuthStore()
const calculator = useCalculatorStore()
const speedId = computed(() => calculator.spec?.speed_tier ?? 'standard')

const active = ref(0)
const activeStage = computed(() => stages[active.value] ?? stages[0]!)
const playing = ref(false)
let playTimer: ReturnType<typeof setInterval> | null = null
const heroStage = ref(0)
const heroOwner = computed(() => HERO_OWNER[stages[heroStage.value]?.role ?? 'Manager'] ?? 'your manager')
let heroTimer: ReturnType<typeof setInterval> | null = null

function togglePlay() {
  playing.value = !playing.value
  if (playing.value) {
    playTimer = setInterval(() => {
      active.value = (active.value + 1) % stages.length
    }, 3000)
  } else if (playTimer) {
    clearInterval(playTimer)
    playTimer = null
  }
}

function stepActive(delta: number) {
  active.value = (active.value + delta + stages.length) % stages.length
}

const printerCta = computed(() => (auth.isAuthenticated ? '/app/printer/shop' : '/sign-up?role=printer'))
const printerCtaLabel = computed(() => (auth.isAuthenticated ? 'Open my shop' : 'Start as a printer'))

function chooseSpeed(key: string) {
  if (!calculator.spec) return
  calculator.setSpec({ ...calculator.spec, speed_tier: key, urgency_type: 'standard' })
}

function lockManager(manager: { publicId: string; name: string; firstName: string }) {
  calculator.rememberManagerSelection({ publicId: manager.publicId, name: manager.name })
  if (auth.isAuthenticated && auth.canAccessClientDashboard) {
    navigateTo('/app/buyer/new')
    return
  }
  navigateTo({ path: '/sign-in', query: { redirect: '/app/buyer/new' } })
}

onMounted(() => {
  heroTimer = setInterval(() => {
    heroStage.value = (heroStage.value + 1) % stages.length
  }, 4000)
})
onBeforeUnmount(() => {
  if (playTimer) clearInterval(playTimer)
  if (heroTimer) clearInterval(heroTimer)
})
</script>

<template>
  <div>
    <section class="mx-auto grid max-w-6xl gap-10 px-4 py-14 md:grid-cols-12 md:py-20">
      <div class="reveal-up md:col-span-7">
        <span class="inline-flex items-center gap-2 rounded-full bg-mint px-4 py-1.5 text-xs font-bold text-brand-deep">
          <Gauge class="h-4 w-4" aria-hidden="true" /> Escrow-protected print from verified managers
        </span>
        <h1 class="mt-5 text-balance text-[clamp(44px,7.2vw,76px)] font-bold leading-[0.98] tracking-[-0.03em]">
          Where's my job?
          <span class="relative inline-block">
            Never call
            <svg class="absolute -bottom-2 left-0 w-full" viewBox="0 0 200 12" preserveAspectRatio="none" aria-hidden="true"><path d="M2 8 C 60 3, 140 10, 198 5" stroke="var(--color-logo)" stroke-width="4" fill="none" stroke-linecap="round" /></svg>
          </span>.
        </h1>
        <p class="mt-5 max-w-xl text-pretty text-base leading-relaxed text-ink-2">
          Your payment is held safely by Printy until you confirm delivery. Every order runs on a live seven-stage line, handled by verified print managers.
        </p>
        <div class="mt-7 flex flex-wrap gap-3">
          <DesignButton href="#price" tone="primary" size="lg">Get my exact quote <ArrowRight class="h-4 w-4" aria-hidden="true" /></DesignButton>
          <DesignButton href="/track" tone="outline" size="lg">Track my job</DesignButton>
        </div>
        <p class="mt-5 text-[11px] font-bold uppercase tracking-[0.18em] text-ink-2">Escrow on every order · Verified managers only · Live price from the network</p>
      </div>

      <div class="reveal-up md:col-span-5">
        <DesignCard crop class="relative rounded-3xl p-6">
          <!-- QA BUG-041/042: a worked example instead of placeholder text and
               an "Ym" avatar; the registration mark no longer sits on the label. -->
          <span class="stamp absolute right-4 top-4 text-ink-2">Example job</span>
          <div class="pt-6" data-testid="hero-ticket">
            <DesignSectionLabel>Job ticket</DesignSectionLabel>
            <p class="mt-1 text-sm font-bold tabular-nums tracking-wide" data-testid="hero-code">{{ HERO_EXAMPLE.code }}</p>
            <p class="text-xl font-bold tracking-tight" data-testid="hero-title">{{ HERO_EXAMPLE.title }}</p>
            <p class="mt-1 text-xs text-ink-2">{{ HERO_EXAMPLE.detail }}</p>
            <ol class="mt-4 flex flex-wrap gap-1.5" aria-label="Job stages">
              <li v-for="(stage, index) in stages" :key="stage.name" class="flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-bold" :class="index === heroStage ? 'border-role bg-role text-white' : index < heroStage ? 'border-delivered/30 bg-delivered-soft text-delivered' : 'border-line bg-paper-2 text-ink-2'">
                <span v-if="index === heroStage" class="pulse-dot h-1.5 w-1.5 rounded-full bg-white" aria-hidden="true" />
                {{ stage.name }}
              </li>
            </ol>
            <div class="mt-4 pr-8" data-testid="hero-owner"><DesignOwnerChip :name="heroOwner" waiting /></div>
          </div>
          <!-- .reg-mark sets position:relative (main.css), which beat Tailwind's
               `absolute` and dropped the mark into the flow, over the label. -->
          <span class="pointer-events-none absolute bottom-4 right-4 text-ink-3" aria-hidden="true" data-testid="hero-reg-mark"><span class="reg-mark" /></span>
        </DesignCard>
      </div>
    </section>

    <section id="how-it-works" class="scroll-mt-24 border-y border-line bg-paper-2/50">
      <div class="mx-auto max-w-6xl px-4 py-16">
        <DesignSectionLabel>How it works</DesignSectionLabel>
        <h2 class="mt-2 text-balance text-3xl font-bold tracking-tight md:text-4xl">One job. <span class="text-role">Seven stages.</span> Always one owner.</h2>
        <div class="mt-8">
          <ol class="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
            <li v-for="(stage, index) in stages" :key="stage.name">
              <button type="button" :aria-pressed="active === index" class="w-full rounded-full border px-4 py-2 text-sm font-bold transition-all sm:w-auto" :class="active === index ? 'border-role bg-role text-white' : 'border-line bg-card hover:bg-paper-2'" @click="active = index">
                {{ index + 1 }}. {{ stage.name }}
              </button>
            </li>
          </ol>
          <div class="mt-4 flex gap-2">
            <DesignButton tone="outline" size="sm" @click="stepActive(-1)">Back</DesignButton>
            <DesignButton tone="outline" size="sm" @click="stepActive(1)">Next</DesignButton>
            <DesignButton tone="ghost" size="sm" @click="togglePlay">{{ playing ? 'Pause' : 'Play' }}</DesignButton>
          </div>
          <DesignCard class="mt-4 p-5">
            <p class="text-[11px] font-bold uppercase tracking-[0.18em] text-ink-2">Who is handling your job now</p>
            <div class="mt-2"><DesignOwnerChip :name="activeStage.role" /></div>
            <p class="mt-3 text-lg font-bold tracking-tight">{{ activeStage.name }}</p>
            <p class="mt-1 text-sm text-ink-2">{{ activeStage.desc }}</p>
            <div class="mt-4 rounded-2xl bg-ink p-4 text-paper">
              <p class="text-[11px] font-bold uppercase tracking-[0.22em] text-paper/60">Next step</p>
              <p class="mt-1 font-bold">{{ activeStage.desc }}</p>
            </div>
          </DesignCard>
          <p class="mt-3 text-xs text-ink-2">The printer is never shown to you. Your manager runs production.</p>
        </div>
      </div>
    </section>

    <section class="border-t border-line">
      <div class="mx-auto max-w-6xl px-4 py-16">
        <div class="grid items-center gap-6 md:grid-cols-2">
          <div>
            <DesignSectionLabel>For printers</DesignSectionLabel>
            <h2 class="mt-2 text-3xl font-bold tracking-tight md:text-4xl">Run a print shop? Get found by managers.</h2>
            <p class="mt-3 max-w-xl text-ink-2">
              Open your shop, set your paper and finishing prices on one screen, and go live in about two minutes.
              Your prices, your turnaround — you stay in control.
            </p>
            <ul class="mt-4 flex flex-wrap gap-2 text-xs font-semibold">
              <li class="chip">Your own price list</li>
              <li class="chip">Jobs from managers</li>
              <li class="chip">You set your speeds</li>
            </ul>
          </div>
          <div class="flex flex-wrap gap-3 md:justify-end">
            <DesignButton :href="printerCta" tone="primary" size="lg">{{ printerCtaLabel }}</DesignButton>
            <DesignButton v-if="!auth.isAuthenticated" href="/sign-in" tone="outline" size="lg">I already have an account</DesignButton>
          </div>
        </div>
      </div>
    </section>

    <section id="price" class="mx-auto max-w-6xl scroll-mt-24 px-4 py-16">
      <div class="relative">
        <span class="stamp absolute right-0 top-0 text-brand-deep">No login needed</span>
        <DesignSectionLabel>Instant price</DesignSectionLabel>
        <h2 class="mt-2 text-3xl font-bold tracking-tight md:text-4xl">Plan your print job</h2>
        <p class="mt-2 max-w-xl text-ink-2">Tell us what you need and see a live price in seconds. No signup to start.</p>
      </div>
      <DesignCard crop class="dot-grid mt-8 rounded-3xl p-6 md:p-8">
        <div class="grid gap-8 lg:grid-cols-2">
          <CalculatorFields public-only />
          <div class="flex flex-col gap-6">
            <PricePanel />
            <!-- QA BUG-033: the speed tiers, with "Usually ready in …". -->
            <SpeedOptions />
          </div>
        </div>
      </DesignCard>
    </section>

    <section class="border-t border-line bg-paper-2/50">
      <div class="mx-auto max-w-6xl px-4 py-16">
        <DesignSectionLabel>Verified managers</DesignSectionLabel>
        <h2 class="mt-2 text-3xl font-bold tracking-tight md:text-4xl">Verified managers for this job</h2>
        <div class="mt-8"><ManagerCards :speed-id="speedId" @lock="lockManager" @speed="chooseSpeed" /></div>
        <p class="mt-4 flex items-center gap-2 text-sm text-ink-2"><Check class="h-4 w-4 text-delivered" aria-hidden="true" /> Not a marketplace. Your manager runs production for you.</p>
      </div>
    </section>

    <section class="mx-auto max-w-6xl px-4 py-12">
      <div class="grid gap-4 sm:grid-cols-3">
        <DesignCard class="p-5"><p class="flex items-center gap-2 font-bold"><Gauge class="h-5 w-5 text-ontrack" aria-hidden="true" /> On track</p><p class="mt-1 text-sm text-ink-2">Due times are set when you accept. You always see who is handling your job now.</p></DesignCard>
        <DesignCard class="p-5"><p class="flex items-center gap-2 font-bold"><Clock class="h-5 w-5 text-amber" aria-hidden="true" /> Needs you</p><p class="mt-1 text-sm text-ink-2">Jobs that need your action are bold and highlighted. Nothing hides.</p></DesignCard>
        <DesignCard class="p-5"><p class="flex items-center gap-2 font-bold"><TriangleAlert class="h-5 w-5 text-red" aria-hidden="true" /> Running late</p><p class="mt-1 text-sm text-ink-2">Lateness is measured. Your payment is protected in escrow.</p></DesignCard>
      </div>
      <p v-if="auth.isAuthenticated" class="mt-6 text-center text-sm text-ink-2">Signed in. Managers and printers land on their desk.</p>
    </section>
  </div>
</template>
