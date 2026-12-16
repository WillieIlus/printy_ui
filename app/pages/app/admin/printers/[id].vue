<script setup lang="ts">
import { computed } from 'vue'
import { ArrowLeft } from 'lucide-vue-next'
import AdminShell from '~/components/admin/Shell.vue'
import AdminPageHeader from '~/components/admin/PageHeader.vue'
import AdminSection from '~/components/admin/Section.vue'
import AdminDetailList from '~/components/admin/DetailList.vue'
import AdminStateBlock from '~/components/admin/StateBlock.vue'
import AdminStatusBadge from '~/components/admin/StatusBadge.vue'
import AdminEventTimeline from '~/components/admin/EventTimeline.vue'
import AdminVerificationActions from '~/components/admin/VerificationActions.vue'
import AdminJsonDetails from '~/components/admin/JsonDetails.vue'
import { useAdminDetail } from '~/composables/useAdminDetail'
import { useAdminStore } from '~/stores/admin'
import { API } from '~/shared/api-paths'
import {
  ADMIN_LIST_PATHS,
  ADMIN_ROOT,
  adminBackPath,
  adminDetailPath,
  formatAdminDateTime,
  humanizeKey,
  type AdminCrumb,
  type AdminDetailItem,
} from '~/shared/admin'

definePageMeta({ layout: false, middleware: 'proto-role' })

const route = useRoute()
const admin = useAdminStore()
const shopId = computed(() => String(route.params.id ?? ''))
const backTo = computed(() => adminBackPath(route.query, ADMIN_LIST_PATHS.printers))

const { data, loading, refreshing, error, notFound, forbidden, load, refresh, retry } = useAdminDetail<Record<string, any>>({
  path: () => API.admin.printerDetail(shopId.value),
  watchKey: () => shopId.value,
})

const title = computed(() => String(data.value?.name || `Shop #${shopId.value}`))
useHead({ title: computed(() => `${title.value} · Shop verification · Admin desk`) })

const crumbs = computed<AdminCrumb[]>(() => [
  { label: 'Admin desk', to: ADMIN_ROOT },
  { label: 'Shop verification', to: backTo.value },
  { label: title.value },
])

const applicantItems = computed<AdminDetailItem[]>(() => {
  const shop = data.value ?? {}
  const owner = shop.owner_detail ?? {}
  const contact = shop.owner ?? {}
  return [
    { label: 'Shop name', value: shop.name },
    { label: 'Slug', value: shop.slug, mono: true },
    { label: 'Description', value: shop.description, wide: true },
    { label: 'City', value: shop.city },
    { label: 'Address', value: [shop.address_line, shop.state, shop.country, shop.zip_code].filter(Boolean).join(', '), wide: true },
    { label: 'Service area', value: shop.service_area },
    { label: 'Phone', value: shop.phone_number },
    { label: 'Business email', value: shop.business_email },
    { label: 'Public email', value: shop.public_email },
    { label: 'Public WhatsApp', value: shop.public_whatsapp_number },
    { label: 'Owner', value: owner.name || contact.name, href: owner.id ? adminDetailPath('users', owner.id) : null },
    { label: 'Owner email', value: owner.email || contact.email },
    { label: 'Owner phone', value: contact.phone },
    { label: 'Owner role', value: owner.role_label || humanizeKey(owner.role) },
    { label: 'Owner joined', value: formatAdminDateTime(owner.date_joined) },
    { label: 'Submitted', value: formatAdminDateTime(shop.created_at) },
  ]
})

