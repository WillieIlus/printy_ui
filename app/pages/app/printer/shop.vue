<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import DesignAlert from '~/components/design/Alert.vue'
import DesignButton from '~/components/design/Button.vue'
import DesignCard from '~/components/design/Card.vue'
import DesignEmptyNote from '~/components/design/EmptyNote.vue'
import DesignSectionLabel from '~/components/design/SectionLabel.vue'
import AuthField from '~/components/auth/Field.vue'
import SetupStepper from '~/components/printer/SetupStepper.vue'
import { authInputClass } from '~/utils/design/auth'
import { useApi } from '~/composables/useApi'
import { useAuthStore } from '~/stores/auth'
import { useShopStore } from '~/stores/shop'
import { API } from '~/shared/api-paths'
import { getApiErrorMessage } from '~/shared/api'
import { stepRoute } from '~/shared/printer-onboarding'
import { clearSignupRole, peekSignupDetails } from '~/shared/signup'
import { safeTrim } from '~/shared/text'

definePageMeta({ layout: 'printer', middleware: 'proto-role' })
useHead({ title: 'Shop setup' })

interface SetupStep {
  code: string
  title: string
  hint: string
  done: boolean
  route?: string
}

interface ShopSetupStatus {
  setup_status?: {
    is_confirmed?: boolean
    completed_steps?: number
    total_steps?: number
    steps?: SetupStep[]
  }
}

const shop = useShopStore()
const auth = useAuthStore()
const { api } = useApi()

const loading = ref(true)
const error = ref('')
const saved = ref('')
const justCreated = ref(false)

// Create-shop form (shown when the account has no shop yet)
const creating = ref(false)
const newShopName = ref('')
const newArea = ref('')
const newWhatsapp = ref('')
const prefilledName = ref(false)
const prefilledWhatsapp = ref(false)

// Add-machine form
const showAddMachine = ref(false)
const addingMachine = ref(false)
const machineName = ref('')
const machineType = ref('DIGITAL')
const machineWidth = ref('320')
const machineHeight = ref('450')

// Existing-shop profile editor
const savingProfile = ref(false)
const name = ref('')
const phone = ref('')
const whatsapp = ref('')
const area = ref('')
const turnaround = ref('')
const hours = ref('')

const savingMachineId = ref<number | null>(null)

const status = ref<ShopSetupStatus | null>(null)

const active = computed(() => shop.active)
const steps = computed(() => status.value?.setup_status?.steps ?? [])
const confirmed = computed(() => Boolean(status.value?.setup_status?.is_confirmed))

function hydrate() {
  const row = active.value
  name.value = row?.name || ''
  phone.value = row?.phone_number || ''
  whatsapp.value = row?.public_whatsapp_number || ''
  area.value = row?.service_area || ''
  turnaround.value = row?.turnaround_statement || ''
  hours.value = row?.opening_hours_text || ''
}

async function loadStatus() {
  const slug = active.value?.slug
  if (!slug) return
  try {
    status.value = await api<ShopSetupStatus>(API.rateCard.shopSetupStatus(slug))
  } catch {
    status.value = null
  }
}

async function createShop() {
  error.value = ''
  saved.value = ''
  if (!safeTrim(newShopName.value)) {
    error.value = 'Give your shop a name first.'
    return
  }
  creating.value = true
  try {
    await shop.createShop({
      name: safeTrim(newShopName.value),
      service_area: safeTrim(newArea.value),
      public_whatsapp_number: safeTrim(newWhatsapp.value),
      phone_number: safeTrim(newWhatsapp.value),
    })
    // Creating the shop grants the printer role — refresh the session so the
    // printer workspace unlocks for this account.
    clearSignupRole()
    await auth.fetchMe()
    auth.setActiveRole('production')
    hydrate()
    await Promise.all([loadStatus(), shop.fetchMachines()])
    justCreated.value = true
    saved.value = 'Your shop is open!'
  } catch (caught) {
    error.value = shop.error || getApiErrorMessage(caught, "We couldn't create your shop.")
  } finally {
    creating.value = false
  }
}

