<script setup lang="ts">
import { computed } from 'vue'
import type { LegalBlock, LegalSection } from '~/shared/legal/content'
import { HELP_GROUPS, LEGAL_UPDATED, PRIVACY_SECTIONS, TERMS_SECTIONS } from '~/shared/legal/content'

const route = useRoute()
const kind = computed(() => String(Array.isArray(route.params.legal) ? route.params.legal[0] : route.params.legal ?? ''))

/* QA BUG-039: /legal was a 404. It is now the index of the legal pages. */
const LEGAL_LINKS = [
  { to: '/terms', label: 'Terms of service', desc: 'The rules for buyers, managers and printers on Printy.' },
  { to: '/privacy', label: 'Privacy notice', desc: 'What personal data we keep, why, and your rights.' },
  { to: '/help', label: 'Help', desc: 'Quotes, payment, escrow, speeds and tracking, answered.' },
] as const

if (!['terms', 'privacy', 'help', 'legal'].includes(kind.value)) {
  throw createError({ statusCode: 404, statusMessage: 'Page not found' })
}

const title = computed(() => kind.value === 'terms' ? 'Terms of service' : kind.value === 'privacy' ? 'Privacy notice' : kind.value === 'legal' ? 'Legal and help' : 'Help')
const description = computed(() => {
  if (kind.value === 'terms') return 'The rules for buying print, managing jobs and producing print on Printy.'
  if (kind.value === 'privacy') return 'What personal data Printy keeps, why, and the rights you have.'
  if (kind.value === 'help') return 'Answers about quotes, payment, escrow, speeds and tracking on Printy.'
  return 'Printy legal pages: terms of service, privacy notice and help.'
})
const sections = computed<LegalSection[]>(() => kind.value === 'privacy' ? PRIVACY_SECTIONS : kind.value === 'terms' ? TERMS_SECTIONS : [])

usePageSeo({ title, description })

function blocks(section: LegalSection): LegalBlock[] {
  return section.blocks
}
</script>

<template>
  <div class="mx-auto max-w-3xl px-4 py-14">
    <h1 class="text-4xl font-bold">{{ title }}</h1>
    <p class="mt-3 text-sm text-ink-2">Last updated {{ LEGAL_UPDATED }}</p>

    <ul v-if="kind === 'legal'" class="mt-8 grid gap-3" data-testid="legal-index">
      <li v-for="link in LEGAL_LINKS" :key="link.to">
        <NuxtLink :to="link.to" class="block rounded-xl border border-line bg-card p-4 hover:bg-paper-2">
          <span class="font-bold">{{ link.label }}</span>
          <span class="mt-1 block text-sm text-ink-2">{{ link.desc }}</span>
        </NuxtLink>
      </li>
    </ul>

    <template v-else-if="kind === 'help'">
      <div v-for="group in HELP_GROUPS" :key="group.id" class="mt-8">
        <h2 class="text-xl font-bold">{{ group.title }}</h2>
        <details v-for="item in group.items" :key="item.question" class="mt-3 rounded-xl border border-line bg-card p-4">
          <summary class="cursor-pointer font-semibold">{{ item.question }}</summary>
          <p class="mt-2 text-sm leading-relaxed text-ink-2">{{ item.answer }}</p>
        </details>
      </div>
    </template>

    <template v-else>
      <section v-for="section in sections" :id="section.id" :key="section.id" class="mt-8">
        <h2 class="text-xl font-bold">{{ section.number }}. {{ section.title }}</h2>
        <template v-for="(block, index) in blocks(section)" :key="index">
          <p v-if="block.kind === 'p'" class="mt-2 text-sm leading-relaxed text-ink-2">{{ block.text }}</p>
          <ul v-else-if="block.kind === 'bullets'" class="mt-2 list-disc space-y-1 pl-5 text-sm text-ink-2">
            <li v-for="item in block.items" :key="item">{{ item }}</li>
          </ul>
          <div v-else class="mt-3 overflow-x-auto rounded-xl border border-line">
            <table class="min-w-full text-left text-sm">
              <thead class="bg-paper-2"><tr><th v-for="head in block.head" :key="head" class="px-3 py-2 font-bold">{{ head }}</th></tr></thead>
              <tbody class="divide-y divide-line">
                <tr v-for="(row, rowIndex) in block.rows" :key="rowIndex">
                  <td v-for="(cell, cellIndex) in row" :key="cellIndex" class="px-3 py-2 align-top text-ink-2">{{ cell }}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </template>
      </section>
    </template>
  </div>
</template>
