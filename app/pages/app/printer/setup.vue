<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import DesignAlert from '~/components/design/Alert.vue'
import DesignButton from '~/components/design/Button.vue'
import DesignCard from '~/components/design/Card.vue'
import DesignEmptyNote from '~/components/design/EmptyNote.vue'
import DesignSectionLabel from '~/components/design/SectionLabel.vue'
import AuthField from '~/components/auth/Field.vue'
import { authInputClass } from '~/utils/design/auth'
import { useShopStore } from '~/stores/shop'
import { usePrinterJobsStore } from '~/stores/printer-jobs'
import { formatKSh } from '~/utils/money'

definePageMeta({ layout: 'printer', middleware: 'proto-role' })
useHead({ title: 'Shop setup' })

const shop = useShopStore()
const printerJobs = usePrinterJobsStore()

const loading = ref(true)
const savingProfile = ref(false)
const savingPaperId = ref<number | null>(null)
const savingFinishingId = ref<number | null>(null)
const error = ref('')
const saved = ref('')

const name = ref('')
const phone = ref('')
const whatsapp = ref('')
const area = ref('')
const turnaround = ref('')
const hours = ref('')

interface PaperDraft { id: number; display_name: string; gsm: number | null; selling_price: string; quantity_in_stock: string }
interface FinishingDraft { id: number; name: string; unit: string; price: string }

const paperDrafts = ref<PaperDraft[]>([])
const finishingDrafts = ref<FinishingDraft[]>([])

const active = computed(() => shop.active)
const pendingPayout = computed(() => printerJobs.items
  .filter(item => String(item.status).toLowerCase() !== 'completed')
  .reduce((sum, item) => sum + (Number(item.payout_amount) || 0), 0))
const paidOut = computed(() => printerJobs.items
  .filter(item => String(item.status).toLowerCase() === 'completed')
  .reduce((sum, item) => sum + (Number(item.payout_amount) || 0), 0))

function hydrate() {
  const row = active.value
  name.value = row?.name || ''
  phone.value = row?.phone_number || ''
  whatsapp.value = row?.public_whatsapp_number || ''
  area.value = row?.service_area || ''
  turnaround.value = row?.turnaround_statement || ''
  hours.value = row?.opening_hours_text || ''
  paperDrafts.value = shop.papers.map(paper => ({
    id: paper.id,
    display_name: paper.display_name || paper.name,
    gsm: paper.gsm,
    selling_price: String(paper.selling_price ?? ''),
    quantity_in_stock: String(paper.quantity_in_stock ?? 0),
  }))
  finishingDrafts.value = shop.finishings.map(rate => ({
    id: rate.id,
    name: rate.name,
    unit: rate.display_unit_label || rate.charge_unit,
    price: String(rate.price ?? ''),
  }))
}

async function saveProfile() {
  error.value = ''
  saved.value = ''
  if (!name.value.trim()) { error.value = 'Enter your shop name.'; return }
  savingProfile.value = true
  try {
    await shop.updateShop({
      name: name.value.trim(),
      phone_number: phone.value.trim(),
      public_whatsapp_number: whatsapp.value.trim(),
      service_area: area.value.trim(),
      turnaround_statement: turnaround.value.trim(),
      opening_hours_text: hours.value.trim(),
    })
    saved.value = 'Shop profile saved.'
  } catch {
    error.value = shop.error
  } finally {
    savingProfile.value = false
  }
}

async function savePaper(draft: PaperDraft) {
  error.value = ''
  saved.value = ''
  savingPaperId.value = draft.id
  try {
    await shop.updatePaper(draft.id, {
      selling_price: draft.selling_price.trim(),
      quantity_in_stock: Number(draft.quantity_in_stock) || 0,
    })
    saved.value = 'Paper rate saved.'
  } catch {
    error.value = shop.error
  } finally {
    savingPaperId.value = null
  }
}

