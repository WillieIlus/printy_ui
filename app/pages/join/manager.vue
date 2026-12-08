<script setup lang="ts">
import { ref } from 'vue'
import { ArrowRight, BadgeCheck, Check, Inbox, Send, ShieldCheck, Users, Wallet } from 'lucide-vue-next'
import DesignButton from '~/components/design/Button.vue'
import DesignCard from '~/components/design/Card.vue'
import DesignSectionLabel from '~/components/design/SectionLabel.vue'
import ManagerInviteCard from '~/components/marketing/ManagerInviteCard.vue'
import AuthField from '~/components/auth/Field.vue'
import { authInputClass } from '~/utils/design/auth'
import { isValidEmail, managerSignupHref } from '~/shared/manager-invite'
import { BRAND_ASSETS } from '~/shared/brand'

definePageMeta({ layout: 'default' })

usePageSeo({
  title: 'Become a Printy manager',
  description: 'We give you clients. Send one clear quote, coordinate production and get paid. Join Printy free with your email.',
  image: BRAND_ASSETS.managerInvitePreview,
})

const email = ref('')
const error = ref('')

function continueWithEmail() {
  const value = email.value.trim()
  if (!isValidEmail(value)) {
    error.value = "That email doesn't look right - check for typos."
    return
  }
  navigateTo(managerSignupHref(value))
}

const steps = [
  { icon: Inbox, title: 'Join with email', body: 'Create a free account and confirm your email. No card, no app.' },
  { icon: Send, title: 'Quote the job', body: 'We send buyers and clients to you. You send one clear price.' },
  { icon: Users, title: 'Run production', body: 'Dispatch to a verified print shop and keep the job moving.' },
  { icon: Wallet, title: 'Get paid', body: 'Payment sits in escrow until delivery, then settles to you.' },
] as const

const perks = [
  { icon: BadgeCheck, title: 'Verified print shops', body: 'You assign production to printers whose prices and quality have been checked.' },
  { icon: ShieldCheck, title: 'Escrow on every order', body: 'The buyer pays up front and Printy holds it. Your work is not unpaid work.' },
  { icon: Users, title: 'Clients come to you', body: 'We send print jobs your way. Add clients by phone or WhatsApp too - they can follow a job even without an email.' },
] as const
</script>

<template>
  <div>
    <section class="mx-auto grid max-w-6xl gap-10 px-4 py-14 md:grid-cols-12 md:py-20">
      <div class="md:col-span-7">
        <span class="inline-flex items-center gap-2 rounded-full bg-mint px-4 py-1.5 text-xs font-bold text-brand-deep">
          <BadgeCheck class="h-4 w-4" aria-hidden="true" /> For print managers
        </span>
        <h1 class="mt-5 text-balance text-[clamp(38px,5.6vw,60px)] font-bold leading-[1.02] tracking-[-0.03em]">
          We give you clients.
          <span class="text-role">Send one clear quote.</span>
          Get paid.
        </h1>
        <p class="mt-5 max-w-xl text-pretty text-base leading-relaxed text-ink-2">
          Printy gives you the desk: clients, quotes, production and settlement in one place.
          You own the relationship, a verified print shop does the printing, and escrow protects the money.
        </p>

        <ul class="mt-5 flex flex-wrap gap-2 text-xs font-semibold">
          <li class="chip"><Check class="h-3.5 w-3.5" aria-hidden="true" /> Free to join</li>
          <li class="chip"><Check class="h-3.5 w-3.5" aria-hidden="true" /> No card needed</li>
          <li class="chip"><Check class="h-3.5 w-3.5" aria-hidden="true" /> Works from your phone</li>
        </ul>

        <form class="mt-8 max-w-md" @submit.prevent="continueWithEmail">
          <AuthField label="Your email" :error="error" helper="We start here. You pick a password on the next screen.">
            <input
              v-model="email"
              type="email"
              :class="authInputClass"
              autocomplete="email"
              inputmode="email"
              placeholder="you@example.com"
              data-testid="manager-email"
              @input="error = ''"
            >
          </AuthField>
          <DesignButton type="submit" size="lg" class="mt-3 w-full sm:w-auto" data-testid="manager-continue">
            Continue with email <ArrowRight class="h-4 w-4" aria-hidden="true" />
          </DesignButton>
        </form>
        <p class="mt-3 text-xs text-ink-2">
          Already have an account?
          <NuxtLink to="/sign-in" class="font-bold text-brand underline">Sign in</NuxtLink>
        </p>
      </div>

      <div class="md:col-span-5">
        <ManagerInviteCard />
      </div>
    </section>

    <section class="border-y border-line bg-paper-2/50">
      <div class="mx-auto max-w-6xl px-4 py-16">
        <DesignSectionLabel>How it works</DesignSectionLabel>
        <h2 class="mt-2 text-3xl font-bold tracking-tight md:text-4xl">From job to payout, one desk.</h2>
        <div class="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <DesignCard v-for="(step, index) in steps" :key="step.title" class="p-5">
            <div class="flex items-center justify-between">
              <step.icon class="h-5 w-5 text-role" aria-hidden="true" />
              <span class="text-2xl font-bold tabular-nums text-line-strong">{{ index + 1 }}</span>
            </div>
            <p class="mt-4 font-bold">{{ step.title }}</p>
            <p class="mt-1 text-sm text-ink-2">{{ step.body }}</p>
          </DesignCard>
        </div>
      </div>
    </section>

    <section class="mx-auto max-w-6xl px-4 py-16">
      <DesignSectionLabel>Why Printy</DesignSectionLabel>
      <h2 class="mt-2 text-3xl font-bold tracking-tight md:text-4xl">You manage the job. We handle the rest.</h2>
      <div class="mt-8 grid gap-4 sm:grid-cols-3">
        <DesignCard v-for="perk in perks" :key="perk.title" class="p-5">
          <perk.icon class="h-5 w-5 text-ontrack" aria-hidden="true" />
          <p class="mt-3 font-bold">{{ perk.title }}</p>
          <p class="mt-1 text-sm text-ink-2">{{ perk.body }}</p>
        </DesignCard>
      </div>
    </section>

    <section class="border-t border-line">
      <div class="mx-auto max-w-6xl px-4 py-16 text-center">
        <h2 class="text-3xl font-bold tracking-tight md:text-4xl">Ready when you are.</h2>
        <p class="mx-auto mt-3 max-w-xl text-ink-2">
          Sign up with your email and your desk is ready. About a minute, no card.
        </p>
        <div class="mt-6 flex flex-wrap justify-center gap-3">
          <DesignButton :href="managerSignupHref()" size="lg">Create my manager account <ArrowRight class="h-4 w-4" aria-hidden="true" /></DesignButton>
          <DesignButton href="/sign-in" tone="outline" size="lg">I already have an account</DesignButton>
        </div>
      </div>
    </section>
  </div>
</template>
