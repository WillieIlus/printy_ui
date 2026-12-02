<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue'
import { ArrowRight } from 'lucide-vue-next'
import UiButton from '~/components/UiButton.vue'
import UiCard from '~/components/UiCard.vue'
import CalculatorFields from '~/components/calculator/CalculatorFields.vue'
import PricePanel from '~/components/calculator/PricePanel.vue'
import SpeedOptions from '~/components/calculator/SpeedOptions.vue'
import ManagerCards from '~/components/marketing/ManagerCards.vue'
import { usePublicCalculator } from '~/composables/usePublicCalculator'
import { useAuthStore } from '~/stores/auth'
import { useCalculatorStore } from '~/stores/calculator'

definePageMeta({ layout: 'default', middleware: 'buyer-entry' })
useHead({ title: "Where's my job? Follow every step." })

const stages = [
  { name: 'Quote', desc: 'Describe your job and review one clear price from your manager.' },
  { name: 'Artwork', desc: 'Add your design details for your manager to review.' },
  { name: 'Payment', desc: 'Pay with M-Pesa. Printy holds the money in escrow.' },
  { name: 'Production', desc: 'A verified printer produces your job.' },
  { name: 'Finishing', desc: 'Cutting, lamination or binding as chosen.' },
  { name: 'QC', desc: 'The job is checked before it leaves.' },
  { name: 'Delivery', desc: 'You confirm you received it, then everyone gets paid.' },
] as const

const calc = usePublicCalculator()
const auth = useAuthStore()
const calculator = useCalculatorStore()

const active = ref(0)
const activeStage = computed(() => stages[active.value] ?? stages[0]!)
const playing = ref(false)
let playTimer: ReturnType<typeof setInterval> | null = null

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

const speedId = computed(() => calculator.spec?.speed_tier ?? 'standard')

const printerCta = computed(() => (auth.isAuthenticated ? '/app/printer/shop' : '/sign-up?role=printer'))
const printerCtaLabel = computed(() => (auth.isAuthenticated ? 'Open my shop' : 'Start as a printer'))

function lockManager(manager: { publicId: string; name: string; firstName: string }) {
  calculator.rememberManagerSelection({ publicId: manager.publicId, name: manager.name })
  if (auth.isAuthenticated && auth.canAccessClientDashboard) {
    navigateTo('/app/buyer/new')
    return
  }
  navigateTo({ path: '/sign-in', query: { redirect: '/app/buyer/new' } })
}

onBeforeUnmount(() => {
  if (playTimer) clearInterval(playTimer)
})
</script>

<template>
  <div class="mx-auto max-w-6xl px-4">
    <section class="grid gap-10 py-16 md:grid-cols-2 md:py-24">
      <div>
        <p class="inline-block rounded-full bg-mint px-4 py-2 text-xs font-bold">A clearer way to manage your print job</p>
        <h1 class="mt-5 text-balance text-[clamp(44px,7.2vw,76px)] font-bold leading-[0.98] tracking-tight">
          Where's my job? <span class="text-brand">Follow every step.</span>
        </h1>
        <p class="mt-5 max-w-xl text-pretty leading-relaxed text-ink-2">
          Plan a print job, review your quotation and follow its progress in one place. Every step has one owner, and your money stays in escrow until you confirm delivery.
        </p>
        <div class="mt-6 flex flex-wrap gap-3">
          <UiButton to="/#price">See my price estimate <ArrowRight class="h-4 w-4" aria-hidden="true" /></UiButton>
          <UiButton to="/track" tone="outline">Track my job</UiButton>
        </div>
        <p class="mt-5 text-xs font-semibold uppercase tracking-wider text-ink-2">Escrow on every order · Verified managers · Live price from the network</p>
      </div>

      <UiCard class="crop-marks dot-grid self-center !p-8">
        <span class="stamp">Job ticket</span>
        <p class="mt-5 text-xs font-bold uppercase tracking-wider text-ink-2">Your job code</p>
        <h2 class="mt-1 text-2xl font-bold">Your print job</h2>
        <div class="mt-5 grid grid-cols-4 gap-2">
          <span v-for="stage in stages" :key="stage.name" class="rounded-xl bg-paper-2 p-2 text-center text-xs font-bold">{{ stage.name }}</span>
        </div>
        <p class="mt-5 rounded-xl bg-ink p-4 text-paper">Your manager has the ball</p>
      </UiCard>
    </section>

    <section class="py-12">
      <p class="eyebrow">How it works</p>
      <h2 class="mt-2 text-3xl font-bold">One job. Clear updates at every step.</h2>
      <div class="mt-5 flex flex-wrap gap-2">
        <button v-for="(stage, index) in stages" :key="stage.name" type="button" class="chip" :aria-pressed="active === index" @click="active = index">{{ stage.name }}</button>
      </div>
      <UiCard class="mt-4">
        <p class="eyebrow">At this step</p>
        <p class="mt-2">{{ activeStage.desc }}</p>
        <div class="mt-3 flex flex-wrap gap-2">
          <UiButton tone="outline" @click="stepActive(-1)">Back</UiButton>
          <UiButton tone="outline" @click="stepActive(1)">Next</UiButton>
          <UiButton tone="ghost" @click="togglePlay">{{ playing ? 'Pause' : 'Play' }}</UiButton>
        </div>
      </UiCard>
      <p class="mt-3 text-sm text-ink-2">Your manager coordinates production for your print job.</p>
    </section>

    <section class="border-t border-line py-12">
      <div class="grid items-center gap-6 md:grid-cols-2">
        <div>
          <p class="eyebrow">For printers</p>
          <h2 class="mt-2 text-3xl font-bold">Run a print shop? Get found by managers.</h2>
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
          <UiButton :to="printerCta">{{ printerCtaLabel }}</UiButton>
          <UiButton v-if="!auth.isAuthenticated" to="/sign-in" tone="outline">I already have an account</UiButton>
        </div>
      </div>
    </section>

    <section id="price" class="py-12">
      <p class="eyebrow">Instant price</p>
      <h2 class="mt-2 text-3xl font-bold">Plan your print job</h2>
      <p class="mb-5 mt-2 text-ink-2">Tell us what you need and see a live price in seconds. No signup to start.</p>

      <div class="grid gap-6 lg:grid-cols-2">
        <UiCard>
          <CalculatorFields />
        </UiCard>
        <div class="flex flex-col gap-4">
          <PricePanel />
          <UiCard>
            <SpeedOptions />
          </UiCard>
        </div>
      </div>

      <h2 class="mt-10 text-2xl font-bold">Verified managers for this job</h2>
      <div class="mt-4">
        <ManagerCards :speed-id="speedId" @lock="lockManager" />
      </div>
    </section>
  </div>
</template>
