<script setup lang="ts">
import { computed, ref } from 'vue'
import { ChevronDown } from 'lucide-vue-next'
import DesignSectionLabel from '~/components/design/SectionLabel.vue'
import { HELP_GROUPS } from '~/shared/legal/content'

definePageMeta({ layout: 'default' })
useHead({ title: 'Help' })

const activeGroup = ref(HELP_GROUPS[0]?.id ?? '')
const open = ref(0)
const query = ref('')
const group = computed(() => HELP_GROUPS.find(item => item.id === activeGroup.value) ?? HELP_GROUPS[0])
const items = computed(() => {
  const rows = group.value?.items ?? []
  const search = query.value.trim().toLowerCase()
  return search ? rows.filter(row => `${row.question} ${row.answer}`.toLowerCase().includes(search)) : rows
})
</script>

<template>
  <div class="mx-auto max-w-3xl px-4 py-14">
    <DesignSectionLabel>Help</DesignSectionLabel>
    <h1 class="mt-2 text-4xl font-bold tracking-tight">How can we help?</h1>
    <input v-model="query" type="search" placeholder="Search help…" aria-label="Search help" class="mt-6 h-12 w-full rounded-xl border border-line bg-card px-4 text-sm outline-none focus:border-role">
    <div class="mt-4 flex flex-wrap gap-2" role="tablist" aria-label="Help topics">
      <button v-for="item in HELP_GROUPS" :key="item.id" type="button" role="tab" :aria-selected="activeGroup === item.id" class="rounded-full border px-5 py-2 text-sm font-bold" :class="activeGroup === item.id ? 'border-role bg-role text-white' : 'border-line bg-card'" @click="activeGroup = item.id; open = 0">
        {{ item.title }}
      </button>
    </div>
    <div class="mt-6 flex flex-col gap-3">
      <div v-for="(item, index) in items" :key="item.question" class="rounded-2xl border border-line bg-card">
        <button type="button" class="flex w-full items-center justify-between gap-3 px-5 py-4 text-left font-bold" :aria-expanded="open === index" @click="open = open === index ? -1 : index">
          {{ item.question }}
          <ChevronDown class="h-5 w-5 shrink-0 transition-transform" :class="open === index && 'rotate-180'" aria-hidden="true" />
        </button>
        <p v-if="open === index" class="border-t border-line px-5 py-4 text-sm leading-relaxed text-ink-2">{{ item.answer }}</p>
      </div>
      <p v-if="!items.length" class="rounded-xl border border-dashed border-line-strong bg-card/60 p-6 text-center text-sm text-ink-2">No help topics match that search.</p>
    </div>
  </div>
</template>