const verificationItems = computed<AdminDetailItem[]>(() => {
  const shop = data.value ?? {}
  const setup = shop.setup_status ?? {}
  const decision = shop.last_decision
  const missing = Array.isArray(shop.missing_steps) && shop.missing_steps.length ? shop.missing_steps.join(', ') : 'None'
  return [
    { label: 'Verification status', badge: shop.status, badgeLabel: humanizeKey(shop.status) },
    { label: 'Active', badge: shop.is_active ? 'active' : 'inactive', badgeLabel: shop.is_active ? 'Active' : 'Inactive' },
    { label: 'Publicly listed', value: Boolean(shop.is_public) },
    { label: 'Rate card confirmed', value: Boolean(shop.is_confirmed) },
    { label: 'Setup next step', value: shop.next_step || setup.next_step },
    { label: 'Missing steps', value: missing, wide: true },
    { label: 'Last decision', value: decision?.action ? `${humanizeKey(decision.action)}${decision.reason ? ` — ${decision.reason}` : ''}` : 'No admin decision recorded', wide: true },
    { label: 'Last decision at', value: formatAdminDateTime(decision?.at) },
    { label: 'Turnaround statement', value: shop.turnaround_statement },
    { label: 'Standard turnaround (hours)', value: shop.standard_turnaround_hours },
    { label: 'Opening hours', value: shop.opening_hours_text },
  ]
})

async function onDecision() {
  await load(true)
  await Promise.allSettled([admin.fetchHome(), admin.fetchReporting()])
}
</script>

<template>
  <AdminShell :crumbs="crumbs" :busy="loading || refreshing" @refresh="refresh">
    <div class="mb-4">
      <NuxtLink :to="backTo" class="inline-flex items-center gap-1.5 text-[13px] font-semibold text-ink-2 hover:text-ink">
        <ArrowLeft class="h-3.5 w-3.5" aria-hidden="true" /> Back to shop verification
      </NuxtLink>
    </div>

    <AdminStateBlock v-if="loading" kind="loading" />
    <AdminStateBlock v-else-if="notFound" kind="not-found" title="Shop application not found" :message="`No shop exists with ID ${shopId}.`">
      <template #action>
        <NuxtLink :to="backTo" class="inline-flex h-9 items-center rounded-xl border border-line bg-card px-4 text-[13px] font-semibold text-ink hover:bg-paper-2">Back to shop verification</NuxtLink>
      </template>
    </AdminStateBlock>
    <AdminStateBlock v-else-if="forbidden" kind="forbidden" :message="error" />
    <AdminStateBlock v-else-if="error" kind="error" :message="error" @retry="retry" />
    <template v-else-if="data">
      <AdminPageHeader eyebrow="Shop verification details" :title="title" :description="data.owner_email || 'Print shop application'">
        <template #actions>
          <AdminStatusBadge :status="data.status" :label="humanizeKey(data.status)" />
        </template>
      </AdminPageHeader>

      <div class="mt-5 space-y-4">
        <AdminSection title="Applicant and shop information" eyebrow="Applicant">
          <AdminDetailList :items="applicantItems" />
        </AdminSection>

        <AdminSection title="Verification and submitted setup" eyebrow="Verification">
          <AdminDetailList :items="verificationItems" />
          <div class="mt-4">
            <AdminJsonDetails :value="data.setup_status" summary="View rate card setup status" />
          </div>
        </AdminSection>

        <AdminSection title="Review actions" eyebrow="Actions" description="Approving marks the shop verified and publishes it when its rate card is usable. Rejecting deactivates the shop. Decisions require confirmation.">
          <AdminVerificationActions v-if="data.can_decide !== false" kind="printer" :target-id="data.id" :status="data.status" @updated="onDecision" />
          <p v-else class="text-[13px] text-ink-2">Your account cannot record a verification decision for this shop.</p>
          <div class="mt-4">
            <NuxtLink :to="adminDetailPath('shops', data.id)" class="text-[13px] font-semibold text-role-deep underline-offset-2 hover:underline">Open full shop record</NuxtLink>
          </div>
        </AdminSection>

        <AdminSection title="Application history" eyebrow="History">
          <AdminEventTimeline :items="data.audit_history ?? []" empty-text="No verification decisions have been recorded for this shop." />
        </AdminSection>
      </div>
    </template>
  </AdminShell>
</template>
