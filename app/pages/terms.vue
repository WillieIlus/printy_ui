<script setup lang="ts">
import LegalSections from '~/components/legal/LegalSections.vue'
import { LEGAL_UPDATED, TERMS_SECTIONS } from '~/shared/legal/content'

definePageMeta({ layout: 'default' })
useHead({ title: 'Terms of service' })
</script>

<template>
  <LegalSections eyebrow="Terms" title="Terms of service" :updated="LEGAL_UPDATED" :sections="TERMS_SECTIONS" />
</template>