async function saveFinishing(draft: FinishingDraft) {
  error.value = ''
  saved.value = ''
  savingFinishingId.value = draft.id
  try {
    await shop.updateFinishing(draft.id, { price: draft.price.trim() })
    saved.value = 'Finishing rate saved.'
  } catch {
    error.value = shop.error
  } finally {
    savingFinishingId.value = null
  }
}

async function toggleMachine(id: number, next: boolean) {
  error.value = ''
  saved.value = ''
  try {
    await shop.updateMachine(id, { is_active: next })
    saved.value = 'Machine updated.'
  } catch {
    error.value = shop.error
  }
}

async function load() {
  loading.value = true
  error.value = ''
  try {
    await Promise.all([shop.fetchShops(), printerJobs.load({ silent: true })])
    if (!shop.activeSlug && shop.shops[0]) shop.setActive(shop.shops[0].slug)
    await Promise.all([shop.fetchPapers(), shop.fetchFinishings(), shop.fetchMachines()])
    hydrate()
  } catch {
    error.value = shop.error
  } finally {
    loading.value = false
  }
}

onMounted(load)
</script>

<template>
  <div>
    <DesignSectionLabel>Printer desk</DesignSectionLabel>
    <h1 class="mt-1 text-3xl font-bold tracking-tight md:text-4xl">Shop setup</h1>

    <div v-if="loading" class="mt-6 h-48 animate-pulse rounded-3xl border border-line bg-card" />

    <div v-else class="mt-6 flex flex-col gap-4">
      <DesignAlert v-if="error" kind="error">{{ error }}</DesignAlert>
      <DesignAlert v-if="saved" kind="success">{{ saved }}</DesignAlert>

      <DesignCard v-if="!active" class="p-6">
        <DesignSectionLabel>No shop yet</DesignSectionLabel>
        <p class="mt-2 text-sm text-ink-2">Your shop profile is created during onboarding. Once it exists, its rate card appears here.</p>
      </DesignCard>

      <template v-else>
        <DesignCard class="p-6">
          <DesignSectionLabel>Shop profile</DesignSectionLabel>
          <div class="mt-4 grid gap-4 sm:grid-cols-2">
            <AuthField label="Shop name"><input v-model="name" :class="authInputClass"></AuthField>
            <AuthField label="Phone"><input v-model="phone" type="tel" :class="authInputClass"></AuthField>
            <AuthField label="WhatsApp"><input v-model="whatsapp" type="tel" :class="authInputClass"></AuthField>
            <AuthField label="Area served"><input v-model="area" :class="authInputClass"></AuthField>
            <AuthField label="Standard turnaround"><input v-model="turnaround" :class="authInputClass"></AuthField>
            <AuthField label="Working hours"><input v-model="hours" :class="authInputClass"></AuthField>
          </div>
          <div class="mt-4"><DesignButton tone="primary" size="sm" :disabled="savingProfile" @click="saveProfile">{{ savingProfile ? 'Saving…' : 'Save profile' }}</DesignButton></div>
        </DesignCard>

        <DesignCard class="p-6">
          <DesignSectionLabel>Paper stock and rates</DesignSectionLabel>
          <p class="mt-1 text-sm text-ink-2">Your selling price and stock level. Managers price jobs from these rates.</p>
          <div v-if="paperDrafts.length" class="mt-4 overflow-x-auto">
            <table class="w-full min-w-[640px] text-left text-sm">
              <thead>
                <tr class="text-ink-2">
                  <th class="p-2">Paper</th>
                  <th class="p-2">GSM</th>
                  <th class="p-2">Selling price</th>
                  <th class="p-2">In stock</th>
                  <th class="p-2" />
                </tr>
              </thead>
              <tbody>
                <tr v-for="draft in paperDrafts" :key="draft.id" class="border-t border-line">
                  <td class="p-2 font-bold">{{ draft.display_name }}</td>
                  <td class="p-2">{{ draft.gsm ?? '—' }}</td>
                  <td class="p-2"><input v-model="draft.selling_price" aria-label="Selling price" class="w-24 rounded-lg border border-line bg-paper p-2" inputmode="decimal"></td>
                  <td class="p-2"><input v-model="draft.quantity_in_stock" aria-label="Quantity in stock" class="w-20 rounded-lg border border-line bg-paper p-2" inputmode="numeric"></td>
                  <td class="p-2"><DesignButton tone="outline" size="sm" :disabled="savingPaperId === draft.id" @click="savePaper(draft)">{{ savingPaperId === draft.id ? 'Saving…' : 'Save' }}</DesignButton></td>
                </tr>
              </tbody>
            </table>
          </div>
          <DesignEmptyNote v-else>No paper stock is set up yet.</DesignEmptyNote>
        </DesignCard>

        <DesignCard class="p-6">
          <DesignSectionLabel>Finishing rates</DesignSectionLabel>
          <div v-if="finishingDrafts.length" class="mt-4 overflow-x-auto">
            <table class="w-full min-w-[520px] text-left text-sm">
              <thead>
                <tr class="text-ink-2"><th class="p-2">Finishing</th><th class="p-2">Unit</th><th class="p-2">Price</th><th class="p-2" /></tr>
              </thead>
              <tbody>
                <tr v-for="draft in finishingDrafts" :key="draft.id" class="border-t border-line">
                  <td class="p-2 font-bold">{{ draft.name }}</td>
                  <td class="p-2">{{ draft.unit }}</td>
                  <td class="p-2"><input v-model="draft.price" aria-label="Finishing price" class="w-24 rounded-lg border border-line bg-paper p-2" inputmode="decimal"></td>
                  <td class="p-2"><DesignButton tone="outline" size="sm" :disabled="savingFinishingId === draft.id" @click="saveFinishing(draft)">{{ savingFinishingId === draft.id ? 'Saving…' : 'Save' }}</DesignButton></td>
                </tr>
              </tbody>
            </table>
          </div>
          <DesignEmptyNote v-else>No finishing rates are set up yet.</DesignEmptyNote>
        </DesignCard>

        <DesignCard class="p-6">
          <DesignSectionLabel>Machines</DesignSectionLabel>
          <div v-if="shop.machines.length" class="mt-4 flex flex-col gap-2">
            <label v-for="machine in shop.machines" :key="machine.id" class="flex items-center justify-between gap-3 rounded-xl border border-line px-4 py-3 text-sm">
              <span>
                <span class="block font-semibold">{{ machine.name }}</span>
                <span class="block text-xs text-ink-2">{{ machine.machine_type }} · {{ machine.max_width_mm ?? '—' }} × {{ machine.max_height_mm ?? '—' }} mm</span>
              </span>
              <span class="flex items-center gap-2">
                <input type="checkbox" :checked="machine.is_active" @change="toggleMachine(machine.id, ($event.target as HTMLInputElement).checked)">
                <span class="text-xs text-ink-2">Active</span>
              </span>
            </label>
          </div>
          <DesignEmptyNote v-else>No machines are set up yet.</DesignEmptyNote>
        </DesignCard>

        <DesignCard class="p-6">
          <DesignSectionLabel>Payouts</DesignSectionLabel>
          <div class="mt-3 grid gap-3 sm:grid-cols-2">
            <div class="rounded-xl border border-line bg-paper-2/40 p-4">
              <p class="text-[11px] font-bold uppercase tracking-[0.18em] text-ink-2">Pending</p>
              <p class="mt-1 text-xl font-bold tabular-nums">{{ formatKSh(pendingPayout) }}</p>
            </div>
            <div class="rounded-xl border border-line bg-paper-2/40 p-4">
              <p class="text-[11px] font-bold uppercase tracking-[0.18em] text-ink-2">Paid out</p>
              <p class="mt-1 text-xl font-bold tabular-nums">{{ formatKSh(paidOut) }}</p>
            </div>
          </div>
        </DesignCard>
      </template>
    </div>
  </div>
</template>
