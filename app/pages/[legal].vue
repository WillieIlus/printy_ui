<script setup lang="ts">
import { computed } from 'vue'
import type { LegalBlock, LegalSection } from '~/shared/legal/content'
import { HELP_GROUPS, LEGAL_UPDATED, PRIVACY_SECTIONS, TERMS_SECTIONS } from '~/shared/legal/content'

const route = useRoute()
const kind = computed(() => String(Array.isArray(route.params.legal) ? route.params.legal[0] : route.params.legal ?? ''))

if (!['terms', 'privacy', 'help'].includes(kind.value)) {
  throw createError({ statusCode: 404, statusMessage: 'Page not found' })
}

const title = computed(() => kind.value === 'terms' ? 'Terms of service' : kind.value === 'privacy' ? 'Privacy notice' : 'Help')
const sections = computed<LegalSection[]>(() => kind.value === 'privacy' ? PRIVACY_SECTIONS : kind.value === 'terms' ? TERMS_SECTIONS : [])

useHead({ title })

function blocks(section: LegalSection): LegalBlock[] {
  return section.blocks
}
</script>

<template>
  <div class="mx-auto max-w-3xl px-4 py-14">
    <h1 class="text-4xl font-bold">{{ title }}</h1>
    <p class="mt-3 text-sm text-ink-2">Last updated {{ LEGAL_UPDATED }}</p>

    <template v-if="kind === 'help'">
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