async function saveProfile() {
  error.value = ''
  saved.value = ''
  if (!name.value.trim()) {
    error.value = 'Enter your shop name.'
    return
  }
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

async function addMachine() {
  error.value = ''
  saved.value = ''
  const name = machineName.value.trim()
  const width = Number(machineWidth.value)
  const height = Number(machineHeight.value)
  if (!name) {
    error.value = 'Give the machine a name.'
    return
  }
  if (!(width > 0) || !(height > 0)) {
    error.value = 'Enter the machine’s printable width and height in mm.'
    return
  }
  addingMachine.value = true
  try {
    await shop.createMachine({
      name,
      machine_type: machineType.value,
      max_width_mm: width,
      max_height_mm: height,
      is_active: true,
    })
    saved.value = `${name} added.`
    showAddMachine.value = false
    machineName.value = ''
  } catch {
    error.value = shop.error
  } finally {
    addingMachine.value = false
  }
}

async function toggleMachine(id: number, next: boolean) {
  error.value = ''
  saved.value = ''
  savingMachineId.value = id
  try {
    await shop.updateMachine(id, { is_active: next })
    saved.value = 'Machine updated.'
  } catch {
    error.value = shop.error
  } finally {
    savingMachineId.value = null
  }
}

/** 254712345682 → 0712 345 678 (matches how people type it here). */
function formatKePhone(raw: string): string {
  const digits = (raw || '').replace(/\D/g, '')
  let local = digits
  if (digits.startsWith('254')) local = `0${digits.slice(3)}`
  else if (digits.startsWith('7') || digits.startsWith('1')) local = `0${digits}`
  const grouped = local.match(/^(\d{4})(\d{3})(\d{3})$/)
  return grouped ? `${grouped[1]} ${grouped[2]} ${grouped[3]}` : local
}

onMounted(async () => {
  loading.value = true
  error.value = ''
  try {
    await shop.fetchShops()
    if (shop.hasShop) {
      hydrate()
      await Promise.all([shop.fetchMachines(), loadStatus()])
    } else {
      // Prefill from printer sign-up so the form takes seconds, not minutes.
      const details = peekSignupDetails()
      if (details?.organisation) {
        newShopName.value = safeTrim(details.organisation)
        prefilledName.value = true
      }
      const accountPhone = auth.user?.phone
      if (!newWhatsapp.value && accountPhone) {
        newWhatsapp.value = formatKePhone(accountPhone)
        prefilledWhatsapp.value = true
      }
    }
  } catch {
    error.value = shop.error
  } finally {
    loading.value = false
  }
})
</script>

<template>
  <div>
    <DesignSectionLabel>Printer desk</DesignSectionLabel>
    <h1 class="mt-1 text-3xl font-bold tracking-tight md:text-4xl">Shop setup</h1>
    <SetupStepper :status="status?.setup_status" :has-shop="Boolean(active)" />

    <div v-if="loading" class="mt-6 h-48 animate-pulse rounded-3xl border border-line bg-card" />

    <div v-else class="mt-6 flex flex-col gap-4">
      <DesignAlert v-if="error" kind="error">{{ error }}</DesignAlert>
      <DesignAlert v-if="saved" kind="success">
        {{ saved }}
        <div v-if="justCreated" class="mt-2">
          <DesignButton href="/app/printer/rates" size="sm">Set your prices →</DesignButton>
        </div>
      </DesignAlert>

      <!-- No shop yet: open one in under a minute -->
      <DesignCard v-if="!active" class="p-6">
        <DesignSectionLabel>Step 1</DesignSectionLabel>
        <h2 class="mt-2 text-2xl font-bold tracking-tight">Open your print shop</h2>
        <p class="mt-2 max-w-xl text-sm text-ink-2">
          This is how managers find you. Three quick answers — you can change everything later.
          Next we'll help you set your prices.
        </p>
        <div class="mt-4 grid max-w-lg gap-4 sm:grid-cols-2">
          <AuthField label="Shop name" :helper="prefilledName ? 'From your sign-up — edit if you like' : 'e.g. Quick Prints'">
            <input v-model="newShopName" :class="authInputClass" placeholder="Quick Prints" autofocus>
          </AuthField>
          <AuthField label="Area you serve" helper="e.g. Kasarani">
            <input v-model="newArea" :class="authInputClass" placeholder="Kasarani">
          </AuthField>
          <AuthField label="WhatsApp number" :helper="prefilledWhatsapp ? 'From your account — edit if different' : 'Customers and managers message you here'">
            <input v-model="newWhatsapp" type="tel" :class="authInputClass" placeholder="0712 345 678">
          </AuthField>
        </div>
        <div class="mt-5">
          <DesignButton :disabled="creating" @click="createShop">
            {{ creating ? 'Creating your shop…' : 'Create my shop →' }}
          </DesignButton>
        </div>
      </DesignCard>

      <template v-else>
        <!-- Setup checklist + next action -->
        <DesignCard class="p-6">
          <div class="flex flex-wrap items-start justify-between gap-3">
            <div>
              <DesignSectionLabel>Your setup</DesignSectionLabel>
              <h2 class="mt-2 text-xl font-bold tracking-tight">
                {{ confirmed ? 'Your shop is live 🎉' : 'Two steps left: prices, then go live' }}
              </h2>
            </div>
            <DesignButton v-if="!confirmed" href="/app/printer/rates" size="sm">Set your prices →</DesignButton>
            <DesignButton v-else href="/app/printer/rates" size="sm" tone="outline">Edit prices</DesignButton>
          </div>
          <ul v-if="steps.length" class="mt-4 flex flex-col gap-2">
            <li v-for="step in steps" :key="step.code">
              <NuxtLink
                :to="stepRoute(step)"
                class="flex items-start gap-3 rounded-xl px-2 py-1.5 text-sm transition hover:bg-paper-2"
              >
                <span
                  class="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold"
                  :class="step.done ? 'bg-delivered text-white' : 'border border-line bg-paper text-ink-3'"
                >{{ step.done ? '✓' : '○' }}</span>
                <span>
                  <span class="font-semibold" :class="step.done ? 'text-ink-2 line-through decoration-ink-3' : ''">{{ step.title }}</span>
                  <span v-if="!step.done" class="block text-xs text-ink-2">{{ step.hint }}</span>
                </span>
              </NuxtLink>
            </li>
          </ul>
          <DesignAlert v-else-if="confirmed" kind="success" class="mt-4">
            Your price list is saved and confirmed — managers can find and quote your shop.
          </DesignAlert>
        </DesignCard>

        <!-- Shop profile -->
        <DesignCard class="p-6">
          <DesignSectionLabel>Shop profile</DesignSectionLabel>
          <div class="mt-4 grid gap-4 sm:grid-cols-2">
            <AuthField label="Shop name"><input v-model="name" :class="authInputClass"></AuthField>
            <AuthField label="Phone"><input v-model="phone" type="tel" :class="authInputClass"></AuthField>
            <AuthField label="WhatsApp"><input v-model="whatsapp" type="tel" :class="authInputClass"></AuthField>
            <AuthField label="Area served"><input v-model="area" :class="authInputClass"></AuthField>
            <AuthField label="Standard turnaround"><input v-model="turnaround" :class="authInputClass" placeholder="e.g. 24 hours"></AuthField>
            <AuthField label="Working hours"><input v-model="hours" :class="authInputClass" placeholder="e.g. Mon–Sat, 8am–6pm"></AuthField>
          </div>
          <div class="mt-4">
            <DesignButton tone="primary" size="sm" :disabled="savingProfile" @click="saveProfile">
              {{ savingProfile ? 'Saving…' : 'Save profile' }}
            </DesignButton>
          </div>
        </DesignCard>

        <!-- Machines -->
        <DesignCard class="p-6">
          <div class="flex flex-wrap items-center justify-between gap-3">
            <div>
              <DesignSectionLabel>Machines</DesignSectionLabel>
              <p class="mt-1 text-sm text-ink-2">Every new shop starts with a default digital press, so you can take jobs immediately.</p>
            </div>
            <DesignButton size="sm" tone="outline" @click="showAddMachine = !showAddMachine">
              {{ showAddMachine ? 'Cancel' : '+ Add machine' }}
            </DesignButton>
          </div>

          <div v-if="showAddMachine" class="mt-4 rounded-xl border border-line bg-paper p-4">
            <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <AuthField label="Machine name">
                <input v-model="machineName" :class="authInputClass" placeholder="e.g. Ricoh SP 9200">
              </AuthField>
              <AuthField label="Type">
                <select v-model="machineType" :class="authInputClass">
                  <option value="DIGITAL">Digital</option>
                  <option value="OFFSET">Offset</option>
                  <option value="LARGE_FORMAT">Large format</option>
                </select>
              </AuthField>
              <AuthField label="Max width (mm)">
                <input v-model="machineWidth" type="number" min="1" :class="authInputClass" placeholder="320">
              </AuthField>
              <AuthField label="Max height (mm)">
                <input v-model="machineHeight" type="number" min="1" :class="authInputClass" placeholder="450">
              </AuthField>
            </div>
            <div class="mt-4">
              <DesignButton size="sm" :disabled="addingMachine" @click="addMachine">
                {{ addingMachine ? 'Adding…' : 'Add machine' }}
              </DesignButton>
            </div>
          </div>

          <div v-if="shop.machines.length" class="mt-4 flex flex-col gap-2">
            <label v-for="machine in shop.machines" :key="machine.id" class="flex items-center justify-between gap-3 rounded-xl border border-line px-4 py-3 text-sm">
              <span>
                <span class="block font-semibold">{{ machine.name }}</span>
                <span class="block text-xs text-ink-2">{{ machine.machine_type }} · {{ machine.max_width_mm ?? '—' }} × {{ machine.max_height_mm ?? '—' }} mm</span>
              </span>
              <span class="flex items-center gap-2">
                <input
                  type="checkbox"
                  :checked="machine.is_active"
                  :disabled="savingMachineId === machine.id"
                  @change="toggleMachine(machine.id, ($event.target as HTMLInputElement).checked)"
                >
                <span class="text-xs text-ink-2">Active</span>
              </span>
            </label>
          </div>
          <DesignEmptyNote v-else>No machines are set up yet.</DesignEmptyNote>
        </DesignCard>
      </template>
    </div>
  </div>
</template>
