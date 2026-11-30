<script setup lang="ts">
import LegalSections from '~/components/legal/LegalSections.vue'
import { LEGAL_UPDATED, PRIVACY_SECTIONS } from '~/shared/legal/content'

definePageMeta({ layout: 'default' })
useHead({ title: 'Privacy notice' })
</script>

<template>
  <LegalSections eyebrow="Privacy" title="Privacy notice" :updated="LEGAL_UPDATED" :sections="PRIVACY_SECTIONS" />
</template>
