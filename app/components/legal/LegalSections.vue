<script setup lang="ts">
import type { LegalBlock, LegalSection } from '~/shared/legal/content'
import DesignSectionLabel from '~/components/design/SectionLabel.vue'

defineProps<{
  eyebrow: string
  title: string
  updated: string
  sections: LegalSection[]
}>()

function blocks(section: LegalSection): LegalBlock[] {
  return section.blocks
}
</script>

<template>
  <div class="mx-auto grid max-w-6xl gap-10 px-4 py-14 md:grid-cols-[220px_1fr]">
    <aside class="hidden md:block">
      <div class="sticky top-24">
        <DesignSectionLabel>Contents</DesignSectionLabel>
        <ol class="mt-3 flex flex-col gap-2 text-sm">
          <li v-for="section in sections" :key="section.id">
            <a :href="`#${section.id}`" class="text-ink-2 hover:text-role">{{ section.number }}. {{ section.title }}</a>
          </li>
        </ol>
      </div>
    </aside>
    <article>
      <DesignSectionLabel>{{ eyebrow }}</DesignSectionLabel>
      <h1 class="mt-2 text-4xl font-bold tracking-tight">{{ title }}</h1>
      <p class="mt-2 text-sm text-ink-2">Version 2.0 · Last updated {{ updated }}</p>
      <section v-for="section in sections" :id="section.id" :key="section.id" class="mt-8 scroll-mt-24">
        <h2 class="text-xl font-bold tracking-tight">{{ section.number }}. {{ section.title }}</h2>
        <template v-for="(block, index) in blocks(section)" :key="index">
          <p v-if="block.kind === 'p'" class="mt-2 text-pretty leading-relaxed text-ink-2">{{ block.text }}</p>
          <ul v-else-if="block.kind === 'bullets'" class="mt-2 list-disc space-y-1 pl-5 text-ink-2">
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
    </article>
  </div>
</template>
